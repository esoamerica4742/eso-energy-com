export const ADMIN_ROLES = new Set(["SUPER_ADMIN", "ORG_ADMIN"]);

export function isAdminRole(role: unknown): boolean {
  return typeof role === "string" && ADMIN_ROLES.has(role);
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
