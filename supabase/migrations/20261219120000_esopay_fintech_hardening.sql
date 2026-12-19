-- Eso Pay production fintech hardening:
-- privilege lockdown, PIN, webhook log, fees, double-entry journal,
-- atomic wallet RPCs, rate limits, admin reporting.

-- ─── Catalog: betting category ───────────────────────────────────────────────

alter table public.utility_providers
  drop constraint if exists utility_providers_category_check;

alter table public.utility_providers
  add constraint utility_providers_category_check
  check (category in ('electricity', 'airtime', 'water', 'tv', 'data', 'betting', 'other'));

-- ─── Payment state on purchases / bill payments ──────────────────────────────

alter table public.utility_purchases
  add column if not exists payment_state text not null default 'INITIATED',
  add column if not exists fee_kobo bigint not null default 0,
  add column if not exists cashback_kobo bigint not null default 0,
  add column if not exists total_debit_kobo bigint,
  add column if not exists provider_cost_kobo bigint not null default 0,
  add column if not exists monnify_cost_kobo bigint not null default 0,
  add column if not exists net_margin_kobo bigint not null default 0,
  add column if not exists quote_snapshot jsonb not null default '{}'::jsonb;

alter table public.utility_purchases
  drop constraint if exists utility_purchases_payment_state_check;

alter table public.utility_purchases
  add constraint utility_purchases_payment_state_check
  check (payment_state in ('INITIATED', 'PENDING', 'SUCCESS', 'FAILED', 'REFUNDED'));

alter table public.utility_purchases
  drop constraint if exists utility_purchases_status_check;

alter table public.utility_purchases
  add constraint utility_purchases_status_check
  check (status in (
    'pending',
    'processing',
    'success',
    'failed',
    'failed_insufficient_funds',
    'reversed',
    'refunded',
    'pending_fulfillment'
  ));

alter table public.monnify_bill_payments
  add column if not exists payment_state text not null default 'INITIATED',
  add column if not exists fee_kobo bigint not null default 0,
  add column if not exists cashback_kobo bigint not null default 0,
  add column if not exists total_debit_kobo bigint,
  add column if not exists provider_cost_kobo bigint not null default 0,
  add column if not exists monnify_cost_kobo bigint not null default 0,
  add column if not exists net_margin_kobo bigint not null default 0,
  add column if not exists quote_snapshot jsonb not null default '{}'::jsonb;

alter table public.monnify_bill_payments
  drop constraint if exists monnify_bill_payments_payment_state_check;

alter table public.monnify_bill_payments
  add constraint monnify_bill_payments_payment_state_check
  check (payment_state in ('INITIATED', 'PENDING', 'SUCCESS', 'FAILED', 'REFUNDED'));

update public.utility_purchases
set payment_state = case
  when status = 'success' then 'SUCCESS'
  when status in ('failed', 'failed_insufficient_funds') then 'FAILED'
  when status in ('reversed', 'refunded') then 'REFUNDED'
  when status in ('pending', 'pending_fulfillment', 'processing') then 'PENDING'
  else payment_state
end;

update public.utility_purchases
set total_debit_kobo = coalesce(total_debit_kobo, amount_kobo)
where total_debit_kobo is null;

alter table public.monnify_bill_payments
  drop constraint if exists monnify_bill_payments_status_check;

alter table public.monnify_bill_payments
  add constraint monnify_bill_payments_status_check
  check (status in ('pending', 'processing', 'success', 'failed', 'reversed', 'refunded'));

update public.monnify_bill_payments
set payment_state = case
  when status = 'success' then 'SUCCESS'
  when status = 'failed' then 'FAILED'
  when status in ('reversed', 'refunded') then 'REFUNDED'
  when status in ('pending', 'processing') then 'PENDING'
  else payment_state
end;

update public.monnify_bill_payments
set total_debit_kobo = coalesce(total_debit_kobo, amount_kobo)
where total_debit_kobo is null;

alter table public.wallet_transactions
  drop constraint if exists wallet_transactions_type_check;

alter table public.wallet_transactions
  add constraint wallet_transactions_type_check
  check (type in (
    'credit', 'debit', 'bill_payment', 'refund', 'reversal',
    'fee', 'cashback', 'cashback_reversal', 'deposit_fee'
  ));

-- ─── Transaction PINs (service-role only) ────────────────────────────────────

create table if not exists public.eso_pay_transaction_pins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pin_hash text not null,
  pin_salt text not null,
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.eso_pay_transaction_pins enable row level security;

-- ─── Webhook event log ───────────────────────────────────────────────────────

create table if not exists public.eso_pay_webhook_events (
  id uuid primary key default gen_random_uuid(),
  fingerprint text not null unique,
  event_type text,
  transaction_reference text,
  payment_reference text,
  amount_kobo bigint,
  signature_valid boolean not null default false,
  processing_status text not null default 'received'
    check (processing_status in ('received', 'processed', 'ignored', 'duplicate', 'failed')),
  payload jsonb not null default '{}'::jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create index if not exists idx_eso_pay_webhook_events_tx
  on public.eso_pay_webhook_events(transaction_reference);
create index if not exists idx_eso_pay_webhook_events_created
  on public.eso_pay_webhook_events(created_at desc);

alter table public.eso_pay_webhook_events enable row level security;

-- ─── Fee / cashback rules ────────────────────────────────────────────────────

create table if not exists public.eso_pay_fee_rules (
  category text primary key
    check (category in ('electricity', 'airtime', 'data', 'tv', 'betting', 'water', 'other', 'deposit')),
  flat_fee_kobo bigint not null default 0 check (flat_fee_kobo >= 0),
  percent_bps integer not null default 0 check (percent_bps >= 0 and percent_bps <= 5000),
  fee_cap_kobo bigint check (fee_cap_kobo is null or fee_cap_kobo >= 0),
  cashback_bps integer not null default 0 check (cashback_bps >= 0 and cashback_bps <= 2000),
  cashback_cap_kobo bigint not null default 0 check (cashback_cap_kobo >= 0),
  cashback_enabled boolean not null default true,
  deposit_fee_mode text not null default 'absorb'
    check (deposit_fee_mode in ('absorb', 'passthrough')),
  monnify_cost_bps integer not null default 0 check (monnify_cost_bps >= 0),
  monnify_cost_flat_kobo bigint not null default 0 check (monnify_cost_flat_kobo >= 0),
  provider_cost_bps integer not null default 0 check (provider_cost_bps >= 0),
  provider_cost_flat_kobo bigint not null default 0 check (provider_cost_flat_kobo >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

insert into public.eso_pay_fee_rules (
  category, flat_fee_kobo, percent_bps, fee_cap_kobo,
  cashback_bps, cashback_cap_kobo, cashback_enabled,
  deposit_fee_mode, monnify_cost_bps
) values
  ('electricity', 0, 100, 15000, 50, 5000, true, 'absorb', 0),
  ('airtime', 0, 50, 5000, 25, 2000, true, 'absorb', 0),
  ('data', 0, 75, 8000, 25, 2000, true, 'absorb', 0),
  ('tv', 5000, 50, 20000, 40, 4000, true, 'absorb', 0),
  ('betting', 10000, 100, 25000, 0, 0, false, 'absorb', 0),
  ('water', 0, 100, 15000, 25, 2000, true, 'absorb', 0),
  ('other', 0, 100, 15000, 0, 0, false, 'absorb', 0),
  ('deposit', 0, 0, null, 0, 0, false, 'absorb', 50)
on conflict (category) do nothing;

alter table public.eso_pay_fee_rules enable row level security;

drop policy if exists "Authenticated users read fee rules" on public.eso_pay_fee_rules;
create policy "Authenticated users read fee rules"
  on public.eso_pay_fee_rules for select to authenticated
  using (true);

-- ─── Double-entry journal ────────────────────────────────────────────────────

create table if not exists public.eso_pay_ledger_accounts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  kind text not null check (kind in ('asset', 'liability', 'revenue', 'expense', 'clearing')),
  user_id uuid references auth.users(id) on delete cascade,
  wallet_id uuid references public.company_wallets(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.eso_pay_journals (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  journal_type text not null,
  wallet_transaction_id uuid references public.wallet_transactions(id),
  user_id uuid references auth.users(id),
  narration text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.eso_pay_journal_lines (
  id uuid primary key default gen_random_uuid(),
  journal_id uuid not null references public.eso_pay_journals(id) on delete restrict,
  account_id uuid not null references public.eso_pay_ledger_accounts(id),
  direction text not null check (direction in ('debit', 'credit')),
  amount_kobo bigint not null check (amount_kobo > 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_eso_pay_journal_lines_journal
  on public.eso_pay_journal_lines(journal_id);
create index if not exists idx_eso_pay_journals_user
  on public.eso_pay_journals(user_id, created_at desc);

alter table public.eso_pay_ledger_accounts enable row level security;
alter table public.eso_pay_journals enable row level security;
alter table public.eso_pay_journal_lines enable row level security;

insert into public.eso_pay_ledger_accounts (code, kind) values
  ('platform:settlement_cash', 'asset'),
  ('platform:provider_clearing', 'clearing'),
  ('platform:fee_revenue', 'revenue'),
  ('platform:cashback_expense', 'expense'),
  ('platform:monnify_cost', 'expense'),
  ('platform:provider_cost', 'expense')
on conflict (code) do nothing;

create or replace function public.eso_pay_prevent_ledger_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'ledger rows are immutable';
end;
$$;

drop trigger if exists eso_pay_journals_immutable on public.eso_pay_journals;
create trigger eso_pay_journals_immutable
  before update or delete on public.eso_pay_journals
  for each row execute function public.eso_pay_prevent_ledger_mutation();

drop trigger if exists eso_pay_journal_lines_immutable on public.eso_pay_journal_lines;
create trigger eso_pay_journal_lines_immutable
  before update or delete on public.eso_pay_journal_lines
  for each row execute function public.eso_pay_prevent_ledger_mutation();

create or replace function public.eso_pay_assert_journal_balanced()
returns trigger
language plpgsql
as $$
declare
  v_delta bigint;
begin
  select coalesce(sum(case when direction = 'debit' then amount_kobo else -amount_kobo end), 0)
    into v_delta
  from public.eso_pay_journal_lines
  where journal_id = coalesce(new.journal_id, old.journal_id);

  if v_delta <> 0 then
    raise exception 'unbalanced journal % (delta %)', coalesce(new.journal_id, old.journal_id), v_delta;
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists eso_pay_journal_lines_balanced on public.eso_pay_journal_lines;
create constraint trigger eso_pay_journal_lines_balanced
  after insert on public.eso_pay_journal_lines
  deferrable initially deferred
  for each row execute function public.eso_pay_assert_journal_balanced();

create or replace function public.eso_pay_prevent_wallet_tx_tamper()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'wallet transactions are immutable';
  end if;
  if new.amount_kobo is distinct from old.amount_kobo
     or new.type is distinct from old.type
     or new.wallet_id is distinct from old.wallet_id
     or new.user_id is distinct from old.user_id
     or new.company_id is distinct from old.company_id
     or new.idempotency_key is distinct from old.idempotency_key
     or new.monnify_transaction_reference is distinct from old.monnify_transaction_reference then
    raise exception 'wallet transaction money fields are immutable';
  end if;
  return new;
end;
$$;

drop trigger if exists wallet_transactions_immutable on public.wallet_transactions;
create trigger wallet_transactions_immutable
  before update or delete on public.wallet_transactions
  for each row execute function public.eso_pay_prevent_wallet_tx_tamper();

-- ─── Rate limits + admin audit ───────────────────────────────────────────────

create table if not exists public.eso_pay_rate_limits (
  id uuid primary key default gen_random_uuid(),
  subject text not null,
  bucket text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_eso_pay_rate_limits_lookup
  on public.eso_pay_rate_limits(subject, bucket, created_at desc);

alter table public.eso_pay_rate_limits enable row level security;

create table if not exists public.eso_pay_admin_audit (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  action text not null,
  resource text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_eso_pay_admin_audit_created
  on public.eso_pay_admin_audit(created_at desc);

alter table public.eso_pay_admin_audit enable row level security;

-- ─── RLS tightening ──────────────────────────────────────────────────────────

drop policy if exists "Members view company wallet" on public.company_wallets;
drop policy if exists "Users view own eso pay wallet" on public.company_wallets;
create policy "Users view own eso pay wallet"
  on public.company_wallets for select to authenticated
  using (
    user_id = auth.uid()
    or (company_id is not null and company_id = public.current_company_id())
  );

drop policy if exists "Members view wallet transactions" on public.wallet_transactions;
drop policy if exists "Users view own wallet transactions" on public.wallet_transactions;
create policy "Users view own wallet transactions"
  on public.wallet_transactions for select to authenticated
  using (
    user_id = auth.uid()
    or (company_id is not null and company_id = public.current_company_id())
  );

drop policy if exists "Members view utility purchases" on public.utility_purchases;
drop policy if exists "Users view own utility purchases" on public.utility_purchases;
create policy "Users view own utility purchases"
  on public.utility_purchases for select to authenticated
  using (
    user_id = auth.uid()
    or initiated_by = auth.uid()
    or (company_id is not null and company_id = public.current_company_id())
  );

drop policy if exists "Members view bill payments" on public.monnify_bill_payments;
create policy "Users view own bill payments"
  on public.monnify_bill_payments for select to authenticated
  using (
    user_id = auth.uid()
    or initiated_by = auth.uid()
    or (company_id is not null and company_id = public.current_company_id())
  );

drop policy if exists "Members view funding intents" on public.eso_pay_funding_intents;
create policy "Users view own funding intents"
  on public.eso_pay_funding_intents for select to authenticated
  using (
    user_id = auth.uid()
    or (company_id is not null and company_id = public.current_company_id())
  );

-- PIN, webhook, journal, rate-limit, admin audit: no client policies (deny by default).

-- ─── Helpers ─────────────────────────────────────────────────────────────────

create or replace function public.esopay_assert_amount(p_amount_kobo bigint)
returns void
language plpgsql
immutable
as $$
begin
  if p_amount_kobo is null or p_amount_kobo <= 0 then
    raise exception 'amount must be positive';
  end if;
  if p_amount_kobo > 50000000 then
    raise exception 'amount exceeds maximum';
  end if;
end;
$$;

create or replace function public.esopay_lock_wallet(p_scope_id uuid)
returns public.company_wallets
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet public.company_wallets;
begin
  select * into v_wallet
  from public.company_wallets
  where user_id = p_scope_id
  for update;

  if found then
    return v_wallet;
  end if;

  select * into v_wallet
  from public.company_wallets
  where company_id = p_scope_id
  for update;

  if not found then
    raise exception 'wallet not found for scope %', p_scope_id;
  end if;

  return v_wallet;
end;
$$;

create or replace function public.esopay_ensure_user_liability_account(p_wallet public.company_wallets)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_id uuid;
begin
  v_code := 'wallet:' || p_wallet.id::text;
  select id into v_id from public.eso_pay_ledger_accounts where code = v_code;
  if found then
    return v_id;
  end if;

  insert into public.eso_pay_ledger_accounts (code, kind, user_id, wallet_id)
  values (v_code, 'liability', p_wallet.user_id, p_wallet.id)
  on conflict (code) do update set code = excluded.code
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.esopay_account_id(p_code text)
returns uuid
language sql
stable
as $$
  select id from public.eso_pay_ledger_accounts where code = p_code
$$;

create or replace function public.esopay_post_journal(
  p_idempotency_key text,
  p_journal_type text,
  p_wallet_tx_id uuid,
  p_user_id uuid,
  p_narration text,
  p_metadata jsonb,
  p_lines jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_journal_id uuid;
  v_line jsonb;
  v_account uuid;
begin
  select id into v_journal_id
  from public.eso_pay_journals
  where idempotency_key = p_idempotency_key;
  if found then
    return v_journal_id;
  end if;

  insert into public.eso_pay_journals (
    idempotency_key, journal_type, wallet_transaction_id, user_id, narration, metadata
  ) values (
    p_idempotency_key, p_journal_type, p_wallet_tx_id, p_user_id, p_narration, coalesce(p_metadata, '{}'::jsonb)
  )
  returning id into v_journal_id;

  for v_line in select * from jsonb_array_elements(p_lines)
  loop
    v_account := public.esopay_account_id(v_line->>'account');
    if v_account is null then
      raise exception 'unknown ledger account %', v_line->>'account';
    end if;
    insert into public.eso_pay_journal_lines (journal_id, account_id, direction, amount_kobo)
    values (
      v_journal_id,
      v_account,
      v_line->>'direction',
      (v_line->>'amount_kobo')::bigint
    );
  end loop;

  return v_journal_id;
end;
$$;

-- ─── Wallet credit (locked, idempotent, journaled) ───────────────────────────

-- Removes the legacy 7-argument overload on the live database so wallet funding calls do not fail with an ambiguous function overload.
drop function if exists public.esopay_credit_wallet(uuid, bigint, text, text, text, jsonb, text);

create or replace function public.esopay_credit_wallet(
  p_company_id uuid,
  p_amount_kobo bigint,
  p_monnify_tx_ref text,
  p_monnify_payment_ref text default null,
  p_narration text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns public.wallet_transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet public.company_wallets;
  v_tx public.wallet_transactions;
  v_new_balance bigint;
  v_type text;
  v_journal_key text;
  v_wallet_account text;
begin
  perform public.esopay_assert_amount(p_amount_kobo);

  v_wallet := public.esopay_lock_wallet(p_company_id);

  if p_monnify_tx_ref is not null then
    select * into v_tx
    from public.wallet_transactions
    where monnify_transaction_reference = p_monnify_tx_ref;
    if found then
      return v_tx;
    end if;
  end if;

  if v_wallet.status = 'suspended' then
    raise exception 'wallet is suspended';
  end if;

  v_new_balance := v_wallet.balance_kobo + p_amount_kobo;
  if v_new_balance > 500000000 then
    raise exception 'wallet balance cap exceeded';
  end if;

  v_type := case
    when coalesce(p_metadata->>'refund', 'false') = 'true' then 'refund'
    when coalesce(p_metadata->>'cashback', 'false') = 'true' then 'cashback'
    else 'credit'
  end;

  update public.company_wallets
  set balance_kobo = v_new_balance,
      status = case when status = 'pending' then 'active' else status end,
      updated_at = now()
  where id = v_wallet.id;

  insert into public.wallet_transactions (
    company_id, user_id, wallet_id, type, amount_kobo, balance_after_kobo, status,
    monnify_transaction_reference, monnify_payment_reference, narration, metadata, idempotency_key
  ) values (
    v_wallet.company_id,
    v_wallet.user_id,
    v_wallet.id,
    v_type,
    p_amount_kobo,
    v_new_balance,
    'success',
    p_monnify_tx_ref,
    p_monnify_payment_ref,
    p_narration,
    coalesce(p_metadata, '{}'::jsonb),
    case when p_monnify_tx_ref is not null then 'credit:' || p_monnify_tx_ref else null end
  )
  returning * into v_tx;

  perform public.esopay_ensure_user_liability_account(v_wallet);
  v_wallet_account := 'wallet:' || v_wallet.id::text;
  v_journal_key := 'journal:credit:' || coalesce(p_monnify_tx_ref, v_tx.id::text);

  if v_type = 'cashback' then
    perform public.esopay_post_journal(
      v_journal_key, 'cashback', v_tx.id, v_wallet.user_id, p_narration, p_metadata,
      jsonb_build_array(
        jsonb_build_object('account', 'platform:cashback_expense', 'direction', 'debit', 'amount_kobo', p_amount_kobo),
        jsonb_build_object('account', v_wallet_account, 'direction', 'credit', 'amount_kobo', p_amount_kobo)
      )
    );
  elsif v_type = 'refund' then
    perform public.esopay_post_journal(
      v_journal_key, 'refund', v_tx.id, v_wallet.user_id, p_narration, p_metadata,
      jsonb_build_array(
        jsonb_build_object('account', 'platform:provider_clearing', 'direction', 'debit', 'amount_kobo', p_amount_kobo),
        jsonb_build_object('account', v_wallet_account, 'direction', 'credit', 'amount_kobo', p_amount_kobo)
      )
    );
  else
    perform public.esopay_post_journal(
      v_journal_key, 'wallet_credit', v_tx.id, v_wallet.user_id, p_narration, p_metadata,
      jsonb_build_array(
        jsonb_build_object('account', 'platform:settlement_cash', 'direction', 'debit', 'amount_kobo', p_amount_kobo),
        jsonb_build_object('account', v_wallet_account, 'direction', 'credit', 'amount_kobo', p_amount_kobo)
      )
    );
  end if;

  return v_tx;
end;
$$;

-- ─── Wallet debit (lock first, then idempotency) ─────────────────────────────

create or replace function public.esopay_debit_wallet(
  p_company_id uuid,
  p_amount_kobo bigint,
  p_type text,
  p_monnify_payment_ref text,
  p_narration text default null,
  p_metadata jsonb default '{}'::jsonb,
  p_idempotency_key text default null
)
returns public.wallet_transactions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet public.company_wallets;
  v_tx public.wallet_transactions;
  v_new_balance bigint;
  v_wallet_account text;
  v_journal_key text;
  v_type text;
begin
  perform public.esopay_assert_amount(p_amount_kobo);

  v_wallet := public.esopay_lock_wallet(p_company_id);

  if p_idempotency_key is not null then
    select * into v_tx
    from public.wallet_transactions
    where idempotency_key = p_idempotency_key;
    if found then
      return v_tx;
    end if;
  end if;

  if v_wallet.status = 'suspended' then
    raise exception 'wallet is suspended';
  end if;

  if v_wallet.balance_kobo < p_amount_kobo then
    raise exception 'insufficient wallet balance' using errcode = 'P0001';
  end if;

  v_new_balance := v_wallet.balance_kobo - p_amount_kobo;
  v_type := coalesce(p_type, 'debit');

  update public.company_wallets
  set balance_kobo = v_new_balance, updated_at = now()
  where id = v_wallet.id;

  insert into public.wallet_transactions (
    company_id, user_id, wallet_id, type, amount_kobo, balance_after_kobo, status,
    monnify_payment_reference, narration, metadata, idempotency_key
  ) values (
    v_wallet.company_id,
    v_wallet.user_id,
    v_wallet.id,
    v_type,
    p_amount_kobo,
    v_new_balance,
    'success',
    p_monnify_payment_ref,
    p_narration,
    coalesce(p_metadata, '{}'::jsonb),
    p_idempotency_key
  )
  returning * into v_tx;

  perform public.esopay_ensure_user_liability_account(v_wallet);
  v_wallet_account := 'wallet:' || v_wallet.id::text;
  v_journal_key := 'journal:debit:' || coalesce(p_idempotency_key, v_tx.id::text);

  perform public.esopay_post_journal(
    v_journal_key, 'wallet_debit', v_tx.id, v_wallet.user_id, p_narration, p_metadata,
    jsonb_build_array(
      jsonb_build_object('account', v_wallet_account, 'direction', 'debit', 'amount_kobo', p_amount_kobo),
      jsonb_build_object('account', 'platform:provider_clearing', 'direction', 'credit', 'amount_kobo', p_amount_kobo)
    )
  );

  return v_tx;
end;
$$;

create or replace function public.esopay_refund_wallet(
  p_scope_id uuid,
  p_amount_kobo bigint,
  p_refund_ref text,
  p_payment_ref text default null,
  p_narration text default 'Wallet refund',
  p_metadata jsonb default '{}'::jsonb
)
returns public.wallet_transactions
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_refund_ref is null or length(trim(p_refund_ref)) = 0 then
    raise exception 'refund reference required';
  end if;

  return public.esopay_credit_wallet(
    p_scope_id,
    p_amount_kobo,
    p_refund_ref,
    p_payment_ref,
    p_narration,
    coalesce(p_metadata, '{}'::jsonb) || jsonb_build_object('refund', true)
  );
end;
$$;

create or replace function public.esopay_credit_cashback(
  p_scope_id uuid,
  p_amount_kobo bigint,
  p_cashback_ref text,
  p_payment_ref text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns public.wallet_transactions
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_amount_kobo is null or p_amount_kobo <= 0 then
    return null;
  end if;
  return public.esopay_credit_wallet(
    p_scope_id,
    p_amount_kobo,
    p_cashback_ref,
    p_payment_ref,
    'Cashback',
    coalesce(p_metadata, '{}'::jsonb) || jsonb_build_object('cashback', true)
  );
end;
$$;

create or replace function public.esopay_post_success_economics(
  p_scope_id uuid,
  p_payment_ref text,
  p_fee_kobo bigint,
  p_cashback_kobo bigint,
  p_provider_cost_kobo bigint,
  p_monnify_cost_kobo bigint,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet public.company_wallets;
  v_wallet_account text;
  v_lines jsonb := '[]'::jsonb;
begin
  v_wallet := public.esopay_lock_wallet(p_scope_id);
  perform public.esopay_ensure_user_liability_account(v_wallet);
  v_wallet_account := 'wallet:' || v_wallet.id::text;

  if coalesce(p_fee_kobo, 0) > 0 then
    -- Fee was included in the original debit to provider_clearing; reclass to revenue.
    v_lines := v_lines || jsonb_build_array(
      jsonb_build_object('account', 'platform:provider_clearing', 'direction', 'debit', 'amount_kobo', p_fee_kobo),
      jsonb_build_object('account', 'platform:fee_revenue', 'direction', 'credit', 'amount_kobo', p_fee_kobo)
    );
  end if;

  if coalesce(p_provider_cost_kobo, 0) > 0 then
    v_lines := v_lines || jsonb_build_array(
      jsonb_build_object('account', 'platform:provider_cost', 'direction', 'debit', 'amount_kobo', p_provider_cost_kobo),
      jsonb_build_object('account', 'platform:settlement_cash', 'direction', 'credit', 'amount_kobo', p_provider_cost_kobo)
    );
  end if;

  if coalesce(p_monnify_cost_kobo, 0) > 0 then
    v_lines := v_lines || jsonb_build_array(
      jsonb_build_object('account', 'platform:monnify_cost', 'direction', 'debit', 'amount_kobo', p_monnify_cost_kobo),
      jsonb_build_object('account', 'platform:settlement_cash', 'direction', 'credit', 'amount_kobo', p_monnify_cost_kobo)
    );
  end if;

  if jsonb_array_length(v_lines) > 0 then
    perform public.esopay_post_journal(
      'journal:success-econ:' || p_payment_ref,
      'success_economics',
      null,
      v_wallet.user_id,
      'Fee and cost recognition',
      p_metadata,
      v_lines
    );
  end if;

  if coalesce(p_cashback_kobo, 0) > 0 then
    perform public.esopay_credit_cashback(
      p_scope_id,
      p_cashback_kobo,
      'cashback-' || p_payment_ref,
      p_payment_ref,
      p_metadata
    );
  end if;
end;
$$;

-- ─── Rate limit consume ──────────────────────────────────────────────────────

create or replace function public.esopay_consume_rate_limit(
  p_subject text,
  p_bucket text,
  p_max integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  delete from public.eso_pay_rate_limits
  where created_at < now() - make_interval(secs => greatest(p_window_seconds * 4, 3600));

  insert into public.eso_pay_rate_limits (subject, bucket)
  values (p_subject, p_bucket);

  select count(*) into v_count
  from public.eso_pay_rate_limits
  where subject = p_subject
    and bucket = p_bucket
    and created_at >= now() - make_interval(secs => p_window_seconds);

  return v_count <= p_max;
end;
$$;

-- ─── PIN lockout helpers ─────────────────────────────────────────────────────

create or replace function public.esopay_pin_record_failure(p_user_id uuid)
returns public.eso_pay_transaction_pins
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.eso_pay_transaction_pins;
begin
  update public.eso_pay_transaction_pins
  set failed_attempts = failed_attempts + 1,
      locked_until = case
        when failed_attempts + 1 >= 5 then now() + interval '15 minutes'
        else locked_until
      end,
      updated_at = now()
  where user_id = p_user_id
  returning * into v_row;

  if not found then
    raise exception 'pin not set';
  end if;
  return v_row;
end;
$$;

create or replace function public.esopay_pin_record_success(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.eso_pay_transaction_pins
  set failed_attempts = 0,
      locked_until = null,
      updated_at = now()
  where user_id = p_user_id;
end;
$$;

-- ─── Admin reporting ─────────────────────────────────────────────────────────

create or replace function public.esopay_admin_financial_summary(
  p_from timestamptz,
  p_to timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gross bigint;
  v_fees bigint;
  v_cashback bigint;
  v_provider_cost bigint;
  v_monnify_cost bigint;
  v_wallet_liability bigint;
  v_ledger_liability bigint;
begin
  select coalesce(sum(amount_kobo), 0) into v_gross
  from public.utility_purchases
  where payment_state = 'SUCCESS'
    and created_at >= p_from and created_at < p_to;

  select coalesce(sum(fee_kobo), 0),
         coalesce(sum(cashback_kobo), 0),
         coalesce(sum(provider_cost_kobo), 0),
         coalesce(sum(monnify_cost_kobo), 0)
    into v_fees, v_cashback, v_provider_cost, v_monnify_cost
  from public.utility_purchases
  where payment_state = 'SUCCESS'
    and created_at >= p_from and created_at < p_to;

  select coalesce(sum(balance_kobo), 0) into v_wallet_liability
  from public.company_wallets;

  select coalesce(sum(
    case when l.direction = 'credit' then l.amount_kobo else -l.amount_kobo end
  ), 0) into v_ledger_liability
  from public.eso_pay_journal_lines l
  join public.eso_pay_ledger_accounts a on a.id = l.account_id
  where a.kind = 'liability';

  return jsonb_build_object(
    'from', p_from,
    'to', p_to,
    'gross_volume_kobo', v_gross,
    'fee_revenue_kobo', v_fees,
    'cashback_paid_kobo', v_cashback,
    'provider_cost_kobo', v_provider_cost,
    'monnify_cost_kobo', v_monnify_cost,
    'net_margin_kobo', v_fees - v_cashback - v_provider_cost - v_monnify_cost,
    'wallet_liabilities_kobo', v_wallet_liability,
    'ledger_liability_kobo', v_ledger_liability,
    'liability_delta_kobo', v_wallet_liability - v_ledger_liability,
    'liability_invariant_holds', v_wallet_liability = v_ledger_liability
  );
end;
$$;

create or replace function public.esopay_is_admin(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = p_user_id
      and role in ('SUPER_ADMIN', 'ORG_ADMIN')
  );
$$;

-- ─── Privilege lockdown ──────────────────────────────────────────────────────

revoke all on function public.esopay_credit_wallet(uuid, bigint, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.esopay_debit_wallet(uuid, bigint, text, text, text, jsonb, text) from public, anon, authenticated;
revoke all on function public.esopay_refund_wallet(uuid, bigint, text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.esopay_credit_cashback(uuid, bigint, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.esopay_post_success_economics(uuid, text, bigint, bigint, bigint, bigint, jsonb) from public, anon, authenticated;
revoke all on function public.esopay_lock_wallet(uuid) from public, anon, authenticated;
revoke all on function public.esopay_ensure_user_liability_account(public.company_wallets) from public, anon, authenticated;
revoke all on function public.esopay_post_journal(text, text, uuid, uuid, text, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.esopay_consume_rate_limit(text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.esopay_pin_record_failure(uuid) from public, anon, authenticated;
revoke all on function public.esopay_pin_record_success(uuid) from public, anon, authenticated;
revoke all on function public.esopay_admin_financial_summary(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.esopay_is_admin(uuid) from public, anon, authenticated;
revoke all on function public.record_grid_ledger_entry(uuid, uuid, text, bigint, numeric, text, jsonb) from public, anon, authenticated;

grant execute on function public.esopay_credit_wallet(uuid, bigint, text, text, text, jsonb) to service_role;
grant execute on function public.esopay_debit_wallet(uuid, bigint, text, text, text, jsonb, text) to service_role;
grant execute on function public.esopay_refund_wallet(uuid, bigint, text, text, text, jsonb) to service_role;
grant execute on function public.esopay_credit_cashback(uuid, bigint, text, text, jsonb) to service_role;
grant execute on function public.esopay_post_success_economics(uuid, text, bigint, bigint, bigint, bigint, jsonb) to service_role;
grant execute on function public.esopay_lock_wallet(uuid) to service_role;
grant execute on function public.esopay_ensure_user_liability_account(public.company_wallets) to service_role;
grant execute on function public.esopay_post_journal(text, text, uuid, uuid, text, jsonb, jsonb) to service_role;
grant execute on function public.esopay_consume_rate_limit(text, text, integer, integer) to service_role;
grant execute on function public.esopay_pin_record_failure(uuid) to service_role;
grant execute on function public.esopay_pin_record_success(uuid) to service_role;
grant execute on function public.esopay_admin_financial_summary(timestamptz, timestamptz) to service_role;
grant execute on function public.esopay_is_admin(uuid) to service_role;
grant execute on function public.record_grid_ledger_entry(uuid, uuid, text, bigint, numeric, text, jsonb) to service_role;

revoke all on table public.eso_pay_transaction_pins from public, anon, authenticated;
revoke all on table public.eso_pay_webhook_events from public, anon, authenticated;
revoke all on table public.eso_pay_journals from public, anon, authenticated;
revoke all on table public.eso_pay_journal_lines from public, anon, authenticated;
revoke all on table public.eso_pay_ledger_accounts from public, anon, authenticated;
revoke all on table public.eso_pay_rate_limits from public, anon, authenticated;
revoke all on table public.eso_pay_admin_audit from public, anon, authenticated;

grant select on table public.eso_pay_fee_rules to authenticated, service_role;
grant all on table public.eso_pay_fee_rules to service_role;
grant all on table public.eso_pay_transaction_pins to service_role;
grant all on table public.eso_pay_webhook_events to service_role;
grant all on table public.eso_pay_journals to service_role;
grant all on table public.eso_pay_journal_lines to service_role;
grant all on table public.eso_pay_ledger_accounts to service_role;
grant all on table public.eso_pay_rate_limits to service_role;
grant all on table public.eso_pay_admin_audit to service_role;

-- Backfill opening liability journals so wallet balances reconcile to the ledger.
do $$
declare
  v_wallet public.company_wallets;
  v_account text;
begin
  for v_wallet in select * from public.company_wallets where balance_kobo > 0
  loop
    perform public.esopay_ensure_user_liability_account(v_wallet);
    v_account := 'wallet:' || v_wallet.id::text;
    perform public.esopay_post_journal(
      'journal:opening:' || v_wallet.id::text,
      'opening_balance',
      null,
      v_wallet.user_id,
      'Opening wallet liability backfill',
      jsonb_build_object('backfill', true),
      jsonb_build_array(
        jsonb_build_object('account', 'platform:settlement_cash', 'direction', 'debit', 'amount_kobo', v_wallet.balance_kobo),
        jsonb_build_object('account', v_account, 'direction', 'credit', 'amount_kobo', v_wallet.balance_kobo)
      )
    );
  end loop;
end $$;
