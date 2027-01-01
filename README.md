# VyaparCheque

VyaparCheque is an account-isolated business cheque register, bank-balance cashflow monitor, party ledger, and reconciliation reporting web application.

## Key Capabilities

- **Cashflow Overview**: Real-time bank balance coverage in two explicit modes — **Day + overdue** and cumulative **Through date** ("No inflows assumed") — synchronized with an interactive 14-day payout strip, overdue action queue, and explicit balance confirmation timestamp (`balance_confirmed_at`).
- **Pending & Cleared Registers**: Search, multi-basis date filtering (`Cheque Date`, `Issue Date`, `Cleared Date`), reversed range validation, sorting, batch clearing (up to 200 cheques per request with partial-conflict reporting), and on-demand compressed cheque leaf photos.
- **Reconciliation & Audit Controls**: Optimistic concurrency control (`updated_at`), client `operationId` replay protection for creates, server-enforced status consistency constraints, immutable `cheque_events` audit history, and soft archiving/voiding with recorded reasons.
- **Party Ledger & Statements**: Payee exposure breakdown, printable A4 statements, and formula-safe CSV exports with embedded scope and date-basis metadata.

## Architecture

- **Frontend (`src/`)**: React 19, TypeScript, Tailwind CSS v4, and Vite. Authenticated workspace code is lazy-loaded (`src/components/AuthenticatedWorkspace.tsx`) behind session resolution.
- **Shared Domain Rules (`shared/ledgerRules.ts`)**: Single source of truth for strict UTC calendar validation, `bigint` paise currency parsing (`numeric(14,2)` ceiling `999,999,999,999.99`), status metadata normalization, and date-basis helpers imported by both client and API routes.
- **API Routes (`api/`, `server/`)**: Vercel Node.js ESM serverless functions communicating with Supabase via `@supabase/ssr` HTTP-only cookies and calling `SECURITY INVOKER` Postgres RPCs (`get_ledger_summary`, `save_cheque_with_event`, `bulk_transition_cheques`, `archive_cheque_with_event`).
- **Database (`supabase/migrations/`)**: Versioned PostgreSQL migrations with Row-Level Security across `profiles`, `cheques`, and `cheque_events`.

## Environment Variables

Configure `.env.local` for local development (and Vercel Environment Variables for deployments). See `.env.example`:

- `SUPABASE_URL` — Supabase project URL (server-side only; never exposed with `VITE_`)
- `SUPABASE_PUBLISHABLE_KEY` — Supabase publishable/anon key used server-side with cookie sessions

## Database Setup & Migrations

SQL migrations are stored in chronological order under `supabase/migrations/`:

1. `20261231111926_create_user_profiles_and_cheques.sql` — Base `profiles` and `cheques` tables, RLS policies, and `updated_at` triggers.
2. `20270101064424_add_balance_prompt_date_to_profiles.sql` — Daily opening balance prompt tracking column.
3. `20270101065743_add_has_photo_to_cheques.sql` — Generated `has_photo` column so list queries omit image bytes.
4. `20270101100000_ledger_integrity_audit_and_scale.sql` — `balance_confirmed_at`, `operation_id`, `archived_at`, `void_reason`, `cheque_events`, status consistency `CHECK` constraints, keyset index, and atomic RPCs.

Apply all migrations in order to any fresh Supabase or PostgreSQL project before deploying the app.

## Running Locally & Quality Checks

```bash
npm ci
npm run lint
npm test
npm run build
npm run dev
```

## Synthetic Verification & Backup Restore Rehearsal

1. **Automated Suite (`npm test`)**: Runs unit and store/API integration checks covering integer-paise arithmetic across 10,000 exact-funding combinations, strict leap-date validation, `numeric(14,2)` ceiling checks, `>= 1,001`-row pagination completeness, `clearedDate` vs `chequeDate` monthly reporting reconciliation, runtime JSON validation, conflict handling, and CSV sanitization.
2. **Staging Restore Rehearsal**:
   - Export a staging snapshot (`pg_dump` or Supabase branch/backup snapshot) containing synthetic `profiles`, `cheques` (with compressed `photo_data_url` payloads), and `cheque_events`.
   - Restore into an isolated staging database (`psql` / Supabase restore) and re-run migrations in `supabase/migrations/`.
   - Sign in on staging and verify row counts match `get_ledger_summary()`, audit events appear in `ChequeDetailModal`, and cheque leaf images load via `GET /api/cheques?id=<uuid>`.
