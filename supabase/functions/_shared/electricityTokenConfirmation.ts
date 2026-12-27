/**
 * Runtime confirmation for utility purchases: requery Monnify, persist the
 * sanitized provider payload, and backfill electricity tokens without charging.
 */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { requeryBillPayment } from "./monnify.ts";
import { failAndRefund, finalizeSuccess, markPending } from "./esopayPayments.ts";
import { getUtilityProvider } from "./esopay.ts";
import type { PaymentQuote } from "./esopayFeeEngineCore.ts";
import { DEFAULT_FEE_RULES, quotePayment, resolveFeeRule } from "./esopayFeeEngineCore.ts";
import {
  clientStatusForPurchase,
  confirmPurchaseWithPorts,
  TOKEN_CONFIRMING_CODE,
  TOKEN_CONFIRMING_USER_MESSAGE,
  type PurchaseSnapshot,
} from "./electricityTokenConfirmationCore.ts";
import { hasUsableToken } from "./monnifyBillTokenCore.ts";
import { persistPurchaseProviderResponse } from "./utilityPurchaseProviderResponse.ts";
import { formatPrepaidTokenDisplay } from "./prepaidTokenDeliveryCore.ts";
import {
  deliverPrepaidTokenMultiChannel,
  resolveMeterDisplayName,
} from "./prepaidTokenDelivery.ts";

export {
  TOKEN_CONFIRMING_CODE,
  TOKEN_CONFIRMING_USER_MESSAGE,
} from "./electricityTokenConfirmationCore.ts";

type PurchaseRow = {
  id: string;
  user_id: string;
  status: string;
  payment_state: string | null;
  token_or_receipt: string | null;
  monnify_payment_reference: string;
  monnify_transaction_reference: string | null;
  failure_message: string | null;
  utility_provider_id: string | null;
  account_number: string | null;
  amount_kobo: number;
  total_debit_kobo: number | null;
  quote_snapshot: PaymentQuote | Record<string, unknown> | null;
};

export { persistPurchaseProviderResponse } from "./utilityPurchaseProviderResponse.ts";

export async function confirmUtilityPurchaseStatus(
  supabase: SupabaseClient,
  input: { userId: string; paymentReference: string; allowRefund?: boolean },
): Promise<Record<string, unknown>> {
  const purchase = await loadPurchaseRow(supabase, input.userId, input.paymentReference);
  if (!purchase) {
    const err = new Error("Purchase not found") as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  const category = await loadCategory(supabase, purchase.utility_provider_id);
  const hadToken = hasUsableToken(purchase.token_or_receipt);

  try {
    await confirmPurchaseWithPorts(
      {
        loadPurchase: async () => {
          const row = await loadPurchaseRow(supabase, input.userId, input.paymentReference);
          if (!row) return null;
          const nextCategory = await loadCategory(supabase, row.utility_provider_id);
          return toSnapshot(row, nextCategory);
        },
        persistProviderResponse: async (raw) => {
          await persistPurchaseProviderResponse(supabase, purchase.monnify_payment_reference, raw);
        },
        holdPending: async (reason, txRef) => {
          await markPending(supabase, purchase.monnify_payment_reference, reason, {
            txRef: txRef ?? undefined,
          });
        },
        finalizeSuccess: async ({ token, txRef }) => {
          await finalizeSuccess(supabase, {
            userId: purchase.user_id,
            paymentReference: purchase.monnify_payment_reference,
            txRef,
            token,
            quote: normalizeQuote(purchase, category),
            category,
          });
        },
        backfillToken: async ({ token, txRef }) => {
          await backfillPurchaseToken(supabase, {
            paymentReference: purchase.monnify_payment_reference,
            token,
            txRef,
          });
        },
        refund: async (reason) => {
          await failAndRefund(supabase, {
            userId: purchase.user_id,
            paymentReference: purchase.monnify_payment_reference,
            amountKobo: purchase.total_debit_kobo ?? purchase.amount_kobo,
            message: reason,
            code: "PROVIDER_FAILED",
          });
        },
        requery: async () => requeryBillPayment(purchase.monnify_payment_reference),
      },
      { allowRefund: input.allowRefund ?? true, requeryIfNeeded: true },
    );
  } catch (err) {
    console.warn(
      "[token-confirmation] requery failed; returning saved purchase",
      err instanceof Error ? err.message : err,
    );
  }

  const latest =
    (await loadPurchaseRow(supabase, input.userId, input.paymentReference)) ?? purchase;
  const latestCategory = await loadCategory(supabase, latest.utility_provider_id);

  if (
    !hadToken &&
    hasUsableToken(latest.token_or_receipt) &&
    latest.utility_provider_id &&
    latest.account_number
  ) {
    const meterName = await resolveMeterDisplayName(
      supabase,
      input.userId,
      latest.utility_provider_id,
      latest.account_number,
    );
    await deliverPrepaidTokenMultiChannel(supabase, input.userId, {
      meterName,
      token: latest.token_or_receipt as string,
      amountKobo: latest.amount_kobo,
      accountNumber: latest.account_number,
      paymentReference: latest.monnify_payment_reference,
    }).catch((err) =>
      console.warn(
        "[token-confirmation] token delivery failed",
        err instanceof Error ? err.message : err,
      ),
    );
  }

  return await purchaseStatusResponse(supabase, input.userId, latest, latestCategory);
}

export async function backfillPurchaseToken(
  supabase: SupabaseClient,
  input: { paymentReference: string; token: string; txRef: string },
): Promise<void> {
  if (!hasUsableToken(input.token)) return;

  await supabase
    .from("utility_purchases")
    .update({
      token_or_receipt: input.token,
      monnify_transaction_reference: input.txRef,
      failure_code: null,
      failure_message: null,
    })
    .eq("monnify_payment_reference", input.paymentReference)
    .or("token_or_receipt.is.null,token_or_receipt.eq.");
}

async function loadPurchaseRow(
  supabase: SupabaseClient,
  userId: string,
  paymentReference: string,
): Promise<PurchaseRow | null> {
  const { data, error } = await supabase
    .from("utility_purchases")
    .select(
      "id, user_id, status, payment_state, token_or_receipt, monnify_payment_reference, monnify_transaction_reference, failure_message, utility_provider_id, account_number, amount_kobo, total_debit_kobo, quote_snapshot",
    )
    .eq("user_id", userId)
    .eq("monnify_payment_reference", paymentReference)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as PurchaseRow | null) ?? null;
}

async function loadCategory(
  supabase: SupabaseClient,
  providerId: string | null,
): Promise<string | null> {
  if (!providerId) return null;
  const provider = await getUtilityProvider(supabase, providerId);
  return provider?.category ?? null;
}

function toSnapshot(row: PurchaseRow, category: string | null): PurchaseSnapshot {
  return {
    paymentReference: row.monnify_payment_reference,
    paymentState: row.payment_state ?? "INITIATED",
    status: row.status,
    token: row.token_or_receipt,
    category,
    transactionReference: row.monnify_transaction_reference,
    amountKobo: row.amount_kobo,
    totalDebitKobo: row.total_debit_kobo,
  };
}

function normalizeQuote(row: PurchaseRow, category: string | null): PaymentQuote {
  const snap = row.quote_snapshot as PaymentQuote | null;
  if (snap && typeof snap.total_debit_kobo === "number") return snap;
  return quotePayment(row.amount_kobo, resolveFeeRule(category ?? "other", DEFAULT_FEE_RULES));
}

async function purchaseStatusResponse(
  supabase: SupabaseClient,
  userId: string,
  purchase: PurchaseRow,
  category: string | null,
): Promise<Record<string, unknown>> {
  const snapshot = toSnapshot(purchase, category);
  const client = clientStatusForPurchase(snapshot);
  const rawToken = hasUsableToken(purchase.token_or_receipt) ? purchase.token_or_receipt : null;
  let meterName: string | null = null;
  if (rawToken && purchase.utility_provider_id && purchase.account_number) {
    meterName = await resolveMeterDisplayName(
      supabase,
      userId,
      purchase.utility_provider_id,
      purchase.account_number,
    );
  }

  return {
    payment_reference: purchase.monnify_payment_reference,
    transaction_reference:
      purchase.monnify_transaction_reference ?? purchase.monnify_payment_reference,
    status: client.status,
    payment_state: client.payment_state,
    token_or_receipt: rawToken,
    token_formatted: rawToken ? formatPrepaidTokenDisplay(rawToken) : null,
    meter_name: meterName,
    user_message: client.confirming ? TOKEN_CONFIRMING_USER_MESSAGE : undefined,
    code: client.confirming ? TOKEN_CONFIRMING_CODE : undefined,
  };
}
