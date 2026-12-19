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

export type FeeCategory = (typeof FEE_CATEGORIES)[number];

export type FeeRuleForm = {
  category: FeeCategory;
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

export function validateFeeRuleForm(rule: FeeRuleForm): string | null {
  if (!FEE_CATEGORIES.includes(rule.category)) return "Unknown service category";
  if (!Number.isInteger(rule.flat_fee_kobo) || rule.flat_fee_kobo < 0) {
    return "Flat fee must be a non-negative amount";
  }
  if (!Number.isInteger(rule.percent_bps) || rule.percent_bps < 0 || rule.percent_bps > 5000) {
    return "Convenience fee must be between 0% and 50%";
  }
  if (
    rule.fee_cap_kobo != null &&
    (!Number.isInteger(rule.fee_cap_kobo) || rule.fee_cap_kobo < 0)
  ) {
    return "Fee cap must be empty or a non-negative amount";
  }
  if (!Number.isInteger(rule.cashback_bps) || rule.cashback_bps < 0 || rule.cashback_bps > 2000) {
    return "Cashback must be between 0% and 20%";
  }
  if (!Number.isInteger(rule.cashback_cap_kobo) || rule.cashback_cap_kobo < 0) {
    return "Cashback cap must be a non-negative amount";
  }
  if (rule.deposit_fee_mode !== "absorb" && rule.deposit_fee_mode !== "passthrough") {
    return "Deposit fee mode must be absorb or passthrough";
  }
  return null;
}

export const CATEGORY_LABELS: Record<FeeCategory, string> = {
  electricity: "Electricity",
  airtime: "Airtime",
  data: "Data",
  tv: "Cable TV",
  betting: "Betting",
  water: "Water",
  other: "Other",
  deposit: "Monnify deposit",
};
