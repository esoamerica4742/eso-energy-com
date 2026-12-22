import { useQuery } from "@tanstack/react-query";
import { monitoringClient } from "@/services/monitoringClient";

export function useMonitoringTelemetry(deviceId: string | null | undefined, hours = 24) {
  return useQuery({
    queryKey: ["monitoring", "telemetry", deviceId, hours],
    queryFn: async () => {
      if (!deviceId) return [];
      const res = await monitoringClient.getTelemetry(deviceId, hours);
      return res.points;
    },
    enabled: Boolean(deviceId),
    staleTime: 60_000,
  });
}
