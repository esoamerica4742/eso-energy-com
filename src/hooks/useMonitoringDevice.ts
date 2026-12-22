import { useQuery } from "@tanstack/react-query";
import { monitoringClient } from "@/services/monitoringClient";

export function monitoringDeviceKey(deviceId: string) {
  return ["monitoring", "device", deviceId] as const;
}

export function useMonitoringDevice(deviceId: string | null | undefined) {
  return useQuery({
    queryKey: monitoringDeviceKey(deviceId ?? ""),
    queryFn: async () => {
      if (!deviceId) return null;
      const res = await monitoringClient.getDevice(deviceId, false);
      return res.device;
    },
    enabled: Boolean(deviceId),
    staleTime: 30_000,
    refetchInterval: 30_000,
    retry: 2,
  });
}
