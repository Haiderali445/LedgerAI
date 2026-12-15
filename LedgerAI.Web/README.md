# LedgerAI.Web — Public Web Experience

[![React 18](https://img.shields.io/badge/React-18.3-blue.svg)](https://react.dev/)
[![TypeScript 5.7](https://img.shields.io/badge/TypeScript-5.7-blue.svg)](https://www.typescriptlang.org/)
[![Vite 6](https://img.shields.io/badge/Vite-6.1-purple.svg)](https://vitejs.dev/)
[![Tailwind CSS 3.4](https://img.shields.io/badge/TailwindCSS-3.4-teal.svg)](https://tailwindcss.com/)

The React and TypeScript frontend for LedgerAI, a wholesale ERP for distributors, godowns, and Mandi traders. It currently provides a product landing page and an early-access page with examples of order intake, `00 Purchase` and `01 Sale` billing, FEFO stock allocation, and Udhaar Khata balances.

## Pages and routes

Routes are configured in [`src/App.tsx`](src/App.tsx).

| Path | Page or behavior |
| :--- | :--- |
| `/` | Public LedgerAI landing page |
| `/coming-soon` | Early-access waitlist, module previews, and rollout overview |
| `/workspace/*` and `/admin/*` | Redirect to `/coming-soon` |
| Any other path | Redirect to `/` |

The landing and waitlist pages also show gateway links for Counter POS (`/pos`), Staff Portal (`/staff-login`), Company Dashboard (`/dashboard`), and Platform Control (`/platform`). These destinations are not registered as pages in the current `App.tsx` router.

## Landing page and previews

The landing page introduces a wholesale workflow: orders arrive through WhatsApp, voice notes, email, the counter, or manual entry; staff review them before billing; stock can be allocated by earliest expiry; and customer balances are tracked in Udhaar Khata.

The page explains trade terms used in its examples, including Bilty (freight), Mazdoori (labor), WHT Sec 236G/H, Kasar (rounding), DR/CR balances, and FIFO payment allocation. The experience emphasizes staff approval and manual entry as an option throughout.

Product preview images are in `src/assets/img/`:

- POS Dashboard
- Order Workflow
- FEFO Warehouse
- FIFO Ledger
- WhatsApp Ingress
- Operations Desk
- Billing Counter

## Source structure

```text
src/
├── App.tsx                     # BrowserRouter routes and redirects
├── assets/img/                 # Product preview images
├── components/helper/          # Shared error boundary
├── components/landing/         # Landing sections and product previews
├── styles/globals.css          # Shared styles and reduced-motion rules
└── views/public/
    ├── LandingPage.tsx         # Route: /
    └── SoonToComePage.tsx      # Route: /coming-soon
```

## Environment variables

Copy `.env.example` to `.env` for local development, or configure the production example values in your hosting provider.

| Variable | Local default | Purpose |
| :--- | :--- | :--- |
| `VITE_DATA_SOURCE` | `api` | Data mode (`api`, `mock`, or `supabase`) |
| `VITE_FALLBACK_TO_MOCK` | `false` | Enable fallback to mock data |
| `VITE_API_BASE_URL` | `http://localhost:5284/api` | .NET API base URL |
| `VITE_SIGNALR_HUB_URL` | `http://localhost:5284/hubs/ledger` | SignalR hub URL |
| `VITE_DEFAULT_TENANT_ID` | `11111111-1111-4111-8111-111111111111` | Default tenant ID |
| `VITE_DEV_AUTH_BYPASS` | `false` | Development authentication bypass; keep disabled in production |
| `VITE_ENABLE_HTTP_LOGGER` | `true` | Enable development HTTP logging |
| `VITE_APP_NAME` | `LedgerAI Enterprise ERP` | Application display name |

## Development and build

```bash
npm install
npm run dev
npm run build
```

`npm run build` runs the TypeScript project build and Vite production build.
