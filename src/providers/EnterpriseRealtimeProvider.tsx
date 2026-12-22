import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useCompanyId } from "@/hooks/useCompanyId";
import { MONITORING_DEVICES_KEY } from "@/hooks/useMonitoringDevices";
import { monitoringDeviceKey } from "@/hooks/useMonitoringDevice";
import type { MonitoringDevice } from "@/services/monitoring.types";

type MonitoringEventRow = { event_type?: string };

const PUBLIC_PATHS = new Set(["/welcome", "/login", "/register"]);

function isPublicMarketingRoute(): boolean {
  if (typeof window === "undefined") return false;
  return PUBLIC_PATHS.has(window.location.pathname);
}

/**
 * One Realtime channel per company. All `.on()` handlers are chained before `.subscribe()`.
 * Skipped on /welcome (and other public routes) so marketing pages never hit Realtime errors.
 */
export function EnterpriseRealtimeProvider({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();
  const { data: companyId, isLoading: companyLoading } = useCompanyId();
  const queryClient = useQueryClient();
  const queryClientRef = useRef(queryClient);
  queryClientRef.current = queryClient;

  useEffect(() => {
    if (!session || companyLoading || isPublicMarketingRoute()) return;

    const scope = companyId ?? "unscoped";
    const channelName = `realtime:monitoring-web-${scope}`;
    const companyFilter = companyId ? `company_id=eq.${companyId}` : undefined;

    const channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "enode_devices",
          ...(companyFilter ? { filter: companyFilter } : {}),
        },
        (payload: RealtimePostgresChangesPayload<MonitoringDevice>) => {
          const row = payload.new as MonitoringDevice | null;
          if (row?.id) {
            queryClientRef.current.setQueryData(monitoringDeviceKey(row.id), row);
          }
          void queryClientRef.current.invalidateQueries({ queryKey: MONITORING_DEVICES_KEY });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "enode_events",
          ...(companyFilter ? { filter: companyFilter } : {}),
        },
        (payload: RealtimePostgresChangesPayload<MonitoringEventRow>) => {
          const row = payload.new as MonitoringEventRow | null;
          if (!row?.event_type) return;
          if (row.event_type.includes("device")) toast.info("Device status updated");
          if (row.event_type === "charger:action:updated")
            toast.success("Charger action completed");
          void queryClientRef.current.invalidateQueries({ queryKey: MONITORING_DEVICES_KEY });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "enode_telemetry_snapshots",
          ...(companyFilter ? { filter: companyFilter } : {}),
        },
        (payload) => {
          const row = payload.new as { device_id?: string } | null;
          if (row?.device_id) {
            void queryClientRef.current.invalidateQueries({
              queryKey: ["monitoring", "telemetry", row.device_id],
            });
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [session, companyId, companyLoading]);

  return <>{children}</>;
}
