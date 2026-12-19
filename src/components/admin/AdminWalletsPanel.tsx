import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { adminSurface, type AdminTheme } from "@/components/admin/adminTheme";
import { formatNairaFromKobo } from "@/lib/admin/money";
import { fetchWalletLedger, searchAdminUsers, type AdminUserHit } from "@/services/esopayAdmin";

export function AdminWalletsPanel({ theme }: { theme: AdminTheme }) {
  const surface = adminSurface(theme);
  const [q, setQ] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [selected, setSelected] = useState<AdminUserHit | null>(null);

  const search = useQuery({
    queryKey: ["admin-user-search", submitted],
    enabled: submitted.length > 0,
    queryFn: () => searchAdminUsers(submitted),
  });

  const ledger = useQuery({
    queryKey: ["admin-ledger", selected?.id],
    enabled: Boolean(selected?.id),
    queryFn: () => fetchWalletLedger(selected!.id),
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] font-mono uppercase tracking-[0.28em] text-[#D4AF37]">
          Customer ledger
        </p>
        <h1 className={`mt-2 text-2xl font-semibold tracking-tight ${surface.heading}`}>
          Wallet inspector
        </h1>
      </div>

      <form
        className="flex flex-col gap-3 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          setSelected(null);
          setSubmitted(q.trim());
        }}
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search email, phone, or user ID"
          className={`flex-1 rounded-lg border px-3 py-2 text-sm ${surface.input}`}
        />
        <button
          type="submit"
          className="rounded-lg bg-[#D4AF37] px-4 py-2 text-sm font-medium text-[#080C0C]"
        >
          Search
        </button>
      </form>

      {search.data && (
        <div className={`rounded-2xl border ${surface.panel}`}>
          {(search.data.data ?? []).length === 0 && (
            <p className={`px-4 py-6 text-sm ${surface.muted}`}>No matching users.</p>
          )}
          {(search.data.data ?? []).map((hit) => (
            <button
              key={hit.id}
              type="button"
              onClick={() => setSelected(hit)}
              className={`flex w-full flex-col items-start border-b px-4 py-3 text-left last:border-0 ${surface.line}`}
            >
              <span className={surface.heading}>{hit.full_name || hit.email || hit.id}</span>
              <span className={`text-xs ${surface.muted}`}>
                {hit.email} {hit.phone ? `· ${hit.phone}` : ""}
              </span>
            </button>
          ))}
        </div>
      )}

      {ledger.data && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className={`rounded-2xl border p-4 ${surface.panel}`}>
              <p className={`text-xs uppercase tracking-wider ${surface.muted}`}>Wallet balance</p>
              <p className={`mt-2 text-2xl font-semibold ${surface.heading}`}>
                {formatNairaFromKobo(ledger.data.wallet?.balance_kobo)}
              </p>
              <p className={`mt-1 text-xs ${surface.muted}`}>
                {ledger.data.wallet?.status ?? "No wallet"} ·{" "}
                {ledger.data.wallet?.reserved_account_number ?? "No reserved account"}
              </p>
            </div>
            <div className={`rounded-2xl border p-4 ${surface.panel}`}>
              <p className={`text-xs uppercase tracking-wider ${surface.muted}`}>PIN status</p>
              <p className={`mt-2 text-lg font-semibold ${surface.heading}`}>
                {ledger.data.pin.locked
                  ? "Locked"
                  : ledger.data.pin.pin_set
                    ? "Active"
                    : "PIN not set"}
              </p>
              <p className={`mt-1 text-xs ${surface.muted}`}>
                Failed attempts: {ledger.data.pin.failed_attempts}
                {ledger.data.pin.locked_until
                  ? ` · until ${new Date(ledger.data.pin.locked_until).toLocaleString()}`
                  : ""}
              </p>
            </div>
            <div className={`rounded-2xl border p-4 ${surface.panel}`}>
              <p className={`text-xs uppercase tracking-wider ${surface.muted}`}>Account</p>
              <p className={`mt-2 text-sm ${surface.heading}`}>
                {ledger.data.profile?.email || selected?.email}
              </p>
              <p className={`mt-1 font-mono text-xs ${surface.muted}`}>{selected?.id}</p>
            </div>
          </div>

          <div className={`overflow-hidden rounded-2xl border ${surface.panel}`}>
            <div className={`border-b px-4 py-3 text-sm font-medium ${surface.line}`}>
              Immutable ledger
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className={surface.muted}>
                  <tr>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium">Amount</th>
                    <th className="px-4 py-3 font-medium">Balance after</th>
                    <th className="px-4 py-3 font-medium">Narration</th>
                    <th className="px-4 py-3 font-medium">When</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.data.transactions.map((tx) => (
                    <tr key={tx.id} className={`border-t ${surface.line}`}>
                      <td className="px-4 py-3 capitalize">{tx.type.replaceAll("_", " ")}</td>
                      <td className="px-4 py-3 tabular-nums">
                        {formatNairaFromKobo(tx.amount_kobo)}
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {formatNairaFromKobo(tx.balance_after_kobo)}
                      </td>
                      <td className="px-4 py-3">
                        {tx.narration || tx.monnify_payment_reference || "—"}
                      </td>
                      <td className="px-4 py-3">{new Date(tx.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
