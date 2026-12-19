/**
 * Integer-kobo money validation. All wallet mutations must pass through this.
 * Rejects NaN, floats, negatives, overflow, and out-of-range values.
 */

export const MIN_AMOUNT_KOBO = 100; // ₦1.00
export const MAX_AMOUNT_KOBO = 50_000_000; // ₦500,000.00 per mutation
export const MAX_WALLET_BALANCE_KOBO = 500_000_000; // ₦5,000,000.00 hard cap

export class AmountValidationError extends Error {
  readonly code = "AMOUNT_INVALID";

  constructor(message: string) {
    super(message);
    this.name = "AmountValidationError";
  }
}

export function parseAmountKobo(
  value: unknown,
  opts?: { min?: number; max?: number; allowZero?: boolean },
): number {
  const min = opts?.min ?? (opts?.allowZero ? 0 : MIN_AMOUNT_KOBO);
  const max = opts?.max ?? MAX_AMOUNT_KOBO;

  if (typeof value === "string" && value.trim() !== "") {
    if (!/^-?\d+$/.test(value.trim())) {
      throw new AmountValidationError("amount_kobo must be an integer number of kobo");
    }
    value = Number(value.trim());
  }

  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new AmountValidationError("amount_kobo must be a finite number");
  }
  if (!Number.isInteger(value)) {
    throw new AmountValidationError("amount_kobo must be an integer (kobo-safe)");
  }
  if (!Number.isSafeInteger(value)) {
    throw new AmountValidationError("amount_kobo overflow");
  }
  if (value < min) {
    throw new AmountValidationError(`amount_kobo must be at least ${min}`);
  }
  if (value > max) {
    throw new AmountValidationError(`amount_kobo must be at most ${max}`);
  }
  return value;
}

export function nairaToKoboExact(amountNaira: unknown): number {
  if (typeof amountNaira === "string" && amountNaira.trim() !== "") {
    amountNaira = Number(amountNaira);
  }
  if (typeof amountNaira !== "number" || !Number.isFinite(amountNaira)) {
    throw new AmountValidationError("amount must be a finite naira value");
  }
  const kobo = Math.round(amountNaira * 100);
  if (Math.abs(amountNaira * 100 - kobo) > 1e-6) {
    throw new AmountValidationError("amount has sub-kobo precision");
  }
  return parseAmountKobo(kobo);
}

export function requireIdempotencyKey(value: unknown): string {
  if (typeof value !== "string") {
    throw new AmountValidationError("idempotency_key is required");
  }
  const key = value.trim();
  if (key.length < 8 || key.length > 128) {
    throw new AmountValidationError("idempotency_key must be 8–128 characters");
  }
  if (!/^[A-Za-z0-9._:-]+$/.test(key)) {
    throw new AmountValidationError("idempotency_key contains invalid characters");
  }
  return key;
}

export function sanitizeAccountNumber(value: unknown): string {
  if (typeof value !== "string") {
    throw new AmountValidationError("account_number is required");
  }
  const account = value.trim();
  if (account.length < 6 || account.length > 32) {
    throw new AmountValidationError("account_number must be 6–32 characters");
  }
  if (!/^[A-Za-z0-9_-]+$/.test(account)) {
    throw new AmountValidationError("account_number contains invalid characters");
  }
  return account;
}
