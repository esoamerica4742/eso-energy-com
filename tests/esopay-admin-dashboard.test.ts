import { describe, expect, it } from "vitest";
import {
  isAdminRole as isBackendAdminRole,
  sanitizeAuditNote,
  sanitizeFeeRulePatch,
  sanitizeSearchTerm,
} from "../supabase/functions/_shared/esopayAdminCore.ts";
import { isAdminRole, safeAdminNext } from "../src/lib/admin/roles.ts";
import { formatNairaFromKobo, nairaInputToKobo } from "../src/lib/admin/money.ts";
import { validateFeeRuleForm } from "../src/lib/admin/feeRules.ts";

describe("admin role gate", () => {
  it("matches the backend SUPER_ADMIN and ORG_ADMIN check", () => {
    expect(isAdminRole("SUPER_ADMIN")).toBe(true);
    expect(isAdminRole("ORG_ADMIN")).toBe(true);
    expect(isAdminRole("VIEWER")).toBe(false);
    expect(isBackendAdminRole("SITE_MANAGER")).toBe(false);
  });

  it("only allows post-login redirects into the admin console", () => {
    expect(safeAdminNext("/admin")).toBe("/admin");
    expect(safeAdminNext("/admin/fees")).toBe("/admin/fees");
    expect(safeAdminNext("/dashboard")).toBeUndefined();
    expect(safeAdminNext("https://evil.example/admin")).toBeUndefined();
  });
});

describe("admin money and fee validation", () => {
  it("formats kobo as naira", () => {
    expect(formatNairaFromKobo(150000)).toContain("1,500");
    expect(nairaInputToKobo("12.50")).toBe(1250);
    expect(nairaInputToKobo("-1")).toBeNull();
  });

  it("rejects out-of-range cashback and fee percentages", () => {
    expect(
      validateFeeRuleForm({
        category: "electricity",
        flat_fee_kobo: 0,
        percent_bps: 100,
        fee_cap_kobo: 15000,
        cashback_bps: 50,
        cashback_cap_kobo: 5000,
        cashback_enabled: true,
        deposit_fee_mode: "absorb",
        monnify_cost_bps: 0,
        monnify_cost_flat_kobo: 0,
        provider_cost_bps: 0,
        provider_cost_flat_kobo: 0,
      }),
    ).toBeNull();
    expect(
      validateFeeRuleForm({
        category: "electricity",
        flat_fee_kobo: 0,
        percent_bps: 9000,
        fee_cap_kobo: 15000,
        cashback_bps: 50,
        cashback_cap_kobo: 5000,
        cashback_enabled: true,
        deposit_fee_mode: "absorb",
        monnify_cost_bps: 0,
        monnify_cost_flat_kobo: 0,
        provider_cost_bps: 0,
        provider_cost_flat_kobo: 0,
      }),
    ).toMatch(/50%/);
  });
});

describe("admin API sanitizers", () => {
  it("strips filter metacharacters from search terms", () => {
    expect(sanitizeSearchTerm("pay%_ref,()")).toBe("payref");
  });

  it("requires a meaningful refund audit note", () => {
    expect(sanitizeAuditNote("short")).toBeNull();
    expect(sanitizeAuditNote("Provider timeout after debit")).toBe("Provider timeout after debit");
  });

  it("whitelists fee-rule updates and rejects unknown categories", () => {
    const ok = sanitizeFeeRulePatch({
      category: "deposit",
      flat_fee_kobo: 0,
      percent_bps: 0,
      fee_cap_kobo: null,
      cashback_bps: 0,
      cashback_cap_kobo: 0,
      cashback_enabled: false,
      deposit_fee_mode: "passthrough",
      monnify_cost_bps: 50,
      monnify_cost_flat_kobo: 0,
      provider_cost_bps: 0,
      provider_cost_flat_kobo: 0,
      updated_by: "should-not-pass",
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.rule.deposit_fee_mode).toBe("passthrough");
      expect("updated_by" in ok.rule).toBe(false);
    }
    expect(sanitizeFeeRulePatch({ category: "crypto" }).ok).toBe(false);
  });
});
