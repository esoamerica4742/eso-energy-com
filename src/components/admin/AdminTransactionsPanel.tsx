import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { adminSurface, type AdminTheme } from "@/components/admin/adminTheme";
import { formatNairaFromKobo } from "@/lib/admin/money";
import {
  fetchAdminTransactions,
  refundTransaction,
  requeryTransaction,
  type AdminTransaction,
} from "@/services/esopayAdmin";

const STATUSES = ["", "PENDING", "FAILED", "REFUNDED", "SUCCESS", "INITIATED"] as const;
const SERVICES = ["", "electricity", "airtime", "data", "tv", "betting", "water", "other"] as const;

function statusClass(state: string) {
  if (state === "SUCCESS") return "bg-emerald-500/15 text-emerald-300";
  if (state === "PENDING" || state === "INITIATED") return "bg-amber-500/15 text-amber-300";
  if (state === "FAILED") return "bg-red-500/15 text-red-300";
  return "bg-zinc-500/15 text-zinc-300";
}

export function AdminTransactionsPanel({ theme }: { theme: AdminTheme }) {
  const surface = adminSurface(theme);
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("PENDING");
  const [reference, setReference] = useState("");
  const [user, setUser] = useState("");
  const [service, setService] = useState("");
  const [refundTarget, setRefundTarget] = useState<AdminTransaction | null>(null);
  const [auditNote, setAuditNote] = useState("");

  const filters = useMemo(
    () => ({ status, reference, user, service }),
    [status, reference, user, service],
  );

  const query = useQuery({
    queryKey: ["admin-transactions", filters],
    queryFn: () => fetchAdminTransactions(filters),
  });

  const requery = useMutation({
    mutationFn: requeryTransaction,
    onSuccess: (result) => {
      toast.success(
        `Requery complete · ${result.succeeded} succeeded, ${result.refunded} refunded, ${result.still_pending} still pending`,
      );
      void queryClient.invalidateQueries({ queryKey: ["admin-transactions"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const refund = useMutation({
    mutationFn: () => refundTransaction(refundTarget!.monnify_payment_reference, auditNote.trim()),
    onSuccess: (result) => {
      toast.success(result.idempotent ? "Refund already applied" : "Wallet refunded");
      setRefundTarget(null);
      setAuditNote("");
      void queryClient.invalidateQueries({ queryKey: ["admin-transactions"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const rows = query.data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] font-mono uppercase tracking-[0.28em] text-[#D4AF37]">
          Operations queue
        </p>
        <h1 className={`mt-2 text-2xl font-semibold tracking-tight ${surface.heading}`}>
          Stuck and failed transactions
        </h1>
      </div>

      <div
        className={`grid grid-cols-1 gap-3 rounded-2xl border p-4 md:grid-cols-4 ${surface.panel}`}
      >
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className={`rounded-lg border px-3 py-2 text-sm ${surface.input}`}
        >
          {STATUSES.map((value) => (
            <option key={value || "all"} value={value}>
              {value || "All statuses"}
            </option>
          ))}
        </select>
        <input
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          placeholder="Payment reference"
          className={`rounded-lg border px-3 py-2 text-sm ${surface.input}`}
        />
        <input
          value={user}
          onChange={(e) => setUser(e.target.value)}
          placeholder="User email, phone, or ID"
          className={`rounded-lg border px-3 py-2 text-sm ${surface.input}`}
        />
        <select
          value={service}
          onChange={(e) => setService(e.target.value)}
          className={`rounded-lg border px-3 py-2 text-sm ${surface.input}`}
        >
          {SERVICES.map((value) => (
            <option key={value || "all"} value={value}>
              {value || "All services"}
            </option>
          ))}
        </select>
      </div>

      <div className={`overflow-hidden rounded-2xl border ${surface.panel}`}>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className={`border-b ${surface.line} ${surface.muted}`}>
              <tr>
                <th className="px-4 py-3 font-medium">Reference</th>
                <th className="px-4 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium">Service</th>
                <th className="px-4 py-3 font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">State</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {query.isLoading && (
                <tr>
                  <td className="px-4 py-8 text-center" colSpan={6}>
                    Loading transactions…
                  </td>
                </tr>
              )}
              {!query.isLoading && rows.length === 0 && (
                <tr>
                  <td className={`px-4 py-8 text-center ${surface.muted}`} colSpan={6}>
                    No transactions match these filters.
                  </td>
                </tr>
              )}
              {rows.map((row) => {
                const canRequery =
                  row.payment_state === "PENDING" || row.payment_state === "INITIATED";
                const canRefund =
                  row.payment_state === "PENDING" ||
                  row.payment_state === "FAILED" ||
                  row.payment_state === "INITIATED";
                return (
                  <tr key={row.id} className={`border-b ${surface.line}`}>
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs">{row.monnify_payment_reference}</p>
                      <p className={`text-[11px] ${surface.muted}`}>
                        {new Date(row.created_at).toLocaleString()}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p>{row.user_email || row.user_name || "Unknown user"}</p>
                      <p className={`font-mono text-[11px] ${surface.muted}`}>{row.user_id}</p>
                    </td>
                    <td className="px-4 py-3 capitalize">{row.service_type || "—"}</td>
                    <td className="px-4 py-3 tabular-nums">
                      {formatNairaFromKobo(row.total_debit_kobo ?? row.amount_kobo)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-1 text-[11px] ${statusClass(row.payment_state)}`}
                      >
                        {row.payment_state}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={!canRequery || requery.isPending}
                          onClick={() => requery.mutate(row.monnify_payment_reference)}
                          className="rounded-lg border border-[#D4AF37]/40 px-2.5 py-1.5 text-xs text-[#D4AF37] disabled:opacity-40"
                        >
                          Requery provider
                        </button>
                        <button
                          type="button"
                          disabled={!canRefund}
                          onClick={() => setRefundTarget(row)}
                          className="rounded-lg border border-red-400/40 px-2.5 py-1.5 text-xs text-red-300 disabled:opacity-40"
                        >
                          Refund
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <AlertDialog
        open={Boolean(refundTarget)}
        onOpenChange={(open) => !open && setRefundTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm idempotent refund</AlertDialogTitle>
            <AlertDialogDescription>
              This credits the wallet once for {refundTarget?.monnify_payment_reference}. SUCCESS
              payments cannot be refunded from this control.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <textarea
            value={auditNote}
            onChange={(e) => setAuditNote(e.target.value)}
            placeholder="Audit note (required, at least 8 characters)"
            className="min-h-[90px] w-full rounded-md border px-3 py-2 text-sm"
          />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={auditNote.trim().length < 8 || refund.isPending}
              onClick={(e) => {
                e.preventDefault();
                refund.mutate();
              }}
            >
              Refund wallet
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
