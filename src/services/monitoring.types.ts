export type MonitoringConnectionStatus = "connected" | "syncing" | "error" | "offline";

export type MonitoringDeviceType =
  "inverter" | "charger" | "battery" | "vehicle" | "hvac" | "meter" | "unknown";

export type MonitoringDevice = {
  id: string;
  company_id: string;
  enode_device_id: string;
  enode_user_id: string;
  device_type: MonitoringDeviceType;
  vendor: string | null;
  display_name: string | null;
  is_reachable: boolean;
  connection_status: MonitoringConnectionStatus;
  production_rate_kw: number | null;
  charge_rate_kw: number | null;
  battery_level_pct: number | null;
  grid_power_kw: number | null;
  raw_state: Record<string, unknown>;
  last_seen_at: string | null;
  branch_id: string | null;
  created_at: string;
  updated_at: string;
};

export type MonitoringDevicesResponse = {
  devices: MonitoringDevice[];
};

export type MonitoringDeviceResponse = {
  device: MonitoringDevice;
  warning?: string;
};

export type MonitoringTelemetryPoint = {
  production_kw: number;
  charge_kw: number;
  grid_kw: number;
  recorded_at: string;
};

export type MonitoringTelemetryResponse = {
  points: MonitoringTelemetryPoint[];
};

export type MonitoringApiErrorBody = {
  error: string;
};
