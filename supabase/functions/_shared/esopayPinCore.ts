/**
 * Transaction PIN hashing (PBKDF2-SHA256) and lockout policy.
 */

export const PIN_LENGTH = 4;
export const PIN_MAX_FAILED_ATTEMPTS = 5;
export const PIN_LOCKOUT_MS = 15 * 60 * 1000;
export const PIN_PBKDF2_ITERATIONS = 100_000;

export class PinError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 403) {
    super(message);
    this.name = "PinError";
    this.code = code;
    this.status = status;
  }
}

export function isValidPinFormat(pin: unknown): pin is string {
  return typeof pin === "string" && new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);
}

export function assertPinFormat(pin: unknown): string {
  if (!isValidPinFormat(pin)) {
    throw new PinError("PIN_INVALID", "Transaction PIN must be 4 digits", 400);
  }
  if (/^(\d)\1{3}$/.test(pin) || pin === "1234" || pin === "0000") {
    throw new PinError("PIN_WEAK", "Choose a stronger transaction PIN", 400);
  }
  return pin;
}

export function generatePinSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hashTransactionPin(
  pin: string,
  saltHex: string,
  pepper: string,
): Promise<string> {
  const material = `${pepper}:${saltHex}:${pin}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(material),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: new TextEncoder().encode(saltHex),
      iterations: PIN_PBKDF2_ITERATIONS,
    },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  const max = Math.max(a.length, b.length);
  let mismatch = a.length === b.length ? 0 : 1;
  for (let i = 0; i < max; i++) {
    mismatch |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return mismatch === 0;
}

export async function verifyTransactionPinHash(
  pin: string,
  saltHex: string,
  pepper: string,
  expectedHash: string,
): Promise<boolean> {
  const computed = await hashTransactionPin(pin, saltHex, pepper);
  return timingSafeEqualHex(computed, expectedHash);
}

export function isPinLocked(lockedUntil: string | null | undefined, now = Date.now()): boolean {
  if (!lockedUntil) return false;
  return new Date(lockedUntil).getTime() > now;
}

export function nextLockoutUntil(
  failedAttemptsAfterIncrement: number,
  now = Date.now(),
): string | null {
  if (failedAttemptsAfterIncrement >= PIN_MAX_FAILED_ATTEMPTS) {
    return new Date(now + PIN_LOCKOUT_MS).toISOString();
  }
  return null;
}
