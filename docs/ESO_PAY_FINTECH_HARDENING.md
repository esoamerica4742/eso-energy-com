# Eso Pay fintech hardening — deployment checklist

Apply this after reviewing `supabase/migrations/20261219120000_esopay_fintech_hardening.sql`.

## New / required secrets

| Secret                                                    | Purpose                                                     |
| --------------------------------------------------------- | ----------------------------------------------------------- |
| `MONNIFY_SECRET_KEY`                                      | HMAC-SHA512 webhook verification                            |
| `ESO_PAY_PIN_PEPPER`                                      | Server pepper for salted transaction PIN hashes             |
| `ESO_PAY_CRON_SECRET`                                     | Cron auth for fulfillment, Power Shield, and reconciliation |
| `MONNIFY_API_KEY`, `MONNIFY_CONTRACT_CODE`, `MONNIFY_ENV` | Existing Monnify credentials                                |

`ESO_PAY_PIN_SALT` is accepted as a fallback alias for the pepper.

## Database

1. Apply migrations: `npx supabase db push` (or paste the new SQL file in the SQL editor). Also apply `supabase/migrations/20261227120000_utility_purchase_provider_response.sql` so paid electricity purchases can persist the Monnify payload and recover a missing token.
2. Confirm `esopay_credit_wallet` / `esopay_debit_wallet` / `esopay_refund_wallet` are executable by `service_role` only.
3. Confirm RLS is enabled on wallets, ledger, PIN, webhook, journal, and admin audit tables.
4. Confirm `eso_pay_fee_rules` contains default rows for electricity, airtime, data, tv, betting, water, other, and deposit.
5. Confirm opening-balance journals exist for wallets that already had a positive balance.

## Edge functions

```bash
npx supabase functions deploy monnify-webhook --no-verify-jwt
npx supabase functions deploy eso-pay-api
npx supabase functions deploy eso-pay-reconcile --no-verify-jwt
```

## Cron

Schedule every 1–5 minutes:

```
POST /functions/v1/eso-pay-reconcile
Header: X-Cron-Secret: $ESO_PAY_CRON_SECRET
```

Alternatively: `POST /functions/v1/eso-pay-api/reconciliation/cron` with the same header.

## Client contract changes

- Wallet spend (`POST /utilities/purchase`, `POST /bills/:id/pay`) now requires `transaction_pin` and a stable `idempotency_key`.
- Users must set a PIN first: `POST /wallet/pin` `{ "pin": "2580" }`.
- Preview fees with `POST /utilities/quote`.
- Timeouts return `payment_state: "PENDING"` and must be requeried; they are never treated as success.
- Electricity purchases stay confirming until `token_or_receipt` is stored. `GET /utilities/purchase/status` requeries Monnify (read-only) and backfills the token when it arrives.
- Definitive provider `FAILED` responses refund the wallet atomically.

## Admin

Caller must be `SUPER_ADMIN` or `ORG_ADMIN` on `profiles.role`.

The web console lives at `/admin` and is gated by the same role check. Non-admins see an access-denied state and no finance data is requested.

- `GET /admin/session`
- `GET /admin/finance/summary?from=&to=`
- `GET /admin/transactions?status=&reference=&user=&service=`
- `GET /admin/transactions/stuck`
- `POST /admin/transactions/requery`
- `POST /admin/transactions/refund` (`payment_reference`, `audit_note`)
- `GET /admin/users/search?q=`
- `GET /admin/wallets/:userId/ledger`
- `GET /admin/webhooks?reference=&event_type=`
- `GET /admin/fees/rules`
- `POST /admin/fees/rules`
- `GET /admin/audit?action=`
