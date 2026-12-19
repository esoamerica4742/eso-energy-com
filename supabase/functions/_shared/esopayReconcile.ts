/**
 * Requery stuck PENDING / INITIATED purchases and finalize SUCCESS or REFUNDED.
 * Never issues a second charge; status is confirmed with Monnify first.
 */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { requeryBillPayment } from "./monnify.ts";
import { classifyProviderStatus, isTimeoutLikeError } from "./esopayWebhookCore.ts";
import { failAndRefund, finalizeSuccess } from "./esopayPayments.ts";
import type { PaymentQuote } from "./esopayFeeEngineCore.ts";
import { DEFAULT_FEE_RULES, quotePayment, resolveFeeRule } from "./esopayFeeEngineCore.ts";

type PendingRow = {
  id: string;
  user_id: string;
  amount_kobo: number;
  total_debit_kobo: number | null;
  monnify_payment_reference: string;
  quote_snapshot: PaymentQuote | Record<string, unknown> | null;
  payment_state: string;
  fulfillment_attempts: number | null;
};

const MAX_RECONCILE_ATTEMPTS = 48;

export async function reconcilePendingPayments(
  supabase: SupabaseClient,
  options?: { limit?: number; paymentReference?: string },
): Promise<{ scanned: number; succeeded: number; refunded: number; still_pending: number }> {
  const limit = options?.limit ?? 25;
  let query = supabase
    .from("utility_purchases")
    .select(
      "id, user_id, amount_kobo, total_debit_kobo, monnify_payment_reference, quote_snapshot, payment_state, fulfillment_attempts",
    )
    .in("payment_state", ["INITIATED", "PENDING"])
    .order("created_at", { ascending: true })
    .limit(limit);

  if (options?.paymentReference) {
    query = supabase
      .from("utility_purchases")
      .select(
        "id, user_id, amount_kobo, total_debit_kobo, monnify_payment_reference, quote_snapshot, payment_state, fulfillment_attempts",
      )
      .eq("monnify_payment_reference", options.paymentReference)
      .limit(1);
  }

  const { data: rows, error } = await query;
  if (error) throw new Error(error.message);

  let succeeded = 0;
  let refunded = 0;
  let stillPending = 0;

  for (const row of (rows ?? []) as PendingRow[]) {
    const attempts = (row.fulfillment_attempts ?? 0) + 1;
    const refundAmount = row.total_debit_kobo ?? row.amount_kobo;
    const quote = normalizeQuote(row);

    try {
      const result = await requeryBillPayment(row.monnify_payment_reference);
      const outcome = classifyProviderStatus(result.status);

      if (outcome === "SUCCESS") {
        await finalizeSuccess(supabase, {
          userId: row.user_id,
          paymentReference: row.monnify_payment_reference,
          txRef: result.transactionReference ?? row.monnify_payment_reference,
          token: result.rechargeToken ?? null,
          quote,
        });
        succeeded++;
        continue;
      }

      if (outcome === "FAILED") {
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

      if (attempts >= MAX_RECONCILE_ATTEMPTS) {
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

      await supabase
        .from("utility_purchases")
        .update({
          payment_state: "PENDING",
          status: "pending",
          fulfillment_attempts: attempts,
          fulfillment_next_attempt_at: new Date(
            Date.now() + Math.min(attempts * 60_000, 15 * 60_000),
          ).toISOString(),
        })
        .eq("id", row.id);
      stillPending++;
    } catch (err) {
      if (isTimeoutLikeError(err) || attempts < MAX_RECONCILE_ATTEMPTS) {
        await supabase
          .from("utility_purchases")
          .update({
            payment_state: "PENDING",
            status: "pending",
            fulfillment_attempts: attempts,
            failure_message: err instanceof Error ? err.message : "requery failed",
            fulfillment_next_attempt_at: new Date(Date.now() + 60_000).toISOString(),
          })
          .eq("id", row.id);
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
    scanned: (rows ?? []).length,
    succeeded,
    refunded,
    still_pending: stillPending,
  };
}

function normalizeQuote(row: PendingRow): PaymentQuote {
  const snap = row.quote_snapshot as PaymentQuote | null;
  if (snap && typeof snap.total_debit_kobo === "number") return snap;
  return quotePayment(row.amount_kobo, resolveFeeRule("other", DEFAULT_FEE_RULES));
}
