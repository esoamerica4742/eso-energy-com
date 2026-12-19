import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { adminSurface, type AdminTheme } from "@/components/admin/adminTheme";
import {
  CATEGORY_LABELS,
  FEE_CATEGORIES,
  validateFeeRuleForm,
  type FeeCategory,
  type FeeRuleForm,
} from "@/lib/admin/feeRules";
import { bpsToPercentLabel, koboToNairaInput, nairaInputToKobo } from "@/lib/admin/money";
import {
  fetchAdminAudit,
  fetchFeeRules,
  updateFeeRule,
  type FeeRuleRow,
} from "@/services/esopayAdmin";

function toForm(row: FeeRuleRow): FeeRuleForm {
  return {
    category: row.category as FeeCategory,
    flat_fee_kobo: Number(row.flat_fee_kobo ?? 0),
    percent_bps: Number(row.percent_bps ?? 0),
    fee_cap_kobo: row.fee_cap_kobo == null ? null : Number(row.fee_cap_kobo),
    cashback_bps: Number(row.cashback_bps ?? 0),
    cashback_cap_kobo: Number(row.cashback_cap_kobo ?? 0),
    cashback_enabled: Boolean(row.cashback_enabled),
    deposit_fee_mode: row.deposit_fee_mode === "passthrough" ? "passthrough" : "absorb",
    monnify_cost_bps: Number(row.monnify_cost_bps ?? 0),
    monnify_cost_flat_kobo: Number(row.monnify_cost_flat_kobo ?? 0),
    provider_cost_bps: Number(row.provider_cost_bps ?? 0),
    provider_cost_flat_kobo: Number(row.provider_cost_flat_kobo ?? 0),
  };
}

export function AdminFeesPanel({ theme }: { theme: AdminTheme }) {
  const surface = adminSurface(theme);
  const queryClient = useQueryClient();
  const rulesQuery = useQuery({ queryKey: ["admin-fee-rules"], queryFn: fetchFeeRules });
  const auditQuery = useQuery({
    queryKey: ["admin-fee-audit"],
    queryFn: () => fetchAdminAudit("update_fee_rules"),
  });
  const [drafts, setDrafts] = useState<Record<string, FeeRuleForm>>({});

  useEffect(() => {
    if (!rulesQuery.data) return;
    const next: Record<string, FeeRuleForm> = {};
    for (const row of rulesQuery.data.data) next[row.category] = toForm(row);
    setDrafts(next);
  }, [rulesQuery.data]);

  const save = useMutation({
    mutationFn: async (rule: FeeRuleForm) => {
      const error = validateFeeRuleForm(rule);
      if (error) throw new Error(error);
      return updateFeeRule(rule);
    },
    onSuccess: () => {
      toast.success("Fee rule updated");
      void queryClient.invalidateQueries({ queryKey: ["admin-fee-rules"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-fee-audit"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] font-mono uppercase tracking-[0.28em] text-[#D4AF37]">
          Pricing controls
        </p>
        <h1 className={`mt-2 text-2xl font-semibold tracking-tight ${surface.heading}`}>
          Fee and cashback rules
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {FEE_CATEGORIES.map((category) => {
          const draft = drafts[category];
          if (!draft) return null;
          return (
            <form
              key={category}
              className={`space-y-3 rounded-2xl border p-4 ${surface.panel}`}
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate(draft);
              }}
            >
              <div className="flex items-center justify-between">
                <h2 className={`text-lg font-semibold ${surface.heading}`}>
                  {CATEGORY_LABELS[category]}
                </h2>
                <span className={`text-xs ${surface.muted}`}>
                  Fee {bpsToPercentLabel(draft.percent_bps)} · cashback{" "}
                  {bpsToPercentLabel(draft.cashback_bps)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <NumberField
                  label="Flat fee (₦)"
                  value={koboToNairaInput(draft.flat_fee_kobo)}
                  onChange={(value) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [category]: { ...draft, flat_fee_kobo: nairaInputToKobo(value) ?? 0 },
                    }))
                  }
                  surface={surface.input}
                />
                <NumberField
                  label="Fee %"
                  value={(draft.percent_bps / 100).toString()}
                  onChange={(value) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [category]: { ...draft, percent_bps: Math.round(Number(value || 0) * 100) },
                    }))
                  }
                  surface={surface.input}
                />
                <NumberField
                  label="Fee cap (₦)"
                  value={koboToNairaInput(draft.fee_cap_kobo)}
                  onChange={(value) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [category]: {
                        ...draft,
                        fee_cap_kobo: value.trim() === "" ? null : nairaInputToKobo(value),
                      },
                    }))
                  }
                  surface={surface.input}
                />
                <NumberField
                  label="Cashback %"
                  value={(draft.cashback_bps / 100).toString()}
                  onChange={(value) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [category]: { ...draft, cashback_bps: Math.round(Number(value || 0) * 100) },
                    }))
                  }
                  surface={surface.input}
                />
                <NumberField
                  label="Cashback cap (₦)"
                  value={koboToNairaInput(draft.cashback_cap_kobo)}
                  onChange={(value) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [category]: { ...draft, cashback_cap_kobo: nairaInputToKobo(value) ?? 0 },
                    }))
                  }
                  surface={surface.input}
                />
                <NumberField
                  label="Monnify cost %"
                  value={(draft.monnify_cost_bps / 100).toString()}
                  onChange={(value) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [category]: {
                        ...draft,
                        monnify_cost_bps: Math.round(Number(value || 0) * 100),
                      },
                    }))
                  }
                  surface={surface.input}
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={draft.cashback_enabled}
                  onChange={(e) =>
                    setDrafts((prev) => ({
                      ...prev,
                      [category]: { ...draft, cashback_enabled: e.target.checked },
                    }))
                  }
                />
                Cashback enabled
              </label>
              {category === "deposit" && (
                <label className="block text-sm">
                  Deposit fee mode
                  <select
                    value={draft.deposit_fee_mode}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [category]: {
                          ...draft,
                          deposit_fee_mode:
                            e.target.value === "passthrough" ? "passthrough" : "absorb",
                        },
                      }))
                    }
                    className={`mt-1 w-full rounded-lg border px-3 py-2 ${surface.input}`}
                  >
                    <option value="absorb">Absorb Monnify cost</option>
                    <option value="passthrough">Pass through to customer</option>
                  </select>
                </label>
              )}
              <button
                type="submit"
                disabled={save.isPending}
                className="rounded-lg bg-[#D4AF37] px-4 py-2 text-sm font-medium text-[#080C0C]"
              >
                Save {CATEGORY_LABELS[category]}
              </button>
            </form>
          );
        })}
      </div>

      <div className={`rounded-2xl border ${surface.panel}`}>
        <div className={`border-b px-4 py-3 text-sm font-medium ${surface.line}`}>Audit trail</div>
        <div className="divide-y divide-white/5">
          {(auditQuery.data?.data ?? []).map((row) => (
            <div key={row.id} className="px-4 py-3 text-sm">
              <p className={surface.heading}>
                {row.resource} updated · {new Date(row.created_at).toLocaleString()}
              </p>
              <p className={`font-mono text-[11px] ${surface.muted}`}>{row.actor_id}</p>
            </div>
          ))}
          {(auditQuery.data?.data ?? []).length === 0 && (
            <p className={`px-4 py-6 text-sm ${surface.muted}`}>
              No fee-rule changes recorded yet.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
  surface,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  surface: string;
}) {
  return (
    <label className="text-xs">
      {label}
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm ${surface}`}
      />
    </label>
  );
}
