/**
 * Extract electricity tokens and statuses from every Monnify bills-payment shape.
 * Pure functions so vitest can cover them without Deno.
 */

const TOKEN_KEYS = [
  "rechargeToken",
  "token",
  "meterToken",
  "prepaidToken",
  "electricityToken",
  "vendToken",
  "unitsToken",
  "standardToken",
  "creditToken",
  "pin",
  "recharge_token",
  "meter_token",
  "prepaid_token",
  "electricity_token",
  "Token",
  "TOKEN",
] as const;

const STATUS_KEYS = [
  "status",
  "vendStatus",
  "paymentStatus",
  "transactionStatus",
  "vend_status",
  "payment_status",
] as const;

const TX_REF_KEYS = [
  "transactionReference",
  "transaction_reference",
  "vendReference",
  "vend_reference",
] as const;

const PAYMENT_REF_KEYS = ["paymentReference", "payment_reference", "reference"] as const;

const NESTED_KEYS = [
  "responseBody",
  "data",
  "vend",
  "result",
  "bill",
  "payload",
  "extra",
  "extras",
  "meta",
  "metadata",
  "metaData",
  "details",
  "content",
  "transaction",
  "payment",
] as const;

const SECRET_KEY_PATTERN =
  /^(authorization|access[_-]?token|secret|secret[_-]?key|api[_-]?key|client[_-]?secret|password|passwd|bearer|credential|private[_-]?key)$/i;

const MAX_WALK_DEPTH = 6;

export type NormalizedMonnifyBillResult = {
  status?: string;
  transactionReference?: string;
  paymentReference?: string;
  rechargeToken?: string;
  token?: string;
  amount?: number;
  raw: unknown;
};

export function hasUsableToken(token: string | null | undefined): boolean {
  return Boolean(normalizeTokenValue(token));
}

export function extractBillPaymentToken(payload: unknown): string | null {
  const found = findFirstString(payload, TOKEN_KEYS, looksLikeElectricityToken);
  return found ? normalizeTokenValue(found) : null;
}

export function extractBillPaymentStatus(payload: unknown): string | null {
  return findFirstString(payload, STATUS_KEYS, (value) => value.trim().length > 0);
}

export function extractTransactionReference(payload: unknown): string | null {
  return findFirstString(payload, TX_REF_KEYS, (value) => value.trim().length > 0);
}

export function extractPaymentReference(payload: unknown): string | null {
  return findFirstString(payload, PAYMENT_REF_KEYS, (value) => value.trim().length > 0);
}

export function normalizeMonnifyBillResult(payload: unknown): NormalizedMonnifyBillResult {
  const token = extractBillPaymentToken(payload);
  const status = extractBillPaymentStatus(payload) ?? undefined;
  const transactionReference = extractTransactionReference(payload) ?? undefined;
  const paymentReference = extractPaymentReference(payload) ?? undefined;
  const amount = extractAmount(payload);

  return {
    status,
    transactionReference,
    paymentReference,
    rechargeToken: token ?? undefined,
    token: token ?? undefined,
    amount,
    raw: payload,
  };
}

export function sanitizeProviderResponse(payload: unknown): unknown {
  return sanitizeValue(payload, 0, new WeakSet<object>());
}

export function mergeNormalizedBillResults(
  primary: NormalizedMonnifyBillResult,
  fallback: NormalizedMonnifyBillResult,
): NormalizedMonnifyBillResult {
  const token = primary.rechargeToken ?? fallback.rechargeToken;
  return {
    status: primary.status ?? fallback.status,
    transactionReference: primary.transactionReference ?? fallback.transactionReference,
    paymentReference: primary.paymentReference ?? fallback.paymentReference,
    rechargeToken: token,
    token,
    amount: primary.amount ?? fallback.amount,
    raw: {
      primary: primary.raw,
      fallback: fallback.raw,
    },
  };
}

function extractAmount(payload: unknown): number | undefined {
  const record = asRecord(payload);
  if (!record) return undefined;
  if (typeof record.amount === "number") return record.amount;
  const nested = asRecord(record.responseBody);
  if (nested && typeof nested.amount === "number") return nested.amount;
  return undefined;
}

function findFirstString(
  payload: unknown,
  keys: readonly string[],
  accept: (value: string) => boolean,
): string | null {
  const queue: Array<{ value: unknown; depth: number }> = [{ value: payload, depth: 0 }];
  const seen = new WeakSet<object>();

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;
    const { value, depth } = current;
    if (value == null || depth > MAX_WALK_DEPTH) continue;

    if (typeof value === "string") {
      continue;
    }

    if (Array.isArray(value)) {
      for (const item of value) queue.push({ value: item, depth: depth + 1 });
      continue;
    }

    if (typeof value !== "object") continue;
    if (seen.has(value)) continue;
    seen.add(value);

    const record = value as Record<string, unknown>;
    for (const key of keys) {
      const candidate = record[key];
      if (typeof candidate === "string" && accept(candidate)) return candidate;
      if (typeof candidate === "number" && Number.isFinite(candidate)) {
        const asString = String(candidate);
        if (accept(asString)) return asString;
      }
    }

    for (const nestedKey of NESTED_KEYS) {
      if (nestedKey in record) queue.push({ value: record[nestedKey], depth: depth + 1 });
    }

    for (const [key, nested] of Object.entries(record)) {
      if ((TOKEN_KEYS as readonly string[]).includes(key)) continue;
      if ((NESTED_KEYS as readonly string[]).includes(key)) continue;
      if (nested && typeof nested === "object") {
        queue.push({ value: nested, depth: depth + 1 });
      }
    }
  }

  return null;
}

function looksLikeElectricityToken(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/^eso-(util|ps-auto)-/i.test(trimmed)) return false;
  if (/^MNFY\|/i.test(trimmed)) return false;
  if (/^eyJ[A-Za-z0-9_-]+\./.test(trimmed)) return false;
  if (trimmed.length > 64) return false;

  const compact = trimmed.replace(/[\s-]/g, "");
  if (compact.length < 8) return false;
  if (!/^[A-Za-z0-9]+$/.test(compact)) return false;

  const digits = compact.replace(/\D/g, "");
  return digits.length >= 8 || compact.length >= 10;
}

function normalizeTokenValue(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  if (!looksLikeElectricityToken(trimmed)) return null;
  return trimmed;
}

function sanitizeValue(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  if (value == null) return value;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (depth > MAX_WALK_DEPTH) return "[truncated]";
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, depth + 1, seen));
  }
  if (typeof value !== "object") return String(value);
  if (seen.has(value)) return "[cycle]";
  seen.add(value);

  const out: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (SECRET_KEY_PATTERN.test(key)) {
      out[key] = "[redacted]";
      continue;
    }
    out[key] = sanitizeValue(nested, depth + 1, seen);
  }
  return out;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}
