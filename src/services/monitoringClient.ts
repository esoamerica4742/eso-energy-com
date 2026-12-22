/**
 * Monitoring BFF client for web — session-authenticated, retries, no secrets in browser.
 */
import { supabase } from "@/integrations/supabase/client";
import type {
  MonitoringApiErrorBody,
  MonitoringDeviceResponse,
  MonitoringDevicesResponse,
  MonitoringTelemetryResponse,
} from "@/services/monitoring.types";

const DEFAULT_MAX_RETRIES = 3;
const BASE_DELAY_MS = 400;

export class MonitoringApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "MonitoringApiError";
    this.status = status;
  }
}

function getApiBase(): string {
  const override = import.meta.env.VITE_MONITORING_API_URL as string | undefined;
  if (override) return override.replace(/\/$/, "");
  if (typeof window !== "undefined") {
    return `${window.location.origin}/api/monitoring`;
  }
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "";
  return `${supabaseUrl.replace(/\/$/, "")}/functions/v1/monitoring-api`;
}

function getAnonKey(): string {
  return (
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string) ??
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string) ??
    ""
  );
}

async function getAccessToken(): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) {
    throw new MonitoringApiError("Not signed in", 401);
  }
  return data.session.access_token;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryable(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

async function parseJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  options?: { retries?: number },
): Promise<T> {
  const maxRetries = options?.retries ?? DEFAULT_MAX_RETRIES;
  const token = await getAccessToken();
  const url = `${getApiBase()}${path.startsWith("/") ? path : `/${path}`}`;

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          apikey: getAnonKey(),
          ...(init.headers as Record<string, string> | undefined),
        },
      });

      if (!res.ok) {
        const body = await parseJson<MonitoringApiErrorBody>(res);
        const message = body.error ?? `Request failed (${res.status})`;
        if (isRetryable(res.status) && attempt < maxRetries) {
          await sleep(BASE_DELAY_MS * 2 ** attempt);
          continue;
        }
        throw new MonitoringApiError(message, res.status);
      }

      return parseJson<T>(res);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (err instanceof MonitoringApiError && !isRetryable(err.status)) throw err;
      if (attempt < maxRetries) {
        await sleep(BASE_DELAY_MS * 2 ** attempt);
        continue;
      }
    }
  }

  throw lastError ?? new MonitoringApiError("Request failed", 500);
}

export const monitoringClient = {
  listDevices(sync = false) {
    return request<MonitoringDevicesResponse>(`/devices${sync ? "?sync=true" : ""}`);
  },

  getDevice(deviceId: string, refresh = false) {
    return request<MonitoringDeviceResponse>(
      `/devices/${deviceId}${refresh ? "?refresh=true" : ""}`,
    );
  },

  syncAll() {
    return request<{ synced: number }>("/sync", { method: "POST" });
  },

  getTelemetry(deviceId: string, hours = 24) {
    return request<MonitoringTelemetryResponse>(`/telemetry/${deviceId}?hours=${hours}`);
  },
};

export function isMonitoringConfigured(): boolean {
  return Boolean(import.meta.env.VITE_SUPABASE_URL);
}
