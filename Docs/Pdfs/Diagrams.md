# LedgerAI — Complete Architectural Documentation, Software Engineering & Project Schedule Diagrams

[![.NET 9](https://img.shields.io/badge/.NET-9.0-purple.svg)](https://dotnet.microsoft.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16+-blue.svg)](https://www.postgresql.org/)
[![EF Core](https://img.shields.io/badge/EF%20Core-9.0-blueviolet.svg)](https://learn.microsoft.com/en-us/ef/core/)
[![React 18+](https://img.shields.io/badge/React-18.3+-61DAFB.svg)](https://react.dev/)
[![Scalar OpenAPI](https://img.shields.io/badge/API%20Docs-Scalar-green.svg)](https://scalar.com/)
[![License: Proprietary](https://img.shields.io/badge/License-Proprietary-red.svg)](LICENSE)

> **Document ID:** `LEDGERAI-ARCH-DIAGRAMS-2026-V2.2`  
> **Repository Scope:** Monolith Root Repository ([`README.md`](README.md), [`Docs/`](Docs/), [`LedgerAI.Api/`](LedgerAI.Api/), [`LedgerAI.Web/`](LedgerAI.Web/))  
> **Academic Baseline:** Final Year Project (FYP) — Department of Software Engineering, Faculty of Computing & Information Technology, University of Gujrat, Punjab, Pakistan  
> **Standard Compliance:** IEEE Std 830-1998 / ISO/IEC/IEEE 29148:2018  
> **Supervised By:** Prof. Muhammad Tauqeer ul Amin  

---

## Table of Contents

1. [Executive Overview & Core Architectural Philosophy](#1-executive-overview--core-architectural-philosophy)
2. [Technology Stack & Codebase Structure](#2-technology-stack--codebase-structure)
3. [Software Engineering Diagrams (All 10 Views)](#3-software-engineering-diagrams-all-10-views)
   - [3.1 Context-Level Data Flow Diagram (DFD Level 0)](#31-context-level-data-flow-diagram-dfd-level-0)
   - [3.2 Data Flow Diagram (DFD Level 1)](#32-data-flow-diagram-dfd-level-1)
   - [3.3 High-Level Use Case Diagram](#33-high-level-use-case-diagram)
   - [3.4 Analysis-Level Use Case Diagram](#34-analysis-level-use-case-diagram)
   - [3.5 System Sequence Diagram (SSD)](#35-system-sequence-diagram-ssd)
   - [3.6 Collaboration (Communication) Diagram](#36-collaboration-communication-diagram)
   - [3.7 Class Diagram](#37-class-diagram)
   - [3.8 Entity-Relationship Diagram (ERD — 21 Tables)](#38-entity-relationship-diagram-erd--21-tables)
   - [3.9 State Chart Diagram (Order, Reservation & Invoice Lifecycle)](#39-state-chart-diagram-order-reservation--invoice-lifecycle)
   - [3.10 State Transition Diagram (Inbound Message & Outbox Processing States)](#310-state-transition-diagram-inbound-message--outbox-processing-states)
4. [Domain Mathematical, Accounting & Risk Formulas](#4-domain-mathematical-accounting--risk-formulas)
5. [Local Development & Production Deployment](#5-local-development--production-deployment)
6. [Project Team & Contributions](#6-project-team--contributions)
7. [Dedicated Architecture, Database & Project Schedule Diagrams](#7-dedicated-architecture-database--project-schedule-diagrams)
   - [7.1 System Component Diagram](#71-system-component-diagram)
   - [7.2 System Architecture Workflow](#72-system-architecture-workflow)
   - [7.3 Entity-Relationship Diagram (EERD)](#73-entity-relationship-diagram-eerd)
   - [7.4 Conversational AI Ingestion Sequence Flow](#74-conversational-ai-ingestion-sequence-flow)
   - [7.5 Order Lifecycle State Machine](#75-order-lifecycle-state-machine)
   - [7.6 Dual-Series Invoicing (`00`/`01`)](#76-dual-series-invoicing-0001)
   - [7.7 FIFO Settlement](#77-fifo-settlement)
   - [7.8 Activity Bar Chart](#78-activity-bar-chart)
   - [7.9 Critical Path 01 and 02](#79-critical-path-01-and-02)
     - [7.9.1 Critical Path 01 (Semester 7 / FYP-I Core Path)](#791-critical-path-01-semester-7--fyp-i-core-path)
     - [7.9.2 Critical Path 02 (Semester 8 / FYP-II Parallel & Final Path)](#792-critical-path-02-semester-8--fyp-ii-parallel--final-path)
   - [7.10 CPM (Critical Path Method)](#710-cpm-critical-path-method)
   - [7.11 Network Path](#711-network-path)
   - [7.12 Organization Chart](#712-organization-chart)
   - [7.13 Critical Paths](#713-critical-paths)
   - [Second Critical Path](#second-critical-path)
   - [First Critical Path](#first-critical-path)
   - [Data Model Diagram](#data-model-diagram)
   - [Domain Model Diagram](#domain-model-diagram)
   - [Component-Level Design Pseudocode](#component-level-design-pseudocode)

---

## 1. Executive Overview & Core Architectural Philosophy

**LedgerAI** is an event-driven, multi-tenant B2B wholesale Enterprise Resource Planning (ERP), First-Expired-First-Out (FEFO) inventory management system, and digital *Udhaar Khata* (credit ledger) engineered for Pakistani commodity and FMCG wholesale distribution networks. It connects informal Roman Urdu text and voice communications over Meta WhatsApp Cloud API or PWA chat with deterministic, database-hardened accounting.

### Core Architectural Principles

1. **AI-Independent ERP Core (Zero Single Point of Failure):**  
   All core modules (`Catalog`, `Inventory`, `Accounts`, `Orders`, `Invoicing`, `TenantAdmin`) operate deterministically via REST controllers (`LedgerAI.Api/src/Api/Controllers/`). External LLM or STT outages never halt billing, FEFO reservations, or *Udhaar Khata* ledger postings.
2. **Strict Tool-Calling Airgap:**  
   AI agents (`IntentExtractorAgent`, `SupervisorAgent`, `OrderAgent`, `LedgerAgent`) have zero direct access to `LedgerDbContext` or SQL. They invoke typed C# tool wrappers (`OrderTools`, `LedgerTools`, `CatalogTools`) backed by domain services (`IOrderService`, `IAccountService`, `ICatalogService`).
3. **Database-Enforced Multi-Tenancy & Concurrency:**  
   All 21 PostgreSQL tables enforce `FORCE ROW LEVEL SECURITY` via `ledgerai_current_tenant_id()` populated on every connection by `TenantRlsInterceptor` (`SELECT set_config('app.current_tenant', @tenantId, false)`). High-concurrency stock and credit mutations execute inside PostgreSQL atomic lock functions (`fn_reserve_batch_stock`, `fn_release_stock_reservation`, `fn_commit_batch_stock`, `fn_apply_account_balance_delta`).
4. **Full Pipeline Observability & Transactional Outbox:**  
   Inbound payloads are deduplicated in `inbound_messages` (`wamid`), tracked via `AiDecisionLogger` over SignalR (`LedgerHub` at `/hubs/ledger`), and outbound notifications are persisted atomically in `outbox_events` for reliable delivery by `OutboxDispatcherWorker`.

> **Implementation Baseline Note:** In the current `LedgerAI.Api` codebase, all 21 domain entities, `LedgerDbContext`, `TenantRlsInterceptor`, `TenantResolutionMiddleware`, `ExceptionHandlingMiddleware`, `UnitOfWork`, `Repository<T>`, `SystemMetadataController`, and `DatabaseReadinessCheck` are wired and active, while domain service classes, AI agent/pipeline/router/tool classes, `WhatsAppWebhookController` handlers, and `OutboxDispatcherWorker` polling logic are scaffolded as typed architectural stubs aligned to [`Docs/Schemas/LedgerAI_Schema_v2.sql`](Docs/Schemas/LedgerAI_Schema_v2.sql) and [`Docs/Pdfs/ledgerai_complete_system_design_architecture_specification.md`](Docs/Pdfs/ledgerai_complete_system_design_architecture_specification.md).

---

## 2. Technology Stack & Codebase Structure

### Technology Stack

| Layer | Technologies & Packages (Verified from Project Manifests) |
| :--- | :--- |
| **Backend Host** | `.NET 9.0` (`net9.0`), ASP.NET Core Web API, SignalR (`LedgerHub`), `Scalar.AspNetCore` (`1.2.63`), `Microsoft.AspNetCore.OpenApi` (`9.0.2`), `Serilog.AspNetCore` (`9.0.0`) |
| **ORM & Database** | `PostgreSQL 16+`, `Npgsql` (`9.0.5`), `Npgsql.EntityFrameworkCore.PostgreSQL` (`9.0.3`), `EFCore.NamingConventions` (`9.0.0`), `Microsoft.EntityFrameworkCore.Design` (`9.0.1`), `FORCE RLS` |
| **AI & Messaging** | `Microsoft.SemanticKernel` (architecture spec), OpenAI Whisper STT, Groq LPU (`llama-3.3-70b-versatile` / `mixtral-8x7b-32768`), HuggingFace Inference fallback (`LlmFailoverRouter`), Meta WhatsApp Cloud API |
| **Frontend PWA** | `React 18.3.1`, `TypeScript 5.7.3`, `Vite 6.1.0`, `Tailwind CSS 3.4.17`, `axios 1.7.9`, `@supabase/supabase-js 2.48.1`, `react-router-dom 6.28.0`, `lucide-react 0.475.0` |

### Monolith Repository Layout

```text
LedgerAI/
├── Docs/
│   ├── Diagrams/component diagram.png
│   ├── Pdfs/
│   │   ├── ledgerai_complete_software_requirements_specification_srs.md
│   │   ├── ledgerai_complete_system_design_architecture_specification.md
│   │   ├── LedgerAI Complete Software Requirements Specification (SRS).pdf
│   │   ├── LedgerAI_Team_Execution_Plan.pdf
│   │   ├── Mathematics Calculations and Categories.pdf
│   │   └── PROPOSL _final_ledgerai.pdf
│   └── Schemas/
│       ├── LedgerAI_Schema_v2.sql          # Authoritative 21-table PostgreSQL 16+ DDL
│       ├── patch-update-efcore.sql         # RLS, triggers & fn_* hardening for EF migrations
│       └── seed-data.sql                   # Deterministic master tenant & demo data
├── LedgerAI.Api/
│   ├── Program.cs                          # DI, Serilog, TenantResolutionMiddleware, Scalar, SignalR
│   ├── LedgerAI.Api.csproj                 # .NET 9 dependencies
│   └── src/
│       ├── AI/                             # Agents, Pipelines, Routers, Tools, Prompts, Monitoring
│       ├── Api/                            # Controllers, Webhooks (WhatsAppWebhookController), Hubs (LedgerHub)
│       ├── Communication/                  # WhatsAppClient, WebhookSignatureVerifier, OutboxDispatcherWorker
│       ├── Core/                           # BaseEntity, Result<T>, Enums, AppRoles, Middlewares, Interfaces
│       ├── Data/                           # LedgerDbContext, TenantRlsInterceptor, UnitOfWork, Repository<T>, Dtos, Migrations
│       └── Modules/                        # TenantAdmin, Catalog, Inventory, Accounts, Orders, Invoicing, Operations
├── LedgerAI.Web/
│   └── src/
│       ├── contracts/                      # TypeScript DTO & Enum contracts aligned with .NET 9
│       ├── core/                           # BaseRepository<T> ('mock' | 'api' | 'supabase'), apiClient, signalrClient
│       ├── components/                     # UI primitives & landing sections
│       └── views/public/                   # LandingPage (/), SoonToComePage (/coming-soon)
├── README.md                               # Root system blueprint
└── Diagrams.md                             # Complete architectural & UML/DFD Mermaid documentation
```

---

## 3. Software Engineering Diagrams (All 10 Views)

### 3.1 Context-Level Data Flow Diagram (DFD Level 0)

**Architectural Walkthrough:**  
At Level 0, `LedgerAI` acts as a single centralized multi-tenant system boundary coordinating five external entities:
- **Retail Buyer / Customer** submits Roman Urdu or English orders and balance queries via WhatsApp or PWA chat and receives order/invoice confirmations.
- **Distributor Owner / Manager / Operator** manages catalog, warehouses, FEFO stock, *Udhaar Khata* settlements, `00`/`01` invoices, and low-confidence/over-credit approvals while receiving real-time SignalR telemetry.
- **Meta WhatsApp Cloud API** delivers signed webhook payloads (`POST /api/webhooks/whatsapp`) and transmits outbound confirmation messages.
- **OpenAI Whisper STT Service** converts `.ogg`/`.wav`/`.mp3` voice notes into text transcripts.
- **Groq LPU / HuggingFace LLM Providers** parse sanitized conversational messages into structured `NormalizedIntentDto` JSON payloads via `LlmFailoverRouter`.

```mermaid
flowchart LR
    Buyer["Retail Buyer / Customer"]
    Staff["Distributor Owner / Manager / Operator"]
    MetaWA["Meta WhatsApp Cloud API"]
    Whisper["OpenAI Whisper STT Service"]
    LLM["Groq LPU / HuggingFace LLM Providers"]

    System(("0.0\nLedgerAI\nMulti-Tenant ERP,\nFEFO Inventory &\nUdhaar Khata System"))

    Buyer -->|"Voice Notes (.ogg/.wav/.mp3), Roman Urdu Orders, Balance Queries"| System
    System -->|"Order Status, Invoice Summaries (01), Khata Balance Replies"| Buyer

    Staff -->|"JWT Auth, Catalog/UOM Setup, 00 Purchase & 01 Sale Vouchers, Payments, Order Approvals"| System
    System -->|"Real-Time SignalR Telemetry, Approval Alerts, Profit & Aging Reports, Receipts"| Staff

    MetaWA -->|"Signed Inbound Webhook Payloads (X-Hub-Signature-256, wamid)"| System
    System -->|"Outbound WhatsApp Text/Template Confirmations"| MetaWA

    System -->|"Audio Media Stream (.ogg / .wav / .mp3)"| Whisper
    Whisper -->|"Normalized Roman Urdu / English Transcript"| System

    System -->|"Sanitized Prompt + IntentExtractionPrompt.txt"| LLM
    LLM -->|"Structured JSON Intent (NormalizedIntentDto + ConfidenceScore)"| System
```

---

### 3.2 Data Flow Diagram (DFD Level 1)

**Architectural Walkthrough:**  
Level 1 decomposes `LedgerAI` into seven core processes mapped directly to its `.NET 9` modules and PostgreSQL 16+ data stores (`LedgerAI_Schema_v2.sql`):
- **Process 1.0 (`Auth & Tenant Context`):** `TenantResolutionMiddleware` and `TenantRlsInterceptor` resolve `tenant_id` against `D1: tenants / users` and inject `app.current_tenant`.
- **Process 2.0 (`Conversational Ingress & STT`):** `WhatsAppWebhookController` and `AiChatController` enforce `wamid` deduplication in `D7`, download/transcribe audio via Whisper STT, and record raw transcripts.
- **Process 3.0 (`AI Sanitization, Intent Extraction & Validation`):** `TextSanitizerPipeline`, `IntentExtractorAgent` (`LlmFailoverRouter`), `IntentValidationPipeline`, and `SupervisorAgent` resolve aliases against `D2: products / units_of_measure` and party phones in `D6: accounts` before invoking typed tools.
- **Process 4.0 (`Catalog & FEFO Inventory Management`):** `CatalogService` and `InventoryService` manage two-tier UOMs, FEFO batch picking (`stock_batches`), trigger-synced `stock_items`, and `stock_reservations` (`D3`).
- **Process 5.0 (`Order & Credit Exposure Gating`):** `OrderService` evaluates `ai_confidence_score >= 0.85` and `credit_exposure <= credit_limit`, creating `PENDING_APPROVAL` or `VALIDATED` orders (`D4`) and reserving FEFO batches/credit atomically.
- **Process 6.0 (`Dual-Series Invoicing (00/01) & Udhaar Khata Ledger`):** `InvoiceService` and `AccountService` post `00` Purchase and `01` Sale vouchers with wholesale charges (`D5`), commit batch stock, post `DEBIT`/`CREDIT` entries, and run FIFO `ledger_allocations` (`D6`).
- **Process 7.0 (`Transactional Outbox & SignalR Telemetry`):** `OutboxDispatcherWorker` and `AiDecisionLogger` read `outbox_events` (`D7`), emit immutable `audit_logs`, push real-time events via `LedgerHub`, and dispatch `WhatsAppClient` replies.

```mermaid
flowchart TB
    Buyer["Retail Buyer / Customer"]
    Staff["Distributor Owner / Manager / Operator"]
    MetaWA["Meta WhatsApp Cloud API"]
    Whisper["OpenAI Whisper STT Service"]
    LLM["Groq LPU / HuggingFace LLM Providers"]

    P1(["1.0\nAuth & Tenant\nContext"])
    P2(["2.0\nConversational\nIngress & STT"])
    P3(["3.0\nAI Sanitization,\nIntent Extraction &\nValidation"])
    P4(["4.0\nCatalog & FEFO\nInventory\nManagement"])
    P5(["5.0\nOrder & Credit\nExposure Gating"])
    P6(["6.0\nDual-Series\nInvoicing (00/01) &\nUdhaar Khata Ledger"])
    P7(["7.0\nTransactional Outbox\n& SignalR Telemetry"])

    D1[("D1: tenants / users")]
    D2[("D2: categories /\nproducts / units_of_measure")]
    D3[("D3: warehouses / stock_batches /\nstock_items / stock_reservations /\nstock_movements")]
    D4[("D4: orders / order_items")]
    D5[("D5: invoices / invoice_items /\ninvoice_charges")]
    D6[("D6: accounts / ledger_entries /\nledger_allocations")]
    D7[("D7: inbound_messages /\noutbox_events / audit_logs")]

    Staff -->|"JWT / X-Tenant-Id & Credentials"| P1
    P1 <-->|"Validate Tenant & RBAC Role"| D1
    P1 -->|"Scoped TenantContext (app.current_tenant)"| P4 & P5 & P6

    Buyer -->|"Text / Voice Order"| P2
    MetaWA -->|"Webhook POST (HMAC + wamid)"| P2
    P2 <-->|"Transcribe Audio"| Whisper
    P2 -->|"Persist RECEIVED/PROCESSING"| D7
    P2 -->|"Normalized Text"| P3

    P3 <-->|"Prompt & JSON Schema Inference"| LLM
    P3 <-->|"Fuzzy Alias & UOM Lookup"| D2
    P3 <-->|"Party Phone & Balance Lookup"| D6
    P3 -->|"AiDecisionLogDto Trace"| P7
    P3 -->|"Validated Order Proposal"| P5

    Staff -->|"Categories, Products, UOMs, Batches"| P4
    P4 <-->|"Catalog & Pack Rules"| D2
    P4 <-->|"FEFO Batches & Reservations"| D3

    Staff -->|"Manual Orders & Approvals"| P5
    P5 <-->|"fn_reserve_batch_stock / fn_release_stock_reservation"| D3
    P5 <-->|"Check & Reserve Credit (fn_apply_account_balance_delta)"| D6
    P5 <-->|"Persist Orders & Items"| D4
    P5 -->|"Enqueue Order Event & Audit"| D7

    Staff -->|"00 Purchase / 01 Sale & Payment Receipts"| P6
    P6 <-->|"Read Validated Order"| D4
    P6 <-->|"fn_commit_batch_stock / Purchase Batch & WAC"| D3
    P6 <-->|"Post 00/01 Invoices & Charges"| D5
    P6 <-->|"Post DEBIT/CREDIT & FIFO Allocations"| D6
    P6 -->|"Enqueue INVOICE_ISSUED & Audit"| D7

    D7 -->|"Poll Pending outbox_events"| P7
    P7 -->|"Outbound Confirmations"| MetaWA
    P7 -->|"SignalR LedgerHub Updates"| Staff
    P7 -->|"Chat / Status Reply"| Buyer
```

---

### 3.3 High-Level Use Case Diagram

**Architectural Walkthrough:**  
This diagram maps high-level business capabilities across five bounded subsystems inside the `LedgerAI` system boundary to its five primary actor groups (`Retail Buyer`, `Operator`, `Manager`, `Admin / Owner`, and `External WhatsApp / LLM Systems`), reflecting RBAC constraints from `AppRoles` (`Owner`, `Admin`, `Manager`, `Operator`, `Viewer`).

```mermaid
flowchart LR
    Buyer["Retail Buyer"]
    Operator["Operator"]
    Manager["Manager"]
    AdminOwner["Admin / Owner"]
    ExternalSys["External WhatsApp & LLM Systems"]

    subgraph Boundary["LedgerAI System Boundary"]
        subgraph UC_AI["Conversational AI Ordering"]
            UC1(["Submit Roman Urdu Text / Voice Order"])
            UC2(["Inquire Khata Balance & Stock via Chat"])
            UC3(["Inspect Live AI Decision Telemetry"])
        end

        subgraph UC_Inv["Inventory & Multi-Warehouse Management"]
            UC4(["Manage Categories, Products & 2-Tier UOMs"])
            UC5(["Manage Warehouses & FEFO Stock Batches"])
            UC6(["Record Transfers, Adjustments & Damage/Expiry"])
        end

        subgraph UC_Ord["Order & Approval Management"]
            UC7(["Create & Validate B2B Sales Orders"])
            UC8(["Approve / Reject Flagged Orders"])
            UC9(["Cancel Orders & Release Reservations"])
        end

        subgraph UC_Bill["Dual-Series Billing & Udhaar Khata"]
            UC10(["Post 00 Purchase Invoice & Prorate Landed Cost"])
            UC11(["Issue 01 Sale Invoice with Wholesale Charges"])
            UC12(["Record Payments with FIFO Allocation & Aging"])
        end

        subgraph UC_Adm["Tenant Admin & Audit"]
            UC13(["Configure Tenant, Users & RBAC Roles"])
            UC14(["Adjust Credit Limits & Risk Tiers"])
            UC15(["View Immutable Audit Logs & Profit Views"])
        end
    end

    Buyer --- UC1
    Buyer --- UC2
    ExternalSys --- UC1
    ExternalSys --- UC2

    Operator --- UC3
    Operator --- UC4
    Operator --- UC7
    Operator --- UC11
    Operator --- UC12

    Manager --- UC5
    Manager --- UC6
    Manager --- UC8
    Manager --- UC9
    Manager --- UC10
    Manager --- UC11
    Manager --- UC12
    Manager --- UC15

    AdminOwner --- UC8
    AdminOwner --- UC13
    AdminOwner --- UC14
    AdminOwner --- UC15
```

---

### 3.4 Analysis-Level Use Case Diagram

**Architectural Walkthrough:**  
The analysis-level view expands the core operational use cases with explicit UML `«include»` (mandatory sub-steps) and `«extend»` (conditional branches) stereotypes derived from the SRS business rules (`BR-MATH-001..005`, `FR-ORD-003`, `FR-BIL-002..003`, `FR-ACC-005`).

```mermaid
flowchart LR
    Buyer["Retail Buyer"]
    Operator["Operator"]
    Manager["Manager"]
    WhisperLLM["Whisper STT / Groq & HuggingFace LLM"]

    subgraph CoreUC["LedgerAI Core Use Cases"]
        UC_Place(["Place Order via WhatsApp / Chat"])
        UC_Transcribe(["Transcribe Voice Note (Whisper STT)"])
        UC_Extract(["Sanitize & Extract Intent (JSON)"])
        UC_Check(["Check Credit Exposure & FEFO Stock"])
        UC_Reserve(["Reserve FEFO Stock & Credit"])
        UC_ApproveQueue(["Route to Manager Approval Queue"])

        UC_IssueSale(["Issue Sale Invoice (01)"])
        UC_CommitStock(["Commit Batch Stock (fn_commit_batch_stock)"])
        UC_PostDebit(["Post Khata DEBIT & Wholesale Charges"])
        UC_Outbox(["Enqueue Outbox Notification"])

        UC_RecordPay(["Record Customer Payment"])
        UC_Fifo(["FIFO Payment Allocation (ledger_allocations)"])
        UC_UpdateInv(["Update Invoice Status (PARTIALLY_PAID / PAID)"])
    end

    Buyer --- UC_Place
    WhisperLLM --- UC_Transcribe
    WhisperLLM --- UC_Extract
    Manager --- UC_ApproveQueue
    Operator --- UC_IssueSale
    Operator --- UC_RecordPay

    UC_Place -.->|"«include»"| UC_Extract
    UC_Place -.->|"«include»"| UC_Check
    UC_Transcribe -.->|"«extend»\n[if audio_media_id present]"| UC_Place
    UC_Check -.->|"«include»"| UC_Reserve
    UC_ApproveQueue -.->|"«extend»\n[confidence < 0.85 OR credit_exposure > credit_limit]"| UC_Place

    UC_IssueSale -.->|"«include»"| UC_CommitStock
    UC_IssueSale -.->|"«include»"| UC_PostDebit
    UC_IssueSale -.->|"«include»"| UC_Outbox

    UC_RecordPay -.->|"«include»"| UC_Fifo
    UC_Fifo -.->|"«include»"| UC_UpdateInv
```

---

### 3.5 System Sequence Diagram (SSD)

**Architectural Walkthrough:**  
This black-box System Sequence Diagram tracks end-to-end interactions across **Retail Buyer**, **LedgerAI System**, **External STT/LLM Providers**, and **Distributor Manager** covering:
1. Voice note / Roman Urdu order submission (`"50 bori chini bhej dein"`), deduplicated by `wamid` and transcribed via Whisper STT when audio is attached.
2. Structured JSON extraction via Groq/HuggingFace followed by deterministic confidence (`0.85`) and credit-exposure (`credit_exposure <= credit_limit`) validation (`alt` branch).
3. Manager approval (if flagged), `01` Sale Invoice issuance (`fn_commit_batch_stock` + customer `DEBIT`), and asynchronous WhatsApp/SignalR confirmation via `OutboxDispatcherWorker`.

```mermaid
sequenceDiagram
    autonumber
    actor Buyer as Retail Buyer
    participant System as LedgerAI System
    participant AI as External STT / LLM Providers
    actor Manager as Distributor Manager

    Buyer->>System: Send Voice Note (.ogg) or Roman Urdu Text ("50 bori chini bhej dein")
    System->>System: Verify HMAC-SHA256 & wamid idempotency (inbound_messages = RECEIVED)

    alt Audio Voice Note Attached
        System->>AI: POST audio payload to Whisper STT
        AI-->>System: Normalized Roman Urdu transcript
    end

    System->>System: Sanitize input (TextSanitizerPipeline) & notify SignalR telemetry
    System->>AI: Extract structured intent JSON (Groq LPU / HuggingFace failover)
    AI-->>System: NormalizedIntentDto + ConfidenceScore

    System->>System: Resolve product/UOM aliases & party account, compute credit exposure

    alt ConfidenceScore < 0.85 OR credit_exposure > credit_limit
        System->>System: Create Order (PENDING_APPROVAL, requires_approval = true)
        System-->>Manager: Push SignalR Approval Alert (Order + Confidence + Credit Utilization)
        Manager->>System: POST /api/orders/{id}/approve
        System->>System: Reserve FEFO batches & reserved_credit -> Order = VALIDATED
    else ConfidenceScore >= 0.85 AND Within Credit Limit
        System->>System: Call fn_reserve_batch_stock & fn_apply_account_balance_delta -> Order = VALIDATED
        System-->>Manager: Push SignalR Live Order & AI Decision Trace
    end

    System-->>Buyer: WhatsApp / Chat Order Confirmation Summary

    Manager->>System: Issue Sale Invoice (01) for Validated Order
    System->>System: Commit stock (fn_commit_batch_stock), post Khata DEBIT, Order = COMMITTED, enqueue outbox_events
    System-->>Manager: Return 01 Sale Invoice & Gross Profit Summary
    System-->>Buyer: Dispatch Async Outbox Confirmation (WhatsApp / SignalR)
```

---

### 3.6 Collaboration (Communication) Diagram

**Architectural Walkthrough:**  
This object collaboration diagram traces numbered synchronous and asynchronous message passing across the structural components in `LedgerAI.Api/src/` during AI-driven order creation and outbox delivery.

```mermaid
flowchart LR
    Ingress["WhatsAppWebhookController /\nAiChatController"]
    Sanitizer["TextSanitizerPipeline"]
    Extractor["IntentExtractorAgent"]
    Router["LlmFailoverRouter"]
    Validator["IntentValidationPipeline"]
    Supervisor["SupervisorAgent"]
    OrderTools["OrderTools"]
    OrderSvc["OrderService"]
    InvSvc["InventoryService"]
    AccSvc["AccountService"]
    UoW["UnitOfWork /\nTenantRlsInterceptor"]
    Outbox["OutboxDispatcherWorker"]
    Hub["LedgerHub"]

    Ingress -->|"1: Sanitize(input)"| Sanitizer
    Ingress -->|"2: ExtractIntentAsync(cleanText)"| Extractor
    Extractor -->|"2.1: ExecuteWithFailoverAsync(prompt)"| Router
    Ingress -->|"3: Validate(normalizedIntent)"| Validator
    Validator -->|"4: CoordinateAsync(validatedIntent)"| Supervisor
    Supervisor -->|"5: CreateOrderProposalAsync(dto)"| OrderTools
    OrderTools -->|"6: CreateOrderAsync(order)"| OrderSvc
    OrderSvc -->|"6.1: ReserveFefoBatches(items)"| InvSvc
    OrderSvc -->|"6.2: CheckAndReserveCredit(accountId, exposure)"| AccSvc
    OrderSvc -->|"6.3: BeginTransactionAsync / SaveChangesAsync / CommitTransactionAsync"| UoW
    InvSvc -->|"6.4: fn_reserve_batch_stock"| UoW
    AccSvc -->|"6.5: fn_apply_account_balance_delta"| UoW
    UoW -.->|"7: Poll outbox_events (every 10s)"| Outbox
    Outbox -->|"7.1: SendNotification(user, message)"| Hub
```

---

### 3.7 Class Diagram

**Architectural Walkthrough:**  
Grounded directly in `LedgerAI.Api/src/Core/`, `LedgerAI.Api/src/Modules/`, `LedgerAI.Api/src/AI/`, and `LedgerAI.Api/src/Data/`, this class diagram models all 21 domain entities (with `BaseEntity` inheritance for tenant-scoped entities), key service/repository interfaces, and `SupervisorAgent`.

```mermaid
classDiagram
    class BaseEntity {
        <<abstract>>
        +Guid Id
        +Guid TenantId
        +DateTimeOffset CreatedAt
        +Tenant Tenant
    }

    class Tenant {
        +Guid Id
        +string TenantCode
        +string BusinessName
        +string DomainSlug
        +string WhatsAppPhoneNumberId
        +string NtnNo
        +string StrnNo
        +string CurrencyCode
        +bool IsActive
        +DateTimeOffset CreatedAt
    }

    class User {
        +string UserCode
        +string FullName
        +string Email
        +string PasswordHash
        +string Role
        +bool IsActive
    }

    class Category {
        +string Name
        +string Description
        +bool IsActive
    }

    class UnitOfMeasure {
        +string UnitCode
        +string Name
        +bool AllowFractional
        +string AliasesJson
        +bool IsActive
    }

    class Product {
        +string ProductCode
        +string Name
        +Guid? CategoryId
        +Guid BaseUnitId
        +Guid? SecondaryUnitId
        +decimal PackSize
        +decimal WeightedAvgCost
        +decimal DefaultSalesPrice
        +decimal MinimumStock
        +string AttributesJson
    }

    class Warehouse {
        +string WarehouseCode
        +string Name
        +string Address
        +bool IsActive
    }

    class StockItem {
        +Guid WarehouseId
        +Guid ProductId
        +decimal QuantityOnHand
        +decimal QuantityReserved
        +DateTimeOffset UpdatedAt
    }

    class StockBatch {
        +Guid WarehouseId
        +Guid ProductId
        +string BatchCode
        +decimal UnitCost
        +decimal QuantityOnHand
        +decimal QuantityReserved
        +DateOnly? ManufacturedAt
        +DateOnly? ExpiresAt
    }

    class StockReservation {
        +Guid OrderId
        +Guid OrderItemId
        +Guid WarehouseId
        +Guid ProductId
        +Guid BatchId
        +decimal ReservedQuantity
        +decimal ReleasedQuantity
        +decimal CommittedQuantity
        +string Status
    }

    class StockMovement {
        +Guid WarehouseId
        +Guid ProductId
        +Guid BatchId
        +StockMovementType MovementType
        +decimal QuantityDelta
        +decimal UnitCost
        +string ReferenceType
        +Guid ReferenceId
    }

    class Account {
        +string AccountCode
        +AccountType AccountType
        +string Name
        +string PhoneNo
        +decimal OpeningBalance
        +decimal CurrentBalance
        +decimal CreditLimit
        +decimal ReservedCredit
        +RiskTier RiskTier
    }

    class LedgerEntry {
        +Guid AccountId
        +Guid? OrderId
        +Guid? InvoiceId
        +string EntryType
        +decimal Amount
        +decimal RunningBalance
        +string IdempotencyKey
        +Guid? ReversesEntryId
    }

    class LedgerAllocation {
        +Guid AccountId
        +Guid DebitEntryId
        +Guid CreditEntryId
        +decimal Amount
    }

    class Order {
        +string OrderCode
        +Guid AccountId
        +OrderStatus OrderStatus
        +PaymentTerms PaymentTerms
        +decimal TotalAmount
        +decimal UpfrontPaidAmount
        +decimal? AiConfidenceScore
        +bool RequiresApproval
        +string ApprovalReason
        +string IdempotencyKey
    }

    class OrderItem {
        +Guid OrderId
        +Guid ProductId
        +Guid WarehouseId
        +Guid? BatchId
        +Guid OrderedUnitId
        +decimal OrderedQuantity
        +decimal OrderedUnitPrice
        +decimal ConversionFactor
        +decimal BaseQuantity
        +decimal TotalPrice
        +decimal TotalCost
    }

    class Invoice {
        +InvoiceType InvoiceType
        +string VoucherSeries
        +string InvoiceNumber
        +Guid? OrderId
        +Guid AccountId
        +Guid? TransporterAccountId
        +string BiltyNumber
        +string InvoiceStatus
        +decimal GrandTotal
        +decimal AmountPaid
        +decimal BalanceDue
        +string IdempotencyKey
    }

    class InvoiceItem {
        +Guid InvoiceId
        +Guid? OrderItemId
        +Guid WarehouseId
        +Guid ProductId
        +Guid BatchId
        +Guid UnitId
        +decimal Quantity
        +decimal UnitPrice
        +decimal BaseQuantity
        +decimal LineTotal
        +decimal LineCogs
    }

    class InvoiceCharge {
        +Guid InvoiceId
        +string ChargeType
        +ChargeDirection ChargeDirection
        +AccountingTreatment AccountingTreatment
        +Guid? PayableAccountId
        +decimal Amount
    }

    class InboundMessage {
        +string Wamid
        +string SenderPhone
        +string Channel
        +string AudioMediaId
        +string TranscriptionText
        +InboundProcessingStatus ProcessingStatus
        +Guid? MatchedOrderId
        +decimal? AiConfidenceScore
    }

    class OutboxEvent {
        +string EventType
        +string DedupeKey
        +string PayloadJson
        +int AttemptCount
        +DateTimeOffset AvailableAt
        +DateTimeOffset? LockedAt
        +DateTimeOffset? ProcessedAt
    }

    class AuditLog {
        +Guid? UserId
        +string ActorSnapshot
        +string ActionTaken
        +string EntityName
        +Guid? EntityId
        +Guid? CorrelationId
    }

    class IUnitOfWork {
        <<interface>>
        +SaveChangesAsync(ct) Task~int~
        +BeginTransactionAsync(ct) Task
        +CommitTransactionAsync(ct) Task
        +RollbackTransactionAsync(ct) Task
    }

    class IOrderService {
        <<interface>>
        +GetOrdersAsync(ct) Task~Result~
        +GetOrderByIdAsync(id, ct) Task~Result~
        +CreateOrderAsync(order, ct) Task~Result~
    }

    class IInventoryService {
        <<interface>>
        +GetStockItemsAsync(warehouseId, ct) Task~Result~
        +GetBatchesAsync(productId, warehouseId, ct) Task~Result~
        +GetWarehousesAsync(ct) Task~Result~
    }

    class IAccountService {
        <<interface>>
        +GetAccountsAsync(ct) Task~Result~
        +GetAccountByIdAsync(id, ct) Task~Result~
        +CreateAccountAsync(account, ct) Task~Result~
        +GetLedgerEntriesAsync(accountId, ct) Task~Result~
    }

    class IInvoiceService {
        <<interface>>
        +GetInvoicesAsync(ct) Task~Result~
        +GetInvoiceByIdAsync(id, ct) Task~Result~
        +CreateInvoiceAsync(invoice, ct) Task~Result~
    }

    class SupervisorAgent {
        +CoordinateAsync(intent, ct) Task~Result~
    }

    BaseEntity <|-- User
    BaseEntity <|-- Category
    BaseEntity <|-- UnitOfMeasure
    BaseEntity <|-- Product
    BaseEntity <|-- Warehouse
    BaseEntity <|-- StockItem
    BaseEntity <|-- StockBatch
    BaseEntity <|-- StockReservation
    BaseEntity <|-- StockMovement
    BaseEntity <|-- Account
    BaseEntity <|-- LedgerEntry
    BaseEntity <|-- LedgerAllocation
    BaseEntity <|-- Order
    BaseEntity <|-- OrderItem
    BaseEntity <|-- Invoice
    BaseEntity <|-- InvoiceItem
    BaseEntity <|-- InvoiceCharge
    BaseEntity <|-- InboundMessage
    BaseEntity <|-- OutboxEvent
    BaseEntity <|-- AuditLog

    Tenant "1" --> "*" User : owns
    Category "0..1" --> "*" Product : classifies
    UnitOfMeasure "1" --> "*" Product : base/secondary unit
    Warehouse "1" --> "*" StockBatch : holds
    Product "1" --> "*" StockBatch : batched as
    StockBatch "1" --> "*" StockMovement : audited by
    StockBatch "1" --> "*" StockReservation : reserved by
    Account "1" --> "*" Order : places
    Order "1" *-- "1..*" OrderItem : contains
    OrderItem "1" --> "*" StockReservation : allocates
    Order "0..1" --> "0..1" Invoice : fulfilled by
    Account "1" --> "*" Invoice : billed to
    Invoice "1" *-- "1..*" InvoiceItem : line items
    Invoice "1" *-- "*" InvoiceCharge : wholesale charges
    Account "1" --> "*" LedgerEntry : khata entries
    LedgerEntry "1" --> "*" LedgerAllocation : settles FIFO
    LedgerEntry "0..1" --> "0..1" LedgerEntry : reverses

    SupervisorAgent ..> IOrderService : delegates via OrderTools
    SupervisorAgent ..> IAccountService : delegates via LedgerTools
    IOrderService ..> IInventoryService : reserves FEFO stock
    IOrderService ..> IUnitOfWork : commits ACID tx
    IInvoiceService ..> IUnitOfWork : commits ACID tx
    IAccountService ..> IUnitOfWork : commits ACID tx
```

---

### 3.8 Entity-Relationship Diagram (ERD — 21 Tables)

**Architectural Walkthrough:**  
This ERD models all **21 PostgreSQL tables** defined in [`Docs/Schemas/LedgerAI_Schema_v2.sql`](Docs/Schemas/LedgerAI_Schema_v2.sql), showing primary keys (`PK`), tenant-composite foreign keys (`FK`), unique constraints (`UK`), generated columns (`voucher_series`, `balance_due`, `total_price`, `total_cost`, `line_total`, `line_cogs`), and exact domain columns.

```mermaid
erDiagram
    TENANTS {
        uuid id PK
        varchar tenant_code UK
        varchar business_name
        varchar domain_slug UK
        varchar whats_app_phone_number_id UK
        char currency_code
        boolean is_active
    }

    USERS {
        uuid id PK
        uuid tenant_id FK "uq_users_tenant_id"
        varchar user_code UK "tenant_id+user_code"
        varchar email UK "tenant_id+email"
        varchar role "Owner/Admin/Manager/Operator/Viewer"
        boolean is_active
    }

    CATEGORIES {
        uuid id PK
        uuid tenant_id FK "uq_categories_tenant_id"
        varchar name UK "tenant_id+name"
        boolean is_active
    }

    UNITS_OF_MEASURE {
        uuid id PK
        uuid tenant_id FK "uq_uom_tenant_id"
        varchar unit_code UK "tenant_id+unit_code"
        varchar name UK "tenant_id+name"
        boolean allow_fractional
        jsonb aliases "GIN indexed"
    }

    PRODUCTS {
        uuid id PK
        uuid tenant_id FK "uq_products_tenant_id"
        varchar product_code UK "tenant_id+product_code"
        uuid category_id FK
        uuid base_unit_id FK
        uuid secondary_unit_id FK
        numeric pack_size
        numeric weighted_avg_cost
        numeric default_sales_price
        numeric minimum_stock
        jsonb attributes "GIN indexed"
    }

    WAREHOUSES {
        uuid id PK
        uuid tenant_id FK "uq_warehouses_tenant_id"
        varchar warehouse_code UK "tenant_id+warehouse_code"
        varchar name
    }

    STOCK_ITEMS {
        uuid id PK
        uuid tenant_id FK
        uuid warehouse_id FK "uq_stock_items_warehouse_product"
        uuid product_id FK "uq_stock_items_warehouse_product"
        numeric quantity_on_hand "trigger-maintained"
        numeric quantity_reserved "trigger-maintained"
    }

    STOCK_BATCHES {
        uuid id PK
        uuid tenant_id FK "uq_stock_batches_tuple"
        uuid warehouse_id FK "uq_stock_batches_tuple"
        uuid product_id FK "uq_stock_batches_tuple"
        varchar batch_code UK "tenant+wh+prod+batch"
        numeric unit_cost
        numeric quantity_on_hand
        numeric quantity_reserved
        date expires_at "FEFO index"
    }

    STOCK_MOVEMENTS {
        uuid id PK
        uuid tenant_id FK
        uuid warehouse_id FK "batch_tuple FK"
        uuid product_id FK "batch_tuple FK"
        uuid batch_id FK "batch_tuple FK"
        varchar movement_type
        numeric quantity_delta
        numeric unit_cost
        varchar reference_type
        uuid reference_id
    }

    ACCOUNTS {
        uuid id PK
        uuid tenant_id FK "uq_accounts_tenant_id"
        varchar account_code UK "tenant_id+account_code"
        varchar account_type
        varchar name
        numeric current_balance
        numeric credit_limit
        numeric reserved_credit
        varchar risk_tier
    }

    ORDERS {
        uuid id PK
        uuid tenant_id FK "uq_orders_tenant_id"
        varchar order_code UK "tenant_id+order_code"
        uuid account_id FK
        varchar order_status
        varchar payment_terms
        numeric total_amount
        numeric upfront_paid_amount
        numeric ai_confidence_score
        boolean requires_approval
        varchar idempotency_key UK "tenant_id+idempotency_key"
        uuid approved_by FK
    }

    ORDER_ITEMS {
        uuid id PK
        uuid tenant_id FK "uq_order_items_tenant_order_item"
        uuid order_id FK
        uuid product_id FK
        uuid warehouse_id FK
        uuid batch_id FK "batch_tuple FK"
        uuid ordered_unit_id FK
        numeric ordered_quantity
        numeric ordered_unit_price
        numeric conversion_factor
        numeric base_quantity
        numeric total_price "STORED generated"
        numeric total_cost "STORED generated"
    }

    STOCK_RESERVATIONS {
        uuid id PK
        uuid tenant_id FK
        uuid order_id FK "tenant+order+item FK"
        uuid order_item_id FK "uq_stock_reservations_item_batch"
        uuid warehouse_id FK "batch_tuple FK"
        uuid product_id FK "batch_tuple FK"
        uuid batch_id FK "batch_tuple FK"
        numeric reserved_quantity
        numeric released_quantity
        numeric committed_quantity
        varchar status
    }

    INVOICES {
        uuid id PK
        uuid tenant_id FK "uq_invoices_tenant_id"
        varchar invoice_type "PURCHASE/SALE"
        char voucher_series "00/01 STORED generated"
        varchar invoice_number UK "tenant+type+number"
        uuid order_id FK
        uuid account_id FK
        uuid warehouse_id FK
        uuid transporter_account_id FK
        varchar bilty_number
        varchar invoice_status
        numeric grand_total
        numeric amount_paid
        numeric balance_due "STORED generated"
        varchar idempotency_key UK "tenant+idempotency_key"
    }

    INVOICE_ITEMS {
        uuid id PK
        uuid tenant_id FK
        uuid invoice_id FK
        uuid order_item_id FK
        uuid warehouse_id FK "batch_tuple FK"
        uuid product_id FK "batch_tuple FK"
        uuid batch_id FK "batch_tuple FK"
        uuid unit_id FK
        numeric quantity
        numeric unit_price
        numeric base_quantity
        numeric line_total "STORED generated"
        numeric line_cogs "STORED generated"
    }

    INVOICE_CHARGES {
        uuid id PK
        uuid tenant_id FK
        uuid invoice_id FK
        varchar charge_type
        varchar charge_direction
        varchar accounting_treatment
        uuid payable_account_id FK
        numeric amount
    }

    LEDGER_ENTRIES {
        uuid id PK
        uuid tenant_id FK "uq_ledger_entries_tenant_account_id"
        uuid account_id FK
        uuid order_id FK
        uuid invoice_id FK "uq_ledger_entries_invoice_entry"
        varchar entry_type "DEBIT/CREDIT"
        numeric amount
        numeric running_balance
        varchar idempotency_key UK "tenant+idempotency_key"
        uuid reverses_entry_id FK "uq_ledger_entries_single_reversal"
    }

    LEDGER_ALLOCATIONS {
        uuid id PK
        uuid tenant_id FK
        uuid account_id FK
        uuid debit_entry_id FK "uq_alloc_pair"
        uuid credit_entry_id FK "uq_alloc_pair"
        numeric amount
    }

    INBOUND_MESSAGES {
        uuid id PK
        uuid tenant_id FK
        varchar wamid UK
        varchar sender_phone
        varchar channel
        varchar audio_media_id
        text transcription_text
        varchar processing_status
        uuid matched_order_id FK
        numeric ai_confidence_score
    }

    OUTBOX_EVENTS {
        uuid id PK
        uuid tenant_id FK
        varchar event_type
        varchar dedupe_key UK "tenant_id+dedupe_key"
        jsonb payload
        int attempt_count
        timestamptz available_at
        timestamptz locked_at
        timestamptz processed_at
    }

    AUDIT_LOGS {
        uuid id PK
        uuid tenant_id FK
        uuid user_id FK
        varchar actor_snapshot
        varchar action_taken
        varchar entity_name
        uuid entity_id
        uuid correlation_id
    }

    TENANTS ||--o{ USERS : "tenant_id"
    TENANTS ||--o{ CATEGORIES : "tenant_id"
    TENANTS ||--o{ UNITS_OF_MEASURE : "tenant_id"
    TENANTS ||--o{ PRODUCTS : "tenant_id"
    TENANTS ||--o{ WAREHOUSES : "tenant_id"
    TENANTS ||--o{ ACCOUNTS : "tenant_id"
    TENANTS ||--o{ INBOUND_MESSAGES : "tenant_id"
    TENANTS ||--o{ OUTBOX_EVENTS : "tenant_id"
    TENANTS ||--o{ AUDIT_LOGS : "tenant_id"

    CATEGORIES ||--o{ PRODUCTS : "category_id"
    UNITS_OF_MEASURE ||--o{ PRODUCTS : "base_unit_id / secondary_unit_id"
    WAREHOUSES ||--o{ STOCK_BATCHES : "warehouse_id"
    PRODUCTS ||--o{ STOCK_BATCHES : "product_id"
    WAREHOUSES ||--o{ STOCK_ITEMS : "warehouse_id"
    PRODUCTS ||--o{ STOCK_ITEMS : "product_id"
    STOCK_BATCHES ||--o{ STOCK_MOVEMENTS : "batch_tuple_fk"

    ACCOUNTS ||--o{ ORDERS : "account_id"
    ORDERS ||--|{ ORDER_ITEMS : "order_id"
    PRODUCTS ||--o{ ORDER_ITEMS : "product_id"
    WAREHOUSES ||--o{ ORDER_ITEMS : "warehouse_id"
    UNITS_OF_MEASURE ||--o{ ORDER_ITEMS : "ordered_unit_id"
    STOCK_BATCHES ||--o{ ORDER_ITEMS : "batch_tuple_fk"

    ORDER_ITEMS ||--o{ STOCK_RESERVATIONS : "order_item_id"
    STOCK_BATCHES ||--o{ STOCK_RESERVATIONS : "batch_tuple_fk"

    ORDERS ||--o{ INVOICES : "order_id"
    ACCOUNTS ||--o{ INVOICES : "account_id / transporter_account_id"
    WAREHOUSES ||--o{ INVOICES : "warehouse_id"
    INVOICES ||--|{ INVOICE_ITEMS : "invoice_id"
    ORDER_ITEMS ||--o{ INVOICE_ITEMS : "order_item_id"
    STOCK_BATCHES ||--o{ INVOICE_ITEMS : "batch_tuple_fk"
    INVOICES ||--o{ INVOICE_CHARGES : "invoice_id"
    ACCOUNTS ||--o{ INVOICE_CHARGES : "payable_account_id"

    ACCOUNTS ||--o{ LEDGER_ENTRIES : "account_id"
    ORDERS ||--o{ LEDGER_ENTRIES : "order_id"
    INVOICES ||--o{ LEDGER_ENTRIES : "invoice_id"
    LEDGER_ENTRIES ||--o| LEDGER_ENTRIES : "reverses_entry_id"
    LEDGER_ENTRIES ||--o{ LEDGER_ALLOCATIONS : "debit_entry_id / credit_entry_id"
    ACCOUNTS ||--o{ LEDGER_ALLOCATIONS : "account_id"

    ORDERS ||--o{ INBOUND_MESSAGES : "matched_order_id"
    USERS ||--o{ AUDIT_LOGS : "user_id"
```

---

### 3.9 State Chart Diagram (Order, Reservation & Invoice Lifecycle)

**Architectural Walkthrough:**  
This composite state chart models the coupled lifecycles enforced by `OrderStatus`, `stock_reservations.status`, and `invoices.invoice_status` in [`LedgerAI_Schema_v2.sql`](Docs/Schemas/LedgerAI_Schema_v2.sql), along with exact PostgreSQL atomic function triggers (`fn_reserve_batch_stock`, `fn_release_stock_reservation`, `fn_commit_batch_stock`, `fn_apply_account_balance_delta`).

```mermaid
stateDiagram-v2
    state "Order Lifecycle (orders.order_status)" as OrderLifecycle {
        [*] --> PENDING_APPROVAL : "AI confidence < 0.85 OR credit_exposure > credit_limit"
        [*] --> VALIDATED : "confidence >= 0.85 AND credit_exposure <= credit_limit\n[fn_reserve_batch_stock + fn_apply_account_balance_delta]"

        PENDING_APPROVAL --> VALIDATED : "Manager Approves\n[fn_reserve_batch_stock + reserve credit]"
        PENDING_APPROVAL --> REJECTED : "Manager Rejects Proposal"

        VALIDATED --> COMMITTED : "Issue Sale Invoice (01)\n[fn_commit_batch_stock + release reserved_credit + Khata DEBIT]"
        VALIDATED --> CANCELLED : "Order Cancelled\n[fn_release_stock_reservation + release reserved_credit]"

        COMMITTED --> [*]
        REJECTED --> [*]
        CANCELLED --> [*]
    }

    state "StockReservation Lifecycle (stock_reservations.status)" as ReservationLifecycle {
        [*] --> ACTIVE : "fn_reserve_batch_stock()\n[reserved_quantity > 0]"
        ACTIVE --> PARTIALLY_RELEASED : "fn_release_stock_reservation(partial)\n[released + committed < reserved]"
        ACTIVE --> RELEASED : "fn_release_stock_reservation(full)\n[Order CANCELLED]"
        PARTIALLY_RELEASED --> RELEASED : "fn_release_stock_reservation(remaining)\n[released + committed = reserved]"
        ACTIVE --> RES_COMMITTED : "fn_commit_batch_stock()\n[released + committed = reserved]"
        PARTIALLY_RELEASED --> RES_COMMITTED : "fn_commit_batch_stock(remaining)\n[released + committed = reserved]"

        RELEASED --> [*]
        RES_COMMITTED --> [*]
    }

    state "Invoice Payment Lifecycle (invoices.invoice_status)" as InvoiceLifecycle {
        [*] --> DRAFT : "Save Unposted Voucher"
        [*] --> ISSUED : "Post 00 Purchase / 01 Sale\n[amount_paid = 0]"
        DRAFT --> ISSUED : "Post Voucher"
        DRAFT --> VOID : "Discard Draft"

        ISSUED --> PARTIALLY_PAID : "FIFO Allocation Applied\n[0 < amount_paid < grand_total]"
        ISSUED --> PAID : "Full Settlement / Upfront Cash\n[amount_paid = grand_total]"
        ISSUED --> VOID : "Void & Reverse LedgerEntry"

        PARTIALLY_PAID --> PAID : "Remaining FIFO Allocation\n[amount_paid = grand_total]"
        PARTIALLY_PAID --> VOID : "Void & Reverse Allocations"

        PAID --> [*]
        VOID --> [*]
    }
```

---

### 3.10 State Transition Diagram (Inbound Message & Outbox Processing States)

**Architectural Walkthrough:**  
This diagram captures the discrete operational state transitions enforced in `inbound_messages.processing_status` (`InboundProcessingStatus` enum) and `outbox_events` (`OutboxDispatcherWorker` polling loop and exponential backoff retries).

```mermaid
stateDiagram-v2
    state "InboundMessage Processing (inbound_messages.processing_status)" as InboundFlow {
        [*] --> RECEIVED : "Webhook POST accepted\n[HMAC valid & wamid unique]"
        RECEIVED --> IGNORED : "Non-actionable status update /\nUnsupported event"
        RECEIVED --> PROCESSING : "Worker / Pipeline claims message\n[STT + Sanitizer + IntentExtractor]"
        PROCESSING --> PROCESSED : "Intent resolved & Order/Reply created\n[processed_at SET]"
        PROCESSING --> FAILED : "STT, LLM, or Validation exception\n[error_log SET]"
        PROCESSING --> IGNORED : "Greeting / non-transactional noise"

        PROCESSED --> [*]
        FAILED --> [*]
        IGNORED --> [*]
    }

    state "OutboxEvent Delivery Lifecycle (outbox_events)" as OutboxFlow {
        [*] --> PENDING : "Transactional Insert\n[processed_at IS NULL, attempt_count = 0]"
        PENDING --> LOCKED : "OutboxDispatcherWorker claims row\n[available_at <= now(), locked_at SET]"
        LOCKED --> OUTBOX_PROCESSED : "WhatsAppClient / LedgerHub succeed\n[processed_at SET]"
        LOCKED --> RETRY_SCHEDULED : "Transient delivery error\n[attempt_count++, last_error SET,\navailable_at = now() + backoff, locked_at = NULL]"
        RETRY_SCHEDULED --> LOCKED : "Next poll cycle when available_at <= now()\n[attempt_count < max_retries]"
        RETRY_SCHEDULED --> DEAD_LETTER : "attempt_count >= max_retries\n[Manual intervention / alert]"

        OUTBOX_PROCESSED --> [*]
        DEAD_LETTER --> [*]
    }
```

---

## 4. Domain Mathematical, Accounting & Risk Formulas

All financial and inventory calculations execute using exact `decimal` arithmetic rounded to **4 decimal places** (`MidpointRounding.AwayFromZero`), aligned with PostgreSQL `NUMERIC(18,4)`:

1. **Two-Tier Unit Conversion (`BR-MATH-001`):**
   $$\text{base\_quantity} = \text{round}(\text{ordered\_quantity} \times \text{conversion\_factor}, 4)$$
   where $\text{conversion\_factor} = 1$ for `base_unit_id` and $\text{conversion\_factor} = \text{pack\_size}$ for `secondary_unit_id`.

2. **Purchase Landed Cost Proration & WAC (`BR-MATH-004`):**
   $$\text{allocated\_charge}_i = \text{round}\left(L_{\text{total}} \times \frac{\text{line\_total}_i - \text{tax\_amount}_i}{V_{\text{total}}}, 4\right)$$
   $$\text{batch\_unit\_cost}_i = \text{round}\left(\frac{(\text{line\_total}_i - \text{tax\_amount}_i) + \text{allocated\_charge}_i}{\text{base\_quantity}_i}, 4\right)$$
   $$\text{WAC}_{\text{new}} = \text{round}\left(\frac{(Q_{\text{old}} \times C_{\text{old}}) + \sum (\text{base\_quantity}_{\text{in}} \times \text{batch\_unit\_cost}_i)}{\max(Q_{\text{old}} + \sum \text{base\_quantity}_{\text{in}}, 1)}, 4\right)$$

3. **Invoice Grand Total (`BR-MATH-003`):**
   $$\text{grand\_total} = \text{round}\left((\text{subtotal\_amount} - \text{discount\_amount} + \text{tax\_amount}) + C_{\text{ADD\_TO\_BILL}} - C_{\text{DEDUCT\_FROM\_BILL}}, 4\right)$$

4. **Gross Profit (`v_invoice_profit_summary`):**
   $$\text{gross\_profit} = (\text{subtotal\_amount} - \text{discount\_amount}) - \sum \text{line\_cogs} - \sum \text{charge\_amount}(\text{FULFILLMENT\_EXPENSE}, \text{DISCOUNT\_WAIVER})$$

5. **Udhaar Khata Credit Exposure & Risk Tiers (`BR-MATH-005`):**
   - `current_balance > 0` (`DR`): Receivable from customer / advance to supplier.
   - `current_balance < 0` (`CR`): Payable to supplier / advance from customer.
   - $\text{credit\_exposure} = \max(\text{current\_balance}, 0) + \text{reserved\_credit}$ (order gated when $\text{credit\_exposure} + \text{new\_exposure} > \text{credit\_limit}$).
   - Risk Tiers: `LOW`, `MEDIUM`, `HIGH`, `CRITICAL` (see [`Docs/Pdfs/Mathematics Calculations and Categories.pdf`](Docs/Pdfs/Mathematics%20Calculations%20and%20Categories.pdf) and SRS §5.5).

---

## 5. Local Development & Production Deployment

### Local Quick Start

1. **Frontend (`LedgerAI.Web`):**
   ```bash
   cd LedgerAI.Web
   npm install
   npm run dev      # http://localhost:5173
   npm run build    # tsc -b && vite build
   ```
2. **Database Bootstrap (choose one path):**
   ```bash
   # Path A: EF Core Code-First + SQL Hardening Patch
   cd LedgerAI.Api
   dotnet ef database update
   psql "$CONNECTION_STRING" -f ../Docs/Schemas/patch-update-efcore.sql

   # Path B: Standalone PostgreSQL 16+ Schema
   psql -U postgres -d postgres -f Docs/Schemas/LedgerAI_Schema_v2.sql
   ```
3. **Backend API (`LedgerAI.Api`):**
   ```bash
   cd LedgerAI.Api
   dotnet restore && dotnet build && dotnet run
   ```
   - Health: `GET http://localhost:5284/health`
   - Metadata: `GET http://localhost:5284/api/metadata`
   - Scalar API Docs: `http://localhost:5284/scalar/v1`
   - SignalR Hub: `/hubs/ledger`

### Production Deployment

- **Netlify:** Pre-configured via [`netlify.toml`](netlify.toml) and [`LedgerAI.Web/public/_redirects`](LedgerAI.Web/public/_redirects) (`Base: LedgerAI.Web`, `Publish: dist`, SPA rewrite `/* -> /index.html`).
- **Vercel:** Pre-configured via [`vercel.json`](vercel.json), [`vercel.yaml`](vercel.yaml), and [`LedgerAI.Web/vercel.json`](LedgerAI.Web/vercel.json) (`npm --prefix LedgerAI.Web run build`, output `LedgerAI.Web/dist`).

---

## 6. Project Team & Contributions

- **Haider Ali (`23014198-097`)** — Project Manager, Backend Architect & Database Engineer
- **Ibtisam Kashif (`23014198-083`)** — AI Orchestration, NLP Pipeline & QA Engineer
- **Fazina Mukhtar (`23014198-088`)** — Frontend Lead (`React 18+` PWA) & UX Engineer

See [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`LICENSE`](LICENSE) for governance and licensing terms.

---

## 7. Dedicated Architecture, Database & Project Schedule Diagrams

> **Document ID:** `LEDGERAI-DIAGRAMS-2026-V2.3`  
> **Repository Root Reference:** Companion visual architecture specification to [`README.md`](README.md) (all sections in `README.md` are preserved untouched).  
> **Authoritative Sources:** [`Docs/Schemas/LedgerAI_Schema_v2.sql`](Docs/Schemas/LedgerAI_Schema_v2.sql), [`LedgerAI.Api/`](LedgerAI.Api/), [`LedgerAI.Web/`](LedgerAI.Web/), [`Docs/Pdfs/LedgerAI_Team_Execution_Plan.pdf`](Docs/Pdfs/LedgerAI_Team_Execution_Plan.pdf), [`Docs/Pdfs/PROPOSL _final_ledgerai.pdf`](Docs/Pdfs/PROPOSL%20_final_ledgerai.pdf), [`Docs/Pdfs/ledgerai_complete_system_design_architecture_specification.md`](Docs/Pdfs/ledgerai_complete_system_design_architecture_specification.md), and [`Docs/Pdfs/ledgerai_complete_software_requirements_specification_srs.md`](Docs/Pdfs/ledgerai_complete_software_requirements_specification_srs.md).  
> **Note on Schedule Source:** `Doc-Chap1.md` is not present in the workspace; all activity IDs (`1.1`–`8.3`), durations, and Gantt workstreams (`R1`–`R3`, `A1`–`A18`, `B1`–`B8`, `F1`–`F5`, `Q1`–`Q6`, `D1`–`D5`) are grounded directly in `Docs/Pdfs/PROPOSL _final_ledgerai.pdf` (Section 1.9) and `Docs/Pdfs/LedgerAI_Team_Execution_Plan.pdf`.

### 7.1 System Component Diagram

```mermaid
flowchart TB
    subgraph Client["Tier 1: Client Presentation (LedgerAI.Web — React 18+ Vite TypeScript PWA)"]
        PWA["React PWA Shell & Dashboards\n(src/views/, src/components/)"]
        MediaRec["HTML5 MediaRecorder\n(.webm / .mp4 / .ogg audio capture)"]
        SignalRCli["SignalR Client\n(src/core/http/signalrClient.ts)"]
        RepoLayer["Tri-Mode BaseRepository<T>\n('mock' | 'api' | 'supabase')"]
        PWA --- MediaRec
        PWA --- SignalRCli
        PWA --- RepoLayer
    end

    subgraph Ingress["Tier 2: Communication & Ingress Gateway"]
        WAWebhook["WhatsAppWebhookController\n(GET verify / POST /api/webhooks/whatsapp)"]
        SigVerifier["WebhookSignatureVerifier\n(HMAC-SHA256)"]
        WAClient["WhatsAppClient\n(Meta Cloud API Graph POST)"]
        WhisperSTT["OpenAI Whisper STT Pipeline\n(.ogg / .wav / .mp3 / .webm / .mp4)"]
        WAWebhook --> SigVerifier
        WAWebhook --> WhisperSTT
    end

    subgraph AI["Tier 3: Agentic AI Orchestration (LedgerAI.Api/src/AI — Zero Direct DB Access)"]
        Sanitizer["TextSanitizerPipeline"]
        Extractor["IntentExtractorAgent"]
        Validator["IntentValidationPipeline\n(confidence >= 0.85)"]
        Supervisor["SupervisorAgent"]
        OrderAg["OrderAgent"]
        LedgerAg["LedgerAgent"]
        Router["LlmFailoverRouter\n(Groq LPU -> HuggingFace)"]
        Tools["Typed C# Tool Wrappers\n(OrderTools, LedgerTools, CatalogTools)"]
        Telemetry["AiDecisionLogger\n(IAiTelemetryService)"]

        Sanitizer --> Extractor
        Extractor <--> Router
        Extractor --> Validator
        Validator --> Supervisor
        Supervisor --> OrderAg
        Supervisor --> LedgerAg
        OrderAg --> Tools
        LedgerAg --> Tools
        Supervisor --> Telemetry
    end

    subgraph Core["Tier 4: .NET 9 Modular Monolith Core (LedgerAI.Api/src/)"]
        MW["TenantResolutionMiddleware & ExceptionHandlingMiddleware"]
        Controllers["REST Controllers\n(Catalog, Inventory, Accounts, Orders, Invoices, AiChat, Metadata)"]
        ModTenant["TenantAdmin\n(TenantService)"]
        ModCatalog["Catalog\n(CatalogService)"]
        ModInv["Inventory\n(InventoryService)"]
        ModAcc["Accounts\n(AccountService)"]
        ModOrd["Orders\n(OrderService)"]
        ModInvBill["Invoicing\n(InvoiceService)"]
        ModOps["Operations\n(InboundMessage, OutboxEvent, AuditLog)"]
        UoW["UnitOfWork & Repository<T>\n(LedgerDbContext + TenantRlsInterceptor)"]
        OutboxWorker["OutboxDispatcherWorker\n(BackgroundService)"]
        Hub["SignalR LedgerHub\n(/hubs/ledger)"]

        MW --> Controllers
        Controllers --> ModTenant & ModCatalog & ModInv & ModAcc & ModOrd & ModInvBill
        ModTenant & ModCatalog & ModInv & ModAcc & ModOrd & ModInvBill & ModOps --> UoW
    end

    subgraph DB["Tier 5: PostgreSQL 16+ Persistence Engine (LedgerAI_Schema_v2.sql)"]
        Tables["21 Composite-Tenant Tables\n(tenants..audit_logs + JSONB GIN)"]
        RLS["FORCE ROW LEVEL SECURITY\n(ledgerai_current_tenant_id)"]
        Triggers["Database Triggers\n(trg_sync_stock_items_from_batches,\ntrg_guard_stock_items_direct_write,\ntrg_validate_ledger_allocation,\ntrg_audit_logs_immutable)"]
        Funcs["Atomic Lock Functions\n(fn_reserve_batch_stock, fn_release_stock_reservation,\nfn_commit_batch_stock, fn_apply_account_balance_delta)"]
        Tables --- RLS
        Tables --- Triggers
        Tables --- Funcs
    end

    RepoLayer <-->|"HTTPS REST + JWT / X-Tenant-Id"| MW
    MediaRec -->|"Audio Upload"| Controllers
    SignalRCli <-->|"WSS /hubs/ledger"| Hub
    WAWebhook -->|"Normalized Text"| Sanitizer
    Controllers -->|"AiChatController.PostMessage"| Sanitizer
    Tools -->|"Typed Service Calls"| ModOrd & ModAcc & ModCatalog
    Telemetry -->|"Live Decision Trace"| Hub
    UoW -->|"Npgsql + SET LOCAL app.current_tenant"| Tables
    Tables -->|"Poll outbox_events"| OutboxWorker
    OutboxWorker -->|"Push Events"| Hub
    OutboxWorker -->|"Send Reply"| WAClient
```

**Walkthrough:**  
This component diagram maps every runtime module in [`LedgerAI.Web`](LedgerAI.Web/src/) and [`LedgerAI.Api`](LedgerAI.Api/src/) across the five architectural tiers. The AI layer (`Tier 3`) sits behind a strict tool-calling airgap (`OrderTools`, `LedgerTools`, `CatalogTools`) with no direct `LedgerDbContext` dependency, while `TenantRlsInterceptor` sets `app.current_tenant` on every PostgreSQL session so `FORCE ROW LEVEL SECURITY` and atomic `fn_*` stored functions enforce multi-tenancy and concurrency inside `Tier 5`.

---

### 7.2 System Architecture Workflow

```mermaid
flowchart TB
    T1["TIER 1: Presentation Layer (React 18+ Vite TypeScript PWA)\nExecutive Dashboard | Udhaar Khata UI | Interactive AI Chat | HTML5 MediaRecorder | SignalR Client"]
    T2["TIER 2: Communication & Ingress Gateway\nMeta WhatsApp Cloud API Webhook (HMAC-SHA256 + wamid) | OpenAI Whisper STT (.ogg / .wav / .mp3 / .webm)"]
    T3["TIER 3: Agentic AI Orchestration Layer (Isolated)\nTextSanitizerPipeline | IntentExtractorAgent (Groq LPU / HuggingFace LlmFailoverRouter) | IntentValidationPipeline | SupervisorAgent"]
    T4["TIER 4: Application Core (.NET 9 Web API + SignalR LedgerHub)\nTenantResolutionMiddleware | Catalog, Inventory, Accounts, Orders, Invoicing Modules | UnitOfWork | OutboxDispatcherWorker"]
    T5["TIER 5: Persistence Layer (PostgreSQL 16+)\n21 Composite-Tenant Tables | FORCE RLS | JSONB GIN Indexes | Stock/Audit/Allocation Triggers | fn_* Atomic Lock Helpers"]

    T1 -->|"1. HTTPS REST / Audio / WhatsApp Webhook"| T2
    T1 -->|"1b. Direct ERP REST Commands (AI-Independent Path)"| T4
    T2 -->|"2. Transcribed & Sanitized Payload"| T3
    T3 -->|"3. Validated Tool Payload / CreateOrderDto"| T4
    T4 -->|"4. ACID Transaction & Atomic Locks (SET LOCAL app.current_tenant)"| T5
    T5 -.->|"5. Outbox Events (outbox_events) -> OutboxDispatcherWorker"| T4
    T4 -.->|"5b. Real-Time SignalR Broadcast (LedgerHub)"| T1
    T4 -.->|"5c. Outbound WhatsApp Reply (WhatsAppClient)"| T2
```

**Walkthrough:**  
The workflow illustrates the five-tier data and trust progression from [`PROPOSL _final_ledgerai.pdf`](Docs/Pdfs/PROPOSL%20_final_ledgerai.pdf) (Section 1.8) and [`Program.cs`](LedgerAI.Api/Program.cs):
1. **Step 1 (`HTTPS REST / Audio / WhatsApp Webhook`):** Client browsers or Meta WhatsApp Cloud API submit text, voice notes, or direct REST requests (`1b` bypasses AI completely for deterministic ERP operations).
2. **Step 2 (`Transcribed & Sanitized Payload`):** Audio streams are transcribed via Whisper STT and stored in `inbound_messages`, then passed to `TextSanitizerPipeline`.
3. **Step 3 (`Validated Tool Payload / CreateOrderDto`):** `IntentExtractorAgent` + `IntentValidationPipeline` + `SupervisorAgent` produce schema-validated tool arguments.
4. **Step 4 (`ACID Transaction & Atomic Locks`):** `.NET 9` domain modules execute via `UnitOfWork` and `TenantRlsInterceptor` against PostgreSQL 16+ `FORCE RLS` tables and `fn_*` locks.
5. **Step 5 (`Outbox & Real-Time SignalR / WhatsApp Reply`):** Committed `outbox_events` are dispatched asynchronously by `OutboxDispatcherWorker` to `LedgerHub` (`WSS /hubs/ledger`) and `WhatsAppClient`.

---

### 7.3 Entity-Relationship Diagram (EERD)

```mermaid
erDiagram
    TENANTS ||--o{ USERS : "employs (tenant_id)"
    TENANTS ||--o{ CATEGORIES : "organizes (tenant_id)"
    TENANTS ||--o{ UNITS_OF_MEASURE : "defines (tenant_id)"
    TENANTS ||--o{ PRODUCTS : "catalogs (tenant_id)"
    TENANTS ||--o{ WAREHOUSES : "operates (tenant_id)"
    TENANTS ||--o{ ACCOUNTS : "registers (tenant_id)"
    TENANTS ||--o{ INBOUND_MESSAGES : "ingests (tenant_id)"
    TENANTS ||--o{ OUTBOX_EVENTS : "queues (tenant_id)"
    TENANTS ||--o{ AUDIT_LOGS : "records (tenant_id)"

    CATEGORIES ||--o{ PRODUCTS : "classifies (tenant_id, category_id)"
    UNITS_OF_MEASURE ||--o{ PRODUCTS : "base_unit_id / secondary_unit_id"

    WAREHOUSES ||--o{ STOCK_ITEMS : "holds (tenant_id, warehouse_id)"
    PRODUCTS ||--o{ STOCK_ITEMS : "summarizes (tenant_id, product_id)"
    WAREHOUSES ||--o{ STOCK_BATCHES : "stores (tenant_id, warehouse_id)"
    PRODUCTS ||--o{ STOCK_BATCHES : "tracked_in (tenant_id, product_id)"
    STOCK_BATCHES ||--|| STOCK_ITEMS : "trg_sync_stock_items_from_batches"
    STOCK_BATCHES ||--o{ STOCK_MOVEMENTS : "audited_by (batch_tuple FK)"

    USERS ||--o{ ACCOUNTS : "created_by / modified_by"
    ACCOUNTS ||--o{ ORDERS : "places (tenant_id, account_id)"
    USERS ||--o{ ORDERS : "approved_by / created_by"
    ORDERS ||--|{ ORDER_ITEMS : "contains (tenant_id, order_id)"
    PRODUCTS ||--o{ ORDER_ITEMS : "ordered (tenant_id, product_id)"
    WAREHOUSES ||--o{ ORDER_ITEMS : "sourced_from (tenant_id, warehouse_id)"
    UNITS_OF_MEASURE ||--o{ ORDER_ITEMS : "ordered_unit_id"
    STOCK_BATCHES ||--o{ ORDER_ITEMS : "batch_tuple FK"

    ORDER_ITEMS ||--o{ STOCK_RESERVATIONS : "reserves (tenant_id, order_id, order_item_id)"
    STOCK_BATCHES ||--o{ STOCK_RESERVATIONS : "locks (batch_tuple FK)"

    ORDERS ||--o| INVOICES : "fulfilled_by (tenant_id, order_id)"
    ACCOUNTS ||--o{ INVOICES : "billed_to / transporter_account_id"
    WAREHOUSES ||--o{ INVOICES : "warehouse_id"
    INVOICES ||--|{ INVOICE_ITEMS : "line_items (tenant_id, invoice_id)"
    ORDER_ITEMS ||--o{ INVOICE_ITEMS : "order_item_id"
    STOCK_BATCHES ||--o{ INVOICE_ITEMS : "batch_tuple FK"
    INVOICES ||--o{ INVOICE_CHARGES : "charges (tenant_id, invoice_id)"
    ACCOUNTS ||--o{ INVOICE_CHARGES : "payable_account_id"

    ACCOUNTS ||--o{ LEDGER_ENTRIES : "khata_entries (tenant_id, account_id)"
    ORDERS ||--o{ LEDGER_ENTRIES : "order_id"
    INVOICES ||--o{ LEDGER_ENTRIES : "invoice_id"
    LEDGER_ENTRIES ||--o| LEDGER_ENTRIES : "reverses_entry_id (same account)"
    LEDGER_ENTRIES ||--o{ LEDGER_ALLOCATIONS : "debit_entry_id / credit_entry_id"
    ACCOUNTS ||--o{ LEDGER_ALLOCATIONS : "account_id"

    ORDERS ||--o{ INBOUND_MESSAGES : "matched_order_id"
    USERS ||--o{ AUDIT_LOGS : "user_id"
```

**Walkthrough:**  
This EERD represents all **21 relational tables** in [`Docs/Schemas/LedgerAI_Schema_v2.sql`](Docs/Schemas/LedgerAI_Schema_v2.sql). Every cross-table foreign key uses composite tenant tuples `(tenant_id, target_id)` and batch-tuple keys `(tenant_id, batch_id, warehouse_id, product_id)` (`uq_stock_batches_tuple`), ensuring PostgreSQL rejects cross-tenant or mismatched warehouse/product references at the engine layer alongside `FORCE ROW LEVEL SECURITY`.

---

### 7.4 Conversational AI Ingestion Sequence Flow

```mermaid
sequenceDiagram
    autonumber
    actor Buyer as Retail Buyer (WhatsApp / PWA)
    participant Ingress as WhatsAppWebhookController / AiChatController
    participant DB as PostgreSQL (inbound_messages / orders / outbox_events)
    participant STT as Whisper STT Pipeline
    participant Sanitize as TextSanitizerPipeline
    participant Extract as IntentExtractorAgent (LlmFailoverRouter)
    participant Gate as IntentValidationPipeline
    participant Agent as SupervisorAgent / OrderTools
    participant Core as OrderService / InventoryService / AccountService
    participant Hub as SignalR LedgerHub
    participant Outbox as OutboxDispatcherWorker / WhatsAppClient

    Buyer->>Ingress: Send Roman Urdu Text or Voice Note ("50 bori chini bhej dein")
    Ingress->>DB: Verify HMAC-SHA256 & wamid uniqueness -> insert inbound_messages (RECEIVED)

    alt Audio Voice Note (audio_media_id present)
        Ingress->>STT: Transcribe .ogg / .wav / .mp3 / .webm audio
        STT-->>Ingress: Normalized Roman Urdu transcript (update transcription_text)
    end

    Ingress->>Sanitize: Strip prompt injection & normalize text
    Sanitize-->>Extract: Clean text payload
    Extract->>Extract: ExecuteWithFailoverAsync (Groq LPU -> HuggingFace)
    Extract-->>Gate: NormalizedIntentDto + ai_confidence_score

    Gate->>Core: Resolve fuzzy product/UOM aliases & party phone/account
    Gate->>Agent: Route validated intent to SupervisorAgent
    Agent->>Core: Invoke OrderTools -> OrderService.CreateOrderAsync(order)

    Note over Core,DB: Deterministic C# Math & PostgreSQL Atomic Locks
    Core->>DB: Evaluate confidence >= 0.85 AND credit_exposure <= credit_limit

    alt confidence < 0.85 OR credit_exposure > credit_limit
        Core->>DB: Save Order (PENDING_APPROVAL, requires_approval = true) + outbox_events
        Core-->>Hub: Broadcast Approval Alert (AiDecisionLogger + LedgerHub)
    else confidence >= 0.85 AND credit_exposure <= credit_limit
        Core->>DB: Call fn_reserve_batch_stock (FEFO) & fn_apply_account_balance_delta
        Core->>DB: Save Order (VALIDATED) + outbox_events
        Core-->>Hub: Broadcast Live Order & AI Trace (LedgerHub)
    end

    Outbox->>DB: Poll pending outbox_events (processed_at IS NULL)
    Outbox-->>Buyer: Dispatch WhatsApp / Chat Confirmation Summary
```

**Walkthrough:**  
This sequence diagram traces an inbound conversational order from `WhatsAppWebhookController` (`POST /api/webhooks/whatsapp`) or `AiChatController` (`POST /api/aichat/message`) through Whisper transcription, `TextSanitizerPipeline`, `IntentExtractorAgent` (backed by `LlmFailoverRouter`), `IntentValidationPipeline`, `SupervisorAgent`, and `OrderTools`. High-confidence in-credit proposals atomically reserve FEFO batches and credit (`VALIDATED`), whereas low-confidence (`< 0.85`) or over-limit orders enter `PENDING_APPROVAL` for manager sign-off.

---

### 7.5 Order Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> PENDING_APPROVAL : "AI confidence < 0.85\nOR credit_exposure > credit_limit"
    [*] --> VALIDATED : "Manual entry OR (confidence >= 0.85 AND credit_exposure <= credit_limit)\n[fn_reserve_batch_stock + fn_apply_account_balance_delta]"

    PENDING_APPROVAL --> VALIDATED : "Manager Approves (approved_by, approved_at)\n[fn_reserve_batch_stock + reserve credit]"
    PENDING_APPROVAL --> REJECTED : "Manager Rejects Proposal"

    VALIDATED --> COMMITTED : "Sale Invoice (01) Issued\n[fn_commit_batch_stock + release reserved_credit + Khata DEBIT]"
    VALIDATED --> CANCELLED : "Order Cancelled\n[fn_release_stock_reservation + release reserved_credit]"

    COMMITTED --> [*]
    REJECTED --> [*]
    CANCELLED --> [*]
```

**Walkthrough:**  
The state machine matches `OrderStatus` (`LedgerAI.Api/src/Core/Enums/OrderStatus.cs`) and the `orders` check constraint in [`LedgerAI_Schema_v2.sql`](Docs/Schemas/LedgerAI_Schema_v2.sql#L344-L345). Only `VALIDATED` orders hold active `stock_reservations` and `accounts.reserved_credit`; cancelling releases them via `fn_release_stock_reservation`, while issuing a `01` Sale Invoice commits them via `fn_commit_batch_stock` and transitions the order to `COMMITTED`.

---

### 7.6 Dual-Series Invoicing (`00`/`01`)

```mermaid
flowchart TB
    subgraph Purchase00["Series 00 — PURCHASE Voucher Flow (invoices.invoice_type = 'PURCHASE', voucher_series = '00')"]
        P1["Create Purchase Invoice (00)\nwith InvoiceItems & Charges"]
        P2["Prorate Capitalizable Charges\n(FREIGHT_BILTY, LABOR_MAZDOORI, WEIGHING_KANTA)\n[CAPITALIZE_LANDED_COST]"]
        P3["Insert New stock_batches Row\nwith Landed unit_cost"]
        P4["Recalculate products.weighted_avg_cost\n((Q_old * C_old + Q_in * C_in) / Q_total)"]
        P5["Trigger trg_sync_stock_items_from_batches\nUpdates stock_items + Insert PURCHASE stock_movements"]
        P6["Post Supplier CREDIT LedgerEntry\n(fn_apply_account_balance_delta)\n+ Optional Transporter Payable"]
        P1 --> P2 --> P3 --> P4 --> P5 --> P6
    end

    subgraph Sale01["Series 01 — SALE Voucher Flow (invoices.invoice_type = 'SALE', voucher_series = '01')"]
        S1["Create Sale Invoice (01)\nfrom VALIDATED Order or Walk-In"]
        S2["Call fn_commit_batch_stock()\nDeducts quantity_on_hand & quantity_reserved\n(or unreserved qty for walk-in)"]
        S3["Insert SALE stock_movements\n& Stored Generated line_cogs\n(base_quantity * base_unit_cost)"]
        S4["Apply Wholesale Charges\n(DELIVERY_OUTBOUND, WHT_236G, WHT_236H, KASAR_WAIVER)"]
        S5["Post Customer DEBIT LedgerEntry\n& Release Order reserved_credit\n(Order -> COMMITTED)"]
        S6["Compute Gross Profit via\nv_invoice_profit_summary\n& Enqueue INVOICE_ISSUED in outbox_events"]
        S1 --> S2 --> S3 --> S4 --> S5 --> S6
    end
```

**Walkthrough:**  
PostgreSQL enforces dual-series numbering via the stored generated column `voucher_series` (`'00'` for `PURCHASE`, `'01'` for `SALE`) in [`LedgerAI_Schema_v2.sql`](Docs/Schemas/LedgerAI_Schema_v2.sql#L427-L429). `00` Purchase vouchers capitalize inward freight, labor, and weighbridge charges into batch `unit_cost` and product `weighted_avg_cost`, whereas `01` Sale vouchers commit reserved batches, capture historical `line_cogs`, apply fulfillment/tax/waiver charges, debit the customer *Udhaar Khata*, and expose net margin through `v_invoice_profit_summary`.

---

### 7.7 FIFO Settlement

```mermaid
flowchart LR
    R1["Receive Customer Payment\n(Cash / Bank / Partial Receipt)"]
    R2["Insert CREDIT LedgerEntry\n& Update accounts.current_balance\nvia fn_apply_account_balance_delta()"]
    R3["Query Unreversed DEBIT LedgerEntries\nWHERE tenant_id = T AND account_id = A\nAND reverses_entry_id IS NULL\nORDER BY created_at ASC, id ASC"]
    R4["Create ledger_allocations Rows\n(Matched Oldest Debit <-> Credit)\nGuarded by trg_validate_ledger_allocation\n(FOR UPDATE on both rows)"]
    R5["Update Linked invoices.amount_paid\n& Recalculate STORED balance_due\n(GREATEST(grand_total - amount_paid, 0))"]
    R6{"Remaining Invoice\nbalance_due == 0?"}
    R7["Set invoice_status = 'PAID'\n(amount_paid = grand_total)"]
    R8["Set invoice_status = 'PARTIALLY_PAID'\n(0 < amount_paid < grand_total)"]
    R9["Retain Unallocated Surplus\nas Customer Advance Credit\n(current_balance < 0)"]

    R1 --> R2 --> R3 --> R4 --> R5 --> R6
    R6 -->|"Yes"| R7
    R6 -->|"No (Partial)"| R8
    R4 -.->|"If payment > total open debits"| R9
```

**Walkthrough:**  
FIFO payment settlement ensures incoming customer receipts always clear the oldest open debit invoices first. At the database level, trigger `trg_validate_ledger_allocation` (`ledgerai_validate_allocation()` in [`LedgerAI_Schema_v2.sql`](Docs/Schemas/LedgerAI_Schema_v2.sql#L605-L643)) locks both `DEBIT` and `CREDIT` rows with `FOR UPDATE`, rejects reversed entries or cross-account mismatches, and blocks over-allocation beyond remaining open entry balances.

---

### 7.8 Activity Bar Chart

```mermaid
gantt
    title LedgerAI FYP Agile Delivery Schedule (28 Sep 2026 - 14 May 2027 | 32 Active Weeks | 192-Day Critical Path)
    dateFormat YYYY-MM-DD
    axisFormat %b %d

    section Sem 7 - Req & Design
    1.1 Elicit B2B Wholesale Ledger Rules (All - 10d)               :crit, t1_1, 2026-09-28, 10d
    1.2 Define DTO Contracts & Swagger Schemas (All - 10d)          :crit, t1_2, after t1_1, 10d
    2.1 PostgreSQL ERD & Row-Level Security (Haider & Ibtisam - 15d):t2_1, after t1_1, 15d
    2.2 5-Tier Architecture Design Specs (Haider - 10d)             :crit, t2_2, after t1_1, 10d

    section Sem 7 - Core Backend & Defense
    3.1 .NET 9 Web API Clean Core Setup (Haider - 20d)              :crit, t3_1, after t1_2, 20d
    3.2 Inventory Management System API (Ibtisam - 26d)             :crit, t3_2, after t3_1, 26d
    3.3 Udhaar Khata Ledger Engine Core (Haider - 25d)              :t3_3, after t3_1, 25d
    4.1 Core Backend Integration & Demo Prep (All - 10d)            :crit, t4_1, after t3_2, 10d
    4.2 FYP-I Documentation & Mid-Term Defense (Fazina Lead - 11d)  :crit, t4_2, after t4_1, 11d
    FYP-I Mid-Term Gate (Day 87)                                    :milestone, m_fyp1, after t4_2, 0d

    section Sem 8 - Frontend Track (Parallel 45d)
    5.1 React PWA, Vite & Tailwind CSS Setup (Fazina - 15d)         :crit, t5_1, after t4_2, 15d
    5.2 Chat Interface & MediaRecorder UI (Fazina - 18d)            :crit, t5_2, after t5_1, 18d
    5.3 Client State Management & Dashboard Wiring (Fazina - 12d)   :crit, t5_3, after t5_2, 12d

    section Sem 8 - AI & Gateway Track (Parallel 45d)
    6.1 WhatsApp Cloud API Webhook Gateway (Haider - 10d)           :crit, t6_1, after t4_2, 10d
    6.2 Whisper STT Audio Transcription Pipeline (Ibtisam - 14d)    :crit, t6_2, after t6_1, 14d
    6.3 Semantic Kernel Agent & Groq Engine (Haider - 13d)          :crit, t6_3, after t6_2, 13d
    6.4 SignalR Real-Time WebSocket Hub (Haider - 8d)               :crit, t6_4, after t6_3, 8d

    section Sem 8 - Testing, Deploy & Defense
    7.1 Multi-Tenant RLS Security Verification (Haider & Ibtisam - 12d) :crit, t7_1, after t5_3, 12d
    7.2 System Stress Testing & Bug Fixes (All - 12d)               :crit, t7_2, after t7_1, 12d
    8.1 Docker Containerization & Cloud VPS Setup (Haider & Ibtisam - 15d) :t8_1, after t7_2, 15d
    8.2 Final Thesis Documentation & Report (Fazina Lead - 20d)     :crit, t8_2, after t7_2, 20d
    8.3 Final System Defense Prep & Presentation (All - 16d)        :crit, t8_3, after t8_2, 16d
    Final Thesis & Defense Gate (14 May 2027 - Day 192)             :milestone, m_final, after t8_3, 0d

    section Optional / Dashed Scope (Execution Plan Cut-Line)
    A10 FYP-I AI PoC Typed Tool-Calling Demo (Dashed)               :active, a10, 2026-11-16, 40d
    B4 RLS Migrations & JSONB Audit Hardening (Dashed)              :active, b4, 2026-11-02, 50d
    A16 RabbitMQ Async Worker, Retries & DLQ (Dashed - Cut-Line #2) :active, a16, 2027-01-25, 45d
    A17 Predictive Credit-Risk Scorer (Dashed - Cut-Line #1)        :active, a17, 2027-03-02, 30d
```

**Walkthrough:**  
This Gantt activity bar chart models the complete two-semester delivery schedule (`28 Sep 2026` to `14 May 2027`, 32 active weeks / 192-day critical path) from [`PROPOSL _final_ledgerai.pdf`](Docs/Pdfs/PROPOSL%20_final_ledgerai.pdf) (Section 1.9) and [`LedgerAI_Team_Execution_Plan.pdf`](Docs/Pdfs/LedgerAI_Team_Execution_Plan.pdf). Critical zero-slack activities are styled with `crit`, while optional/dashed workstreams (`A10`, `B4`, `A16` RabbitMQ async worker, and `A17` Predictive Credit-Risk Scorer) are isolated in the cut-line section (with `A16` falling back to `outbox_events` + `OutboxDispatcherWorker` if schedule compression is required).

---

### 7.9 Critical Path 01 and 02

#### 7.9.1 Critical Path 01 (Semester 7 / FYP-I Core Path)

```mermaid
flowchart LR
    classDef crit fill:#7f1d1d,stroke:#ef4444,stroke-width:2px,color:#ffffff;
    classDef slack fill:#0f172a,stroke:#38bdf8,stroke-width:1.5px,color:#e2e8f0;

    A11["1.1 Elicit B2B Rules\nDur: 10d | Slack: 0d"]:::crit
    A12["1.2 DTO & Swagger\nDur: 10d | Slack: 0d"]:::crit
    A22["2.2 5-Tier Arch Specs\nDur: 10d | Slack: 0d"]:::crit
    A21["2.1 PostgreSQL ERD & RLS\nDur: 15d | Slack: 15d"]:::slack
    A31["3.1 .NET 9 Clean Core\nDur: 20d | Slack: 0d"]:::crit
    A32["3.2 IMS Web API\nDur: 26d | Slack: 0d"]:::crit
    A33["3.3 Udhaar Khata Core\nDur: 25d | Slack: 1d"]:::slack
    A41["4.1 Integration & Demo\nDur: 10d | Slack: 0d"]:::crit
    A42["4.2 FYP-I Docs & Defense\nDur: 11d | Slack: 0d"]:::crit

    A11 -->|"Critical"| A12
    A11 -->|"Critical"| A22
    A11 -.->|"15d float"| A21
    A12 -->|"Critical"| A31
    A22 -->|"Critical"| A31
    A31 -->|"Critical"| A32
    A21 -.->|"Feeds IMS schema"| A32
    A31 -.->|"1d float"| A33
    A32 -->|"Critical"| A41
    A33 -.->|"1d float"| A41
    A41 -->|"Critical"| A42
```

**Walkthrough:**  
**Critical Path 01** spans **87 days** across Semester 7 (FYP-I): `1.1 (10d) -> 1.2 / 2.2 (10d) -> 3.1 (20d) -> 3.2 (26d) -> 4.1 (10d) -> 4.2 (11d)`. Activity `2.1` (`PostgreSQL ERD & RLS`, 15d) carries **15 days of total slack** (`EF=25` vs `LF=40` before `3.2`), and `3.3` (`Udhaar Khata Core`, 25d) carries **1 day of slack** alongside `3.2` (`26d`).

#### 7.9.2 Critical Path 02 (Semester 8 / FYP-II Parallel & Final Path)

```mermaid
flowchart LR
    classDef crit fill:#7f1d1d,stroke:#ef4444,stroke-width:2px,color:#ffffff;
    classDef slack fill:#0f172a,stroke:#38bdf8,stroke-width:1.5px,color:#e2e8f0;

    S7End(["From 4.2 FYP-I Defense\nCumulative Day 87"]):::crit

    A51["5.1 React PWA Setup\nDur: 15d | Slack: 0d"]:::crit
    A52["5.2 Chat & MediaRecorder\nDur: 18d | Slack: 0d"]:::crit
    A53["5.3 State & Dashboard\nDur: 12d | Slack: 0d"]:::crit

    A61["6.1 WhatsApp Gateway\nDur: 10d | Slack: 0d"]:::crit
    A62["6.2 Whisper STT Pipeline\nDur: 14d | Slack: 0d"]:::crit
    A63["6.3 SK & Groq Agent\nDur: 13d | Slack: 0d"]:::crit
    A64["6.4 SignalR Hub\nDur: 8d | Slack: 0d"]:::crit

    A71["7.1 RLS Security Audit\nDur: 12d | Slack: 0d"]:::crit
    A72["7.2 Stress Test & Fixes\nDur: 12d | Slack: 0d"]:::crit
    A81["8.1 Docker & Cloud VPS\nDur: 15d | Slack: 5d"]:::slack
    A82["8.2 Final Thesis Report\nDur: 20d | Slack: 0d"]:::crit
    A83["8.3 Final Defense Prep\nDur: 16d | Slack: 0d"]:::crit

    S7End --> A51 --> A52 --> A53 --> A71
    S7End --> A61 --> A62 --> A63 --> A64 --> A71
    A71 --> A72
    A72 -.->|"5d float"| A81
    A72 --> A82
    A81 -.->|"5d float"| A83
    A82 --> A83
```

**Walkthrough:**  
**Critical Path 02** runs **105 days** across Semester 8 (bringing the full project baseline to **192 days**). Two equal-length **45-day** critical tracks (`5.1 -> 5.2 -> 5.3` and `6.1 -> 6.2 -> 6.3 -> 6.4`) execute concurrently and converge at `7.1` (`12d`), followed by `7.2` (`12d`), `8.2` (`20d`), and `8.3` (`16d`). Activity `8.1` (`Docker & Cloud VPS`, `15d`) runs in parallel with `8.2` (`20d`) with **5 days of total slack**.

---

### 7.10 CPM (Critical Path Method)

```mermaid
flowchart TB
    classDef crit fill:#7f1d1d,stroke:#ef4444,stroke-width:2px,color:#ffffff;
    classDef noncrit fill:#0f172a,stroke:#38bdf8,stroke-width:1.5px,color:#e2e8f0;

    N11["1.1 Elicit B2B Rules\nDur:10 | ES:0 EF:10 | LS:0 LF:10 | TS:0"]:::crit
    N12["1.2 DTO & Swagger\nDur:10 | ES:10 EF:20 | LS:10 LF:20 | TS:0"]:::crit
    N22["2.2 5-Tier Arch Specs\nDur:10 | ES:10 EF:20 | LS:10 LF:20 | TS:0"]:::crit
    N21["2.1 Postgres ERD & RLS\nDur:15 | ES:10 EF:25 | LS:25 LF:40 | TS:15"]:::noncrit
    N31["3.1 .NET 9 Clean Core\nDur:20 | ES:20 EF:40 | LS:20 LF:40 | TS:0"]:::crit
    N32["3.2 IMS Web API\nDur:26 | ES:40 EF:66 | LS:40 LF:66 | TS:0"]:::crit
    N33["3.3 Udhaar Khata Core\nDur:25 | ES:40 EF:65 | LS:41 LF:66 | TS:1"]:::noncrit
    N41["4.1 Integration & Demo\nDur:10 | ES:66 EF:76 | LS:66 LF:76 | TS:0"]:::crit
    N42["4.2 FYP-I Defense\nDur:11 | ES:76 EF:87 | LS:76 LF:87 | TS:0"]:::crit

    N51["5.1 React PWA Setup\nDur:15 | ES:87 EF:102 | LS:87 LF:102 | TS:0"]:::crit
    N52["5.2 Chat & Recorder UI\nDur:18 | ES:102 EF:120 | LS:102 LF:120 | TS:0"]:::crit
    N53["5.3 State & Dashboard\nDur:12 | ES:120 EF:132 | LS:120 LF:132 | TS:0"]:::crit

    N61["6.1 WhatsApp Gateway\nDur:10 | ES:87 EF:97 | LS:87 LF:97 | TS:0"]:::crit
    N62["6.2 Whisper STT\nDur:14 | ES:97 EF:111 | LS:97 LF:111 | TS:0"]:::crit
    N63["6.3 SK & Groq Agent\nDur:13 | ES:111 EF:124 | LS:111 LF:124 | TS:0"]:::crit
    N64["6.4 SignalR Hub\nDur:8 | ES:124 EF:132 | LS:124 LF:132 | TS:0"]:::crit

    N71["7.1 RLS Security Audit\nDur:12 | ES:132 EF:144 | LS:132 LF:144 | TS:0"]:::crit
    N72["7.2 Stress Test & Fixes\nDur:12 | ES:144 EF:156 | LS:144 LF:156 | TS:0"]:::crit
    N81["8.1 Docker & VPS\nDur:15 | ES:156 EF:171 | LS:161 LF:176 | TS:5"]:::noncrit
    N82["8.2 Final Thesis Report\nDur:20 | ES:156 EF:176 | LS:156 LF:176 | TS:0"]:::crit
    N83["8.3 Final Defense\nDur:16 | ES:176 EF:192 | LS:176 LF:192 | TS:0"]:::crit

    N11 --> N12 & N22 & N21
    N12 & N22 --> N31
    N31 --> N32 & N33
    N21 --> N32
    N32 & N33 --> N41 --> N42
    N42 --> N51 & N61
    N51 --> N52 --> N53 --> N71
    N61 --> N62 --> N63 --> N64 --> N71
    N71 --> N72 --> N81 & N82
    N81 & N82 --> N83
```

| Activity ID | Task Description | Duration (d) | ES | EF | LS | LF | Total Slack (TS) | Critical? |
| :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **1.1** | Elicit B2B Wholesale Ledger Rules | 10 | 0 | 10 | 0 | 10 | **0** | Yes |
| **1.2** | Define DTO Contracts & Swagger Schemas | 10 | 10 | 20 | 10 | 20 | **0** | Yes |
| **2.1** | PostgreSQL ERD & Row-Level Security | 15 | 10 | 25 | 25 | 40 | **15** | No |
| **2.2** | 5-Tier Architecture Design Specs | 10 | 10 | 20 | 10 | 20 | **0** | Yes |
| **3.1** | .NET 9 Web API Clean Core Setup | 20 | 20 | 40 | 20 | 40 | **0** | Yes |
| **3.2** | Inventory Management System (IMS) API | 26 | 40 | 66 | 40 | 66 | **0** | Yes |
| **3.3** | "Udhaar Khata" Ledger Engine Core | 25 | 40 | 65 | 41 | 66 | **1** | No |
| **4.1** | Core Backend Integration & Demo Prep | 10 | 66 | 76 | 66 | 76 | **0** | Yes |
| **4.2** | FYP-I Documentation & Mid-Term Defense | 11 | 76 | 87 | 76 | 87 | **0** | Yes |
| **5.1** | React PWA, Vite & Tailwind CSS Setup | 15 | 87 | 102 | 87 | 102 | **0** | Yes |
| **5.2** | Chat Interface & MediaRecorder UI | 18 | 102 | 120 | 102 | 120 | **0** | Yes |
| **5.3** | Client State Management & Dashboard Wiring | 12 | 120 | 132 | 120 | 132 | **0** | Yes |
| **6.1** | WhatsApp Cloud API Webhook Gateway | 10 | 87 | 97 | 87 | 97 | **0** | Yes |
| **6.2** | Whisper STT Audio Transcription Pipeline | 14 | 97 | 111 | 97 | 111 | **0** | Yes |
| **6.3** | Semantic Kernel Agent & Groq Engine | 13 | 111 | 124 | 111 | 124 | **0** | Yes |
| **6.4** | SignalR Real-Time WebSocket Hub | 8 | 124 | 132 | 124 | 132 | **0** | Yes |
| **7.1** | Multi-Tenant RLS Security Verification | 12 | 132 | 144 | 132 | 144 | **0** | Yes |
| **7.2** | System Stress Testing & Bug Fixes | 12 | 144 | 156 | 144 | 156 | **0** | Yes |
| **8.1** | Docker Containerization & Cloud VPS Setup | 15 | 156 | 171 | 161 | 176 | **5** | No |
| **8.2** | Final Thesis Documentation & Report | 20 | 156 | 176 | 156 | 176 | **0** | Yes |
| **8.3** | Final System Defense Preparation & Presentation | 16 | 176 | 192 | 176 | 192 | **0** | Yes |

**Walkthrough:**  
Forward and backward CPM passes confirm a **192-day project duration** (`EF = LF = 192`). Zero-float nodes (`TS = 0`, highlighted in red) form the critical chain; only three tasks (`2.1` with `15d`, `3.3` with `1d`, and `8.1` with `5d`) hold non-zero total float.

---

### 7.11 Network Path

```mermaid
flowchart LR
    START((START))

    T11["1.1\n(10d)"]
    T12["1.2\n(10d)"]
    T21["2.1\n(15d)"]
    T22["2.2\n(10d)"]
    T31["3.1\n(20d)"]
    T32["3.2\n(26d)"]
    T33["3.3\n(25d)"]
    T41["4.1\n(10d)"]
    T42["4.2\n(11d)"]

    T51["5.1\n(15d)"]
    T52["5.2\n(18d)"]
    T53["5.3\n(12d)"]

    T61["6.1\n(10d)"]
    T62["6.2\n(14d)"]
    T63["6.3\n(13d)"]
    T64["6.4\n(8d)"]

    T71["7.1\n(12d)"]
    T72["7.2\n(12d)"]
    T81["8.1\n(15d)"]
    T82["8.2\n(20d)"]
    T83["8.3\n(16d)"]

    FINISH((FINISH))

    START --> T11
    T11 --> T12
    T11 --> T21
    T11 --> T22
    T12 --> T31
    T22 --> T31
    T31 --> T32
    T31 --> T33
    T21 --> T32
    T32 --> T41
    T33 --> T41
    T41 --> T42

    T42 --> T51 --> T52 --> T53 --> T71
    T42 --> T61 --> T62 --> T63 --> T64 --> T71

    T71 --> T72
    T72 --> T81 --> T83
    T72 --> T82 --> T83
    T83 --> FINISH
```

**Walkthrough:**  
This Activity-on-Node (AON) network displays every predecessor-successor dependency across tasks `1.1` through `8.3`: early diamond branching after `1.1` (`1.2` / `2.2` / `2.1`), mid-semester backend splitting (`3.2` / `3.3`), the two 45-day Semester 8 parallel execution branches (`5.1–5.3` UI track vs. `6.1–6.4` AI & Gateway track) converging at `7.1`, and final deployment/thesis convergence (`8.1` / `8.2`) into `8.3`.

---

### 7.12 Organization Chart

```mermaid
flowchart TB
    Supervisor["Academic Supervisor\nProf. Muhammad Tauqeer ul Amin\nDept. of Software Engineering, University of Gujrat\nmuhammad.tauqeer@uog.edu.pk"]

    PM["Project Manager & Lead System Architect\nHaider Ali (23014198-097)\n\nResponsibilities:\n- 5-Tier Architecture & .NET 9 Clean Core (A1, B1)\n- Udhaar Khata Credit Ledger Engine (B3, FM2)\n- Semantic Kernel + Groq Agent & Tool Safety (A11, A15, B7)\n- Meta WhatsApp Cloud Gateway & SignalR Hub (A12, A18)\n- Cloud VPS Deployment & Sprint Governance (D3, R1, R3)"]

    BackendAI["Backend, Data & AI/STT/QA Engineer\nIbtisam Kashif (23014198-083)\n\nResponsibilities:\n- PostgreSQL 16+ ERD & FORCE RLS Design (A2, B4, Q3)\n- Multi-Warehouse FEFO IMS APIs (B2, FM3)\n- OpenAI Whisper STT Pipeline & HuggingFace Fallback (A13, A14)\n- RabbitMQ Async Workers / Outbox Infrastructure (A16, FM5)\n- Predictive Credit-Risk Scorer (A17) & Compose Stack (D1)"]

    FrontendDocs["Frontend PWA & Technical Documentation Lead\nFazina Mukhtar (23014198-088)\n\nResponsibilities:\n- React 18+ Vite TypeScript PWA Shell & Design System (F1, F3, FM6)\n- Interactive AI Chat & HTML5 MediaRecorder UI (F2, F4)\n- SignalR Client State & Manager Approval Queue UI (F5)\n- Usability & Accessibility Testing (Q2)\n- FYP-I Mid-Term Report & Final Thesis Delivery (D2, D4)"]

    Joint["Cross-Functional Team Gates (All Members)\nR1-R3 Contract Freeze | B5 Prototype Integration | Q1/Q4/Q5/Q6 QA & UAT | D5 Final Defense"]

    Supervisor --> PM
    PM --> BackendAI
    PM --> FrontendDocs
    PM --- Joint
    BackendAI --- Joint
    FrontendDocs --- Joint
```

**Walkthrough:**  
This organization chart reflects the official FYP governance and task-delegation matrix from [`PROPOSL _final_ledgerai.pdf`](Docs/Pdfs/PROPOSL%20_final_ledgerai.pdf) and [`LedgerAI_Team_Execution_Plan.pdf`](Docs/Pdfs/LedgerAI_Team_Execution_Plan.pdf) (24 tasks led/co-owned by Haider Ali, 16 by Ibtisam Kashif, 9 by Fazina Mukhtar, plus 9 joint contract/QA/defense gates under Prof. Muhammad Tauqeer ul Amin).

### 7.13 Critical Paths

The project has two critical paths. Both have a duration of **192 days** and converge at task `7.1`; each then continues through `7.2`, `8.2`, and `8.3`.

1. **Frontend path:** `1.1 → 1.2 → 3.1 → 3.2 → 4.1 → 4.2 → 5.1 → 5.2 → 5.3 → 7.1 → 7.2 → 8.2 → 8.3`
2. **AI/Gateway path:** `1.1 → 2.2 → 3.1 → 3.2 → 4.1 → 4.2 → 6.1 → 6.2 → 6.3 → 6.4 → 7.1 → 7.2 → 8.2 → 8.3`

### Second Critical Path

The second critical path follows the AI/Gateway track and takes **192 days**:

```mermaid
flowchart LR
    classDef critical fill:#7f1d1d,stroke:#ef4444,stroke-width:2px,color:#ffffff;

    START((START)):::critical
    T11["1.1 Elicit B2B Rules\n10d"]:::critical
    T22["2.2 5-Tier Architecture Specs\n10d"]:::critical
    T31["3.1 .NET 9 Clean Core\n20d"]:::critical
    T32["3.2 IMS Web API\n26d"]:::critical
    T41["4.1 Integration & Demo\n10d"]:::critical
    T42["4.2 FYP-I Docs & Defense\n11d"]:::critical
    T61["6.1 WhatsApp Cloud API Gateway\n10d"]:::critical
    T62["6.2 Whisper STT Pipeline\n14d"]:::critical
    T63["6.3 Semantic Kernel & Groq Agent\n13d"]:::critical
    T64["6.4 SignalR Hub\n8d"]:::critical
    T71["7.1 RLS Security Verification\n12d"]:::critical
    T72["7.2 Stress Testing & Bug Fixes\n12d"]:::critical
    T82["8.2 Final Thesis Report\n20d"]:::critical
    T83["8.3 Final Defense Preparation\n16d"]:::critical
    FINISH((FINISH)):::critical

    START --> T11 --> T22 --> T31 --> T32 --> T41 --> T42
    T42 --> T61 --> T62 --> T63 --> T64 --> T71 --> T72 --> T82 --> T83 --> FINISH
```

### First Critical Path

The first critical path follows the frontend track and takes **192 days**:

```mermaid
flowchart LR
    classDef critical fill:#7f1d1d,stroke:#ef4444,stroke-width:2px,color:#ffffff;

    START((START)):::critical
    T11["1.1 Elicit B2B Rules\n10d"]:::critical
    T12["1.2 DTO & Swagger Contracts\n10d"]:::critical
    T31["3.1 .NET 9 Clean Core\n20d"]:::critical
    T32["3.2 IMS Web API\n26d"]:::critical
    T41["4.1 Integration & Demo\n10d"]:::critical
    T42["4.2 FYP-I Docs & Defense\n11d"]:::critical
    T51["5.1 React PWA Setup\n15d"]:::critical
    T52["5.2 Chat & MediaRecorder UI\n18d"]:::critical
    T53["5.3 State & Dashboard Wiring\n12d"]:::critical
    T71["7.1 RLS Security Verification\n12d"]:::critical
    T72["7.2 Stress Testing & Bug Fixes\n12d"]:::critical
    T82["8.2 Final Thesis Report\n20d"]:::critical
    T83["8.3 Final Defense Preparation\n16d"]:::critical
    FINISH((FINISH)):::critical

    START --> T11 --> T12 --> T31 --> T32 --> T41 --> T42
    T42 --> T51 --> T52 --> T53 --> T71 --> T72 --> T82 --> T83 --> FINISH
```

### Data Model Diagram

This logical overview groups the 21 tables in [`LedgerAI_Schema_v2.sql`](Docs/Schemas/LedgerAI_Schema_v2.sql) by domain and shows their principal relationships. All tenant-owned records are scoped by `tenant_id` and protected by PostgreSQL `FORCE ROW LEVEL SECURITY`; the detailed columns and composite foreign keys are shown in the ERDs above.

```mermaid
flowchart LR
    subgraph identity["Tenant & Identity"]
        TENANTS["tenants"]
        USERS["users"]
    end

    subgraph catalog["Catalog"]
        CATEGORIES["categories"]
        UOM["units_of_measure"]
        PRODUCTS["products"]
        WAREHOUSES["warehouses"]
    end

    subgraph inventory["Inventory"]
        STOCK_ITEMS["stock_items"]
        STOCK_BATCHES["stock_batches"]
        STOCK_MOVEMENTS["stock_movements"]
        STOCK_RESERVATIONS["stock_reservations"]
    end

    subgraph commerce["Accounts & Orders"]
        ACCOUNTS["accounts"]
        ORDERS["orders"]
        ORDER_ITEMS["order_items"]
    end

    subgraph finance["Invoicing & Ledger"]
        INVOICES["invoices"]
        INVOICE_ITEMS["invoice_items"]
        INVOICE_CHARGES["invoice_charges"]
        LEDGER_ENTRIES["ledger_entries"]
        LEDGER_ALLOCATIONS["ledger_allocations"]
    end

    subgraph operations["Messaging & Operations"]
        INBOUND_MESSAGES["inbound_messages"]
        OUTBOX_EVENTS["outbox_events"]
        AUDIT_LOGS["audit_logs"]
    end

    TENANTS --> USERS
    TENANTS --> CATEGORIES
    TENANTS --> UOM
    TENANTS --> PRODUCTS
    TENANTS --> WAREHOUSES
    TENANTS --> ACCOUNTS
    TENANTS --> INBOUND_MESSAGES
    TENANTS --> OUTBOX_EVENTS
    TENANTS --> AUDIT_LOGS

    CATEGORIES --> PRODUCTS
    UOM --> PRODUCTS
    PRODUCTS --> STOCK_ITEMS
    WAREHOUSES --> STOCK_ITEMS
    PRODUCTS --> STOCK_BATCHES
    WAREHOUSES --> STOCK_BATCHES
    STOCK_BATCHES -->|"batch movements"| STOCK_MOVEMENTS
    STOCK_BATCHES -.->|"trigger-maintained aggregate"| STOCK_ITEMS
    USERS --> STOCK_MOVEMENTS

    ACCOUNTS --> ORDERS
    USERS --> ORDERS
    ORDERS --> ORDER_ITEMS
    PRODUCTS --> ORDER_ITEMS
    WAREHOUSES --> ORDER_ITEMS
    UOM --> ORDER_ITEMS
    STOCK_BATCHES --> ORDER_ITEMS
    ORDER_ITEMS --> STOCK_RESERVATIONS
    STOCK_BATCHES --> STOCK_RESERVATIONS

    ORDERS --> INVOICES
    ACCOUNTS --> INVOICES
    WAREHOUSES --> INVOICES
    INVOICES --> INVOICE_ITEMS
    ORDER_ITEMS --> INVOICE_ITEMS
    PRODUCTS --> INVOICE_ITEMS
    WAREHOUSES --> INVOICE_ITEMS
    UOM --> INVOICE_ITEMS
    STOCK_BATCHES --> INVOICE_ITEMS
    INVOICES --> INVOICE_CHARGES
    ACCOUNTS --> INVOICE_CHARGES

    ACCOUNTS --> LEDGER_ENTRIES
    ORDERS --> LEDGER_ENTRIES
    INVOICES --> LEDGER_ENTRIES
    LEDGER_ENTRIES --> LEDGER_ALLOCATIONS
    ACCOUNTS --> LEDGER_ALLOCATIONS
    INBOUND_MESSAGES -->|"matched order (optional)"| ORDERS
    USERS --> AUDIT_LOGS
```

### Domain Model Diagram

This conceptual domain model focuses on LedgerAI's business concepts and rules rather than database columns. Tenant-owned concepts share tenant scope; an order coordinates customer demand, approval, and stock/credit reservation, while invoicing and ledger entries record fulfillment and financial settlement.

```mermaid
classDiagram
    class Tenant {
        +BusinessName
        +CurrencyCode
    }

    class User {
        +Role
        +IsActive
    }

    class Catalog {
        <<domain area>>
    }

    class Category
    class UnitOfMeasure
    class Product {
        +ProductCode
        +DefaultSalesPrice
        +WeightedAvgCost
    }

    class Inventory {
        <<domain area>>
    }

    class Warehouse
    class StockBatch {
        +BatchCode
        +ExpiresAt
        +QuantityOnHand
        +QuantityReserved
    }
    class StockItem {
        +QuantityOnHand
        +QuantityReserved
    }
    class StockReservation {
        +ReservedQuantity
        +Status
    }
    class StockMovement {
        +MovementType
        +QuantityDelta
    }

    class Account {
        +AccountType
        +CurrentBalance
        +CreditLimit
        +RiskTier
    }

    class Order {
        +OrderStatus
        +PaymentTerms
        +RequiresApproval
        +TotalAmount
    }
    class OrderItem {
        +OrderedQuantity
        +OrderedUnitPrice
        +BaseQuantity
    }

    class Invoice {
        +InvoiceType
        +VoucherSeries
        +InvoiceStatus
        +GrandTotal
        +BalanceDue
    }
    class InvoiceItem
    class InvoiceCharge {
        +ChargeType
        +AccountingTreatment
        +Amount
    }

    class LedgerEntry {
        +EntryType
        +Amount
        +RunningBalance
    }
    class LedgerAllocation {
        +Amount
    }

    class InboundMessage {
        +Channel
        +ProcessingStatus
        +AiConfidenceScore
    }
    class OutboxEvent
    class AuditLog

    class PaymentTerms {
        <<enumeration>>
        CASH
        CREDIT
        PARTIAL
    }
    class OrderStatus {
        <<enumeration>>
        PENDING_APPROVAL
        VALIDATED
        COMMITTED
        REJECTED
        CANCELLED
    }
    class InvoiceType {
        <<enumeration>>
        PURCHASE
        SALE
    }

    Tenant "1" --> "*" User : operates with
    Tenant "1" --> "*" Product : owns catalog
    Catalog ..> Category
    Catalog ..> UnitOfMeasure
    Catalog ..> Product
    Category "0..1" --> "*" Product : classifies
    UnitOfMeasure "1" --> "*" Product : defines base unit

    Inventory ..> Warehouse
    Inventory ..> StockBatch
    Inventory ..> StockItem
    Inventory ..> StockReservation
    Inventory ..> StockMovement
    Warehouse "1" --> "*" StockBatch : stores
    Product "1" --> "*" StockBatch : tracked in batches
    StockBatch "1" --> "*" StockMovement : movement history
    StockBatch "1" --> "*" StockReservation : reserved from
    StockBatch ..> StockItem : updates aggregate stock

    Account "1" --> "*" Order : customer places
    User "0..1" --> "*" Order : approves
    Order "1" *-- "*" OrderItem : contains
    Product "1" --> "*" OrderItem : requested as
    OrderItem "1" --> "*" StockReservation : fulfilled from
    Order ..> PaymentTerms
    Order ..> OrderStatus

    Order "0..1" --> "0..1" Invoice : may be fulfilled by
    Account "1" --> "*" Invoice : billed party
    Invoice "1" *-- "*" InvoiceItem : details
    Invoice "1" *-- "*" InvoiceCharge : applies charges
    Invoice ..> InvoiceType : PURCHASE or SALE
    Invoice ..> Account : transporter or payable party

    Account "1" --> "*" LedgerEntry : account history
    Order "0..1" --> "*" LedgerEntry : may reference
    Invoice "0..1" --> "*" LedgerEntry : may reference
    LedgerEntry "1" --> "*" LedgerAllocation : settled by
    LedgerEntry "0..1" --> "0..1" LedgerEntry : reversal

    InboundMessage "*" --> "0..1" Order : may match
    Tenant "1" --> "*" OutboxEvent : queues
    User "0..1" --> "*" AuditLog : actor
```

**Domain rules represented:** Orders can require a user approval and reserve stock by batch; inventory batches drive the aggregate stock balance. Purchase and sale invoices use voucher series `00` and `01`, respectively, and ledger allocations apply debit/credit settlement entries to an account.

### Component-Level Design Pseudocode

The pseudocode below follows the component boundaries in the system component diagram. Conversational requests pass through the isolated AI/tool layer; direct ERP requests go to deterministic domain services without invoking AI.

```text
FUNCTION HandleRequest(request):
    tenantContext = TenantResolutionMiddleware.Resolve(request)
    IF tenantContext is invalid:
        RETURN Unauthorized

    connection = OpenDatabaseConnection()
    TenantRlsInterceptor.SetCurrentTenant(connection, tenantContext.TenantId)

    TRY:
        IF request is a direct ERP command:
            RETURN HandleDirectCommand(request, tenantContext)

        RETURN HandleConversationalRequest(request, tenantContext)
    FINALLY:
        Close(connection)


FUNCTION HandleDirectCommand(request, tenantContext):
    command = ValidateRequestDto(request)
    IF command is invalid:
        RETURN ValidationError

    SWITCH command.Type:
        CASE "catalog":
            RETURN CatalogService.Execute(command, tenantContext)
        CASE "inventory":
            RETURN InventoryService.Execute(command, tenantContext)
        CASE "account":
            RETURN AccountService.Execute(command, tenantContext)
        CASE "order":
            RETURN OrderService.Execute(command, tenantContext)
        CASE "invoice":
            RETURN InvoiceService.Execute(command, tenantContext)
        DEFAULT:
            RETURN UnsupportedCommand


FUNCTION HandleConversationalRequest(request, tenantContext):
    IF request.Source is WhatsApp:
        IF NOT WebhookSignatureVerifier.IsValid(request):
            RETURN Unauthorized

        IF InboundMessageStore.HasWamid(request.Wamid):
            RETURN AcceptedDuplicate

    IF request contains audio:
        text = WhisperSTT.Transcribe(request.Audio)
        IF transcription failed:
            InboundMessageStore.RecordFailure(request, tenantContext)
            RETURN TranscriptionError
    ELSE:
        text = request.Text

    message = InboundMessageStore.RecordReceived(request, text, tenantContext)
    sanitizedText = TextSanitizerPipeline.Sanitize(text)
    IF sanitizedText is empty:
        InboundMessageStore.MarkIgnored(message)
        RETURN InvalidMessage

    intent = LlmFailoverRouter.Execute(
        primary = Groq,
        fallback = HuggingFace,
        operation = IntentExtractorAgent.Extract(sanitizedText)
    )
    IF all configured providers fail:
        InboundMessageStore.MarkFailed(message)
        RETURN IntentExtractionError

    validatedIntent = IntentValidationPipeline.ValidateAndResolve(
        intent,
        CatalogService,
        AccountService,
        tenantContext
    )
    IF validatedIntent is invalid:
        InboundMessageStore.MarkFailed(message)
        RETURN ValidationError

    proposal = SupervisorAgent.CreateProposal(validatedIntent)
    result = OrderTools.CreateOrderProposal(proposal, tenantContext)
    InboundMessageStore.MarkProcessed(message, result.OrderId)
    RETURN result


FUNCTION OrderService.CreateOrderProposal(proposal, tenantContext):
    BEGIN UnitOfWork transaction
    TRY:
        account = AccountService.GetForTenant(proposal.AccountId, tenantContext)
        items = CatalogService.ResolveItems(proposal.Items, tenantContext)
        confidenceIsSufficient = proposal.Confidence >= 0.85
        creditIsAvailable = AccountService.CheckCreditExposure(account, proposal.Total)

        IF confidenceIsSufficient AND creditIsAvailable:
            orderStatus = VALIDATED
            reservations = InventoryService.ReserveFefoBatches(items)
            AccountService.ReserveCredit(account, proposal.Total)
        ELSE:
            orderStatus = PENDING_APPROVAL
            reservations = empty

        order = BuildOrder(
            proposal,
            items,
            reservations,
            orderStatus,
            tenantContext
        )
        Repository.Add(order)
        Repository.Add(OutboxEvent.ForOrderCreated(order))
        UnitOfWork.SaveChanges()
        UnitOfWork.Commit()
        RETURN Success(order)
    CATCH error:
        UnitOfWork.Rollback()
        LogAndSurface(error)
        RETURN Failure(error)


BACKGROUND WORKER OutboxDispatcherWorker:
    FOR EACH event IN OutboxStore.GetAvailableEvents():
        IF NOT OutboxStore.TryLock(event):
            CONTINUE

        TRY:
            LedgerHub.Publish(event)
            WhatsAppClient.SendIfRequired(event)
            OutboxStore.MarkProcessed(event)
        CATCH deliveryError:
            OutboxStore.RecordFailureAndScheduleRetry(event, deliveryError)
```

The AI components only produce validated proposals and call typed tools; domain services perform business checks and database mutations. `UnitOfWork`, tenant-scoped RLS, and PostgreSQL atomic functions protect persistence and concurrent stock/credit operations.
