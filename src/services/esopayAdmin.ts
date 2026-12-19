import { supabase } from "@/integrations/supabase/client";

export class EsoPayAdminError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "EsoPayAdminError";
    this.status = status;
    this.code = code;
  }
}

function apiBase(): string {
  const override = import.meta.env.VITE_ESO_PAY_API_URL as string | undefined;
  if (override) return override.replace(/\/$/, "");
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "";
  return `${supabaseUrl.replace(/\/$/, "")}/functions/v1/eso-pay-api`;
}

function anonKey(): string {
  return (
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ??
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ??
    ""
  );
}

async function accessToken(): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) {
    throw new EsoPayAdminError("Not signed in", 401, "UNAUTHORIZED");
  }
  return data.session.access_token;
}

async function adminRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await accessToken();
  const res = await fetch(`${apiBase()}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: anonKey(),
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });

  const text = await res.text();
  const body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  if (!res.ok) {
    throw new EsoPayAdminError(
      typeof body.error === "string" ? body.error : `Request failed (${res.status})`,
      res.status,
      typeof body.code === "string" ? body.code : undefined,
    );
  }
  return body as T;
}

export type AdminSession = {
  ok: true;
  user_id: string;
  role: string | null;
  email: string | null;
  full_name: string | null;
};

export type FinanceSummaryResponse = {
  from: string;
  to: string;
  gross_volume_kobo: number;
  fee_revenue_kobo: number;
  cashback_paid_kobo: number;
  provider_cost_kobo: number;
  monnify_cost_kobo: number;
  net_margin_kobo: number;
  wallet_liabilities_kobo: number;
  ledger_liability_kobo: number;
  liability_delta_kobo: number;
  liability_invariant_holds: boolean;
  computed?: {
    netMarginKobo: number;
    liabilityInvariantHolds: boolean;
    liabilityDeltaKobo: number;
  };
};

export type AdminTransaction = {
  id: string;
  user_id: string | null;
  amount_kobo: number;
  fee_kobo?: number;
  cashback_kobo?: number;
  total_debit_kobo?: number | null;
  payment_state: string;
  status: string;
  monnify_payment_reference: string;
  monnify_transaction_reference?: string | null;
  account_number?: string;
  failure_message?: string | null;
  created_at: string;
  provider_name?: string | null;
  service_type?: string | null;
  user_email?: string | null;
  user_phone?: string | null;
  user_name?: string | null;
};

export type AdminUserHit = {
  id: string;
  email: string | null;
  phone: string | null;
  full_name: string | null;
  role: string | null;
};

export type WalletLedgerResponse = {
  wallet: {
    id: string;
    balance_kobo: number;
    currency: string;
    status: string;
    reserved_account_number?: string | null;
    reserved_bank_name?: string | null;
  } | null;
  profile: AdminUserHit | null;
  pin: {
    pin_set: boolean;
    locked: boolean;
    locked_until: string | null;
    failed_attempts: number;
    updated_at: string | null;
  };
  transactions: Array<{
    id: string;
    type: string;
    amount_kobo: number;
    balance_after_kobo: number | null;
    status: string;
    narration: string | null;
    monnify_payment_reference: string | null;
    created_at: string;
  }>;
  journals: Array<{
    id: string;
    event_type?: string;
    narration?: string | null;
    created_at: string;
    eso_pay_journal_lines?: Array<{
      direction: string;
      amount_kobo: number;
    }>;
  }>;
};

export type WebhookEvent = {
  id: string;
  event_type: string | null;
  transaction_reference: string | null;
  payment_reference: string | null;
  amount_kobo: number | null;
  signature_valid: boolean;
  processing_status: string;
  payload: Record<string, unknown>;
  error_message: string | null;
  created_at: string;
};

export type FeeRuleRow = {
  category: string;
  flat_fee_kobo: number;
  percent_bps: number;
  fee_cap_kobo: number | null;
  cashback_bps: number;
  cashback_cap_kobo: number;
  cashback_enabled: boolean;
  deposit_fee_mode: "absorb" | "passthrough";
  monnify_cost_bps: number;
  monnify_cost_flat_kobo: number;
  provider_cost_bps: number;
  provider_cost_flat_kobo: number;
  updated_at?: string;
  updated_by?: string | null;
};

export type AdminAuditRow = {
  id: string;
  actor_id: string | null;
  action: string;
  resource: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

export function fetchAdminSession() {
  return adminRequest<AdminSession>("/admin/session");
}

export function fetchFinanceSummary(from: string, to: string) {
  const params = new URLSearchParams({ from, to });
  return adminRequest<FinanceSummaryResponse>(`/admin/finance/summary?${params}`);
}

export function fetchAdminTransactions(filters: {
  status?: string;
  reference?: string;
  user?: string;
  service?: string;
}) {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.reference) params.set("reference", filters.reference);
  if (filters.user) params.set("user", filters.user);
  if (filters.service) params.set("service", filters.service);
  const qs = params.toString();
  return adminRequest<{ data: AdminTransaction[] }>(`/admin/transactions${qs ? `?${qs}` : ""}`);
}

export function requeryTransaction(paymentReference: string) {
  return adminRequest<{
    ok: true;
    scanned: number;
    succeeded: number;
    refunded: number;
    still_pending: number;
  }>("/admin/transactions/requery", {
    method: "POST",
    body: JSON.stringify({ payment_reference: paymentReference }),
  });
}

export function refundTransaction(paymentReference: string, auditNote: string) {
  return adminRequest<{ ok: true; payment_state: string; idempotent?: boolean }>(
    "/admin/transactions/refund",
    {
      method: "POST",
      body: JSON.stringify({ payment_reference: paymentReference, audit_note: auditNote }),
    },
  );
}

export function searchAdminUsers(q: string) {
  const params = new URLSearchParams({ q });
  return adminRequest<{ data: AdminUserHit[] }>(`/admin/users/search?${params}`);
}

export function fetchWalletLedger(userId: string) {
  return adminRequest<WalletLedgerResponse>(`/admin/wallets/${userId}/ledger`);
}

export function fetchWebhookLogs(filters: { reference?: string; eventType?: string }) {
  const params = new URLSearchParams();
  if (filters.reference) params.set("reference", filters.reference);
  if (filters.eventType) params.set("event_type", filters.eventType);
  const qs = params.toString();
  return adminRequest<{ data: WebhookEvent[] }>(`/admin/webhooks${qs ? `?${qs}` : ""}`);
}

export function fetchFeeRules() {
  return adminRequest<{ data: FeeRuleRow[] }>("/admin/fees/rules");
}

export function updateFeeRule(rule: FeeRuleRow) {
  return adminRequest<{ ok: true; rule: FeeRuleRow }>("/admin/fees/rules", {
    method: "POST",
    body: JSON.stringify(rule),
  });
}

export function fetchAdminAudit(action?: string) {
  const params = new URLSearchParams();
  if (action) params.set("action", action);
  const qs = params.toString();
  return adminRequest<{ data: AdminAuditRow[] }>(`/admin/audit${qs ? `?${qs}` : ""}`);
}
