/**
 * Runtime helpers for PIN, rate limits, fees, refunds, and admin gates.
 */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import {
  DEFAULT_FEE_RULES,
  quoteDeposit,
  quotePayment,
  resolveFeeRule,
  type FeeRule,
  type PaymentQuote,
} from "./esopayFeeEngineCore.ts";
import {
  assertPinFormat,
  generatePinSalt,
  hashTransactionPin,
  isPinLocked,
  PinError,
  verifyTransactionPinHash,
} from "./esopayPinCore.ts";
import { RATE_LIMITS, type RateLimitBucket } from "./esopayRateLimitCore.ts";
import { isAdminRole } from "./esopayAdminCore.ts";

export function pinPepper(): string {
  return Deno.env.get("ESO_PAY_PIN_PEPPER") ?? Deno.env.get("ESO_PAY_PIN_SALT") ?? "";
}

export async function consumeRateLimit(
  supabase: SupabaseClient,
  subject: string,
  bucket: RateLimitBucket,
): Promise<void> {
  const policy = RATE_LIMITS[bucket];
  const { data, error } = await supabase.rpc("esopay_consume_rate_limit", {
    p_subject: subject,
    p_bucket: bucket,
    p_max: policy.max,
    p_window_seconds: policy.windowSeconds,
  });
  if (error) throw new Error(error.message);
  if (data === false) {
    const err = new Error("Too many requests. Try again shortly.") as Error & {
      status?: number;
      code?: string;
    };
    err.status = 429;
    err.code = "RATE_LIMITED";
    throw err;
  }
}

export async function loadFeeRules(supabase: SupabaseClient): Promise<Record<string, FeeRule>> {
  const { data, error } = await supabase.from("eso_pay_fee_rules").select("*");
  if (error || !data?.length) return { ...DEFAULT_FEE_RULES };
  const rules: Record<string, FeeRule> = { ...DEFAULT_FEE_RULES };
  for (const row of data) {
    rules[row.category] = {
      category: row.category,
      flat_fee_kobo: Number(row.flat_fee_kobo ?? 0),
      percent_bps: Number(row.percent_bps ?? 0),
      fee_cap_kobo: row.fee_cap_kobo == null ? null : Number(row.fee_cap_kobo),
      cashback_bps: Number(row.cashback_bps ?? 0),
      cashback_cap_kobo: Number(row.cashback_cap_kobo ?? 0),
      cashback_enabled: Boolean(row.cashback_enabled),
      deposit_fee_mode: row.deposit_fee_mode === "passthrough" ? "passthrough" : "absorb",
      monnify_cost_bps: Number(row.monnify_cost_bps ?? 0),
      monnify_cost_flat_kobo: Number(row.monnify_cost_flat_kobo ?? 0),
      provider_cost_bps: Number(row.provider_cost_bps ?? 0),
      provider_cost_flat_kobo: Number(row.provider_cost_flat_kobo ?? 0),
    };
  }
  return rules;
}

export async function quoteForCategory(
  supabase: SupabaseClient,
  category: string,
  principalKobo: number,
): Promise<PaymentQuote> {
  const rules = await loadFeeRules(supabase);
  return quotePayment(principalKobo, resolveFeeRule(category, rules));
}

export async function quoteWalletDeposit(supabase: SupabaseClient, amountKobo: number) {
  const rules = await loadFeeRules(supabase);
  return quoteDeposit(amountKobo, resolveFeeRule("deposit", rules));
}

export async function getPinStatus(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ pin_set: boolean; locked: boolean; locked_until: string | null }> {
  const { data } = await supabase
    .from("eso_pay_transaction_pins")
    .select("locked_until")
    .eq("user_id", userId)
    .maybeSingle();
  return {
    pin_set: Boolean(data),
    locked: isPinLocked(data?.locked_until ?? null),
    locked_until: data?.locked_until ?? null,
  };
}

export async function setTransactionPin(
  supabase: SupabaseClient,
  userId: string,
  pin: unknown,
  currentPin?: unknown,
): Promise<void> {
  const pepper = pinPepper();
  if (!pepper) {
    throw new PinError("PIN_PEPPER_MISSING", "ESO_PAY_PIN_PEPPER is not configured", 503);
  }
  const nextPin = assertPinFormat(pin);

  const { data: existing } = await supabase
    .from("eso_pay_transaction_pins")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (existing) {
    await verifyTransactionPin(supabase, userId, currentPin);
  }

  const salt = generatePinSalt();
  const hash = await hashTransactionPin(nextPin, salt, pepper);
  const { error } = await supabase.from("eso_pay_transaction_pins").upsert({
    user_id: userId,
    pin_hash: hash,
    pin_salt: salt,
    failed_attempts: 0,
    locked_until: null,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

export async function verifyTransactionPin(
  supabase: SupabaseClient,
  userId: string,
  pin: unknown,
): Promise<void> {
  const pepper = pinPepper();
  if (!pepper) {
    throw new PinError("PIN_PEPPER_MISSING", "ESO_PAY_PIN_PEPPER is not configured", 503);
  }
  if (typeof pin !== "string" || !/^\d{4}$/.test(pin)) {
    throw new PinError("PIN_REQUIRED", "Transaction PIN is required", 401);
  }

  const { data: row, error } = await supabase
    .from("eso_pay_transaction_pins")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!row) {
    throw new PinError(
      "PIN_NOT_SET",
      "Set a transaction PIN before spending from your wallet",
      403,
    );
  }
  if (isPinLocked(row.locked_until)) {
    throw new PinError("PIN_LOCKED", "Transaction PIN is temporarily locked", 423);
  }

  const ok = await verifyTransactionPinHash(pin, row.pin_salt, pepper, row.pin_hash);
  if (!ok) {
    const { data: updated } = await supabase.rpc("esopay_pin_record_failure", {
      p_user_id: userId,
    });
    if (updated?.locked_until && isPinLocked(updated.locked_until)) {
      throw new PinError("PIN_LOCKED", "Transaction PIN is temporarily locked", 423);
    }
    throw new PinError("PIN_INVALID", "Transaction PIN is incorrect", 403);
  }

  await supabase.rpc("esopay_pin_record_success", { p_user_id: userId });
}

export async function refundWalletAtomic(
  supabase: SupabaseClient,
  scopeId: string,
  amountKobo: number,
  paymentReference: string,
  narration: string,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  const { error } = await supabase.rpc("esopay_refund_wallet", {
    p_scope_id: scopeId,
    p_amount_kobo: amountKobo,
    p_refund_ref: `refund-${paymentReference}`,
    p_payment_ref: paymentReference,
    p_narration: narration,
    p_metadata: metadata,
  });
  if (error) throw new Error(error.message);
}

export async function postSuccessEconomics(
  supabase: SupabaseClient,
  scopeId: string,
  paymentReference: string,
  quote: PaymentQuote,
): Promise<void> {
  const { error } = await supabase.rpc("esopay_post_success_economics", {
    p_scope_id: scopeId,
    p_payment_ref: paymentReference,
    p_fee_kobo: quote.convenience_fee_kobo,
    p_cashback_kobo: quote.cashback_kobo,
    p_provider_cost_kobo: quote.provider_cost_kobo,
    p_monnify_cost_kobo: quote.monnify_cost_kobo,
    p_metadata: { payment_reference: paymentReference, category: quote.category },
  });
  if (error) throw new Error(error.message);
}

export async function requireAdmin(supabase: SupabaseClient, userId: string): Promise<void> {
  const { data, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!isAdminRole(data?.role)) {
    const err = new Error("Admin role required") as Error & { status?: number; code?: string };
    err.status = 403;
    err.code = "ADMIN_REQUIRED";
    throw err;
  }
}

export async function writeAdminAudit(
  supabase: SupabaseClient,
  actorId: string | null,
  action: string,
  resource: string,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  await supabase.from("eso_pay_admin_audit").insert({
    actor_id: actorId,
    action,
    resource,
    metadata,
  });
}

export function namespacedIdempotencyKey(userId: string, key: string): string {
  return `${userId}:${key}`;
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const max = Math.max(a.length, b.length);
  let mismatch = a.length === b.length ? 0 : 1;
  for (let i = 0; i < max; i++) {
    mismatch |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return mismatch === 0;
}
