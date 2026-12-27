import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  clientStatusForPurchase,
  confirmPurchaseWithPorts,
  decideAfterProviderResult,
  shouldHoldElectricitySuccessWithoutToken,
  shouldRequeryPurchase,
  snapshotFromProviderPayload,
  TOKEN_CONFIRMING_CODE,
  type ConfirmationPorts,
  type PurchaseSnapshot,
} from "../supabase/functions/_shared/electricityTokenConfirmationCore.ts";
import {
  extractBillPaymentStatus,
  extractBillPaymentToken,
  hasUsableToken,
  mergeNormalizedBillResults,
  normalizeMonnifyBillResult,
  sanitizeProviderResponse,
} from "../supabase/functions/_shared/monnifyBillTokenCore.ts";

const TOKEN = "12345678901234567890";
const REFERENCE = "eso-util-1798140426645-bdff11d8";

const migration = readFileSync(
  join(
    dirname(fileURLToPath(import.meta.url)),
    "../supabase/migrations/20261227120000_utility_purchase_provider_response.sql",
  ),
  "utf8",
);

function electricityPurchase(overrides: Partial<PurchaseSnapshot> = {}): PurchaseSnapshot {
  return {
    paymentReference: REFERENCE,
    paymentState: "PENDING",
    status: "pending_fulfillment",
    token: null,
    category: "electricity",
    transactionReference: null,
    amountKobo: 1_010_000,
    totalDebitKobo: 1_020_100,
    ...overrides,
  };
}

describe("Monnify token extraction", () => {
  it("reads the official bills-payment token field", () => {
    expect(
      extractBillPaymentToken({
        status: "SUCCESS",
        token: TOKEN,
      }),
    ).toBe(TOKEN);
  });

  it("reads rechargeToken, meterToken, and nested vend payloads", () => {
    expect(extractBillPaymentToken({ rechargeToken: TOKEN })).toBe(TOKEN);
    expect(extractBillPaymentToken({ meterToken: "1234-5678-9012-3456-7890" })).toBe(
      "1234-5678-9012-3456-7890",
    );
    expect(
      extractBillPaymentToken({
        responseBody: {
          vendStatus: "SUCCESSFUL",
          extra: { prepaidToken: TOKEN },
        },
      }),
    ).toBe(TOKEN);
  });

  it("reads vendStatus when status is absent", () => {
    expect(extractBillPaymentStatus({ vendStatus: "SUCCESSFUL" })).toBe("SUCCESSFUL");
    expect(normalizeMonnifyBillResult({ vendStatus: "SUCCESS", token: TOKEN }).status).toBe(
      "SUCCESS",
    );
  });

  it("ignores payment references and auth tokens", () => {
    expect(extractBillPaymentToken({ token: REFERENCE })).toBeNull();
    expect(
      extractBillPaymentToken({
        accessToken: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.aaa.bbb",
      }),
    ).toBeNull();
    expect(hasUsableToken("")).toBe(false);
  });

  it("redacts secrets from persisted provider payloads", () => {
    const sanitized = sanitizeProviderResponse({
      requestSuccessful: true,
      responseBody: { token: TOKEN, status: "SUCCESS" },
      authorization: "Bearer secret",
      nested: { apiKey: "abc", secretKey: "xyz" },
    }) as Record<string, unknown>;
    expect(sanitized.authorization).toBe("[redacted]");
    expect((sanitized.nested as Record<string, unknown>).apiKey).toBe("[redacted]");
    expect((sanitized.responseBody as Record<string, unknown>).token).toBe(TOKEN);
  });

  it("merges a fallback status payload when requery omits the token", () => {
    const merged = mergeNormalizedBillResults(
      normalizeMonnifyBillResult({ status: "SUCCESS" }),
      normalizeMonnifyBillResult({ status: "SUCCESS", token: TOKEN }),
    );
    expect(merged.rechargeToken).toBe(TOKEN);
  });
});

describe("electricity SUCCESS without token", () => {
  it("does not treat a paid electricity purchase as complete without a token", () => {
    expect(
      shouldHoldElectricitySuccessWithoutToken({
        category: "electricity",
        outcome: "SUCCESS",
        token: null,
      }),
    ).toBe(true);
    expect(
      shouldHoldElectricitySuccessWithoutToken({
        category: "airtime",
        outcome: "SUCCESS",
        token: null,
      }),
    ).toBe(false);
  });

  it("holds pending when Monnify returns SUCCESS with the token only in an unchecked field unless extracted", () => {
    const purchase = electricityPurchase({ paymentState: "INITIATED", status: "processing" });
    const provider = snapshotFromProviderPayload({
      status: "SUCCESS",
      vendStatus: "SUCCESSFUL",
      meterToken: TOKEN,
    });
    expect(provider.token).toBe(TOKEN);
    expect(decideAfterProviderResult(purchase, provider).action).toBe("finalize");
  });

  it("keeps confirming when SUCCESS still has no token", () => {
    const purchase = electricityPurchase();
    const provider = snapshotFromProviderPayload({ status: "SUCCESS" });
    expect(decideAfterProviderResult(purchase, provider)).toEqual({
      action: "hold_pending",
      reason: "Provider SUCCESS without electricity token",
    });
  });

  it("reports confirming client status for SUCCESS rows that are missing a token", () => {
    const client = clientStatusForPurchase(
      electricityPurchase({ paymentState: "SUCCESS", status: "success", token: null }),
    );
    expect(client.confirming).toBe(true);
    expect(client.status).toBe("pending_fulfillment");
    expect(TOKEN_CONFIRMING_CODE).toBe("TOKEN_CONFIRMING");
  });
});

describe("Check again requery backfill", () => {
  it("requeries paid electricity purchases that are missing a token", () => {
    expect(
      shouldRequeryPurchase(
        electricityPurchase({ paymentState: "SUCCESS", status: "success", token: null }),
      ),
    ).toBe(true);
    expect(
      shouldRequeryPurchase(
        electricityPurchase({ paymentState: "SUCCESS", status: "success", token: TOKEN }),
      ),
    ).toBe(false);
  });

  it("backfills a token from requery without charging or refunding", async () => {
    const store = createMemoryStore(
      electricityPurchase({ paymentState: "SUCCESS", status: "success", token: null }),
    );
    store.providerPayload = {
      responseBody: { status: "SUCCESS", token: TOKEN, transactionReference: "MNFY|1" },
    };

    const first = await confirmPurchaseWithPorts(store.ports, { allowRefund: true });
    expect(first.chargeCount).toBe(0);
    expect(first.refundCount).toBe(0);
    expect(first.requeryCount).toBe(1);
    expect(first.decision.action).toBe("backfill_token");
    expect(store.purchase.token).toBe(TOKEN);
    expect(store.purchase.paymentState).toBe("SUCCESS");
    expect(store.finalizeCount).toBe(0);
    expect(store.refundCount).toBe(0);
    expect(store.chargeCount).toBe(0);

    const second = await confirmPurchaseWithPorts(store.ports, { allowRefund: true });
    expect(second.requeryCount).toBe(0);
    expect(second.decision.action).toBe("return_existing");
    expect(store.purchase.token).toBe(TOKEN);
    expect(store.refundCount).toBe(0);
    expect(store.chargeCount).toBe(0);
  });

  it("finalizes a pending purchase when requery returns the token", async () => {
    const store = createMemoryStore(electricityPurchase());
    store.providerPayload = { status: "SUCCESSFUL", rechargeToken: TOKEN };

    const result = await confirmPurchaseWithPorts(store.ports, { allowRefund: true });
    expect(result.decision.action).toBe("finalize");
    expect(store.purchase.paymentState).toBe("SUCCESS");
    expect(store.purchase.token).toBe(TOKEN);
    expect(store.chargeCount).toBe(0);
  });

  it("does not refund a SUCCESS purchase if a later requery fails", async () => {
    const store = createMemoryStore(
      electricityPurchase({ paymentState: "SUCCESS", status: "success", token: null }),
    );
    store.providerPayload = { status: "FAILED" };

    const result = await confirmPurchaseWithPorts(store.ports, { allowRefund: true });
    expect(result.decision.action).toBe("keep_success_missing_token");
    expect(store.refundCount).toBe(0);
    expect(store.purchase.paymentState).toBe("SUCCESS");
  });

  it("refunds a pending purchase only when requery is a definitive FAILED", async () => {
    const store = createMemoryStore(electricityPurchase());
    store.providerPayload = { status: "FAILED" };

    const first = await confirmPurchaseWithPorts(store.ports, { allowRefund: true });
    expect(first.decision.action).toBe("refund");
    expect(store.refundCount).toBe(1);

    store.purchase.paymentState = "REFUNDED";
    store.purchase.status = "refunded";
    const second = await confirmPurchaseWithPorts(store.ports, { allowRefund: true });
    expect(second.requeryCount).toBe(0);
    expect(store.refundCount).toBe(1);
    expect(store.chargeCount).toBe(0);
  });
});

describe("migration", () => {
  it("adds sanitized provider response columns and a missing-token index", () => {
    expect(migration).toContain("provider_response jsonb");
    expect(migration).toContain("provider_response_at timestamptz");
    expect(migration).toContain("idx_utility_purchases_success_missing_token");
  });
});

function createMemoryStore(initial: PurchaseSnapshot) {
  const store = {
    purchase: { ...initial },
    providerPayload: {} as unknown,
    chargeCount: 0,
    refundCount: 0,
    finalizeCount: 0,
    persisted: null as unknown,
    ports: null as unknown as ConfirmationPorts,
  };

  store.ports = {
    loadPurchase: async () => ({ ...store.purchase }),
    persistProviderResponse: async (raw) => {
      store.persisted = raw;
    },
    holdPending: async () => {
      if (store.purchase.paymentState !== "SUCCESS") {
        store.purchase.paymentState = "PENDING";
        store.purchase.status = "pending_fulfillment";
      }
    },
    finalizeSuccess: async ({ token, txRef }) => {
      store.finalizeCount += 1;
      store.purchase.paymentState = "SUCCESS";
      store.purchase.status = "success";
      store.purchase.token = token;
      store.purchase.transactionReference = txRef;
    },
    backfillToken: async ({ token, txRef }) => {
      if (!store.purchase.token) {
        store.purchase.token = token;
        store.purchase.transactionReference = txRef;
      }
    },
    refund: async () => {
      store.refundCount += 1;
      store.purchase.paymentState = "REFUNDED";
      store.purchase.status = "refunded";
    },
    requery: async () => store.providerPayload,
  };

  return store;
}
