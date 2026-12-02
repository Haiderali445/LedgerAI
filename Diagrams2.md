# LedgerAI Collaboration Diagrams

## 3.5.1 System-Wide Collaboration Overview (Figure 3.5.1)

**Description:** Illustrates the high-level structural collaboration across LedgerAI's omnichannel entry points (React PWA and Meta WhatsApp Webhook), the modular monolith API controllers, bounded domain services, the AI orchestration pipeline, the Row-Level Security (RLS) PostgreSQL database, and asynchronous SignalR/Outbox dispatchers.

```mermaid
%%{init: {
  "theme": "base",
  "themeVariables": {
    "fontSize": "16px",
    "fontFamily": "Segoe UI, Arial, sans-serif",
    "primaryColor": "#F8FAFC",
    "primaryBorderColor": "#1E293B",
    "lineColor": "#0F172A"
  },
  "flowchart": {
    "useMaxWidth": false,
    "nodeSpacing": 90,
    "rankSpacing": 130
  }
}}%%
flowchart LR
    Staff(["Business Staff<br/>(React PWA)"])
    Retailer(["B2B Retailer<br/>(WhatsApp)"])
    PWA["Web App (PWA)"]
    Webhook["WhatsApp Webhook"]
    AI["AI Agent Pipeline"]
    Controllers["API Controllers"]
    Services["Domain Services<br/>(Order / Invoice / Ledger)"]
    DB[("PostgreSQL 16+<br/>(FORCE RLS)")]
    Hub["Live Alerts<br/>(SignalR Hub)"]

    Staff -- "1: Manage Orders, Invoices & Khata" --> PWA
    PWA -- "2: HTTPS REST + X-Tenant-Id" --> Controllers
    Retailer -- "3: Roman Urdu Text / Voice" --> Webhook
    Webhook -- "4: Sanitize & Extract Intent" --> AI
    AI -. "5: Structured Intent DTO" .-> Webhook
    Webhook -- "6: Dispatch Validated Tool Call" --> Services
    Controllers -- "7: Invoke Business Use Case" --> Services
    Services -- "8: ACID Transaction & Atomic Locks" --> DB
    Services -- "9: Broadcast Telemetry & Alerts" --> Hub
    Hub -. "10: Real-Time HUD Update" .-> PWA
    DB -. "11: Outbox WhatsApp Reply" .-> Retailer
```

## 3.5.2 Collaboration Diagram 01 — Sales Order Creation & Stock Reservation (CD_01 / Figure 3.5.2)

**Mapped Use Cases:** HUC_07, AUC_06, AUC_07, AUC_09

**Description:** Depicts object collaboration when sales staff submit a B2B order. The Order Service evaluates customer credit exposure and FEFO batch availability in the database, either reserving stock and credit immediately or routing flagged orders to the Live Alerts hub for manager approval.

```mermaid
%%{init: {
  "theme": "base",
  "themeVariables": {
    "fontSize": "16px",
    "fontFamily": "Segoe UI, Arial, sans-serif",
    "primaryColor": "#F8FAFC",
    "primaryBorderColor": "#1E293B",
    "lineColor": "#0F172A"
  },
  "flowchart": {
    "useMaxWidth": false,
    "nodeSpacing": 90,
    "rankSpacing": 130
  }
}}%%
flowchart LR
    Staff(["Sales Staff"])
    UI["Web App (PWA)"]
    API["Orders Controller"]
    Service["Order Service"]
    DB[("Database")]
    Hub["Live Alerts"]

    Staff -- "1: Enter Customer & Order Items" --> UI
    UI -- "2: Submit Sales Order" --> API
    API -- "3: CreateOrder()" --> Service
    Service -- "4: Check Credit Limit & FEFO Stock\n5: Save Order & Reserve Batches" --> DB
    Service -- "6: Broadcast Confirmation / Approval Alert" --> Hub
    Service -. "7: Order Result DTO" .-> API
    API -. "8: Display Order Status" .-> UI
```

## 3.5.3 Collaboration Diagram 02 — Order Approval & Cancellation (CD_02 / Figure 3.5.3)

**Mapped Use Cases:** HUC_08, HUC_09

**Description:** Models the structural interactions for resolving flagged orders (`PENDING_APPROVAL`) or cancelling validated orders (`VALIDATED`). Depending on the manager's decision, the Order Service either locks stock/credit and queues an approval notification or invokes database release helpers to free reserved inventory and credit limits.

```mermaid
%%{init: {
  "theme": "base",
  "themeVariables": {
    "fontSize": "16px",
    "fontFamily": "Segoe UI, Arial, sans-serif",
    "primaryColor": "#F8FAFC",
    "primaryBorderColor": "#1E293B",
    "lineColor": "#0F172A"
  },
  "flowchart": {
    "useMaxWidth": false,
    "nodeSpacing": 90,
    "rankSpacing": 130
  }
}}%%
flowchart LR
    Manager(["Manager / Owner"])
    UI["Web App (PWA)"]
    API["Orders Controller"]
    Service["Order Service"]
    DB[("Database")]
    Hub["Live Alerts"]

    Manager -- "1: Select Approve / Reject / Cancel" --> UI
    UI -- "2: Send Order Decision Request" --> API
    API -- "3: ProcessOrderDecision()" --> Service
    Service -- "4: Reserve or Release Stock & Credit\n5: Update Order Status & Outbox" --> DB
    Service -- "6: Broadcast Status Change" --> Hub
    Service -. "7: Updated Order DTO" .-> API
    API -. "8: Refresh Order Queue View" .-> UI
```

## 3.5.4 Collaboration Diagram 03 — Purchase & Sale Invoice Generation (CD_03 / Figure 3.5.4)

**Mapped Use Cases:** HUC_10, HUC_11, AUC_03, AUC_04, AUC_05

**Description:** Shows the collaboration for posting dual-series wholesale vouchers (00 Purchase and 01 Sale). For purchases, the Invoice Service prorates freight into unit landed cost and updates weighted average cost (WAC); for sales, it commits reserved stock batches, applies Bilty/Mazdoori/WHT charges, posts double-entry Khata debits, and enqueues an outbox receipt.

```mermaid
%%{init: {
  "theme": "base",
  "themeVariables": {
    "fontSize": "16px",
    "fontFamily": "Segoe UI, Arial, sans-serif",
    "primaryColor": "#F8FAFC",
    "primaryBorderColor": "#1E293B",
    "lineColor": "#0F172A"
  },
  "flowchart": {
    "useMaxWidth": false,
    "nodeSpacing": 90,
    "rankSpacing": 130
  }
}}%%
flowchart LR
    Staff(["Billing Staff"])
    UI["Web App (PWA)"]
    API["Invoices Controller"]
    Service["Invoice Service"]
    DB[("Database")]

    Staff -- "1: Submit Purchase (00) or Sale (01) Bill" --> UI
    UI -- "2: Post Invoice Request" --> API
    API -- "3: GenerateInvoice()" --> Service
    Service -- "4: Prorate Landed Cost or Commit Stock\n5: Post Khata Entry & Outbox Event" --> DB
    Service -. "6: Invoice Lifecycle DTO" .-> API
    API -. "7: Display Printable Voucher" .-> UI
```

## 3.5.5 Collaboration Diagram 04 — Payment Recording & FIFO Settlement (CD_04 / Figure 3.5.5)

**Mapped Use Cases:** HUC_12, AUC_01, AUC_02

**Description:** Illustrates how incoming payments are posted to a party's Udhaar Khata and automatically reconciled against the oldest unpaid invoices in First-In, First-Out (FIFO) order, updating invoice statuses (`PARTIALLY_PAID` or `PAID`) and broadcasting the revised balance over SignalR.

```mermaid
%%{init: {
  "theme": "base",
  "themeVariables": {
    "fontSize": "16px",
    "fontFamily": "Segoe UI, Arial, sans-serif",
    "primaryColor": "#F8FAFC",
    "primaryBorderColor": "#1E293B",
    "lineColor": "#0F172A"
  },
  "flowchart": {
    "useMaxWidth": false,
    "nodeSpacing": 90,
    "rankSpacing": 130
  }
}}%%
flowchart LR
    Cashier(["Accountant / Cashier"])
    UI["Web App (PWA)"]
    API["Accounts Controller"]
    Service["Ledger Service"]
    DB[("Database")]
    Hub["Live Alerts"]

    Cashier -- "1: Enter Received Payment Amount" --> UI
    UI -- "2: Submit Payment Request" --> API
    API -- "3: RecordPayment()" --> Service
    Service -- "4: Post Credit Entry & Update Balance\n5: Allocate FIFO to Unpaid Invoices" --> DB
    Service -- "6: Broadcast Updated Khata Balance" --> Hub
    Service -. "7: Payment & Aging Result DTO" .-> API
    API -. "8: Display Payment Receipt" .-> UI
```

## 3.5.6 Collaboration Diagram 05 — WhatsApp AI Order & Balance Inquiry (CD_05 / Figure 3.5.6)

**Mapped Use Cases:** HUC_13, HUC_14, HUC_15, AUC_08, AUC_10

**Description:** Depicts the end-to-end collaboration for natural-language Roman Urdu text and voice interactions over WhatsApp. The WhatsApp Webhook delegates transcription and sanitized intent extraction to the AI Agent Pipeline, executes airgapped order or balance tools via the domain service, streams live telemetry to Live AI Telemetry, and dispatches a confirmation reply back to the retailer.

```mermaid
%%{init: {
  "theme": "base",
  "themeVariables": {
    "fontSize": "16px",
    "fontFamily": "Segoe UI, Arial, sans-serif",
    "primaryColor": "#F8FAFC",
    "primaryBorderColor": "#1E293B",
    "lineColor": "#0F172A"
  },
  "flowchart": {
    "useMaxWidth": false,
    "nodeSpacing": 90,
    "rankSpacing": 130
  }
}}%%
flowchart LR
    Retailer(["Retailer (WhatsApp)"])
    Webhook["WhatsApp Webhook"]
    AI["AI Agent Pipeline"]
    Service["Order / Ledger Service"]
    DB[("Database")]
    Hub["Live AI Telemetry"]

    Retailer -- "1: Send Roman Urdu Text / Voice Note" --> Webhook
    Webhook -- "2: Transcribe & Extract Structured Intent" --> AI
    AI -. "3: Normalized Intent DTO" .-> Webhook
    Webhook -- "4: Invoke Airgapped Order / Inquiry Tool" --> Service
    Service -- "5: Reserve Stock / Read Khata Balance" --> DB
    Webhook -- "6: Stream Live AI Decision Trace" --> Hub
    Webhook -. "7: Send WhatsApp Confirmation Reply" .-> Retailer
```
