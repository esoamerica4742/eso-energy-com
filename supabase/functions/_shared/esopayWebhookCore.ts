/**
 * Monnify webhook helpers — HMAC compare, replay fingerprint, status classify.
 * Pure functions so vitest can cover them without Deno.
 */

export function timingSafeEqual(a: string, b: string): boolean {
  const left = a.toLowerCase();
  const right = b.toLowerCase();
  const max = Math.max(left.length, right.length);
  let mismatch = left.length === right.length ? 0 : 1;
  for (let i = 0; i < max; i++) {
    const ca = i < left.length ? left.charCodeAt(i) : 0;
    const cb = i < right.length ? right.charCodeAt(i) : 0;
    mismatch |= ca ^ cb;
  }
  return mismatch === 0;
}

export function timingSafeEqualUtf8(a: string, b: string): boolean {
  return timingSafeEqual(a, b);
}

export async function hmacSha512Hex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifyMonnifyHmacSha512(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
): Promise<boolean> {
  if (!secret || !signatureHeader) return false;
  const provided = signatureHeader.trim();
  if (!/^[0-9a-fA-F]+$/.test(provided) || provided.length !== 128) {
    return false;
  }
  const computed = await hmacSha512Hex(secret, rawBody);
  return timingSafeEqual(computed, provided);
}

export function webhookEventFingerprint(input: {
  eventType?: string | null;
  transactionReference?: string | null;
  paymentReference?: string | null;
  amountPaid?: number | null;
}): string {
  return [
    (input.eventType ?? "").trim().toUpperCase(),
    (input.transactionReference ?? "").trim(),
    (input.paymentReference ?? "").trim(),
    String(input.amountPaid ?? ""),
  ].join("|");
}

export type ProviderOutcome = "SUCCESS" | "FAILED" | "PENDING";

const SUCCESS_STATUSES = new Set(["SUCCESS", "SUCCESSFUL", "PAID", "COMPLETED", "OK"]);

const FAILED_STATUSES = new Set([
  "FAILED",
  "FAILURE",
  "DECLINED",
  "CANCELLED",
  "CANCELED",
  "EXPIRED",
  "REVERSED",
]);

const PENDING_STATUSES = new Set(["PENDING", "PROCESSING", "IN_PROGRESS", "INITIATED", "AWAITING"]);

/**
 * Never treat an unknown / empty / pending provider status as SUCCESS.
 */
export function classifyProviderStatus(status: unknown): ProviderOutcome {
  if (status == null) return "PENDING";
  const normalized = String(status).trim().toUpperCase();
  if (!normalized) return "PENDING";
  if (SUCCESS_STATUSES.has(normalized)) return "SUCCESS";
  if (FAILED_STATUSES.has(normalized)) return "FAILED";
  if (PENDING_STATUSES.has(normalized)) return "PENDING";
  return "PENDING";
}

export function isTimeoutLikeError(err: unknown): boolean {
  const httpStatus = (err as { httpStatus?: number })?.httpStatus;
  if (httpStatus === 408 || httpStatus === 502 || httpStatus === 503 || httpStatus === 504) {
    return true;
  }
  const name = err instanceof Error ? err.name : "";
  if (name === "TimeoutError" || name === "AbortError") return true;
  const message = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    message.includes("timeout") ||
    message.includes("timed out") ||
    message.includes("aborted") ||
    message.includes("network") ||
    message.includes("gateway")
  );
}
