import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { adminSurface, type AdminTheme } from "@/components/admin/adminTheme";
import { formatNairaFromKobo } from "@/lib/admin/money";
import { fetchWebhookLogs, type WebhookEvent } from "@/services/esopayAdmin";

export function AdminWebhooksPanel({ theme }: { theme: AdminTheme }) {
  const surface = adminSurface(theme);
  const [reference, setReference] = useState("");
  const [eventType, setEventType] = useState("");
  const [selected, setSelected] = useState<WebhookEvent | null>(null);

  const query = useQuery({
    queryKey: ["admin-webhooks", reference, eventType],
    queryFn: () => fetchWebhookLogs({ reference, eventType }),
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] font-mono uppercase tracking-[0.28em] text-[#D4AF37]">
          Dispute desk
        </p>
        <h1 className={`mt-2 text-2xl font-semibold tracking-tight ${surface.heading}`}>
          Monnify webhook logs
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <input
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          placeholder="Payment or transaction reference"
          className={`rounded-lg border px-3 py-2 text-sm ${surface.input}`}
        />
        <input
          value={eventType}
          onChange={(e) => setEventType(e.target.value)}
          placeholder="Event type"
          className={`rounded-lg border px-3 py-2 text-sm ${surface.input}`}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <div className={`overflow-hidden rounded-2xl border ${surface.panel}`}>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className={surface.muted}>
                <tr>
                  <th className="px-4 py-3 font-medium">Event</th>
                  <th className="px-4 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">Verification</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {(query.data?.data ?? []).map((event) => (
                  <tr
                    key={event.id}
                    className={`cursor-pointer border-t ${surface.line}`}
                    onClick={() => setSelected(event)}
                  >
                    <td className="px-4 py-3">
                      <p>{event.event_type || "Unknown"}</p>
                      <p className={`text-[11px] ${surface.muted}`}>
                        {new Date(event.created_at).toLocaleString()}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">
                      {event.payment_reference || event.transaction_reference || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span className={event.signature_valid ? "text-emerald-400" : "text-red-400"}>
                        {event.signature_valid ? "Verified" : "Invalid signature"}
                      </span>
                    </td>
                    <td className="px-4 py-3 capitalize">{event.processing_status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className={`rounded-2xl border p-4 ${surface.panel}`}>
          <p className={`text-sm font-medium ${surface.heading}`}>Payload inspection</p>
          {selected ? (
            <div className="mt-3 space-y-2 text-sm">
              <p className={surface.muted}>
                Amount {formatNairaFromKobo(selected.amount_kobo)} · {selected.processing_status}
              </p>
              {selected.error_message && <p className="text-red-300">{selected.error_message}</p>}
              <pre className="max-h-[420px] overflow-auto rounded-xl bg-black/40 p-3 text-[11px] text-zinc-200">
                {JSON.stringify(selected.payload, null, 2)}
              </pre>
            </div>
          ) : (
            <p className={`mt-3 text-sm ${surface.muted}`}>
              Select a webhook event to inspect the stored payload. This view is read-only.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
