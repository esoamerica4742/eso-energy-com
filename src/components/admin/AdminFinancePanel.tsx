import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { adminSurface, type AdminTheme } from "@/components/admin/adminTheme";
import { formatNairaFromKobo } from "@/lib/admin/money";
import { fetchFinanceSummary } from "@/services/esopayAdmin";

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

function startOfDayIso(date: string) {
  return new Date(`${date}T00:00:00.000Z`).toISOString();
}

function endOfDayIso(date: string) {
  return new Date(`${date}T23:59:59.999Z`).toISOString();
}

export function AdminFinancePanel({ theme }: { theme: AdminTheme }) {
  const surface = adminSurface(theme);
  const today = useMemo(() => new Date(), []);
  const [from, setFrom] = useState(isoDate(new Date(today.getTime() - 6 * 24 * 60 * 60 * 1000)));
  const [to, setTo] = useState(isoDate(today));

  const query = useQuery({
    queryKey: ["admin-finance", from, to],
    queryFn: () => fetchFinanceSummary(startOfDayIso(from), endOfDayIso(to)),
  });

  const summary = query.data;
  const balanced = summary?.computed?.liabilityInvariantHolds ?? summary?.liability_invariant_holds;
  const providerCosts = (summary?.provider_cost_kobo ?? 0) + (summary?.monnify_cost_kobo ?? 0);

  const cards = [
    { label: "Gross transaction volume", value: summary?.gross_volume_kobo ?? 0 },
    { label: "Fee revenue", value: summary?.fee_revenue_kobo ?? 0 },
    { label: "Provider / Monnify costs", value: providerCosts },
    { label: "Cashback paid", value: summary?.cashback_paid_kobo ?? 0 },
    {
      label: "Net platform margin",
      value: summary?.computed?.netMarginKobo ?? summary?.net_margin_kobo ?? 0,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[10px] font-mono uppercase tracking-[0.28em] text-[#D4AF37]">
            Reconciliation
          </p>
          <h1 className={`mt-2 text-2xl font-semibold tracking-tight ${surface.heading}`}>
            Finance overview
          </h1>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:flex">
          <label className="text-xs">
            <span className={surface.muted}>From</span>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={`mt-1 block w-full rounded-lg border px-3 py-2 text-sm ${surface.input}`}
            />
          </label>
          <label className="text-xs">
            <span className={surface.muted}>To</span>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className={`mt-1 block w-full rounded-lg border px-3 py-2 text-sm ${surface.input}`}
            />
          </label>
        </div>
      </div>

      {query.isError && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {(query.error as Error).message}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((card) => (
          <div key={card.label} className={`rounded-2xl border p-4 ${surface.panel}`}>
            <p className={`text-[11px] uppercase tracking-wider ${surface.muted}`}>{card.label}</p>
            <p className={`mt-3 text-xl font-semibold tabular-nums ${surface.heading}`}>
              {query.isLoading ? "—" : formatNairaFromKobo(card.value)}
            </p>
          </div>
        ))}
      </div>

      <div
        className={`rounded-2xl border p-5 ${
          balanced ? "border-emerald-500/30 bg-emerald-500/10" : "border-red-500/40 bg-red-500/10"
        }`}
      >
        <div className="flex items-start gap-3">
          {balanced ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-400" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 text-red-400" />
          )}
          <div>
            <p
              className={`text-sm font-semibold ${balanced ? "text-emerald-300" : "text-red-300"}`}
            >
              {query.isLoading
                ? "Checking wallet liability invariant…"
                : balanced
                  ? "Balanced"
                  : "Liability discrepancy"}
            </p>
            <p className={`mt-1 text-sm ${surface.muted}`}>
              Wallet liability {formatNairaFromKobo(summary?.wallet_liabilities_kobo)} vs ledger
              balance {formatNairaFromKobo(summary?.ledger_liability_kobo)}. Delta{" "}
              {formatNairaFromKobo(
                summary?.computed?.liabilityDeltaKobo ?? summary?.liability_delta_kobo,
              )}
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
