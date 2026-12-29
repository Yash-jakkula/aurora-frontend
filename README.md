# Aurora Frontend

Production-ready React frontend for the Aurora business application platform. It covers the complete backend surface: authentication and tenant onboarding, metadata-driven objects and records, workflows and approvals, configuration proposals and snapshots, templates and data import, finance and billing, content/sites/media, customer portal, integrations and payment checkouts, dashboards/search/assistant, notifications, and administration (team, roles, sharing, audit).

The existing Vite scaffold in `../aurora/web` was left untouched; this is a standalone application in `D:\projects\aurora-frontend`.

## Tech Stack

- **React 19** + **TypeScript 7** (strict mode)
- **Vite 8** for dev server and production builds
- **react-router-dom 7** for routing and route guards
- **@tanstack/react-query 5** for server state, caching, refetching and mutations
- **lucide-react** icons and a custom CSS design system in `src/styles.css`
- **Vitest + jsdom + Testing Library + user-event** for unit/component tests
- **Playwright** (system Chrome) for end-to-end tests against the live backend
- **oxlint** for linting

## Quick Start

Prerequisites:

- Node.js 20+ and npm (developed and verified on Node 24 / npm 11)
- Aurora backend running at `http://localhost:5015` with PostgreSQL available

```powershell
cd D:\projects\aurora-frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173`. In development, Vite proxies `/api`, `/auth` and `/health` to `AURORA_API_URL` (default `http://localhost:5015`), so no CORS configuration is needed locally.

To start the backend from the sibling repository:

```powershell
cd D:\projects\aurora
$env:ASPNETCORE_ENVIRONMENT = 'Development'
dotnet run --project src\Aurora.Api\Aurora.Api.csproj --urls http://localhost:5015
```

## Environment Variables

The Vite client reads build-time variables from `.env` files or the shell (see `.env.example`):

| Variable | Used by | Default | Purpose |
|---|---|---|---|
| `VITE_API_BASE_URL` | Browser bundle | empty | Absolute API origin when the browser calls the API cross-origin (e.g. `https://api.aurora.example.com`). Leave empty to use same-origin/proxied requests. |
| `AURORA_API_URL` | Vite dev/preview proxy | `http://localhost:5015` | Server-side proxy target for `/api`, `/auth` and `/health`. |
| `AURORA_E2E_BASE_URL` | Playwright | `http://localhost:5173` | Base URL that E2E tests drive (can point at the preview server). |
| `AURORA_E2E_CHANNEL` | Playwright | `chrome` | Browser channel used for E2E (system Chrome by default). |

Server-side CORS on the Aurora API is opt-in:

```json
{
  "Cors": {
    "AllowedOrigins": ["https://app.aurora.example.com"]
  }
}
```

or via environment variable `Cors__AllowedOrigins__0=https://app.aurora.example.com`. When the frontend and API share an origin (or go through the Vite/reverse proxy) CORS is not required.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the Vite development server with API proxy. |
| `npm run build` | Type-check with `tsc -b` and build production assets into `dist/`. |
| `npm run preview` | Serve the production build with the same API proxy (default port 4173). |
| `npm run lint` | Lint `src` with oxlint. |
| `npm run typecheck` | Run TypeScript project build checks. |
| `npm test` | Run Vitest unit/component tests once. |
| `npm run test:watch` | Run Vitest in watch mode. |
| `npm run test:e2e` | Run Playwright E2E tests (requires backend + dev or preview server). |

## Feature Coverage and Routes

Public routes: `/login`, `/register`, `/verify-email`, `/reset-password`.

Authenticated staff routes (wrapped in `AppShell`):

- **Workspace**: `/dashboard` (management, finance and sales tabs with explainable metrics and Ask panel), `/assistant`, `/search`, `/objects`, `/records`, `/records/:objectName`, `/records/:objectName/:recordId`
- **Automation**: `/workflows`, `/workflows/runs/:runId`, `/approvals`, `/proposals`, `/templates`, `/import`
- **Finance**: `/finance`, `/finance/invoices`, `/finance/payments`, `/finance/expenses`, `/finance/vendors`, `/billing`, `/billing/runs/:runId`
- **Content**: `/content` (documents), `/sites`, `/media`
- **Customer portal**: `/portal`, `/portal/invite/:inviteId`
- **Connect**: `/connect/connections`, `/connect/webhooks`, `/connect/api-clients`, `/connect/checkouts`
- **Administration**: `/team`, `/roles`, `/sharing`, `/audit`, `/notifications`

Additional behaviors:

- Portal users are routed to `/portal` and cannot open staff routes.
- Route permissions are enforced with `Guard` and the same permission keys used by the backend; unauthorized screens show an accessible "Access restricted" page rather than failing API calls.
- Owner/Admin/System roles receive the `*` wildcard; prefix wildcards such as `invoices.*` are supported when resolving role permissions.
- Session token and expiry are stored in `localStorage` under `aurora.session`. A 401 on an authenticated request dispatches `aurora:unauthorized`, which clears the session and React Query cache and shows an expiry toast. A timer also logs out when the session expires.
- All pages use shared loading, empty, error and confirmation states (`ErrorBanner`, `EmptyState`, `Spinner`, `Modal`, `ConfirmDialog`, toasts) and show API error messages directly.
- Public/preview API calls (`publishedDocument`, `contentFile`, `sites`, `mediaContent`) include the bearer token when available so authenticated local previews work while anonymous public access remains intact.

## Backend-Aligned Behavior

A few flows are constrained by the backend API contract and are handled explicitly rather than faked:

- **Templates**: the templates API exposes metadata patches and an installation preview, not a direct metadata writer. The UI lets users inspect/copy YAML and patches and directs installation through the governed proposal pipeline (create, review, publish, snapshot/rollback).
- **Import**: CSV/XLSX files are base64-encoded, previewed with column mappings, and committed through the import API; results link to the affected object records.
- **Billing**: billing runs start in `review`; items can be included/excluded, approved or rejected, and invoices generated from the run. Payment responses reflect invoice status while stored payment rows remain `recorded`.
- **Command palette**: the backend command endpoint is dry-run (`executed=false`); results are presented as navigable suggestions, not executed actions.
- **Site drafts**: draft content is tracked locally per tenant under `aurora.<tenantId>.content.siteDrafts` because the site content API only persists published content.
- **Staff portal invitations**: the API supports create, revoke and accept but not list; pending/revoked invitations are tracked locally per tenant under `aurora.<tenantId>.portal.invites`. Portal users see real profile, invoices and checkouts from the API.
- **Vendor bills**: the finance API supports bill creation but has no bill list/update/delete endpoints, so created bills are listed for the current session alongside persisted vendors.

## Testing

### Unit and Component Tests

```powershell
npm test
```

62 tests across 9 files cover:

- `src/api/client.test.ts`: query building, auth headers, JSON/text/blob/204 handling, FormData uploads, error extraction, 401 event dispatch, network errors and abort handling
- `src/auth/AuthContext.test.tsx`: session restore, identity/roles/permission resolution, portal detection, expired sessions, login/logout cache clearing, unauthorized handling, identity refresh
- `src/pages/auth/LoginPage.test.tsx`: validation, API error display, staff/portal routing, return-to-origin navigation
- `src/App.test.tsx`: unauthenticated redirects, permission guards, 404, portal-user redirect, authenticated auth-screen redirect, permission-filtered dashboard shortcuts
- `src/components/ui.test.tsx`: buttons, fields, banners, JSON/notice components, tabs, checkboxes, copy button, modals, confirm dialogs, error boundary
- `src/lib/*.test.ts`: permissions, formatting (money/date/status/base64/JSON), storage/recent items, backend-link mapping

### End-to-End Tests

With the backend healthy at `http://localhost:5015` and the Vite dev server on `http://127.0.0.1:5173`:

```powershell
npm run test:e2e
```

13 Playwright tests in 10 specs (`e2e/`) exercise the real UI against the live API through the Vite proxy. Each test registers an isolated tenant (except the flow that tests registration through the UI) and covers:

- Authentication: route protection, UI registration/verification/login, email verification and password reset with the static code `123456`
- Workspace: dashboard tabs, Ask Aurora, search, command palette, engine records (create/filter/detail/actions/attachments/edit/archive)
- Finance: overview, invoices, payments, expenses, vendors and bills
- Billing & content: billing source setup, run review, exclude/include, invoice generation; documents, sites and media uploads
- Connect: connections test, webhook secret + deliveries pause/resume/enqueue, API client create/revoke, checkout create/lookup
- Administration: team onboarding/filtering, role permission editing, sharing defaults/grants/rules/field permissions/access explanation, audit filters, notifications
- Import & templates: template patch/manifest/preview tabs, installation preview, CSV preview/mapping/commit and verification of imported records
- Proposals: object proposal create/review/approve/publish, rejection, snapshot viewer, rollback and versioning
- Workflows & approvals: definition create/edit, start run on a seeded record, approval inbox filter/approve, run detail tracking, reject, run lookup by id
- Customer portal: staff invitation create/copy link/revoke, PortalUser onboarding and acceptance, scoped invoice visibility, Razorpay checkout, portal error handling before acceptance

To run E2E against the production preview build:

```powershell
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
$env:AURORA_E2E_BASE_URL = 'http://127.0.0.1:4173'
npm run test:e2e
```

Test artifacts are written to `test-results/` (traces and screenshots are retained only on failure).

## Production Build and Deployment

```powershell
npm run build
npm run preview
```

`npm run build` emits static assets to `dist/`. Deploy `dist/` behind any static host or reverse proxy with SPA fallback to `index.html`.

Two deployment topologies are supported:

1. **Same-origin / reverse proxy (recommended)**: serve `dist/` and proxy `/api`, `/auth` and `/health` to the Aurora API. Leave `VITE_API_BASE_URL` empty. The Vite preview server already implements this proxy for local verification.
2. **Separate API origin**: set `VITE_API_BASE_URL=https://api.example.com` at build time and configure `Cors:AllowedOrigins` on the backend for the frontend origin.

Because Vite inlines `VITE_API_BASE_URL` at build time, changing it requires a rebuild.

## Project Structure

```text
src/
  api/         typed API client (request, ApiError, session), Aurora API wrappers, shared contracts
  auth/        AuthProvider/useAuth (session, identity, roles, permissions, logout/expiry)
  components/  shared UI primitives (ui.tsx), Modal/ConfirmDialog, ErrorBoundary, AskPanel,
               ApprovalDecision, RecordFormModal, AppShell and route guards
  context/     ToastProvider
  lib/         permissions, storage, formatting, backend-link mapping
  pages/       route-level screens grouped by domain (auth, engine, workflows, proposals,
               templates, import, finance, billing, content, portal, connect, admin, workspace)
  test/        Vitest setup
  App.tsx      route table and guards
  main.tsx     application bootstrap (QueryClient, ToastProvider, BrowserRouter, AuthProvider)
  styles.css   design system and responsive layout
e2e/           Playwright specs and API/UI helpers
```

## Backend Coordination Notes

While wiring and verifying the frontend against the live API, three backend fixes were made in the sibling `D:\projects\aurora` repository:

- `ContentEndpoints.cs`: added `.DisableAntiforgery()` to the media upload endpoint so POST `/api/v1/media/` works for bearer-authenticated API clients (previously returned an antiforgery metadata error).
- `ImportValidator.cs`: duplicate detection for in-file rows now keys on field name plus value, preventing distinct records that share an empty/optional value from being incorrectly skipped during commit.
- `Program.cs` / `appsettings.json`: added optional `Cors:AllowedOrigins` configuration (empty by default) to support separately hosted frontend deployments.
