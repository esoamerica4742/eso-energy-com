/**
 * Electricity token confirmation rules.
 * Paid electricity purchases stay confirming until a token is stored.
 * Requery is read-only: never charge again, never refund a SUCCESS row.
 */

import { classifyProviderStatus, type ProviderOutcome } from "./esopayWebhookCore.ts";
import {
  extractBillPaymentStatus,
  extractBillPaymentToken,
  extractTransactionReference,
  hasUsableToken,
  normalizeMonnifyBillResult,
  sanitizeProviderResponse,
  type NormalizedMonnifyBillResult,
} from "./monnifyBillTokenCore.ts";

export const TOKEN_CONFIRMING_CODE = "TOKEN_CONFIRMING";
export const TOKEN_CONFIRMING_USER_MESSAGE =
  "We could not confirm the token just now. Your payment reference is saved. Check again, or open History later.";

export type PurchaseSnapshot = {
  paymentReference: string;
  paymentState: string;
  status: string;
  token: string | null;
  category: string | null;
  transactionReference: string | null;
  amountKobo?: number;
  totalDebitKobo?: number | null;
};

export type ProviderSnapshot = {
  outcome: ProviderOutcome;
  token: string | null;
  transactionReference: string | null;
  raw: unknown;
};

export type ConfirmationDecision =
  | { action: "return_existing" }
  | { action: "requery" }
  | { action: "finalize"; token: string | null; txRef: string }
  | { action: "backfill_token"; token: string; txRef: string }
  | { action: "hold_pending"; reason: string }
  | { action: "refund"; reason: string }
  | { action: "keep_success_missing_token"; reason: string };

export type ConfirmationPorts = {
  loadPurchase: () => Promise<PurchaseSnapshot | null>;
  persistProviderResponse: (raw: unknown) => Promise<void>;
  holdPending: (reason: string, txRef?: string | null) => Promise<void>;
  finalizeSuccess: (input: { token: string | null; txRef: string }) => Promise<void>;
  backfillToken: (input: { token: string; txRef: string }) => Promise<void>;
  refund: (reason: string) => Promise<void>;
  requery: () => Promise<unknown>;
};

export function electricityRequiresToken(category: string | null | undefined): boolean {
  return (category ?? "").trim().toLowerCase() === "electricity";
}

export function shouldHoldElectricitySuccessWithoutToken(input: {
  category?: string | null;
  outcome: ProviderOutcome;
  token: string | null | undefined;
}): boolean {
  return (
    input.outcome === "SUCCESS" &&
    electricityRequiresToken(input.category) &&
    !hasUsableToken(input.token)
  );
}

export function shouldRequeryPurchase(purchase: PurchaseSnapshot): boolean {
  if (purchase.paymentState === "REFUNDED" || purchase.paymentState === "FAILED") return false;
  if (hasUsableToken(purchase.token)) return false;
  if (purchase.paymentState === "SUCCESS" || purchase.status === "success") {
    return electricityRequiresToken(purchase.category);
  }
  return (
    purchase.paymentState === "PENDING" ||
    purchase.paymentState === "INITIATED" ||
    purchase.status === "pending" ||
    purchase.status === "pending_fulfillment" ||
    purchase.status === "processing"
  );
}

export function snapshotFromProviderPayload(payload: unknown): ProviderSnapshot {
  const normalized = normalizeMonnifyBillResult(payload);
  return {
    outcome: classifyProviderStatus(normalized.status ?? extractBillPaymentStatus(payload)),
    token: normalized.rechargeToken ?? extractBillPaymentToken(payload),
    transactionReference:
      normalized.transactionReference ?? extractTransactionReference(payload) ?? null,
    raw: payload,
  };
}

export function decideAfterProviderResult(
  purchase: PurchaseSnapshot,
  provider: ProviderSnapshot,
  options?: { allowRefund?: boolean },
): ConfirmationDecision {
  const allowRefund = options?.allowRefund ?? true;
  const alreadySuccess = purchase.paymentState === "SUCCESS" || purchase.status === "success";
  const txRef =
    provider.transactionReference ?? purchase.transactionReference ?? purchase.paymentReference;

  if (hasUsableToken(purchase.token)) {
    return { action: "return_existing" };
  }

  if (provider.token && hasUsableToken(provider.token)) {
    if (alreadySuccess) {
      return { action: "backfill_token", token: provider.token, txRef };
    }
    return { action: "finalize", token: provider.token, txRef };
  }

  if (provider.outcome === "SUCCESS") {
    if (electricityRequiresToken(purchase.category)) {
      if (alreadySuccess) {
        return {
          action: "keep_success_missing_token",
          reason: "Provider SUCCESS without electricity token",
        };
      }
      return {
        action: "hold_pending",
        reason: "Provider SUCCESS without electricity token",
      };
    }
    if (alreadySuccess) return { action: "return_existing" };
    return { action: "finalize", token: null, txRef };
  }

  if (provider.outcome === "FAILED") {
    if (alreadySuccess) {
      return {
        action: "keep_success_missing_token",
        reason: "Provider FAILED after SUCCESS was recorded; token still missing",
      };
    }
    if (allowRefund) {
      return { action: "refund", reason: "Provider requery returned FAILED" };
    }
    return { action: "hold_pending", reason: "Provider requery returned FAILED" };
  }

  if (alreadySuccess) {
    return {
      action: "keep_success_missing_token",
      reason: "Provider still confirming electricity token",
    };
  }

  return { action: "hold_pending", reason: "Provider still pending" };
}

export function clientStatusForPurchase(purchase: PurchaseSnapshot): {
  status: string;
  payment_state: string;
  confirming: boolean;
} {
  const missingElectricityToken =
    electricityRequiresToken(purchase.category) && !hasUsableToken(purchase.token);
  const paidOrPending =
    purchase.paymentState === "SUCCESS" ||
    purchase.paymentState === "PENDING" ||
    purchase.paymentState === "INITIATED" ||
    purchase.status === "success" ||
    purchase.status === "pending" ||
    purchase.status === "pending_fulfillment" ||
    purchase.status === "processing";

  if (missingElectricityToken && paidOrPending) {
    return {
      status: "pending_fulfillment",
      payment_state: purchase.paymentState === "SUCCESS" ? "SUCCESS" : "PENDING",
      confirming: true,
    };
  }

  return {
    status: purchase.status,
    payment_state: purchase.paymentState,
    confirming: false,
  };
}

export async function confirmPurchaseWithPorts(
  ports: ConfirmationPorts,
  options?: { allowRefund?: boolean; requeryIfNeeded?: boolean },
): Promise<{
  purchase: PurchaseSnapshot;
  decision: ConfirmationDecision;
  requeryCount: number;
  chargeCount: number;
  refundCount: number;
}> {
  const requeryIfNeeded = options?.requeryIfNeeded ?? true;
  let purchase = await ports.loadPurchase();
  if (!purchase) {
    throw new Error("Purchase not found");
  }

  let decision: ConfirmationDecision = { action: "return_existing" };
  let requeryCount = 0;
  const chargeCount = 0;
  let refundCount = 0;

  if (!shouldRequeryPurchase(purchase) || !requeryIfNeeded) {
    return { purchase, decision, requeryCount, chargeCount, refundCount };
  }

  decision = { action: "requery" };
  const raw = await ports.requery();
  requeryCount += 1;
  await ports.persistProviderResponse(sanitizeProviderResponse(raw));

  const provider = snapshotFromProviderPayload(raw);
  decision = decideAfterProviderResult(purchase, provider, {
    allowRefund: options?.allowRefund,
  });

  if (decision.action === "finalize") {
    await ports.finalizeSuccess({ token: decision.token, txRef: decision.txRef });
  } else if (decision.action === "backfill_token") {
    await ports.backfillToken({ token: decision.token, txRef: decision.txRef });
  } else if (decision.action === "hold_pending") {
    await ports.holdPending(decision.reason, provider.transactionReference);
  } else if (decision.action === "refund") {
    await ports.refund(decision.reason);
    refundCount += 1;
  }

  purchase = (await ports.loadPurchase()) ?? purchase;
  return { purchase, decision, requeryCount, chargeCount, refundCount };
}

export function normalizeProviderPayload(payload: unknown): NormalizedMonnifyBillResult {
  return normalizeMonnifyBillResult(payload);
}
