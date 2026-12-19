/**
 * Monnify webhook — credits individual Eso Pay wallets on reserved-account deposits.
 * HMAC-SHA512 + constant-time compare, replay protection, persisted event log.
 */
import { jsonResponse, optionsResponse } from "../_shared/cors.ts";
import { createServiceClient } from "../_shared/esopay.ts";
import { isValidMonnifyWebhook } from "../_shared/monnify.ts";
import { nairaToKoboExact } from "../_shared/esopayMoneyCore.ts";
import { quoteWalletDeposit } from "../_shared/esopayRuntime.ts";
import { classifyProviderStatus, webhookEventFingerprint } from "../_shared/esopayWebhookCore.ts";

type MonnifyWebhookPayload = {
  eventType?: string;
  eventData?: {
    product?: { type?: string; reference?: string };
    transactionReference?: string;
    paymentReference?: string;
    amountPaid?: number;
    paidOn?: string;
    paymentStatus?: string;
    destinationAccountInformation?: {
      accountNumber?: string;
      bankCode?: string;
      bankName?: string;
    };
    customer?: { email?: string; name?: string };
  };
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return optionsResponse();

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const rawBody = await req.text();
  const signature = req.headers.get("monnify-signature") ?? req.headers.get("MNFY-SIGNATURE");

  const valid = await isValidMonnifyWebhook(rawBody, signature);
  const supabase = createServiceClient();

  if (!valid) {
    console.warn("[monnify-webhook] invalid signature");
    await supabase.from("eso_pay_webhook_events").insert({
      fingerprint: `invalid:${crypto.randomUUID()}`,
      signature_valid: false,
      processing_status: "failed",
      payload: { raw_length: rawBody.length },
      error_message: "Invalid signature",
    });
    return jsonResponse({ error: "Invalid signature" }, 401);
  }

  let payload: MonnifyWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as MonnifyWebhookPayload;
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }

  const eventType = (payload.eventType ?? "").toUpperCase();
  const data = payload.eventData;
  const fingerprint = webhookEventFingerprint({
    eventType,
    transactionReference: data?.transactionReference,
    paymentReference: data?.paymentReference,
    amountPaid: data?.amountPaid ?? null,
  });

  const { data: existingEvent } = await supabase
    .from("eso_pay_webhook_events")
    .select("id, processing_status")
    .eq("fingerprint", fingerprint)
    .maybeSingle();

  if (existingEvent?.processing_status === "processed") {
    return jsonResponse({ ok: true, duplicate: true });
  }

  await supabase.from("eso_pay_webhook_events").upsert(
    {
      fingerprint,
      event_type: eventType,
      transaction_reference: data?.transactionReference ?? null,
      payment_reference: data?.paymentReference ?? null,
      signature_valid: true,
      processing_status: "received",
      payload,
    },
    { onConflict: "fingerprint" },
  );

  const statusOutcome = classifyProviderStatus(data?.paymentStatus);
  const eventLooksPaid = eventType.includes("SUCCESS") || data?.paymentStatus === "PAID";
  const paid = statusOutcome === "SUCCESS" || (!data?.paymentStatus && eventLooksPaid);
  if (!data || !paid) {
    await markEvent(supabase, fingerprint, "ignored");
    return jsonResponse({ ok: true, ignored: true });
  }

  const accountReference = data.product?.reference ?? data.paymentReference;
  const txRef = data.transactionReference;

  let amountKobo: number;
  try {
    amountKobo = nairaToKoboExact(data.amountPaid ?? 0);
  } catch {
    await markEvent(supabase, fingerprint, "failed", "invalid amount");
    return jsonResponse({ ok: true, skipped: "invalid amount" });
  }

  if (!accountReference || !txRef || amountKobo <= 0) {
    await markEvent(supabase, fingerprint, "ignored", "missing fields");
    return jsonResponse({ ok: true, skipped: "missing fields" });
  }

  const { data: wallet, error: walletError } = await supabase
    .from("company_wallets")
    .select("user_id, company_id")
    .eq("monnify_account_reference", accountReference)
    .maybeSingle();

  const walletRow =
    wallet ??
    (
      await supabase
        .from("company_wallets")
        .select("user_id, company_id")
        .eq("monnify_wallet_reference", accountReference)
        .maybeSingle()
    ).data;

  if (walletError || !walletRow) {
    console.warn("[monnify-webhook] wallet not found for", accountReference);
    await markEvent(supabase, fingerprint, "ignored", "unknown account");
    return jsonResponse({ ok: true, skipped: "unknown account" });
  }

  const walletScopeId = walletRow.user_id ?? walletRow.company_id;
  if (!walletScopeId) {
    await markEvent(supabase, fingerprint, "ignored", "wallet has no owner");
    return jsonResponse({ ok: true, skipped: "wallet has no owner" });
  }

  const depositQuote = await quoteWalletDeposit(supabase, amountKobo);
  if (depositQuote.credited_kobo <= 0) {
    await markEvent(supabase, fingerprint, "failed", "credited amount is zero");
    return jsonResponse({ error: "credited amount is zero" }, 422);
  }

  const { error: creditError } = await supabase.rpc("esopay_credit_wallet", {
    p_company_id: walletScopeId,
    p_amount_kobo: depositQuote.credited_kobo,
    p_monnify_tx_ref: txRef,
    p_monnify_payment_ref: data.paymentReference ?? null,
    p_narration: "Wallet funding via bank transfer",
    p_metadata: {
      event_type: eventType,
      paid_on: data.paidOn,
      gross_kobo: depositQuote.gross_kobo,
      monnify_cost_kobo: depositQuote.monnify_cost_kobo,
      deposit_fee_mode: depositQuote.deposit_fee_mode,
    },
  });

  if (creditError) {
    console.error("[monnify-webhook] credit failed", creditError);
    await markEvent(supabase, fingerprint, "failed", creditError.message);
    return jsonResponse({ error: creditError.message }, 500);
  }

  const intentFilter = walletRow.user_id
    ? { column: "user_id", value: walletRow.user_id }
    : { column: "company_id", value: walletRow.company_id };

  await supabase
    .from("eso_pay_funding_intents")
    .update({ status: "fulfilled", fulfilled_at: new Date().toISOString() })
    .eq(intentFilter.column, intentFilter.value)
    .eq("status", "pending")
    .lte("amount_kobo", amountKobo);

  await supabase
    .from("eso_pay_webhook_events")
    .update({
      processing_status: "processed",
      amount_kobo: amountKobo,
      processed_at: new Date().toISOString(),
    })
    .eq("fingerprint", fingerprint);

  return jsonResponse({ ok: true });
});

async function markEvent(
  supabase: ReturnType<typeof createServiceClient>,
  fingerprint: string,
  status: "ignored" | "failed" | "duplicate",
  errorMessage?: string,
) {
  await supabase
    .from("eso_pay_webhook_events")
    .update({
      processing_status: status,
      error_message: errorMessage ?? null,
      processed_at: new Date().toISOString(),
    })
    .eq("fingerprint", fingerprint);
}
