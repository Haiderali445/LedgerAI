# LedgerAI.Web — Enterprise B2B Wholesale ERP & POS Client

[![React 18](https://img.shields.io/badge/React-18.3-blue.svg)](https://react.dev/)
[![TypeScript 5.7](https://img.shields.io/badge/TypeScript-5.7-blue.svg)](https://www.typescriptlang.org/)
[![Vite 6](https://img.shields.io/badge/Vite-6.1-purple.svg)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/TailwindCSS-3.4-teal.svg)](https://tailwindcss.com/)

Official React + TypeScript PWA client for **LedgerAI** — multi-tenant B2B wholesale ERP, Point of Sale (POS), FEFO multi-warehouse inventory, `00` Purchase / `01` Sale dual-series invoicing, Customer & Party Ledger, and Ledge AI co-pilot.

---

## 1. Key Modules & Routes

- **Public & Auth:**
  - `/` (`LandingPage`), `/coming-soon` (`SoonToComePage`)
  - `/login` (Company Sign-In), `/register-company` (New Workspace Onboarding), `/staff-login` (Staff Workspace Sign-In), `/platform-login` (Master Platform Sign-In)
- **Operations:**
  - `/pos` — Counter Point of Sale (`PosWorkspacePage`): Product search/quick-add, inline `+ Quick Customer`, horizontal order lines, editable `Payment In (Upfront Paid)` / `Payment Out`, live **Invoice Getting Ready** (`01` Sale / `00` Purchase, Bilty, Transporter, extra charges `FREIGHT_BILTY`, `LABOR_MAZDOORI`, `DELIVERY_OUTBOUND`, `WHT_236G`, `WHT_236H`, `WEIGHING_KANTA`, `KASAR_WAIVER`, `OTHER`), and horizontal **Orders Queue**.
  - `/orders` — Orders Management (`OrdersWorkbenchPage`): KPI cards, `?orderId=` sync with `/pos`, guarded lifecycle actions (`Approve`, `Reject`, `Cancel`, `Delete`), and stock reservation inspection.
  - `/invoices` — Dual-Series Invoicing (`InvoicesWorkbenchPage`): `00` Purchase & `01` Sale creation (`From order` and `Direct invoice`) with live preview, side-split **Thermal 80mm / A4** preview, payments, returns, voids, and `InvoicePrintPreviewModal`.
  - `/catalog/products`, `/catalog/categories`, `/catalog/units` — Product catalog, inline Category & UOM quick-create, JSON syntax validation.
  - `/inventory/stock`, `/inventory/batches`, `/inventory/movements`, `/inventory/warehouses` — Warehouses, trigger-backed stock summary with low-stock cues, FEFO batches, adjustments, and transfers.
- **Finance:**
  - `/accounts`, `/accounts/categories`, `/accounts/ledger`, `/accounts/:id` — Party directory, category breakdown, dedicated Ledger with statement preview/print, CSV export, `Payment In (CREDIT)` / `Payment Out (DEBIT)`, reversal, and FIFO allocation.
  - `/dashboard` — Business & Credit Exposure overview.
- **Intelligence & Governance:**
  - `/command-center` (`/api/metadata`, pending approvals, `/hubs/ledger`), `/ai-ingress`, `/audit`, `/reports`.
  - `/company/dashboard`, `/company/profile`, `/company/channels`, `/company/team`, `/company/permissions`, `/platform`, `/account/security`.

---

## 2. Directory Structure (`src/`)

```text
LedgerAI.Web/
├── public/                     # Static assets & SPA _redirects
├── .env.example                # Local dev env template
├── .env.production.example     # Production env template (Vercel / Netlify)
├── index.html
├── package.json
├── tailwind.config.ts
├── tsconfig.json
├── vercel.json / netlify.toml
└── src/
    ├── app/
    │   ├── layouts/            # AppShell, AuthLayout, CompanyManagementShell, PlatformShell, WorkbenchLayout, MasterDetailLayout, OverviewLayout
    │   ├── App.tsx
    │   ├── providers.tsx       # ErrorBoundary, BrowserRouter, ToastViewport
    │   └── router.tsx
    ├── components/
    │   ├── auth/               # SplitAuthLayout
    │   ├── data-table/         # DataTableShell
    │   ├── feedback/           # EmptyState, LoadingState, StatusPill, ToastViewport
    │   ├── helper/             # ErrorBoundary
    │   ├── landing/            # Public landing sections
    │   ├── navigation/         # ModuleSubTabs, UserAccountMenu
    │   └── ui/                 # Button, Card, Input, Modal, Textarea
    ├── constants/              # permissions.ts, routes.ts, shortcuts.ts, statusMaps.ts
    ├── contracts/
    ├── core/
    │   ├── api/                # apiClient.ts + endpoints/* (accounts, aiChat, audit, auth, catalog, company, inventory, invoices, metadata, orders, users)
    │   ├── auth/               # authStore.ts, ProtectedRoute.tsx, Can.tsx
    │   ├── config/             # env.ts
    │   ├── feedback/           # toastStore.ts
    │   ├── keyboard/           # useHotkeys.ts, usePrimaryFocus.ts
    │   ├── pwa/                # networkStatus.ts, offlineQueue.ts, swRegister.ts
    │   ├── realtime/           # ledgerHubClient.ts (/hubs/ledger)
    │   ├── telemetry/          # logger.ts
    │   └── tenant/             # tenantStore.ts
    ├── features/               # accounts, ai-inbox, audit, auth, catalog-inventory, command-center, company, dashboard, invoicing, ledge, orders, profile, reports
    ├── lib/                    # cn.ts, codeSuggestion.ts, enumSerialization.ts, formatCurrency.ts, formatDate.ts, uomMath.ts
    ├── styles/                 # tokens.css, globals.css
    ├── types/                  # api.types.ts, common.types.ts, enums.ts
    └── views/public/           # LandingPage.tsx, SoonToComePage.tsx
```

---

## 3. Environment Variables

Copy `.env.example` to `.env` for local development, or configure `.env.production.example` keys in Vercel / Netlify:

| Variable | Local Default | Production Example | Purpose |
| :--- | :--- | :--- | :--- |
| `VITE_DATA_SOURCE` | `api` | `api` | Data mode (`api` \| `mock` \| `supabase`) |
| `VITE_FALLBACK_TO_MOCK` | `false` | `false` | Fallback toggle |
| `VITE_API_BASE_URL` | `http://localhost:5284/api` | `https://ledgerai-api-mc15.onrender.com/api` | `.NET 9` API base URL |
| `VITE_SIGNALR_HUB_URL` | `http://localhost:5284/hubs/ledger` | `https://ledgerai-api-mc15.onrender.com/hubs/ledger` | SignalR hub endpoint |
| `VITE_DEFAULT_TENANT_ID` | `11111111-1111-4111-8111-111111111111` | `11111111-1111-4111-8111-111111111111` | Default tenant GUID header |
| `VITE_DEV_AUTH_BYPASS` | `false` | `false` | Must remain `false` in production |
| `VITE_ENABLE_HTTP_LOGGER` | `true` | `false` | Dev-only HTTP console logging |
| `VITE_APP_NAME` | `LedgerAI Enterprise ERP` | `LedgerAI Enterprise ERP` | Workspace display title |

---

## 4. Build & Development Commands

```bash
cd LedgerAI.Web
npm install
npm run dev      # Start Vite dev server
npm run build    # TypeScript check + production bundle (tsc -b && vite build)
```
