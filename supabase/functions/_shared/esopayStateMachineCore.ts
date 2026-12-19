/**
 * Canonical Eso Pay transaction state machine.
 * INITIATED -> PENDING -> SUCCESS | FAILED | REFUNDED
 * FAILED always refunds; timeout stays PENDING until requery.
 */

export type PaymentState = "INITIATED" | "PENDING" | "SUCCESS" | "FAILED" | "REFUNDED";

const ALLOWED: Record<PaymentState, PaymentState[]> = {
  INITIATED: ["PENDING", "SUCCESS", "FAILED"],
  PENDING: ["SUCCESS", "FAILED", "PENDING"],
  SUCCESS: [],
  FAILED: ["REFUNDED"],
  REFUNDED: [],
};

export function canTransition(from: PaymentState, to: PaymentState): boolean {
  if (from === to && from === "PENDING") return true;
  return ALLOWED[from]?.includes(to) ?? false;
}

export function assertTransition(from: PaymentState, to: PaymentState): void {
  if (!canTransition(from, to)) {
    throw new Error(`Illegal payment transition ${from} -> ${to}`);
  }
}

/** Map canonical state to the lowercase status the existing clients already read. */
export function apiStatusFromState(
  state: PaymentState,
  opts?: { pendingFulfillment?: boolean },
): string {
  switch (state) {
    case "SUCCESS":
      return "success";
    case "FAILED":
      return "failed";
    case "REFUNDED":
      return "refunded";
    case "PENDING":
      return opts?.pendingFulfillment ? "pending_fulfillment" : "pending";
    case "INITIATED":
    default:
      return "processing";
  }
}

export function stateFromLegacyStatus(status: string | null | undefined): PaymentState {
  const value = (status ?? "").toLowerCase();
  if (value === "success") return "SUCCESS";
  if (value === "failed" || value === "failed_insufficient_funds") return "FAILED";
  if (value === "reversed" || value === "refunded") return "REFUNDED";
  if (value === "pending" || value === "pending_fulfillment") return "PENDING";
  return "INITIATED";
}

export function isTerminalState(state: PaymentState): boolean {
  return state === "SUCCESS" || state === "REFUNDED";
}

export function shouldRefundOnOutcome(outcome: "SUCCESS" | "FAILED" | "PENDING"): boolean {
  return outcome === "FAILED";
}

export function shouldHoldPendingOnOutcome(outcome: "SUCCESS" | "FAILED" | "PENDING"): boolean {
  return outcome === "PENDING";
}
