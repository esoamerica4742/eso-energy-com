/**
 * Shared wallet-spend orchestration: quote, PIN, debit, provider call, state machine.
 */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { executeMonnifyBillPipelineForProvider } from "./monnifyBillPipeline.ts";
import type { UtilityProviderRow } from "./esopay.ts";
import {
  parseAmountKobo,
  requireIdempotencyKey,
  sanitizeAccountNumber,
} from "./esopayMoneyCore.ts";
import {
  consumeRateLimit,
  namespacedIdempotencyKey,
  postSuccessEconomics,
  quoteForCategory,
  refundWalletAtomic,
  verifyTransactionPin,
} from "./esopayRuntime.ts";
import { classifyProviderStatus, isTimeoutLikeError } from "./esopayWebhookCore.ts";
import { apiStatusFromState, type PaymentState } from "./esopayStateMachineCore.ts";
import type { PaymentQuote } from "./esopayFeeEngineCore.ts";
import {
  electricityRequiresToken,
  shouldHoldElectricitySuccessWithoutToken,
  TOKEN_CONFIRMING_CODE,
  TOKEN_CONFIRMING_USER_MESSAGE,
} from "./electricityTokenConfirmationCore.ts";
import { persistPurchaseProviderResponse } from "./utilityPurchaseProviderResponse.ts";
import {
  extractBillPaymentToken,
  hasUsableToken,
  normalizeMonnifyBillResult,
} from "./monnifyBillTokenCore.ts";
import { requeryBillPayment } from "./monnify.ts";

export type SpendResult = {
  payment_reference: string;
  transaction_reference: string;
  status: string;
  payment_state: PaymentState;
  wallet_transaction_id: string | null;
  token_or_receipt: string | null;
  quote: PaymentQuote;
  user_message?: string;
  code?: string;
};

export async function executeUtilitySpend(input: {
  supabase: SupabaseClient;
  userId: string;
  provider: UtilityProviderRow;
  accountNumber: unknown;
  amountKobo: unknown;
  idempotencyKey: unknown;
  transactionPin: unknown;
  narration?: string;
  skipPin?: boolean;
  billId?: string;
}): Promise<SpendResult> {
  const amountKobo = parseAmountKobo(input.amountKobo);
  const accountNumber = sanitizeAccountNumber(input.accountNumber);
  const rawKey = requireIdempotencyKey(input.idempotencyKey);
  const idempotencyKey = namespacedIdempotencyKey(input.userId, rawKey);

  await consumeRateLimit(input.supabase, input.userId, "wallet_spend");
  if (!input.skipPin) {
    await consumeRateLimit(input.supabase, input.userId, "pin_verify");
    await verifyTransactionPin(input.supabase, input.userId, input.transactionPin);
  }

  const { data: existing } = await input.supabase
    .from("utility_purchases")
    .select("*")
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();

  if (existing) {
    const state = (existing.payment_state ?? "INITIATED") as PaymentState;
    return {
      payment_reference: existing.monnify_payment_reference,
      transaction_reference:
        existing.monnify_transaction_reference ?? existing.monnify_payment_reference,
      status: existing.status,
      payment_state: state,
      wallet_transaction_id: existing.wallet_transaction_id,
      token_or_receipt: existing.token_or_receipt,
      quote: (existing.quote_snapshot ?? {}) as PaymentQuote,
      user_message:
        existing.status === "pending_fulfillment" || state === "PENDING"
          ? "Payment is pending provider confirmation."
          : undefined,
      code: state === "PENDING" ? "PAYMENT_PENDING" : undefined,
    };
  }

  const quote = await quoteForCategory(input.supabase, input.provider.category, amountKobo);
  const paymentReference = `eso-util-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;

  const { data: walletTx, error: debitError } = await input.supabase.rpc("esopay_debit_wallet", {
    p_company_id: input.userId,
    p_amount_kobo: quote.total_debit_kobo,
    p_type: "bill_payment",
    p_monnify_payment_ref: paymentReference,
    p_narration: input.narration ?? `${input.provider.name} — ${accountNumber}`,
    p_metadata: {
      provider_id: input.provider.id,
      account_number: accountNumber,
      principal_kobo: quote.principal_kobo,
      fee_kobo: quote.convenience_fee_kobo,
    },
    p_idempotency_key: idempotencyKey,
  });

  if (debitError) {
    const err = new Error(debitError.message) as Error & { status?: number; code?: string };
    const insufficient = debitError.message.toLowerCase().includes("insufficient");
    err.status = insufficient ? 402 : 500;
    err.code = insufficient ? "INSUFFICIENT_WALLET_BALANCE" : "WALLET_DEBIT_FAILED";
    throw err;
  }

  const { error: insertError } = await input.supabase.from("utility_purchases").insert({
    user_id: input.userId,
    utility_provider_id: input.provider.id,
    account_number: accountNumber,
    amount_kobo: amountKobo,
    status: "processing",
    payment_state: "INITIATED",
    monnify_payment_reference: paymentReference,
    wallet_transaction_id: walletTx?.id ?? null,
    idempotency_key: idempotencyKey,
    initiated_by: input.userId,
    fee_kobo: quote.convenience_fee_kobo,
    cashback_kobo: quote.cashback_kobo,
    total_debit_kobo: quote.total_debit_kobo,
    provider_cost_kobo: quote.provider_cost_kobo,
    monnify_cost_kobo: quote.monnify_cost_kobo,
    net_margin_kobo: quote.net_margin_kobo,
    quote_snapshot: quote,
  });

  if (insertError) {
    await refundWalletAtomic(
      input.supabase,
      input.userId,
      quote.total_debit_kobo,
      paymentReference,
      `Refund — purchase record failed`,
      { provider_id: input.provider.id },
    );
    throw new Error(insertError.message);
  }

  try {
    const pipeline = await executeMonnifyBillPipelineForProvider(input.provider, {
      customerId: accountNumber,
      amountKobo,
      paymentReference,
    });
    let payResult = pipeline.payResult;
    await persistPurchaseProviderResponse(
      input.supabase,
      paymentReference,
      payResult.raw ?? payResult,
    );

    let normalized = normalizeMonnifyBillResult(payResult.raw ?? payResult);
    let outcome = classifyProviderStatus(normalized.status ?? payResult.status);
    let txRef =
      normalized.transactionReference ?? payResult.transactionReference ?? paymentReference;
    let token =
      normalized.rechargeToken ??
      payResult.rechargeToken ??
      extractBillPaymentToken(payResult) ??
      null;

    if (
      shouldHoldElectricitySuccessWithoutToken({
        category: input.provider.category,
        outcome,
        token,
      })
    ) {
      try {
        const requery = await requeryBillPayment(paymentReference);
        await persistPurchaseProviderResponse(
          input.supabase,
          paymentReference,
          requery.raw ?? requery,
        );
        normalized = normalizeMonnifyBillResult(requery.raw ?? requery);
        outcome = classifyProviderStatus(normalized.status ?? requery.status ?? outcome);
        txRef = normalized.transactionReference ?? requery.transactionReference ?? txRef;
        token = normalized.rechargeToken ?? requery.rechargeToken ?? token;
        payResult = { ...payResult, ...requery };
      } catch (requeryErr) {
        console.warn(
          "[esopay-payments] immediate token requery failed",
          requeryErr instanceof Error ? requeryErr.message : requeryErr,
        );
      }
    }

    if (outcome === "SUCCESS") {
      const finalized = await finalizeSuccess(input.supabase, {
        userId: input.userId,
        paymentReference,
        txRef,
        token,
        quote,
        billId: input.billId,
        category: input.provider.category,
        providerResponse: payResult.raw ?? payResult,
      });
      if (!finalized.completed) {
        return {
          payment_reference: paymentReference,
          transaction_reference: txRef,
          status: apiStatusFromState("PENDING", {
            pendingFulfillment: input.provider.category === "electricity",
          }),
          payment_state: "PENDING",
          wallet_transaction_id: walletTx?.id ?? null,
          token_or_receipt: token,
          quote,
          user_message: TOKEN_CONFIRMING_USER_MESSAGE,
          code: TOKEN_CONFIRMING_CODE,
        };
      }
      return {
        payment_reference: paymentReference,
        transaction_reference: txRef,
        status: "success",
        payment_state: "SUCCESS",
        wallet_transaction_id: walletTx?.id ?? null,
        token_or_receipt: finalized.token,
        quote,
      };
    }

    if (outcome === "FAILED") {
      await failAndRefund(input.supabase, {
        userId: input.userId,
        paymentReference,
        amountKobo: quote.total_debit_kobo,
        message: "Provider returned FAILED",
        code: "PROVIDER_FAILED",
      });
      const err = new Error("Provider returned FAILED") as Error & {
        status?: number;
        code?: string;
      };
      err.status = 502;
      err.code = "MONNIFY_PAY_FAILED";
      throw err;
    }

    await markPending(input.supabase, paymentReference, "Provider returned a non-terminal status");
    return {
      payment_reference: paymentReference,
      transaction_reference: txRef,
      status: apiStatusFromState("PENDING", {
        pendingFulfillment: input.provider.category === "electricity",
      }),
      payment_state: "PENDING",
      wallet_transaction_id: walletTx?.id ?? null,
      token_or_receipt: token,
      quote,
      user_message: "Payment is pending provider confirmation.",
      code: "PAYMENT_PENDING",
    };
  } catch (payErr) {
    if ((payErr as { code?: string }).code === "MONNIFY_PAY_FAILED") throw payErr;

    if (isTimeoutLikeError(payErr)) {
      await markPending(
        input.supabase,
        paymentReference,
        payErr instanceof Error ? payErr.message : "Provider timeout",
      );
      return {
        payment_reference: paymentReference,
        transaction_reference: paymentReference,
        status: apiStatusFromState("PENDING", {
          pendingFulfillment: input.provider.category === "electricity",
        }),
        payment_state: "PENDING",
        wallet_transaction_id: walletTx?.id ?? null,
        token_or_receipt: null,
        quote,
        user_message: "Payment is pending provider confirmation. We will requery before any retry.",
        code: "PAYMENT_PENDING",
      };
    }

    const message = payErr instanceof Error ? payErr.message : "Payment failed";
    await failAndRefund(input.supabase, {
      userId: input.userId,
      paymentReference,
      amountKobo: quote.total_debit_kobo,
      message,
      code: "MONNIFY_PAY_FAILED",
    });
    const err = new Error(message) as Error & { status?: number; code?: string };
    err.status = 502;
    err.code = "MONNIFY_PAY_FAILED";
    throw err;
  }
}

export async function finalizeSuccess(
  supabase: SupabaseClient,
  input: {
    userId: string;
    paymentReference: string;
    txRef: string;
    token: string | null;
    quote: PaymentQuote;
    billId?: string;
    category?: string | null;
    providerResponse?: unknown;
  },
): Promise<{ completed: boolean; token: string | null }> {
  if (input.providerResponse !== undefined) {
    await persistPurchaseProviderResponse(supabase, input.paymentReference, input.providerResponse);
  }

  const token = hasUsableToken(input.token) ? input.token : null;
  const { data: existing } = await supabase
    .from("utility_purchases")
    .select("payment_state, status, token_or_receipt, utility_provider_id")
    .eq("monnify_payment_reference", input.paymentReference)
    .maybeSingle();

  let category = input.category ?? null;
  if (!category && existing?.utility_provider_id) {
    const { data: provider } = await supabase
      .from("utility_providers")
      .select("category")
      .eq("id", existing.utility_provider_id)
      .maybeSingle();
    category = provider?.category ?? null;
  }
  if (
    shouldHoldElectricitySuccessWithoutToken({
      category,
      outcome: "SUCCESS",
      token,
    })
  ) {
    if (existing?.payment_state === "SUCCESS") {
      return { completed: false, token: existing.token_or_receipt ?? null };
    }
    await markPending(
      supabase,
      input.paymentReference,
      "Provider SUCCESS without electricity token",
      { txRef: input.txRef },
    );
    return { completed: false, token: null };
  }

  if (existing?.payment_state === "SUCCESS") {
    if (token && !hasUsableToken(existing.token_or_receipt)) {
      await supabase
        .from("utility_purchases")
        .update({
          token_or_receipt: token,
          monnify_transaction_reference: input.txRef,
          failure_code: null,
          failure_message: null,
        })
        .eq("monnify_payment_reference", input.paymentReference)
        .or("token_or_receipt.is.null,token_or_receipt.eq.");
    }
    return { completed: true, token: token ?? existing.token_or_receipt ?? null };
  }

  await supabase
    .from("utility_purchases")
    .update({
      status: "success",
      payment_state: "SUCCESS",
      monnify_transaction_reference: input.txRef,
      token_or_receipt: token,
      completed_at: new Date().toISOString(),
      failure_code: null,
      failure_message: null,
    })
    .eq("monnify_payment_reference", input.paymentReference)
    .neq("payment_state", "SUCCESS");

  await postSuccessEconomics(supabase, input.userId, input.paymentReference, input.quote);

  if (input.billId) {
    await supabase.from("bills").update({ status: "paid" }).eq("id", input.billId);
  }

  return { completed: true, token };
}

export async function failAndRefund(
  supabase: SupabaseClient,
  input: {
    userId: string;
    paymentReference: string;
    amountKobo: number;
    message: string;
    code: string;
  },
): Promise<void> {
  await refundWalletAtomic(
    supabase,
    input.userId,
    input.amountKobo,
    input.paymentReference,
    "Refund — payment failed",
    { failure_code: input.code },
  );

  await supabase
    .from("utility_purchases")
    .update({
      status: "refunded",
      payment_state: "REFUNDED",
      failure_code: input.code,
      failure_message: input.message,
      completed_at: new Date().toISOString(),
      cashback_kobo: 0,
    })
    .eq("monnify_payment_reference", input.paymentReference)
    .neq("payment_state", "REFUNDED");
}

export async function markPending(
  supabase: SupabaseClient,
  paymentReference: string,
  message: string,
  extras?: { txRef?: string },
): Promise<void> {
  const patch: Record<string, unknown> = {
    status: "pending_fulfillment",
    payment_state: "PENDING",
    failure_code: "PROVIDER_PENDING",
    failure_message: message,
    fulfillment_queued_at: new Date().toISOString(),
    fulfillment_next_attempt_at: new Date(Date.now() + 60_000).toISOString(),
  };
  if (extras?.txRef) patch.monnify_transaction_reference = extras.txRef;

  await supabase
    .from("utility_purchases")
    .update(patch)
    .eq("monnify_payment_reference", paymentReference)
    .in("payment_state", ["INITIATED", "PENDING"]);
}

export function purchaseNeedsElectricityToken(
  category: string | null | undefined,
  token: string | null | undefined,
): boolean {
  return electricityRequiresToken(category) && !hasUsableToken(token);
}
