import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  computeFinancialSummary,
  isAdminRole,
} from "../supabase/functions/_shared/esopayAdminCore.ts";
import {
  DEFAULT_FEE_RULES,
  quoteDeposit,
  quotePayment,
  resolveFeeRule,
} from "../supabase/functions/_shared/esopayFeeEngineCore.ts";
import {
  parseAmountKobo,
  requireIdempotencyKey,
  AmountValidationError,
} from "../supabase/functions/_shared/esopayMoneyCore.ts";
import {
  hashTransactionPin,
  isPinLocked,
  isValidPinFormat,
  nextLockoutUntil,
  PIN_MAX_FAILED_ATTEMPTS,
  verifyTransactionPinHash,
} from "../supabase/functions/_shared/esopayPinCore.ts";
import { isRateLimited } from "../supabase/functions/_shared/esopayRateLimitCore.ts";
import {
  apiStatusFromState,
  canTransition,
  shouldHoldPendingOnOutcome,
  shouldRefundOnOutcome,
} from "../supabase/functions/_shared/esopayStateMachineCore.ts";
import {
  classifyProviderStatus,
  hmacSha512Hex,
  isTimeoutLikeError,
  timingSafeEqual,
  verifyMonnifyHmacSha512,
  webhookEventFingerprint,
} from "../supabase/functions/_shared/esopayWebhookCore.ts";

const migration = readFileSync(
  join(
    dirname(fileURLToPath(import.meta.url)),
    "../supabase/migrations/20261219120000_esopay_fintech_hardening.sql",
  ),
  "utf8",
);

describe("RPC privilege lockdown", () => {
  it("revokes wallet mutation RPCs from PUBLIC, anon, and authenticated", () => {
    for (const fn of [
      "esopay_credit_wallet",
      "esopay_debit_wallet",
      "esopay_refund_wallet",
      "esopay_credit_cashback",
    ]) {
      expect(migration).toContain(`revoke all on function public.${fn}`);
      expect(migration).toMatch(
        new RegExp(`revoke all on function public\\.${fn}[^;]+from public, anon, authenticated`),
      );
    }
  });

  it("grants wallet RPCs only to service_role", () => {
    expect(migration).toContain(
      "grant execute on function public.esopay_credit_wallet(uuid, bigint, text, text, text, jsonb) to service_role",
    );
    expect(migration).toContain(
      "grant execute on function public.esopay_debit_wallet(uuid, bigint, text, text, text, jsonb, text) to service_role",
    );
  });

  it("locks wallets with FOR UPDATE and keeps a non-negative balance check", () => {
    expect(migration).toContain("for update");
    expect(migration).toContain("esopay_lock_wallet");
    const original = readFileSync(
      join(
        dirname(fileURLToPath(import.meta.url)),
        "../supabase/migrations/20260528120000_payments_monnify.sql",
      ),
      "utf8",
    );
    expect(original).toContain("check (balance_kobo >= 0)");
  });
});

describe("amount validation", () => {
  it("accepts integer kobo in range", () => {
    expect(parseAmountKobo(150000)).toBe(150000);
    expect(parseAmountKobo("2500")).toBe(2500);
  });

  it("rejects NaN, floats, negatives, and overflow", () => {
    expect(() => parseAmountKobo(Number.NaN)).toThrow(AmountValidationError);
    expect(() => parseAmountKobo(10.5)).toThrow(AmountValidationError);
    expect(() => parseAmountKobo(-100)).toThrow(AmountValidationError);
    expect(() => parseAmountKobo(Number.MAX_SAFE_INTEGER + 10)).toThrow(AmountValidationError);
    expect(() => parseAmountKobo(99)).toThrow(AmountValidationError);
  });

  it("requires a well-formed idempotency key", () => {
    expect(requireIdempotencyKey("pay-abc-123")).toBe("pay-abc-123");
    expect(() => requireIdempotencyKey("short")).toThrow(AmountValidationError);
  });
});

describe("PIN verification and lockout", () => {
  it("accepts only 4-digit PINs", () => {
    expect(isValidPinFormat("2580")).toBe(true);
    expect(isValidPinFormat("12")).toBe(false);
    expect(isValidPinFormat("abcd")).toBe(false);
  });

  it("hashes with salt and verifies in constant time", async () => {
    const hash = await hashTransactionPin("2580", "aabbccdd", "pepper");
    expect(await verifyTransactionPinHash("2580", "aabbccdd", "pepper", hash)).toBe(true);
    expect(await verifyTransactionPinHash("2581", "aabbccdd", "pepper", hash)).toBe(false);
    const otherSalt = await hashTransactionPin("2580", "ffffeeee", "pepper");
    expect(otherSalt).not.toBe(hash);
  });

  it("locks after the configured failed-attempt threshold", () => {
    expect(nextLockoutUntil(PIN_MAX_FAILED_ATTEMPTS - 1)).toBeNull();
    const lockedUntil = nextLockoutUntil(PIN_MAX_FAILED_ATTEMPTS);
    expect(lockedUntil).toBeTruthy();
    expect(isPinLocked(lockedUntil)).toBe(true);
    expect(isPinLocked(new Date(Date.now() - 1000).toISOString())).toBe(false);
  });
});

describe("webhook signature verification", () => {
  it("accepts a valid HMAC-SHA512 and rejects tampering", async () => {
    const secret = "monnify-secret";
    const body = '{"eventType":"SUCCESSFUL_TRANSACTION"}';
    const signature = await hmacSha512Hex(secret, body);
    expect(await verifyMonnifyHmacSha512(body, signature, secret)).toBe(true);
    expect(await verifyMonnifyHmacSha512(body + "x", signature, secret)).toBe(false);
    expect(await verifyMonnifyHmacSha512(body, "00", secret)).toBe(false);
    expect(timingSafeEqual(signature, signature)).toBe(true);
  });

  it("builds a stable replay fingerprint", () => {
    const a = webhookEventFingerprint({
      eventType: "SUCCESSFUL_TRANSACTION",
      transactionReference: "MNFY|1",
      paymentReference: "pay-1",
      amountPaid: 100,
    });
    const b = webhookEventFingerprint({
      eventType: "SUCCESSFUL_TRANSACTION",
      transactionReference: "MNFY|1",
      paymentReference: "pay-1",
      amountPaid: 100,
    });
    expect(a).toBe(b);
  });
});

describe("state machine, refunds, and timeout handling", () => {
  it("never classifies pending or unknown provider status as SUCCESS", () => {
    expect(classifyProviderStatus("PENDING")).toBe("PENDING");
    expect(classifyProviderStatus("PROCESSING")).toBe("PENDING");
    expect(classifyProviderStatus(undefined)).toBe("PENDING");
    expect(classifyProviderStatus("WEIRD")).toBe("PENDING");
    expect(classifyProviderStatus("SUCCESS")).toBe("SUCCESS");
    expect(classifyProviderStatus("FAILED")).toBe("FAILED");
  });

  it("allows INITIATED -> PENDING -> SUCCESS and FAILED -> REFUNDED", () => {
    expect(canTransition("INITIATED", "PENDING")).toBe(true);
    expect(canTransition("PENDING", "SUCCESS")).toBe(true);
    expect(canTransition("FAILED", "REFUNDED")).toBe(true);
    expect(canTransition("SUCCESS", "REFUNDED")).toBe(false);
    expect(canTransition("PENDING", "INITIATED")).toBe(false);
  });

  it("refunds definitive failures and holds timeouts as PENDING", () => {
    expect(shouldRefundOnOutcome("FAILED")).toBe(true);
    expect(shouldRefundOnOutcome("PENDING")).toBe(false);
    expect(shouldHoldPendingOnOutcome("PENDING")).toBe(true);
    expect(
      isTimeoutLikeError(Object.assign(new Error("gateway timeout"), { httpStatus: 504 })),
    ).toBe(true);
    expect(apiStatusFromState("PENDING")).toBe("pending");
    expect(apiStatusFromState("SUCCESS")).toBe("success");
    expect(apiStatusFromState("REFUNDED")).toBe("refunded");
  });
});

describe("idempotency and double-spend guards", () => {
  it("checks idempotency only after locking the wallet row", () => {
    const debitFn = migration.slice(
      migration.indexOf("create or replace function public.esopay_debit_wallet"),
    );
    const lockAt = debitFn.indexOf("esopay_lock_wallet");
    const idemAt = debitFn.indexOf("idempotency_key = p_idempotency_key");
    expect(lockAt).toBeGreaterThan(-1);
    expect(idemAt).toBeGreaterThan(lockAt);
  });

  it("keeps unique external references for credits and refunds", () => {
    const original = readFileSync(
      join(
        dirname(fileURLToPath(import.meta.url)),
        "../supabase/migrations/20260528120000_payments_monnify.sql",
      ),
      "utf8",
    );
    expect(original).toContain("monnify_transaction_reference text unique");
    expect(original).toContain("idempotency_key text unique");
    expect(migration).toContain("p_refund_ref");
  });
});

describe("fee, cashback, and margin math", () => {
  it("quotes electricity fee and cashback from defaults", () => {
    const quote = quotePayment(100_000, resolveFeeRule("electricity", DEFAULT_FEE_RULES));
    // 1% fee = 1000 kobo, 0.5% cashback = 500 kobo
    expect(quote.convenience_fee_kobo).toBe(1000);
    expect(quote.total_debit_kobo).toBe(101_000);
    expect(quote.cashback_kobo).toBe(500);
    expect(quote.net_margin_kobo).toBe(500);
  });

  it("caps fees and disables betting cashback", () => {
    const tv = quotePayment(10_000_000, resolveFeeRule("tv", DEFAULT_FEE_RULES));
    expect(tv.convenience_fee_kobo).toBe(20_000);
    const betting = quotePayment(50_000, resolveFeeRule("betting", DEFAULT_FEE_RULES));
    expect(betting.cashback_kobo).toBe(0);
    expect(betting.convenience_fee_kobo).toBe(10_500);
  });

  it("absorbs or passes through Monnify deposit cost", () => {
    const absorb = quoteDeposit(100_000, resolveFeeRule("deposit", DEFAULT_FEE_RULES));
    expect(absorb.credited_kobo).toBe(100_000);
    expect(absorb.monnify_cost_kobo).toBe(500);
    const pass = quoteDeposit(100_000, {
      ...resolveFeeRule("deposit", DEFAULT_FEE_RULES),
      deposit_fee_mode: "passthrough",
    });
    expect(pass.credited_kobo).toBe(99_500);
  });

  it("computes admin net margin and liability invariant", () => {
    const summary = computeFinancialSummary({
      grossVolumeKobo: 100_000,
      feeRevenueKobo: 1_000,
      monnifyCostKobo: 200,
      providerCostKobo: 100,
      cashbackPaidKobo: 500,
      walletLiabilitiesKobo: 50_000,
      ledgerLiabilityKobo: 50_000,
    });
    expect(summary.netMarginKobo).toBe(200);
    expect(summary.liabilityInvariantHolds).toBe(true);
    expect(isAdminRole("SUPER_ADMIN")).toBe(true);
    expect(isAdminRole("VIEWER")).toBe(false);
  });
});

describe("rate limiting policy", () => {
  it("trips wallet spend after the configured max", () => {
    expect(isRateLimited(8, "wallet_spend")).toBe(false);
    expect(isRateLimited(9, "wallet_spend")).toBe(true);
  });
});
