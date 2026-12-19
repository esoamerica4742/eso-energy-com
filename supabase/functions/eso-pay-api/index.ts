/**
 * Eso Pay BFF — Monnify wallet, funding, bills, utility payments.
 * Mobile never calls Monnify directly.
 */
import { jsonResponse, optionsResponse } from "../_shared/cors.ts";
import {
  assertCanPay,
  billPaymentToApi,
  billRowToApi,
  createServiceClient,
  ensureReservedAccountOnWallet,
  ensureUserWallet,
  getUtilityProvider,
  providersToApi,
  reservedAccountToApi,
  resolveEsoPayAuth,
  resolveWalletUserId,
  syncUtilityProviders,
  ensureUtilityProvidersCatalog,
  walletToApi,
  walletTransactionToApi,
} from "../_shared/esopay.ts";
import {
  getMonnifyAccessToken,
  isMonnifyConfigured,
  validateBillCustomer,
} from "../_shared/monnify.ts";
import { executeMonnifyBillPipelineForProvider } from "../_shared/monnifyBillPipeline.ts";
import {
  deliverPrepaidTokenMultiChannel,
  formatPrepaidTokenDisplay,
  resolveMeterDisplayName,
} from "../_shared/prepaidTokenDelivery.ts";
import {
  isDiscoDowntimeError,
  PENDING_FULFILLMENT_STATUS,
  PENDING_FULFILLMENT_USER_MESSAGE,
  processPendingUtilityFulfillment,
} from "../_shared/utilityBillFulfillment.ts";
import {
  evaluatePowerShieldAlerts,
  listPowerShieldMeters,
  refreshMeterAfterPurchase,
  registerEsoPayPushToken,
  syncPowerShieldMeters,
  submitPowerShieldFeedback,
  updatePowerShieldMeter,
} from "../_shared/powerShield.ts";
import { evaluateEsoPayWalletThresholdMonitor } from "../_shared/walletThresholdMonitor.ts";
import {
  AmountValidationError,
  parseAmountKobo,
  requireIdempotencyKey,
} from "../_shared/esopayMoneyCore.ts";
import { executeUtilitySpend } from "../_shared/esopayPayments.ts";
import { reconcilePendingPayments } from "../_shared/esopayReconcile.ts";
import {
  consumeRateLimit,
  getPinStatus,
  loadFeeRules,
  quoteForCategory,
  requireAdmin,
  setTransactionPin,
  timingSafeEqualString,
  writeAdminAudit,
} from "../_shared/esopayRuntime.ts";
import {
  computeFinancialSummary,
  isPaymentState,
  isUuid,
  sanitizeAuditNote,
  sanitizeFeeRulePatch,
  sanitizeSearchTerm,
} from "../_shared/esopayAdminCore.ts";
import { PinError } from "../_shared/esopayPinCore.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return optionsResponse();

  const url = new URL(req.url);
  const path = normalizePath(url.pathname);

  if (req.method === "POST" && path === "/power-shield/cron") {
    const secret = req.headers.get("X-Cron-Secret") ?? "";
    const expected = Deno.env.get("ESO_PAY_CRON_SECRET") ?? "";
    if (!expected || !timingSafeEqualString(secret, expected)) {
      return jsonResponse({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    }
    const supabase = createServiceClient();
    const result = await evaluateEsoPayWalletThresholdMonitor(supabase, {
      sendPush: true,
    });
    return jsonResponse({ ok: true, ...result });
  }

  if (req.method === "POST" && path === "/utilities/fulfillment/cron") {
    const secret = req.headers.get("X-Cron-Secret") ?? "";
    const expected = Deno.env.get("ESO_PAY_CRON_SECRET") ?? "";
    if (!expected || !timingSafeEqualString(secret, expected)) {
      return jsonResponse({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    }
    const supabase = createServiceClient();
    const result = await processPendingUtilityFulfillment(supabase);
    return jsonResponse({ ok: true, ...result });
  }

  if (req.method === "POST" && path === "/reconciliation/cron") {
    const secret = req.headers.get("X-Cron-Secret") ?? "";
    const expected = Deno.env.get("ESO_PAY_CRON_SECRET") ?? "";
    if (!expected || !timingSafeEqualString(secret, expected)) {
      return jsonResponse({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);
    }
    const supabase = createServiceClient();
    const result = await reconcilePendingPayments(supabase);
    return jsonResponse({ ok: true, ...result });
  }

  const auth = await resolveEsoPayAuth(req);
  if (!auth) return jsonResponse({ error: "Unauthorized", code: "UNAUTHORIZED" }, 401);

  const supabase = createServiceClient();

  try {
    const walletUserId = await resolveWalletUserId(req, auth);

    if (req.method === "GET" && path === "/health/monnify") {
      if (!isMonnifyConfigured()) {
        return jsonResponse(
          {
            ok: false,
            code: "MONNIFY_NOT_CONFIGURED",
            message:
              "Set MONNIFY_API_KEY, MONNIFY_SECRET_KEY, MONNIFY_CONTRACT_CODE, and MONNIFY_ENV on Supabase edge secrets.",
          },
          503,
        );
      }
      try {
        await getMonnifyAccessToken();
        return jsonResponse({
          ok: true,
          code: "MONNIFY_OK",
          env: Deno.env.get("MONNIFY_ENV") ?? "sandbox",
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Monnify auth failed";
        return jsonResponse({ ok: false, code: "MONNIFY_AUTH_FAILED", message }, 503);
      }
    }

    if (req.method === "GET" && path === "/wallet") {
      const wallet = await ensureUserWallet(supabase, walletUserId);
      return jsonResponse(walletToApi(wallet));
    }

    if (req.method === "GET" && path === "/wallet/pin") {
      return jsonResponse(await getPinStatus(supabase, walletUserId));
    }

    if (req.method === "POST" && path === "/wallet/pin") {
      await consumeRateLimit(supabase, walletUserId, "pin_set");
      const body = (await req.json()) as { pin?: string; current_pin?: string };
      await setTransactionPin(supabase, walletUserId, body.pin, body.current_pin);
      return jsonResponse({ ok: true, pin_set: true });
    }

    if (req.method === "GET" && path === "/fees/rules") {
      const rules = await loadFeeRules(supabase);
      return jsonResponse({ rules });
    }

    if (req.method === "GET" && path === "/wallet/transactions") {
      const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
      const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") ?? "20")));
      const category = (url.searchParams.get("category") ?? "all").toLowerCase();
      const from = (page - 1) * limit;

      let query = supabase
        .from("wallet_transactions")
        .select("*", { count: "exact" })
        .eq("user_id", walletUserId);

      if (category === "wallet") {
        query = query.in("type", ["credit", "refund", "reversal"]);
      } else if (category === "bills") {
        query = query.in("type", ["bill_payment", "debit"]);
      } else if (category === "airtime") {
        query = query.or(
          "narration.ilike.%MTN%,narration.ilike.%Airtel%,narration.ilike.%Glo%,narration.ilike.%9mobile%,narration.ilike.%airtime%,narration.ilike.%data%",
        );
      }

      const { data, error, count } = await query
        .order("created_at", { ascending: false })
        .range(from, from + limit - 1);

      if (error) return jsonResponse({ error: error.message }, 500);
      return jsonResponse({
        data: (data ?? []).map((row) => walletTransactionToApi(row)),
        page,
        limit,
        total: count ?? 0,
      });
    }

    if (path === "/wallet/reserved-account") {
      let wallet = await ensureUserWallet(supabase, walletUserId);
      const shouldProvision = req.method === "POST" || !wallet.reserved_account_number;
      if (shouldProvision) {
        try {
          wallet = await ensureReservedAccountOnWallet(supabase, wallet, walletUserId);
        } catch (provisionErr) {
          if (req.method === "GET") {
            const message =
              provisionErr instanceof Error
                ? provisionErr.message
                : "Reserved account not provisioned";
            const code =
              (provisionErr as { code?: string }).code ??
              (message.includes("Monnify is not configured")
                ? "MONNIFY_NOT_CONFIGURED"
                : "RESERVED_ACCOUNT_UNAVAILABLE");
            return jsonResponse({ error: message, code }, 503);
          }
          throw provisionErr;
        }
      }
      if (!wallet.reserved_account_number) {
        return jsonResponse(
          {
            error: "Reserved account not provisioned",
            code: "NOT_FOUND",
          },
          404,
        );
      }
      if (req.method === "GET" || req.method === "POST") {
        return jsonResponse(reservedAccountToApi(wallet));
      }
    }

    if (req.method === "POST" && path === "/wallet/funding-intents") {
      const body = (await req.json()) as {
        amount_kobo?: number;
        idempotency_key?: string;
      };
      await consumeRateLimit(supabase, walletUserId, "funding_intent");
      const amountKobo = parseAmountKobo(body.amount_kobo);
      const idempotencyKey = requireIdempotencyKey(
        body.idempotency_key ?? req.headers.get("Idempotency-Key"),
      );

      let wallet = await ensureUserWallet(supabase, walletUserId);
      wallet = await ensureReservedAccountOnWallet(supabase, wallet, walletUserId);

      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

      const { data: intent, error } = await supabase
        .from("eso_pay_funding_intents")
        .upsert(
          {
            user_id: walletUserId,
            amount_kobo: amountKobo,
            reserved_account_reference: wallet.monnify_account_reference,
            idempotency_key: idempotencyKey,
            status: "pending",
            expires_at: expiresAt,
          },
          { onConflict: "idempotency_key" },
        )
        .select("id")
        .single();

      if (error) return jsonResponse({ error: error.message }, 500);

      return jsonResponse({
        funding_intent_id: intent.id,
        reserved_account: reservedAccountToApi(wallet),
        amount_kobo: amountKobo,
        expires_at: expiresAt,
      });
    }

    if (req.method === "GET" && path === "/bills") {
      const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
      const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") ?? "20")));

      return jsonResponse({
        data: [],
        page,
        limit,
        total: 0,
      });
    }

    if (req.method === "GET" && path === "/bills/summary") {
      const wallet = await ensureUserWallet(supabase, walletUserId);
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

      const { data: purchases, error } = await supabase
        .from("utility_purchases")
        .select("amount_kobo, status, created_at")
        .eq("user_id", walletUserId)
        .gte("created_at", monthStart);

      if (error) return jsonResponse({ error: error.message }, 500);

      let currentMonthBillCount = 0;
      for (const purchase of purchases ?? []) {
        if (purchase.status === "success") currentMonthBillCount += 1;
      }

      return jsonResponse({
        totalOutstandingKobo: 0,
        totalOffsetKobo: 0,
        overdueCount: 0,
        currentMonthBillCount,
        walletBalanceKobo: wallet.balance_kobo,
      });
    }

    const billDetailMatch = path.match(/^\/bills\/([^/]+)$/);
    if (req.method === "GET" && billDetailMatch) {
      const billId = billDetailMatch[1];
      const { data, error } = await supabase
        .from("bills")
        .select("*")
        .eq("id", billId)
        .eq("user_id", walletUserId)
        .maybeSingle();
      if (error) return jsonResponse({ error: error.message }, 500);
      if (!data) return jsonResponse({ error: "Bill not found" }, 404);
      return jsonResponse(billRowToApi(data));
    }

    const offsetsMatch = path.match(/^\/bills\/([^/]+)\/offsets$/);
    if (req.method === "GET" && offsetsMatch) {
      const billId = offsetsMatch[1];
      const { data, error } = await supabase
        .from("inverter_offsets")
        .select("*")
        .eq("bill_id", billId)
        .eq("user_id", walletUserId);
      if (error) return jsonResponse({ error: error.message }, 500);
      return jsonResponse({
        offsets: (data ?? []).map((row) => ({
          id: row.id,
          bill_id: row.bill_id,
          company_id: row.company_id,
          inverter_id: row.inverter_id,
          inverter_serial: row.inverter_serial,
          generation_kwh: Number(row.generation_kwh),
          offset_kwh: Number(row.offset_kwh),
          tariff_rate_per_kwh: Number(row.tariff_rate_per_kwh),
          offset_value_kobo: row.offset_value_kobo,
          offset_percentage: Number(row.offset_percentage),
          calculation_method: row.calculation_method,
          data_source: row.data_source,
        })),
      });
    }

    const paymentsMatch = path.match(/^\/bills\/([^/]+)\/payments$/);
    if (req.method === "GET" && paymentsMatch) {
      const billId = paymentsMatch[1];
      const { data, error } = await supabase
        .from("monnify_bill_payments")
        .select("*")
        .eq("bill_id", billId)
        .eq("user_id", walletUserId)
        .order("created_at", { ascending: false });
      if (error) return jsonResponse({ error: error.message }, 500);
      return jsonResponse((data ?? []).map((row) => billPaymentToApi(row)));
    }

    const payMatch = path.match(/^\/bills\/([^/]+)\/pay$/);
    if (req.method === "POST" && payMatch) {
      await assertCanPay(supabase, auth.userId);
      const billId = payMatch[1];
      const body = (await req.json().catch(() => ({}))) as {
        idempotency_key?: string;
        transaction_pin?: string;
      };

      const { data: bill, error: billError } = await supabase
        .from("bills")
        .select("*")
        .eq("id", billId)
        .maybeSingle();

      if (billError) return jsonResponse({ error: billError.message }, 500);
      if (!bill) return jsonResponse({ error: "Bill not found" }, 404);
      if (bill.status === "paid") {
        return jsonResponse({ error: "Bill already paid", code: "BILL_ALREADY_PAID" }, 409);
      }

      const { data: provider } = await supabase
        .from("utility_providers")
        .select("*")
        .ilike("name", `%${bill.utility_provider}%`)
        .limit(1)
        .maybeSingle();

      if (!provider) {
        return jsonResponse(
          { error: "No Monnify biller mapped for this utility. Sync providers first." },
          422,
        );
      }

      const result = await executeUtilitySpend({
        supabase,
        userId: walletUserId,
        provider,
        accountNumber: bill.account_number,
        amountKobo: bill.net_amount_kobo,
        idempotencyKey: body.idempotency_key ?? req.headers.get("Idempotency-Key"),
        transactionPin: body.transaction_pin,
        narration: `Bill payment ${bill.utility_provider}`,
        billId,
      });

      const wallet = await ensureUserWallet(supabase, walletUserId);
      return jsonResponse({
        bill_payment: {
          bill_id: billId,
          amount_kobo: result.quote.principal_kobo,
          status: result.status,
          payment_state: result.payment_state,
          monnify_payment_reference: result.payment_reference,
          monnify_transaction_reference: result.transaction_reference,
          wallet_transaction_id: result.wallet_transaction_id,
        },
        quote: result.quote,
        wallet: walletToApi(wallet),
      });
    }

    if (req.method === "GET" && path === "/utilities/providers") {
      try {
        const rows = await ensureUtilityProvidersCatalog(supabase);
        return jsonResponse(providersToApi(rows));
      } catch (err) {
        console.error("[eso-pay-api] utilities/providers", err);
        const message = err instanceof Error ? err.message : "Could not load billers";
        return jsonResponse({ error: message, code: "BILLERS_UNAVAILABLE" }, 503);
      }
    }

    if (req.method === "GET" && path === "/utilities/recent") {
      const limit = Math.min(12, Math.max(1, Number(url.searchParams.get("limit") ?? "8")));
      const { data: purchases, error: purchaseError } = await supabase
        .from("utility_purchases")
        .select(
          "id, utility_provider_id, account_number, amount_kobo, status, completed_at, created_at",
        )
        .eq("user_id", walletUserId)
        .eq("status", "success")
        .order("completed_at", { ascending: false, nullsFirst: false })
        .limit(limit);

      if (purchaseError) {
        return jsonResponse({ error: purchaseError.message }, 500);
      }

      const rows = purchases ?? [];
      const providerIds = [...new Set(rows.map((row) => row.utility_provider_id).filter(Boolean))];
      let providerRows: Awaited<ReturnType<typeof getUtilityProvider>>[] = [];

      if (providerIds.length > 0) {
        const { data: providers, error: providerError } = await supabase
          .from("utility_providers")
          .select("*")
          .in("id", providerIds);
        if (providerError) {
          return jsonResponse({ error: providerError.message }, 500);
        }
        providerRows = providers ?? [];
      }

      const providerById = new Map(providerRows.map((row) => [row.id, row]));

      return jsonResponse({
        data: rows
          .map((row) => {
            const provider = providerById.get(row.utility_provider_id);
            if (!provider) return null;
            const apiProviders = providersToApi([provider]);
            return {
              id: row.id,
              provider: apiProviders[0],
              account_number: row.account_number,
              amount_kobo: row.amount_kobo,
              paid_at: row.completed_at ?? row.created_at,
            };
          })
          .filter(Boolean),
      });
    }

    if (req.method === "GET" && path === "/power-shield") {
      const dashboard = await listPowerShieldMeters(supabase, walletUserId);
      await evaluatePowerShieldAlerts(supabase, { userId: walletUserId, sendPush: true });
      return jsonResponse(dashboard);
    }

    if (req.method === "POST" && path === "/power-shield/sync") {
      await syncPowerShieldMeters(supabase, walletUserId);
      await evaluatePowerShieldAlerts(supabase, { userId: walletUserId, sendPush: true });
      const dashboard = await listPowerShieldMeters(supabase, walletUserId);
      return jsonResponse({ synced: dashboard.meters.length, ...dashboard });
    }

    const powerShieldMeterMatch = path.match(/^\/power-shield\/meters\/([^/]+)$/);
    if (req.method === "PATCH" && powerShieldMeterMatch) {
      const body = (await req.json()) as {
        label?: string;
        daily_spend_kobo?: number | null;
        auto_top_up_enabled?: boolean;
        notify_warn_10?: boolean;
        notify_critical_5?: boolean;
      };
      const meter = await updatePowerShieldMeter(
        supabase,
        walletUserId,
        powerShieldMeterMatch[1],
        body,
      );
      return jsonResponse(meter);
    }

    if (req.method === "POST" && path === "/power-shield/push-token") {
      const body = (await req.json()) as {
        expo_push_token?: string;
        platform?: string;
        app_version?: string;
        power_shield_enabled?: boolean;
      };
      if (!body.expo_push_token?.trim()) {
        return jsonResponse({ error: "expo_push_token required" }, 400);
      }
      const row = await registerEsoPayPushToken(supabase, walletUserId, {
        expo_push_token: body.expo_push_token.trim(),
        platform: body.platform ?? "android",
        app_version: body.app_version,
        power_shield_enabled: body.power_shield_enabled,
      });
      if (body.power_shield_enabled !== false) {
        await evaluatePowerShieldAlerts(supabase, { userId: walletUserId, sendPush: true });
      }
      return jsonResponse({ ok: true, id: row.id });
    }

    if (req.method === "POST" && path === "/power-shield/feedback") {
      const body = (await req.json()) as {
        meter_id?: string;
        context?: "post_payment" | "alert_check";
        outcome?: "accurate" | "too_early" | "too_late" | "no_blackout" | "had_blackout";
        predicted_depletion_at?: string | null;
        alert_level?: string | null;
        hours_remaining_at_feedback?: number | null;
      };

      const context = body.context;
      const outcome = body.outcome;
      if (
        !context ||
        !outcome ||
        !["post_payment", "alert_check"].includes(context) ||
        !["accurate", "too_early", "too_late", "no_blackout", "had_blackout"].includes(outcome)
      ) {
        return jsonResponse({ error: "Invalid feedback payload" }, 400);
      }

      const result = await submitPowerShieldFeedback(supabase, walletUserId, {
        meter_id: body.meter_id,
        context,
        outcome,
        predicted_depletion_at: body.predicted_depletion_at,
        alert_level: body.alert_level,
        hours_remaining_at_feedback: body.hours_remaining_at_feedback,
      });
      return jsonResponse(result);
    }

    if (req.method === "POST" && path === "/utilities/validate") {
      const body = (await req.json()) as {
        provider_id?: string;
        account_number?: string;
        amount_kobo?: number;
      };

      const provider = body.provider_id
        ? await getUtilityProvider(supabase, body.provider_id)
        : null;
      if (!provider) {
        return jsonResponse({ error: "Unknown provider" }, 404);
      }

      const accountNumber = (body.account_number ?? "").trim();
      if (accountNumber.length < 6) {
        return jsonResponse({
          valid: false,
          customer_name: null,
          minimum_amount_kobo: null,
          maximum_amount_kobo: null,
        });
      }

      try {
        const result = await validateBillCustomer({
          billerCode: provider.monnify_biller_code,
          productCode: provider.monnify_product_code,
          customerId: accountNumber,
          amount: body.amount_kobo,
        });

        return jsonResponse({
          valid: true,
          customer_name: result.customerName ?? null,
          minimum_amount_kobo:
            result.minimumAmount != null
              ? Math.round(result.minimumAmount * 100)
              : provider.minimum_amount_kobo,
          maximum_amount_kobo:
            result.maximumAmount != null
              ? Math.round(result.maximumAmount * 100)
              : provider.maximum_amount_kobo,
        });
      } catch {
        return jsonResponse({
          valid: false,
          customer_name: null,
          minimum_amount_kobo: provider.minimum_amount_kobo,
          maximum_amount_kobo: provider.maximum_amount_kobo,
        });
      }
    }

    if (req.method === "POST" && path === "/utilities/quote") {
      await consumeRateLimit(supabase, walletUserId, "fee_quote");
      const body = (await req.json()) as {
        provider_id?: string;
        amount_kobo?: number;
      };
      const provider = body.provider_id
        ? await getUtilityProvider(supabase, body.provider_id)
        : null;
      if (!provider) return jsonResponse({ error: "Unknown provider" }, 404);
      const amountKobo = parseAmountKobo(body.amount_kobo);
      const quote = await quoteForCategory(supabase, provider.category, amountKobo);
      return jsonResponse({ quote, provider_id: provider.id, category: provider.category });
    }

    if (req.method === "POST" && path === "/utilities/purchase") {
      await assertCanPay(supabase, auth.userId);
      const body = (await req.json()) as {
        provider_id?: string;
        account_number?: string;
        amount_kobo?: number;
        idempotency_key?: string;
        bill_id?: string;
        transaction_pin?: string;
      };

      const provider = body.provider_id
        ? await getUtilityProvider(supabase, body.provider_id)
        : null;
      if (!provider) return jsonResponse({ error: "Unknown provider" }, 404);

      const result = await executeUtilitySpend({
        supabase,
        userId: walletUserId,
        provider,
        accountNumber: body.account_number,
        amountKobo: body.amount_kobo,
        idempotencyKey: body.idempotency_key ?? req.headers.get("Idempotency-Key"),
        transactionPin: body.transaction_pin,
        billId: body.bill_id,
      });

      if (result.payment_state === "SUCCESS") {
        await refreshMeterAfterPurchase(
          supabase,
          walletUserId,
          provider.id,
          String(body.account_number ?? ""),
        ).catch((err) => console.warn("[eso-pay-api] power-shield refresh", err));
      }

      const rawToken = result.token_or_receipt;
      let tokenFormatted: string | null = null;
      let meterName: string | null = null;

      if (
        result.payment_state === "SUCCESS" &&
        provider.category === "electricity" &&
        rawToken?.trim()
      ) {
        meterName = await resolveMeterDisplayName(
          supabase,
          walletUserId,
          provider.id,
          String(body.account_number ?? ""),
          provider.name,
        );
        const delivered = await deliverPrepaidTokenMultiChannel(supabase, walletUserId, {
          meterName,
          token: rawToken,
          amountKobo: result.quote.principal_kobo,
          accountNumber: String(body.account_number ?? ""),
          paymentReference: result.payment_reference,
        });
        tokenFormatted = delivered?.token_formatted ?? formatPrepaidTokenDisplay(rawToken);
      }

      return jsonResponse({
        payment_reference: result.payment_reference,
        transaction_reference: result.transaction_reference,
        status: result.status,
        payment_state: result.payment_state,
        wallet_transaction_id: result.wallet_transaction_id,
        token_or_receipt: rawToken,
        token_formatted: tokenFormatted,
        meter_name: meterName,
        quote: result.quote,
        user_message: result.user_message,
        code: result.code,
      });
    }

    if (req.method === "GET" && path === "/utilities/purchase/status") {
      const paymentReference = url.searchParams.get("payment_reference")?.trim() ?? "";
      if (!paymentReference) {
        return jsonResponse({ error: "payment_reference is required" }, 400);
      }

      const { data: purchase, error: purchaseError } = await supabase
        .from("utility_purchases")
        .select(
          "status, token_or_receipt, monnify_transaction_reference, failure_message, utility_provider_id, account_number, amount_kobo",
        )
        .eq("user_id", walletUserId)
        .eq("monnify_payment_reference", paymentReference)
        .maybeSingle();

      if (purchaseError) return jsonResponse({ error: purchaseError.message }, 500);
      if (!purchase) return jsonResponse({ error: "Purchase not found" }, 404);

      const rawToken = purchase.token_or_receipt;
      let meterName: string | null = null;
      if (rawToken && purchase.utility_provider_id && purchase.account_number) {
        meterName = await resolveMeterDisplayName(
          supabase,
          walletUserId,
          purchase.utility_provider_id,
          purchase.account_number,
        );
      }

      return jsonResponse({
        payment_reference: paymentReference,
        transaction_reference: purchase.monnify_transaction_reference ?? paymentReference,
        status: purchase.status,
        token_or_receipt: rawToken,
        token_formatted: rawToken ? formatPrepaidTokenDisplay(rawToken) : null,
        meter_name: meterName,
        user_message:
          purchase.status === PENDING_FULFILLMENT_STATUS
            ? PENDING_FULFILLMENT_USER_MESSAGE
            : undefined,
        code: purchase.status === PENDING_FULFILLMENT_STATUS ? "PENDING_FULFILLMENT" : undefined,
      });
    }

    if (path.startsWith("/admin/")) {
      await requireAdmin(supabase, auth.userId);
      await consumeRateLimit(supabase, auth.userId, "admin");

      if (req.method === "GET" && path === "/admin/session") {
        const { data: profile } = await supabase
          .from("profiles")
          .select("role, email, full_name")
          .eq("id", auth.userId)
          .maybeSingle();
        return jsonResponse({
          ok: true,
          user_id: auth.userId,
          role: profile?.role ?? null,
          email: profile?.email ?? null,
          full_name: profile?.full_name ?? null,
        });
      }

      if (req.method === "GET" && path === "/admin/finance/summary") {
        const from =
          url.searchParams.get("from") ?? new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const to = url.searchParams.get("to") ?? new Date().toISOString();
        const { data, error } = await supabase.rpc("esopay_admin_financial_summary", {
          p_from: from,
          p_to: to,
        });
        if (error) return jsonResponse({ error: error.message }, 500);
        const summary = computeFinancialSummary({
          grossVolumeKobo: Number(data?.gross_volume_kobo ?? 0),
          feeRevenueKobo: Number(data?.fee_revenue_kobo ?? 0),
          monnifyCostKobo: Number(data?.monnify_cost_kobo ?? 0),
          providerCostKobo: Number(data?.provider_cost_kobo ?? 0),
          cashbackPaidKobo: Number(data?.cashback_paid_kobo ?? 0),
          walletLiabilitiesKobo: Number(data?.wallet_liabilities_kobo ?? 0),
          ledgerLiabilityKobo: Number(data?.ledger_liability_kobo ?? 0),
        });
        await writeAdminAudit(supabase, auth.userId, "finance_summary", "ledger", { from, to });
        return jsonResponse({ ...data, computed: summary });
      }

      if (req.method === "GET" && path === "/admin/transactions/stuck") {
        const { data, error } = await supabase
          .from("utility_purchases")
          .select("*")
          .in("payment_state", ["INITIATED", "PENDING", "FAILED"])
          .order("created_at", { ascending: false })
          .limit(100);
        if (error) return jsonResponse({ error: error.message }, 500);
        return jsonResponse({ data: data ?? [] });
      }

      if (req.method === "GET" && path === "/admin/transactions") {
        const status = url.searchParams.get("status");
        const reference = sanitizeSearchTerm(url.searchParams.get("reference") ?? "");
        const userQuery = sanitizeSearchTerm(url.searchParams.get("user") ?? "");
        const service = sanitizeSearchTerm(url.searchParams.get("service") ?? "", 32).toLowerCase();
        const limit = Math.min(Number(url.searchParams.get("limit") ?? 100) || 100, 200);

        let query = supabase
          .from("utility_purchases")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(limit);

        if (status && isPaymentState(status)) {
          query = query.eq("payment_state", status);
        }
        if (reference) {
          query = query.or(
            `monnify_payment_reference.ilike.%${reference}%,monnify_transaction_reference.ilike.%${reference}%`,
          );
        }
        if (userQuery) {
          if (isUuid(userQuery)) {
            query = query.eq("user_id", userQuery);
          } else {
            const { data: matchedProfiles } = await supabase
              .from("profiles")
              .select("id")
              .or(
                `email.ilike.%${userQuery}%,phone.ilike.%${userQuery}%,full_name.ilike.%${userQuery}%`,
              )
              .limit(50);
            const ids = (matchedProfiles ?? []).map((row) => row.id);
            if (ids.length === 0) return jsonResponse({ data: [] });
            query = query.in("user_id", ids);
          }
        }
        if (service) {
          const { data: providers } = await supabase
            .from("utility_providers")
            .select("id")
            .eq("category", service);
          const providerIds = (providers ?? []).map((row) => row.id);
          if (providerIds.length === 0) return jsonResponse({ data: [] });
          query = query.in("utility_provider_id", providerIds);
        }

        const { data, error } = await query;
        if (error) return jsonResponse({ error: error.message }, 500);

        const rows = data ?? [];
        const providerIds = [
          ...new Set(rows.map((row) => row.utility_provider_id).filter(Boolean)),
        ];
        const userIds = [...new Set(rows.map((row) => row.user_id).filter(Boolean))];
        const [{ data: providers }, { data: profiles }] = await Promise.all([
          providerIds.length
            ? supabase.from("utility_providers").select("id, name, category").in("id", providerIds)
            : Promise.resolve({
                data: [] as Array<{ id: string; name: string; category: string }>,
              }),
          userIds.length
            ? supabase.from("profiles").select("id, email, phone, full_name").in("id", userIds)
            : Promise.resolve({
                data: [] as Array<{
                  id: string;
                  email: string | null;
                  phone: string | null;
                  full_name: string | null;
                }>,
              }),
        ]);
        const providerMap = new Map((providers ?? []).map((row) => [row.id, row]));
        const profileMap = new Map((profiles ?? []).map((row) => [row.id, row]));

        return jsonResponse({
          data: rows.map((row) => ({
            ...row,
            provider_name: providerMap.get(row.utility_provider_id)?.name ?? null,
            service_type: providerMap.get(row.utility_provider_id)?.category ?? null,
            user_email: profileMap.get(row.user_id)?.email ?? null,
            user_phone: profileMap.get(row.user_id)?.phone ?? null,
            user_name: profileMap.get(row.user_id)?.full_name ?? null,
          })),
        });
      }

      if (req.method === "POST" && path === "/admin/transactions/requery") {
        const body = (await req.json()) as { payment_reference?: string };
        const result = await reconcilePendingPayments(supabase, {
          paymentReference: body.payment_reference,
          limit: 25,
        });
        await writeAdminAudit(supabase, auth.userId, "requery", "utility_purchases", body);
        return jsonResponse({ ok: true, ...result });
      }

      if (req.method === "POST" && path === "/admin/transactions/refund") {
        const body = (await req.json()) as { payment_reference?: string; audit_note?: string };
        if (!body.payment_reference) {
          return jsonResponse({ error: "payment_reference is required" }, 400);
        }
        const auditNote = sanitizeAuditNote(body.audit_note);
        if (!auditNote) {
          return jsonResponse(
            { error: "audit_note is required and must be between 8 and 500 characters" },
            400,
          );
        }
        const { data: purchase, error } = await supabase
          .from("utility_purchases")
          .select("*")
          .eq("monnify_payment_reference", body.payment_reference)
          .maybeSingle();
        if (error) return jsonResponse({ error: error.message }, 500);
        if (!purchase) return jsonResponse({ error: "Purchase not found" }, 404);
        if (purchase.payment_state === "SUCCESS") {
          return jsonResponse({ error: "Cannot refund a SUCCESS payment from this control" }, 409);
        }
        if (purchase.payment_state === "REFUNDED") {
          await writeAdminAudit(supabase, auth.userId, "controlled_refund", "utility_purchases", {
            payment_reference: body.payment_reference,
            audit_note: auditNote,
            idempotent: true,
          });
          return jsonResponse({ ok: true, payment_state: "REFUNDED", idempotent: true });
        }
        const { failAndRefund } = await import("../_shared/esopayPayments.ts");
        await failAndRefund(supabase, {
          userId: purchase.user_id,
          paymentReference: purchase.monnify_payment_reference,
          amountKobo: purchase.total_debit_kobo ?? purchase.amount_kobo,
          message: `Admin controlled refund: ${auditNote}`,
          code: "ADMIN_REFUND",
        });
        await writeAdminAudit(supabase, auth.userId, "controlled_refund", "utility_purchases", {
          payment_reference: body.payment_reference,
          audit_note: auditNote,
        });
        return jsonResponse({ ok: true, payment_state: "REFUNDED" });
      }

      if (req.method === "GET" && path === "/admin/users/search") {
        const q = sanitizeSearchTerm(url.searchParams.get("q") ?? "");
        if (!q) return jsonResponse({ data: [] });
        let query = supabase.from("profiles").select("id, email, phone, full_name, role").limit(20);
        if (isUuid(q)) {
          query = query.eq("id", q);
        } else {
          query = query.or(`email.ilike.%${q}%,phone.ilike.%${q}%,full_name.ilike.%${q}%`);
        }
        const { data, error } = await query;
        if (error) return jsonResponse({ error: error.message }, 500);
        return jsonResponse({ data: data ?? [] });
      }

      const ledgerMatch = path.match(/^\/admin\/wallets\/([^/]+)\/ledger$/);
      if (req.method === "GET" && ledgerMatch) {
        const userId = ledgerMatch[1];
        if (!isUuid(userId)) return jsonResponse({ error: "userId must be a UUID" }, 400);
        const { data: wallet } = await supabase
          .from("company_wallets")
          .select("*")
          .eq("user_id", userId)
          .maybeSingle();
        const { data: txs } = await supabase
          .from("wallet_transactions")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(200);
        const { data: journals } = await supabase
          .from("eso_pay_journals")
          .select("*, eso_pay_journal_lines(*)")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(200);
        const { data: profile } = await supabase
          .from("profiles")
          .select("id, email, phone, full_name, role")
          .eq("id", userId)
          .maybeSingle();
        const { data: pinRow } = await supabase
          .from("eso_pay_transaction_pins")
          .select("failed_attempts, locked_until, updated_at")
          .eq("user_id", userId)
          .maybeSingle();
        const pin = await getPinStatus(supabase, userId);
        await writeAdminAudit(supabase, auth.userId, "inspect_ledger", userId, {});
        return jsonResponse({
          wallet,
          profile,
          pin: {
            ...pin,
            failed_attempts: pinRow?.failed_attempts ?? 0,
            updated_at: pinRow?.updated_at ?? null,
          },
          transactions: txs ?? [],
          journals: journals ?? [],
        });
      }

      if (req.method === "GET" && path === "/admin/webhooks") {
        const reference = sanitizeSearchTerm(url.searchParams.get("reference") ?? "");
        const eventType = sanitizeSearchTerm(url.searchParams.get("event_type") ?? "", 64);
        let query = supabase
          .from("eso_pay_webhook_events")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100);
        if (reference) {
          query = query.or(
            `transaction_reference.ilike.%${reference}%,payment_reference.ilike.%${reference}%`,
          );
        }
        if (eventType) query = query.ilike("event_type", `%${eventType}%`);
        const { data, error } = await query;
        if (error) return jsonResponse({ error: error.message }, 500);
        return jsonResponse({ data: data ?? [] });
      }

      if (req.method === "GET" && path === "/admin/fees/rules") {
        const { data, error } = await supabase
          .from("eso_pay_fee_rules")
          .select("*")
          .order("category", { ascending: true });
        if (error) return jsonResponse({ error: error.message }, 500);
        return jsonResponse({ data: data ?? [] });
      }

      if (req.method === "POST" && path === "/admin/fees/rules") {
        const body = (await req.json()) as Record<string, unknown>;
        const parsed = sanitizeFeeRulePatch(body);
        if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);
        const { error } = await supabase.from("eso_pay_fee_rules").upsert({
          ...parsed.rule,
          updated_at: new Date().toISOString(),
          updated_by: auth.userId,
        });
        if (error) return jsonResponse({ error: error.message }, 500);
        await writeAdminAudit(
          supabase,
          auth.userId,
          "update_fee_rules",
          parsed.rule.category,
          parsed.rule,
        );
        return jsonResponse({ ok: true, rule: parsed.rule });
      }

      if (req.method === "GET" && path === "/admin/audit") {
        const action = sanitizeSearchTerm(url.searchParams.get("action") ?? "", 64);
        let query = supabase
          .from("eso_pay_admin_audit")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(50);
        if (action) query = query.eq("action", action);
        const { data, error } = await query;
        if (error) return jsonResponse({ error: error.message }, 500);
        return jsonResponse({ data: data ?? [] });
      }

      return jsonResponse({ error: "Not found" }, 404);
    }

    return jsonResponse({ error: "Not found" }, 404);
  } catch (err) {
    console.error("[eso-pay-api]", err);
    if (err instanceof PinError || err instanceof AmountValidationError) {
      return jsonResponse(
        { error: err.message, code: err.code },
        err instanceof PinError ? err.status : 400,
      );
    }
    const status = (err as { status?: number }).status ?? 500;
    const message = err instanceof Error ? err.message : "Internal error";
    const code =
      (err as { code?: string }).code ??
      (message.includes("Monnify is not configured")
        ? "MONNIFY_NOT_CONFIGURED"
        : message.includes("Reserved account not provisioned")
          ? "RESERVED_ACCOUNT_UNAVAILABLE"
          : undefined);
    return jsonResponse({ error: message, code }, status);
  }
});

function normalizePath(pathname: string): string {
  const stripped = pathname
    .replace(/^\/functions\/v1\/eso-pay-api/, "")
    .replace(/^\/eso-pay-api/, "");
  return stripped || "/";
}
