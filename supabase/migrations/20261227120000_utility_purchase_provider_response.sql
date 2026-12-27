-- Persist sanitized Monnify bill-pay payloads and recover electricity tokens
-- for paid purchases that were previously finalized without token_or_receipt.

alter table public.utility_purchases
  add column if not exists provider_response jsonb,
  add column if not exists provider_response_at timestamptz;

comment on column public.utility_purchases.provider_response is
  'Sanitized Monnify bills-payment / requery payload for token recovery and audit.';

create index if not exists idx_utility_purchases_success_missing_token
  on public.utility_purchases (created_at)
  where payment_state = 'SUCCESS'
    and (token_or_receipt is null or btrim(token_or_receipt) = '');
