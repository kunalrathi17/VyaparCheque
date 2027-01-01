<div align="center">

<img src="./public/favicon.svg" alt="VyaparCheque logo" width="60" height="60" />

# VyaparCheque

**Account-isolated cheque register, exact-paise cashflow coverage, party exposure ledger, and audit-safe reconciliation.**

[![CI](https://github.com/kunalrathi17/VyaparCheque/actions/workflows/ci.yml/badge.svg)](https://github.com/kunalrathi17/VyaparCheque/actions/workflows/ci.yml)
![React 19](https://img.shields.io/badge/React-19-264182?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-7.x-264182?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-0F172A?style=flat-square&logo=tailwindcss&logoColor=white)
![Supabase SSR](https://img.shields.io/badge/Supabase-Postgres_%2B_RLS-15803D?style=flat-square&logo=supabase&logoColor=white)
![Vercel Functions](https://img.shields.io/badge/Vercel-Node_ESM-111827?style=flat-square&logo=vercel&logoColor=white)

[Features](#key-capabilities) · [Architecture](#architecture) · [Financial & Security Controls](#financial-accuracy--security-controls) · [API Routes](#api-reference) · [Local Setup](#getting-started) · [Tests](#automated-verification--restore-rehearsal)

</div>

---

## Why VyaparCheque?

Businesses issuing post-dated and due cheques need one clear answer every morning: **does the current bank balance cover what is due today, overdue, or scheduled over the coming days — without silent rounding drift or stale data?**

VyaparCheque pairs a fast, mobile-first cheque ledger with strict PostgreSQL integrity, cookie-isolated server routes, and reconciliation workflows designed to keep every rupee traceable back to the underlying cheques.

---

## Key Capabilities

| Area | What It Does |
| :--- | :--- |
| **Cashflow Overview** | Synchronized **Bank Balance Coverage** and **14-Day Daily Payout Strip**, toggleable between **Day + overdue** and cumulative **Through date** (*No inflows assumed*). Promotes balance decision and overdue triage above summaries on mobile viewports. |
| **Explicit Balance Confirmation** | Daily opening-balance modal once per day (`balance_prompt_date`), inline edit, and one-click **Confirm** unchanged balance recording a dedicated `balance_confirmed_at` timestamp. |
| **Clearance Reconciliation** | Marking single or bulk cheques cleared prompts whether the debit is already reflected in your saved balance or should deduct from it atomically inside Postgres. |
| **Pending & Cleared Registers** | Search across cheque numbers, payees, notes, and bounce memos; filter by **`Cheque Date`**, **`Issue Date`**, or **`Cleared Date`**; sort by leaf number, date, or amount; and batch-clear up to **200 cheques** per request with partial-conflict retention. |
| **Fast Entry & Leaf Photos** | Slide-over entry drawer with next cheque-number suggestion, duplicate warning, payee autocomplete, and client-side compressed JPG/PNG/WebP leaf photo upload loaded strictly on demand (`has_photo`). |
| **Party Ledger & Statements** | Payee-wise issued/cleared/pending/bounced breakdown with a slide-over cheque history drawer, printable A4 statements, and formula-safe UTF-8 CSV exports carrying active date-basis and range metadata. |
| **Immutable Audit & Voiding** | Every create, update, status transition, and archive/void records an immutable row in `cheque_events` in the same Postgres transaction, viewable inside the cheque detail modal. |

---

## Architecture

```mermaid
flowchart LR
  subgraph Client["React 19 + Vite Client (src/)"]
    Auth["AuthPage (main landmark)"]
    WS["Lazy AuthenticatedWorkspace"]
    Hook["useChequeLedger (LedgerState + versioning)"]
    Store["chequeStore (runtime JSON validation)"]
    Auth -->|login / Google OAuth| Hook
    WS --> Hook --> Store
  end

  subgraph Shared["Shared Domain Contract (shared/)"]
    Rules["ledgerRules.ts (bigint paise, UTC dates, status transitions)"]
  end

  subgraph Server["Vercel Node ESM Functions (api/ + server/)"]
    AuthAPI["/api/auth/* (session cookies)"]
    LedgerAPI["/api/ledger (GET paged + summary, PATCH balance/profile)"]
    ChequesAPI["/api/cheques (GET photo/page, POST save, PATCH bulk, DELETE archive)"]
  end

  subgraph DB["Supabase PostgreSQL + Auth"]
    RLS["RLS Tables: profiles, cheques, cheque_events"]
    RPC["SECURITY INVOKER RPCs: summary, save, bulk_transition, archive"]
  end

  Store -->|same-origin cookies| LedgerAPI
  Store -->|same-origin cookies| ChequesAPI
  Auth -->|same-origin cookies| AuthAPI
  Client -.-> Rules
  Server -.-> Rules
  LedgerAPI --> RLS
  LedgerAPI --> RPC
  ChequesAPI --> RLS
  ChequesAPI --> RPC
```

- **Code-split guest entry**: [`src/App.tsx`](src/App.tsx) keeps `AuthenticatedWorkspace` behind `React.lazy` with login-intent prefetch so unauthenticated visitors only load the sign-in shell.
- **Shared client/server validation**: [`shared/ledgerRules.ts`](shared/ledgerRules.ts) enforces one currency parser, strict calendar date parser, `DateBasis` selector, and status-field normalizer on both browser and serverless handlers.
- **Accessible dialog management**: [`src/components/useDialogFocus.ts`](src/components/useDialogFocus.ts) maintains a LIFO dialog stack across nested drawers and modals so `Escape` closes only the topmost layer and restores trigger focus.

---

## Financial Accuracy & Security Controls

- **Exact Integer-Paise Accounting**: Monetary parsing, coverage subtraction, and reporting totals run in `bigint` paise up to PostgreSQL's `numeric(14,2)` ceiling (`999,999,999,999.99`) before edge formatting via two cached `Intl.NumberFormat('en-IN')` formatters.
- **No False Clean-Ledger Fallback**: [`useChequeLedger.ts`](src/hooks/useChequeLedger.ts) models `LedgerState` as `idle | loading | failed | ready`. Network failures or malformed `200` JSON responses persist an explicit error panel with **Retry loading** and disable entries/exports instead of showing `₹0`.
- **Pagination Beyond 1,000 Rows**: Initial loads use keyset cursor pagination `(created_at DESC, id DESC)` paired with server-side `get_ledger_summary` aggregates over all non-archived cheques, preventing capped reads from reversing totals or hiding older overdue obligations.
- **Optimistic Concurrency & Idempotency**: Edits and bulk transitions carry `updated_at` version guards (`409 Conflict` returns the latest server row while preserving the user's draft), and creates pass a client `operationId` (`UNIQUE (user_id, operation_id)`) so retries are idempotent.
- **Database State & Soft-Archive Constraints**: PostgreSQL `CHECK` constraints tie `status` strictly to required/excluded dates and bounce reasons, while routine deletions set `archived_at` + `void_reason` with transactional `cheque_events` audit entries.
- **Zero Client Secrets**: `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` live strictly in server-side Node ESM handlers using `@supabase/ssr` HTTP-only cookies. Client bundles never reference `VITE_` credentials, and [`vercel.json`](vercel.json) enforces `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: strict-origin-when-cross-origin`.

---

## Project Structure

```text
VyaparCheque/
├── api/
│   ├── auth/                  # session, signin, signup, signout, password, google, callback
│   ├── cheques.ts             # GET detail/events/page, POST upsert, PATCH bulk transition, DELETE archive
│   └── ledger.ts              # GET paged ledger + server summary, PATCH balance/confirmation/profile
├── server/
│   ├── databaseTypes.ts       # Supabase table & RPC TypeScript definitions
│   └── supabaseServer.ts      # SSR cookie context, profile helper, keyset pager, summary RPC caller
├── shared/
│   └── ledgerRules.ts         # Shared bigint paise math, strict UTC dates, status normalizer, limits
├── src/
│   ├── components/            # Overview, Coverage, Register, Party Ledger, Reports, Accessible Modals
│   ├── hooks/                 # useAuth, useChequeLedger, useChequeSelection, useMediaQuery
│   ├── services/chequeStore.ts# Same-origin API client with runtime response validation
│   ├── types/cheque.ts        # Frontend DTOs & filter/coverage contracts
│   └── utils/                 # Paise-safe cashflow math, CSV export, image compression
├── supabase/migrations/       # Ordered PostgreSQL DDL, RLS policies, constraints & RPCs
├── tests/                     # Node 24 test suite (math, calendar, store validation, ESM API exports)
├── vercel.json                # Function file exclusions & security headers
└── vite.config.ts             # React + Tailwind + local /api/* dev server bridge
```

---

## API Reference

| Method & Route | Purpose |
| :--- | :--- |
| `GET /api/auth/session` | Returns the authenticated user DTO (`{ user }`) or `{ user: null }`. |
| `POST /api/auth/signin`, `signup`, `signout`, `password` | Cookie-backed email auth, disposable-domain rejection, registration, and password reset/recovery. |
| `GET /api/auth/google`, `callback` | Initiates Google OAuth flow and exchanges callback codes securely on the server. |
| `GET /api/ledger` | Returns profile (`bankBalance`, `balanceConfirmedAt`, `lastBalancePromptDate`), first keyset page of cheques, cursor `pagination`, and full-ledger `summary`. |
| `PATCH /api/ledger` | Updates `bankBalance` (recording `balance_confirmed_at`), confirms unchanged balance (`confirmBalance: true`), saves `balancePromptDate`, or updates profile names. |
| `GET /api/cheques?id=<uuid>` | Fetches compressed cheque leaf image (`photoDataUrl`) and recent `cheque_events` audit entries for one cheque. |
| `GET /api/cheques?cursorCreatedAt=...&cursorId=...` | Loads subsequent keyset pages up to `snapshotAt`. |
| `POST /api/cheques` | Creates (idempotent via `operationId`) or updates (optimistically guarded via `expectedUpdatedAt`) a cheque via `save_cheque_with_event`. |
| `PATCH /api/cheques` | Executes narrow status transitions (`cleared`, `bounced`, `cancelled`) for up to 200 cheques via `bulk_transition_cheques`, returning `updatedIds`, `conflicted`, `skippedIds`, and updated balance/summary. |
| `DELETE /api/cheques?id=<uuid>` | Soft-archives/voids a cheque (`archived_at`, `void_reason`) with version check via `archive_cheque_with_event`. |

---

## Database Setup & Migrations

All schema changes are versioned chronologically in [`supabase/migrations/`](supabase/migrations/):

1. [`20261231111926_create_user_profiles_and_cheques.sql`](supabase/migrations/20261231111926_create_user_profiles_and_cheques.sql) — `public.profiles`, `public.cheques`, RLS policies, indexes, and `updated_at` triggers.
2. [`20270101064424_add_balance_prompt_date_to_profiles.sql`](supabase/migrations/20270101064424_add_balance_prompt_date_to_profiles.sql) — Daily opening-balance prompt tracking column.
3. [`20270101065743_add_has_photo_to_cheques.sql`](supabase/migrations/20270101065743_add_has_photo_to_cheques.sql) — Stored generated `has_photo` boolean so list responses omit image payloads.
4. [`20270101100000_ledger_integrity_audit_and_scale.sql`](supabase/migrations/20270101100000_ledger_integrity_audit_and_scale.sql) — `balance_confirmed_at`, `operation_id`, `archived_at`, `void_reason`, `public.cheque_events` audit table + RLS, status/archive `CHECK` constraints, keyset/clearance indexes, and transactional RPCs.

Apply migrations `1` through `4` in order before running the application against a fresh Supabase project, and add your deployment origin(s) (`http://localhost:5173/**` and `https://<your-domain>/**`) to Supabase **Authentication → URL Configuration**.

---

## Getting Started

### Prerequisites

- **Node.js `24+`** (used locally and in CI; `npm test` uses Node's built-in `node:test` runner)
- A **Supabase** project with the migrations above applied

### Installation & Local Development

1. **Clone and install dependencies**
   ```bash
   git clone https://github.com/kunalrathi17/VyaparCheque.git
   cd VyaparCheque
   npm ci
   ```

2. **Configure environment variables**
   Copy [`.env.example`](.env.example) to `.env.local`:
   ```env
   SUPABASE_URL=https://your-project-ref.supabase.co
   SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
   ```
   *(Configure these same two variables in **Vercel → Settings → Environment Variables** for Preview and Production deployments.)*

3. **Run quality checks and start the dev server**
   ```bash
   npm run lint
   npm test
   npm run build
   npm run dev
   ```

---

## Automated Verification & Restore Rehearsal

### CI & Local Checks ([`.github/workflows/ci.yml`](.github/workflows/ci.yml))

| Command | What It Checks |
| :--- | :--- |
| `npm run lint` | Runs `oxlint` across all TypeScript/React source files. |
| `npm test` | Compiles [`tsconfig.test.json`](tsconfig.test.json) to `.tmp-test-build` and runs `node --test` over [`tests/ledgerRulesAndMath.test.ts`](tests/ledgerRulesAndMath.test.ts) and [`tests/storeAndApi.test.ts`](tests/storeAndApi.test.ts) — covering `bigint` paise accuracy across 10,000 exact-funding combinations, strict calendar date validation, `numeric(14,2)` ceiling checks, `>= 1,001`-row aggregate completeness, `clearedDate` vs `chequeDate` reporting parity, runtime payload validation, conflict/idempotency contracts, formula-safe CSV escaping, cached formatter equivalence, and Node ESM API handler exports. |
| `npm run build` | Runs `tsc -b && vite build` to verify client type safety and production bundle compilation. |

### Staging Backup & Restore Rehearsal

1. Export a snapshot (`pg_dump` or Supabase branch/backup) from a synthetic staging ledger containing `profiles`, `cheques` (with compressed `photo_data_url` images), and `cheque_events`.
2. Restore into an isolated staging database and verify all migrations in `supabase/migrations/` are present.
3. Sign in to staging and confirm that `get_ledger_summary` counts match restored rows, `ChequeDetailModal` loads leaf images via `GET /api/cheques?id=<uuid>`, and audit timelines appear under **Audit History**.
