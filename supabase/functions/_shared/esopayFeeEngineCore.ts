/**
 * Database-driven fee, cashback, and margin math. All values are integer kobo.
 */

export type FeeCategory =
  | "electricity"
  | "airtime"
  | "data"
  | "tv"
  | "betting"
  | "water"
  | "other"
  | "deposit";

export type DepositFeeMode = "absorb" | "passthrough";

export type FeeRule = {
  category: string;
  flat_fee_kobo: number;
  percent_bps: number;
  fee_cap_kobo: number | null;
  cashback_bps: number;
  cashback_cap_kobo: number;
  cashback_enabled: boolean;
  deposit_fee_mode: DepositFeeMode;
  monnify_cost_bps: number;
  monnify_cost_flat_kobo: number;
  provider_cost_bps: number;
  provider_cost_flat_kobo: number;
};

export type PaymentQuote = {
  category: string;
  principal_kobo: number;
  convenience_fee_kobo: number;
  total_debit_kobo: number;
  cashback_kobo: number;
  cashback_eligible: boolean;
  provider_cost_kobo: number;
  monnify_cost_kobo: number;
  net_margin_kobo: number;
  deposit_fee_mode: DepositFeeMode;
};

export const DEFAULT_FEE_RULES: Record<string, FeeRule> = {
  electricity: rule("electricity", 0, 100, 15_000, 50, 5_000),
  airtime: rule("airtime", 0, 50, 5_000, 25, 2_000),
  data: rule("data", 0, 75, 8_000, 25, 2_000),
  tv: rule("tv", 5_000, 50, 20_000, 40, 4_000),
  betting: rule("betting", 10_000, 100, 25_000, 0, 0, false),
  water: rule("water", 0, 100, 15_000, 25, 2_000),
  other: rule("other", 0, 100, 15_000, 0, 0, false),
  deposit: {
    category: "deposit",
    flat_fee_kobo: 0,
    percent_bps: 0,
    fee_cap_kobo: null,
    cashback_bps: 0,
    cashback_cap_kobo: 0,
    cashback_enabled: false,
    deposit_fee_mode: "absorb",
    monnify_cost_bps: 50,
    monnify_cost_flat_kobo: 0,
    provider_cost_bps: 0,
    provider_cost_flat_kobo: 0,
  },
};

function rule(
  category: string,
  flat: number,
  feeBps: number,
  feeCap: number,
  cashbackBps: number,
  cashbackCap: number,
  cashbackEnabled = true,
): FeeRule {
  return {
    category,
    flat_fee_kobo: flat,
    percent_bps: feeBps,
    fee_cap_kobo: feeCap,
    cashback_bps: cashbackBps,
    cashback_cap_kobo: cashbackCap,
    cashback_enabled: cashbackEnabled,
    deposit_fee_mode: "absorb",
    monnify_cost_bps: 0,
    monnify_cost_flat_kobo: 0,
    provider_cost_bps: 0,
    provider_cost_flat_kobo: 0,
  };
}

function applyBps(amountKobo: number, bps: number): number {
  if (bps <= 0 || amountKobo <= 0) return 0;
  return Math.floor((amountKobo * bps) / 10_000);
}

export function computeConvenienceFee(principalKobo: number, feeRule: FeeRule): number {
  let fee = feeRule.flat_fee_kobo + applyBps(principalKobo, feeRule.percent_bps);
  if (feeRule.fee_cap_kobo != null && fee > feeRule.fee_cap_kobo) {
    fee = feeRule.fee_cap_kobo;
  }
  return Math.max(0, fee);
}

export function computeCashback(principalKobo: number, feeRule: FeeRule): number {
  if (!feeRule.cashback_enabled) return 0;
  const raw = applyBps(principalKobo, feeRule.cashback_bps);
  if (feeRule.cashback_cap_kobo > 0 && raw > feeRule.cashback_cap_kobo) {
    return feeRule.cashback_cap_kobo;
  }
  return Math.max(0, raw);
}

export function computeCost(principalKobo: number, bps: number, flat: number): number {
  return Math.max(0, flat + applyBps(principalKobo, bps));
}

export function quotePayment(principalKobo: number, feeRule: FeeRule): PaymentQuote {
  const convenience = computeConvenienceFee(principalKobo, feeRule);
  const cashback = computeCashback(principalKobo, feeRule);
  const providerCost = computeCost(
    principalKobo,
    feeRule.provider_cost_bps,
    feeRule.provider_cost_flat_kobo,
  );
  const monnifyCost = computeCost(
    principalKobo,
    feeRule.monnify_cost_bps,
    feeRule.monnify_cost_flat_kobo,
  );
  const totalDebit = principalKobo + convenience;
  const netMargin = convenience - providerCost - monnifyCost - cashback;

  return {
    category: feeRule.category,
    principal_kobo: principalKobo,
    convenience_fee_kobo: convenience,
    total_debit_kobo: totalDebit,
    cashback_kobo: cashback,
    cashback_eligible: cashback > 0,
    provider_cost_kobo: providerCost,
    monnify_cost_kobo: monnifyCost,
    net_margin_kobo: netMargin,
    deposit_fee_mode: feeRule.deposit_fee_mode,
  };
}

export function quoteDeposit(
  amountKobo: number,
  feeRule: FeeRule,
): {
  gross_kobo: number;
  monnify_cost_kobo: number;
  credited_kobo: number;
  deposit_fee_mode: DepositFeeMode;
} {
  const monnifyCost = computeCost(
    amountKobo,
    feeRule.monnify_cost_bps,
    feeRule.monnify_cost_flat_kobo,
  );
  const passthrough = feeRule.deposit_fee_mode === "passthrough";
  const credited = passthrough ? Math.max(0, amountKobo - monnifyCost) : amountKobo;
  return {
    gross_kobo: amountKobo,
    monnify_cost_kobo: monnifyCost,
    credited_kobo: credited,
    deposit_fee_mode: feeRule.deposit_fee_mode,
  };
}

export function resolveFeeRule(
  category: string | null | undefined,
  rules: Record<string, FeeRule> = DEFAULT_FEE_RULES,
): FeeRule {
  const key = (category ?? "other").toLowerCase();
  return rules[key] ?? rules.other ?? DEFAULT_FEE_RULES.other;
}
