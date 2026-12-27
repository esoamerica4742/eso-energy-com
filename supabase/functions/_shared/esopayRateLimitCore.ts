export type RateLimitBucket =
  | "wallet_spend"
  | "pin_verify"
  | "pin_set"
  | "funding_intent"
  | "fee_quote"
  | "admin"
  | "status_requery";

export const RATE_LIMITS: Record<RateLimitBucket, { max: number; windowSeconds: number }> = {
  wallet_spend: { max: 8, windowSeconds: 60 },
  pin_verify: { max: 5, windowSeconds: 60 },
  pin_set: { max: 5, windowSeconds: 300 },
  funding_intent: { max: 20, windowSeconds: 60 },
  fee_quote: { max: 30, windowSeconds: 60 },
  admin: { max: 60, windowSeconds: 60 },
  status_requery: { max: 20, windowSeconds: 60 },
};

export function isRateLimited(countInWindow: number, bucket: RateLimitBucket): boolean {
  return countInWindow > RATE_LIMITS[bucket].max;
}
