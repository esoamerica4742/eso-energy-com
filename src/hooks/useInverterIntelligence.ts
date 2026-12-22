import { useMemo } from "react";
import { useMonitoringDevices } from "@/hooks/useMonitoringDevices";
import { useMonitoringDevice } from "@/hooks/useMonitoringDevice";
import { useMonitoringTelemetry } from "@/hooks/useMonitoringTelemetry";
import { useFleetPower } from "@/hooks/useFleetPower";
import { useAuth } from "@/hooks/useAuth";
import { supabaseConfigured } from "@/lib/supabase-config";
import { LANDING_INVERTER_DEMO } from "@/lib/landingDemo";
import {
  computeSystemEfficiency,
  isInverterLive,
  pickPrimaryInverter,
  resolveArrayLoadKw,
} from "@/lib/inverterMetrics";
import { monitoringClient } from "@/services/monitoringClient";
import type { MonitoringTelemetryPoint } from "@/services/monitoring.types";

export function useInverterIntelligence(enabled: boolean) {
  const { session, loading: authLoading } = useAuth();
  const isAuthenticated = Boolean(session);
  const monitoringEnabled = enabled && supabaseConfigured && isAuthenticated;

  const devicesQuery = useMonitoringDevices({ syncOnMount: monitoringEnabled });
  const devices = devicesQuery.data ?? [];
  const primary = useMemo(() => pickPrimaryInverter(devices), [devices]);
  const primaryId = primary?.id;

  const deviceQuery = useMonitoringDevice(monitoringEnabled ? primaryId : undefined);
  const device = deviceQuery.data ?? primary ?? null;
  const telemetryQuery = useMonitoringTelemetry(monitoringEnabled ? primaryId : null, 24);
  const fleetQuery = useFleetPower(enabled);
  const fleet = fleetQuery.data ?? { solarKw: 0, loadKw: 0 };

  const loadKw = useMemo(() => {
    if (!enabled) return LANDING_INVERTER_DEMO.loadKw;
    const resolved = resolveArrayLoadKw({ devices, fleet, primary: device });
    return resolved > 0 ? resolved : LANDING_INVERTER_DEMO.loadKw;
  }, [enabled, devices, fleet, device]);

  const efficiencyPct = useMemo(() => {
    if (!enabled) return LANDING_INVERTER_DEMO.efficiencyPct;
    const pct = computeSystemEfficiency({
      solarKw: fleet.solarKw,
      loadKw: fleet.loadKw,
      productionKw: device?.production_rate_kw,
      gridPowerKw: device?.grid_power_kw,
    });
    return pct > 0 ? pct : LANDING_INVERTER_DEMO.efficiencyPct;
  }, [enabled, fleet, device]);

  const isLive = enabled && isInverterLive(device);
  const points: MonitoringTelemetryPoint[] = telemetryQuery.data ?? [];
  const needsSignIn = enabled && supabaseConfigured && !isAuthenticated && !authLoading;
  const needsLink = enabled && monitoringEnabled && !devicesQuery.isLoading && devices.length === 0;

  const sync = async () => {
    if (!monitoringEnabled) return;
    await monitoringClient.syncAll();
    await devicesQuery.refetch();
  };

  return {
    loadKw,
    efficiencyPct,
    isLive,
    points,
    device,
    isLoading:
      enabled &&
      (authLoading ||
        (monitoringEnabled && (devicesQuery.isLoading || deviceQuery.isLoading)) ||
        fleetQuery.isLoading),
    needsSignIn,
    needsLink,
    sync,
    refetch: async () => {
      await Promise.all([devicesQuery.refetch(), fleetQuery.refetch(), telemetryQuery.refetch()]);
    },
  };
}
