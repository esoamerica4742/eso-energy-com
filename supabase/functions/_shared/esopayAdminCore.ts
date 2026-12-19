export const ADMIN_ROLES = new Set(["SUPER_ADMIN", "ORG_ADMIN"]);

export const FEE_CATEGORIES = [
  "electricity",
  "airtime",
  "data",
  "tv",
  "betting",
  "water",
  "other",
  "deposit",
] as const;

export type FeeCategoryName = (typeof FEE_CATEGORIES)[number];

export const PAYMENT_STATES = ["INITIATED", "PENDING", "SUCCESS", "FAILED", "REFUNDED"] as const;

export type PaymentStateName = (typeof PAYMENT_STATES)[number];

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isAdminRole(role: unknown): boolean {
  return typeof role === "string" && ADMIN_ROLES.has(role);
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export function isFeeCategory(value: unknown): value is FeeCategoryName {
  return typeof value === "string" && (FEE_CATEGORIES as readonly string[]).includes(value);
}

export function isPaymentState(value: unknown): value is PaymentStateName {
  return typeof value === "string" && (PAYMENT_STATES as readonly string[]).includes(value);
}

export function sanitizeSearchTerm(value: unknown, max = 80): string {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .slice(0, max)
    .replace(/[%_,.()]/g, "");
}

export function sanitizeAuditNote(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const note = value.trim();
  if (note.length < 8 || note.length > 500) return null;
  return note;
}

export type FeeRulePatch = {
  category: FeeCategoryName;
  flat_fee_kobo: number;
  percent_bps: number;
  fee_cap_kobo: number | null;
  cashback_bps: number;
  cashback_cap_kobo: number;
  cashback_enabled: boolean;
  deposit_fee_mode: "absorb" | "passthrough";
  monnify_cost_bps: number;
  monnify_cost_flat_kobo: number;
  provider_cost_bps: number;
  provider_cost_flat_kobo: number;
};

function asNonNegInt(value: unknown, max?: number): number | null {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0) return null;
  if (max != null && n > max) return null;
  return n;
}

export function sanitizeFeeRulePatch(
  body: Record<string, unknown>,
): { ok: true; rule: FeeRulePatch } | { ok: false; error: string } {
  if (!isFeeCategory(body.category)) {
    return { ok: false, error: "category must be a supported Eso Pay service" };
  }

  const flat = asNonNegInt(body.flat_fee_kobo);
  const percent = asNonNegInt(body.percent_bps, 5000);
  const cashbackBps = asNonNegInt(body.cashback_bps, 2000);
  const cashbackCap = asNonNegInt(body.cashback_cap_kobo);
  const monnifyBps = asNonNegInt(body.monnify_cost_bps);
  const monnifyFlat = asNonNegInt(body.monnify_cost_flat_kobo);
  const providerBps = asNonNegInt(body.provider_cost_bps);
  const providerFlat = asNonNegInt(body.provider_cost_flat_kobo);

  if (
    flat == null ||
    percent == null ||
    cashbackBps == null ||
    cashbackCap == null ||
    monnifyBps == null ||
    monnifyFlat == null ||
    providerBps == null ||
    providerFlat == null
  ) {
    return { ok: false, error: "Fee amounts must be non-negative integers within allowed bounds" };
  }

  let feeCap: number | null = null;
  if (body.fee_cap_kobo !== null && body.fee_cap_kobo !== undefined && body.fee_cap_kobo !== "") {
    const parsedCap = asNonNegInt(body.fee_cap_kobo);
    if (parsedCap == null)
      return { ok: false, error: "fee_cap_kobo must be a non-negative integer" };
    feeCap = parsedCap;
  }

  const mode = body.deposit_fee_mode === "passthrough" ? "passthrough" : "absorb";
  if (
    body.deposit_fee_mode != null &&
    body.deposit_fee_mode !== "absorb" &&
    body.deposit_fee_mode !== "passthrough"
  ) {
    return { ok: false, error: "deposit_fee_mode must be absorb or passthrough" };
  }

  return {
    ok: true,
    rule: {
      category: body.category,
      flat_fee_kobo: flat,
      percent_bps: percent,
      fee_cap_kobo: feeCap,
      cashback_bps: cashbackBps,
      cashback_cap_kobo: cashbackCap,
      cashback_enabled: Boolean(body.cashback_enabled),
      deposit_fee_mode: mode,
      monnify_cost_bps: monnifyBps,
      monnify_cost_flat_kobo: monnifyFlat,
      provider_cost_bps: providerBps,
      provider_cost_flat_kobo: providerFlat,
    },
  };
}

export type FinancialSummaryInput = {
  grossVolumeKobo: number;
  feeRevenueKobo: number;
  monnifyCostKobo: number;
  providerCostKobo: number;
  cashbackPaidKobo: number;
  walletLiabilitiesKobo: number;
  ledgerLiabilityKobo: number;
};

export type FinancialSummary = FinancialSummaryInput & {
  netMarginKobo: number;
  liabilityInvariantHolds: boolean;
  liabilityDeltaKobo: number;
};

export function computeFinancialSummary(input: FinancialSummaryInput): FinancialSummary {
  const netMarginKobo =
    input.feeRevenueKobo - input.monnifyCostKobo - input.providerCostKobo - input.cashbackPaidKobo;
  const liabilityDeltaKobo = input.walletLiabilitiesKobo - input.ledgerLiabilityKobo;
  return {
    ...input,
    netMarginKobo,
    liabilityDeltaKobo,
    liabilityInvariantHolds: liabilityDeltaKobo === 0,
  };
}
