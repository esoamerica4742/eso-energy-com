import { useQuery } from "@tanstack/react-query";
import { monitoringClient } from "@/services/monitoringClient";
import { useAuth } from "@/hooks/useAuth";

export const MONITORING_DEVICES_KEY = ["monitoring", "devices"] as const;

export function useMonitoringDevices(options?: { syncOnMount?: boolean }) {
  const { session } = useAuth();

  return useQuery({
    queryKey: MONITORING_DEVICES_KEY,
    queryFn: async () => {
      const res = await monitoringClient.listDevices(options?.syncOnMount ?? false);
      return res.devices;
    },
    enabled: Boolean(session),
    staleTime: 30_000,
    refetchInterval: session ? 30_000 : false,
    retry: 2,
  });
}
