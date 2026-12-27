/**
 * Requery stuck PENDING / INITIATED purchases and paid electricity rows that
 * are still missing a token. Never issues a second charge.
 */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { requeryBillPayment } from "./monnify.ts";
import { classifyProviderStatus, isTimeoutLikeError } from "./esopayWebhookCore.ts";
import { failAndRefund, finalizeSuccess } from "./esopayPayments.ts";
import type { PaymentQuote } from "./esopayFeeEngineCore.ts";
import { DEFAULT_FEE_RULES, quotePayment, resolveFeeRule } from "./esopayFeeEngineCore.ts";
import { persistPurchaseProviderResponse } from "./utilityPurchaseProviderResponse.ts";
import {
  electricityRequiresToken,
  shouldHoldElectricitySuccessWithoutToken,
} from "./electricityTokenConfirmationCore.ts";
import {
  extractBillPaymentToken,
  hasUsableToken,
  normalizeMonnifyBillResult,
} from "./monnifyBillTokenCore.ts";
import { getUtilityProvider } from "./esopay.ts";

type PendingRow = {
  id: string;
  user_id: string;
  amount_kobo: number;
  total_debit_kobo: number | null;
  monnify_payment_reference: string;
  quote_snapshot: PaymentQuote | Record<string, unknown> | null;
  payment_state: string;
  status: string | null;
  token_or_receipt: string | null;
  utility_provider_id: string | null;
  fulfillment_attempts: number | null;
};

const MAX_RECONCILE_ATTEMPTS = 48;
const RECONCILE_SELECT =
  "id, user_id, amount_kobo, total_debit_kobo, monnify_payment_reference, quote_snapshot, payment_state, status, token_or_receipt, utility_provider_id, fulfillment_attempts";

export async function reconcilePendingPayments(
  supabase: SupabaseClient,
  options?: { limit?: number; paymentReference?: string },
): Promise<{ scanned: number; succeeded: number; refunded: number; still_pending: number }> {
  const limit = options?.limit ?? 25;
  const rows = await loadReconcileRows(supabase, {
    limit,
    paymentReference: options?.paymentReference,
  });

  let succeeded = 0;
  let refunded = 0;
  let stillPending = 0;

  for (const row of rows) {
    const attempts = (row.fulfillment_attempts ?? 0) + 1;
    const refundAmount = row.total_debit_kobo ?? row.amount_kobo;
    const quote = normalizeQuote(row);
    const category = await loadCategory(supabase, row.utility_provider_id);
    const alreadySuccess = row.payment_state === "SUCCESS";
    const missingToken = !hasUsableToken(row.token_or_receipt);

    if (alreadySuccess && (!missingToken || !electricityRequiresToken(category))) {
      continue;
    }

    try {
      const result = await requeryBillPayment(row.monnify_payment_reference);
      await persistPurchaseProviderResponse(
        supabase,
        row.monnify_payment_reference,
        result.raw ?? result,
      );
      const normalized = normalizeMonnifyBillResult(result.raw ?? result);
      const outcome = classifyProviderStatus(normalized.status ?? result.status);
      const token =
        normalized.rechargeToken ?? result.rechargeToken ?? extractBillPaymentToken(result) ?? null;
      const txRef =
        normalized.transactionReference ??
        result.transactionReference ??
        row.monnify_payment_reference;

      if (outcome === "SUCCESS" || (alreadySuccess && hasUsableToken(token))) {
        if (
          shouldHoldElectricitySuccessWithoutToken({
            category,
            outcome: "SUCCESS",
            token,
          })
        ) {
          if (!alreadySuccess) {
            await finalizeSuccess(supabase, {
              userId: row.user_id,
              paymentReference: row.monnify_payment_reference,
              txRef,
              token,
              quote,
              category,
              providerResponse: result.raw ?? result,
            });
          }
          await bumpAttempt(
            supabase,
            row.id,
            attempts,
            "Provider SUCCESS without electricity token",
          );
          stillPending++;
          continue;
        }

        const finalized = await finalizeSuccess(supabase, {
          userId: row.user_id,
          paymentReference: row.monnify_payment_reference,
          txRef,
          token,
          quote,
          category,
          providerResponse: result.raw ?? result,
        });
        if (finalized.completed) succeeded++;
        else stillPending++;
        continue;
      }

      if (outcome === "FAILED") {
        if (alreadySuccess) {
          await bumpAttempt(
            supabase,
            row.id,
            attempts,
            "Provider FAILED after SUCCESS; token still missing",
          );
          stillPending++;
          continue;
        }
        await failAndRefund(supabase, {
          userId: row.user_id,
          paymentReference: row.monnify_payment_reference,
          amountKobo: refundAmount,
          message: "Provider requery returned FAILED",
          code: "RECONCILE_FAILED",
        });
        refunded++;
        continue;
      }

      if (!alreadySuccess && attempts >= MAX_RECONCILE_ATTEMPTS) {
        await failAndRefund(supabase, {
          userId: row.user_id,
          paymentReference: row.monnify_payment_reference,
          amountKobo: refundAmount,
          message: "Reconciliation attempts exhausted while still pending",
          code: "RECONCILE_EXHAUSTED",
        });
        refunded++;
        continue;
      }

      await bumpAttempt(supabase, row.id, attempts, alreadySuccess ? "Token still missing" : null);
      stillPending++;
    } catch (err) {
      if (alreadySuccess || isTimeoutLikeError(err) || attempts < MAX_RECONCILE_ATTEMPTS) {
        await bumpAttempt(
          supabase,
          row.id,
          attempts,
          err instanceof Error ? err.message : "requery failed",
        );
        stillPending++;
        continue;
      }

      await failAndRefund(supabase, {
        userId: row.user_id,
        paymentReference: row.monnify_payment_reference,
        amountKobo: refundAmount,
        message: err instanceof Error ? err.message : "requery exhausted",
        code: "RECONCILE_EXHAUSTED",
      });
      refunded++;
    }
  }

  return {
    scanned: rows.length,
    succeeded,
    refunded,
    still_pending: stillPending,
  };
}

async function loadReconcileRows(
  supabase: SupabaseClient,
  options: { limit: number; paymentReference?: string },
): Promise<PendingRow[]> {
  if (options.paymentReference) {
    const { data, error } = await supabase
      .from("utility_purchases")
      .select(RECONCILE_SELECT)
      .eq("monnify_payment_reference", options.paymentReference)
      .limit(1);
    if (error) throw new Error(error.message);
    return (data ?? []) as PendingRow[];
  }

  const pendingQuery = supabase
    .from("utility_purchases")
    .select(RECONCILE_SELECT)
    .in("payment_state", ["INITIATED", "PENDING"])
    .order("created_at", { ascending: true })
    .limit(options.limit);

  const missingTokenQuery = supabase
    .from("utility_purchases")
    .select(RECONCILE_SELECT)
    .eq("payment_state", "SUCCESS")
    .or("token_or_receipt.is.null,token_or_receipt.eq.")
    .order("created_at", { ascending: true })
    .limit(options.limit);

  const [{ data: pending, error: pendingError }, { data: missing, error: missingError }] =
    await Promise.all([pendingQuery, missingTokenQuery]);
  if (pendingError) throw new Error(pendingError.message);
  if (missingError) throw new Error(missingError.message);

  const merged = [...((pending ?? []) as PendingRow[]), ...((missing ?? []) as PendingRow[])];
  const seen = new Set<string>();
  const unique: PendingRow[] = [];
  for (const row of merged) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    unique.push(row);
    if (unique.length >= options.limit) break;
  }
  return unique;
}

async function bumpAttempt(
  supabase: SupabaseClient,
  id: string,
  attempts: number,
  failureMessage: string | null,
): Promise<void> {
  const patch: Record<string, unknown> = {
    fulfillment_attempts: attempts,
    fulfillment_next_attempt_at: new Date(
      Date.now() + Math.min(attempts * 60_000, 15 * 60_000),
    ).toISOString(),
  };
  if (failureMessage) patch.failure_message = failureMessage;

  await supabase.from("utility_purchases").update(patch).eq("id", id);
}

async function loadCategory(
  supabase: SupabaseClient,
  providerId: string | null,
): Promise<string | null> {
  if (!providerId) return null;
  const provider = await getUtilityProvider(supabase, providerId);
  return provider?.category ?? null;
}

function normalizeQuote(row: PendingRow): PaymentQuote {
  const snap = row.quote_snapshot as PaymentQuote | null;
  if (snap && typeof snap.total_debit_kobo === "number") return snap;
  return quotePayment(row.amount_kobo, resolveFeeRule("other", DEFAULT_FEE_RULES));
}
