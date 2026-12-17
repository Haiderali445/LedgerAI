# LedgerAI.Api: .NET 9 Modular Monolith Backend & AI Web API

[![.NET 9](https://img.shields.io/badge/.NET-9.0-purple.svg)](https://dotnet.microsoft.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16+-blue.svg)](https://www.postgresql.org/)
[![EF Core](https://img.shields.io/badge/EF%20Core-9.0-blueviolet.svg)](https://learn.microsoft.com/en-us/ef/core/)
[![Scalar OpenAPI](https://img.shields.io/badge/API%20Docs-Scalar-green.svg)](https://scalar.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](../LICENSE)

The official backend service for **LedgerAI** — a multi-tenant B2B wholesale Enterprise Resource Planning (ERP), inventory management engine, and digital *Udhaar Khata* (credit ledger). Engineered in C# 13 on `.NET 9`, this project encapsulates deterministic transactional accounting, PostgreSQL 16+ Row-Level Security (RLS), and an isolated multi-agent AI pipeline for natural language order intake.

---

## Table of Contents
1. [Backend Architectural Overview](#1-backend-architectural-overview)
2. [HTTP Middleware & Request Pipeline](#2-http-middleware--request-pipeline)
3. [Source Code Hierarchy & Organization](#3-source-code-hierarchy--organization)
4. [Domain Feature Modules](#4-domain-feature-modules)
5. [Persistence Layer & Strict DTO Separation](#5-persistence-layer--strict-dto-separation)
6. [Multi-Agent AI Orchestration & Tool-Calling Airgap](#6-multi-agent-ai-orchestration--tool-calling-airgap)
7. [External Communication & Background Workers](#7-external-communication--background-workers)
8. [API Endpoints, Webhooks & SignalR Hubs](#8-api-endpoints-webhooks--signalr-hubs)
9. [Configuration & Environment Variables](#9-configuration--environment-variables)
10. [Local Build, Run & Verification Guide](#10-local-build-run--verification-guide)

---

## 1. Backend Architectural Overview

`LedgerAI.Api` is designed as a **Single-Project Modular Monolith**. It groups domain logic, entities, calculators, and services into discrete bounded business contexts (`src/Modules/`), while housing shared persistence abstractions in `src/Data/`, cross-cutting security and global primitives in `src/Core/`, and isolated AI agent workflows in `src/AI/`.

```mermaid
flowchart TD
    subgraph ClientRequests["Inbound Client Requests"]
        HTTP["HTTPS REST Calls\n(React PWA / External)"]
        WS["SignalR WSS Connections\n(/hubs/ledger)"]
        WA["Meta WhatsApp Webhooks\n(HMAC Verified)"]
    end

    subgraph ApiHost["LedgerAI.Api Host (.NET 9)"]
        subgraph Pipeline["Middleware & Routing"]
            Tenant["TenantResolutionMiddleware (ITenantProvider)"]
            Router["Controller Action / SignalR Dispatcher"]
        end

        subgraph CoreModules["Domain Feature Modules"]
            Cat["Catalog Module"]
            Inv["Inventory Module (FEFO)"]
            Acc["Accounts Module (Udhaar Khata)"]
            Ord["Orders Module (State Machine)"]
            Bill["Invoicing Module (00/01 Vouchers)"]
        end

        subgraph AiSubsystem["Isolated AI Subsystem"]
            Sanitize["Text Sanitizer Pipeline"]
            Agents["IntentExtractor & Supervisor Agents"]
            Tools["C# Tool Wrappers (Strict Airgap)"]
        end

        subgraph DataLayer["Persistence Layer"]
            UoW["Unit of Work & Generic Repositories"]
            Interceptor["TenantRlsInterceptor (set_config app.current_tenant)"]
            DbContext["LedgerDbContext (EF Core 9)"]
        end

        subgraph Background["Background Services"]
            OutboxWorker["OutboxDispatcherWorker (BackgroundService)"]
        end
    end

    subgraph Postgres["PostgreSQL 16+ Database"]
        Tables["21 Composite-Tenant Tables"]
        RLS["FORCE ROW LEVEL SECURITY"]
        Locks["Atomic Stored Procedures (FOR UPDATE)"]
    end

    HTTP & WS & WA --> Tenant --> Router
    Router --> CoreModules
    Router -.-> AiSubsystem
    AiSubsystem --> Tools --> CoreModules
    CoreModules --> UoW --> Interceptor --> DbContext --> Postgres
    Postgres --> OutboxWorker
```

---

## 2. HTTP Middleware & Request Pipeline

Every incoming HTTP request passes through tenant resolution before controllers and SignalR endpoints:

```mermaid
sequenceDiagram
    autonumber
    actor Client as Client / Meta Webhook
    participant Host as Kestrel Host
    participant Tenant as TenantContext / ITenantProvider
    participant RLS as TenantRlsInterceptor
    participant Controller as REST Controller / LedgerHub
    participant Service as Domain Service / UnitOfWork
    participant DB as PostgreSQL 16+ Engine

    Client->>Host: HTTP Request (X-Tenant-Id)
    Host->>Tenant: Resolve X-Tenant-Id, then tenant_id / TenantId claims
    Tenant->>Controller: Set scoped TenantContext and route request
    Controller->>Service: Execute business operation (DTO Input)
    Service->>RLS: Open connection inside transaction block
    RLS->>DB: set_config('app.current_tenant', tenantId, false)
    Service->>DB: Execute EF Core query or atomic lock function
    Note over DB: PostgreSQL checks FORCE RLS policies
    DB-->>Service: Return isolated data
    Service-->>Controller: Return Result<T> / Domain Entity
    Controller-->>Client: Return ApiResponseDto<T> JSON (200 OK / 400 Bad Request)
```

`TenantResolutionMiddleware` prefers `X-Tenant-Id`, then checks `tenant_id` and `TenantId` claims, and validates that the resolved tenant exists and is active (`IsActive`) in `tenants` (returning `401 Unauthorized` if invalid or inactive). Public paths (`/health`, `/api/metadata`, `/api/webhooks`) bypass tenant validation. `TenantContext` is scoped per request; `TenantRlsInterceptor` uses its tenant ID to set `app.current_tenant` on opened connections and before `SaveChanges` / `SaveChangesAsync`. The project currently does not register authentication middleware or provide login/auth endpoints, so those claims and a runtime current-user identity are not presently populated by the API. Do not treat a client-supplied tenant header as proof of tenant membership in a production authentication design.

---

## 3. Source Code Hierarchy & Organization

All source code lives inside `src/` inside the `LedgerAI.Api` project root:

```text
LedgerAI.Api/
├── LedgerAI.Api.csproj                         # .NET 9 Web API project file
├── LedgerAI.Api.sln                            # Visual Studio solution file
├── Dockerfile                                  # Multi-stage .NET 9 Docker image for Render (binds to PORT)
├── .dockerignore                               # Excludes bin, obj, logs & dev secrets from Docker builds
├── Program.cs                                  # Kestrel bootstrapping, DI container & middleware wiring
├── appsettings.json                            # Base configuration templates
├── appsettings.Development.json                # Local development settings (ignored by Git)
├── appsettings.Production.json                 # Production overrides (silences EF Core SQL command noise)
├── Properties/
│   └── launchSettings.json                     # Port 7274 (HTTPS) & Port 5284 (HTTP)
│
└── src/
    ├── Core/                                   # Cross-Cutting Concerns & Domain Primitives
    │   ├── Common/                             # BaseEntity, Result<T>, PagedResult<T>, DomainException
    │   ├── Interfaces/                         # IRepository<T>, IUnitOfWork, ITenantProvider
    │   ├── Security/                           # JwtSettings, TenantContext, AppRoles
    │   └── Enums/                              # OrderStatus, AccountType, InvoiceType, RiskTier, PaymentTerms, etc.
    │
    ├── Data/                                   # Persistence Layer & Strict DTO Separation
    │   ├── Context/                            # LedgerDbContext.cs (21 DbSets & ModelBuilder configuration)
    │   ├── Configurations/                     # Fluent API configuration folder
    │   ├── Repositories/                       # Generic Repository<T> EF Core implementation
    │   ├── UnitOfWork/                         # UnitOfWork.cs managing EF Core ACID transactions
    │   ├── Interceptors/                       # TenantRlsInterceptor.cs, OutboxCommitInterceptor.cs (RLS & post-commit wakeup)
    │   ├── Migrations/                         # EF Core Code-First migration output
    │   ├── Seeders/                            # DbSeeder.cs shell for baseline tenant data
    │   └── Dtos/                               # Strictly decoupled Request/Response contracts
    │       ├── Common/                         # ApiResponseDto.cs
    │       ├── Users/                          # UserDto, CreateUserDto, UpdateUserDto
    │       ├── Catalog/                        # CategoryDto, UnitOfMeasureDto, ProductDto, CreateUpdateProductDto, CreateUpdateCategoryUomDto
    │       ├── Inventory/                      # WarehouseDto, StockBatchDto, StockMovementDto, CreateUpdateInventoryDto, StockOperationsDto
    │       ├── Accounts/                       # AccountDto, CreateUpdateAccountDto, LedgerEntryDto, LedgerLifecycleDto, PaymentAllocationDto
    │       ├── Orders/                         # OrderDto, CreateOrderDto, OrderLifecycleDto (UpdatePending, Approve, Reject, Cancel, StockReservationDto)
    │       ├── Invoicing/                      # InvoiceDto, CreateInvoiceDto, InvoiceLifecycleDto (FromOrder, Payments, Returns, Void, UpdateDraft)
    │       └── AI/                             # NormalizedIntentDto, AiDecisionLogDto
    │
    ├── Modules/                                # Bounded Domain Feature Modules
    │   ├── TenantAdmin/                        # Tenant.cs, User.cs, ITenantService, TenantService, IUserService, UserService
    │   ├── Catalog/                            # Category.cs, UnitOfMeasure.cs, Product.cs, ICatalogService, CatalogService
    │   ├── Inventory/                          # Warehouse.cs, StockItem.cs, StockBatch.cs, StockMovement.cs, StockReservation.cs, IInventoryService, InventoryService
    │   ├── Accounts/                           # Account.cs, LedgerEntry.cs, LedgerAllocation.cs, IAccountService, AccountService
    │   ├── Orders/                             # Order.cs, OrderItem.cs, IOrderService, OrderService
    │   ├── Invoicing/                          # Invoice.cs, InvoiceItem.cs, InvoiceCharge.cs, IInvoiceService, InvoiceService
    │   └── Operations/                         # InboundMessage.cs, OutboxEvent.cs, AuditLog.cs, LedgerLifecycleService, OrderLifecycleService, InvoiceLifecycleService, StockOperationsService
    │
    ├── AI/                                     # Multi-Agent AI Orchestration Subsystem
    │   ├── Agents/                             # IntentExtractorAgent, SupervisorAgent, OrderAgent, LedgerAgent
    │   ├── Tools/                              # OrderTools, LedgerTools, CatalogTools (Strict Airgap C# Wrappers)
    │   ├── Pipelines/                          # TextSanitizerPipeline, IntentValidationPipeline
    │   ├── Monitoring/                         # IAiTelemetryService, AiDecisionLogger (SignalR live trace)
    │   ├── Prompts/                            # IntentExtractionPrompt.txt (bilingual prompt templates)
    │   └── Routers/                            # LlmFailoverRouter (Groq LPU -> HuggingFace fallback)
    │
    ├── Communication/                          # External Messaging & Asynchronous Workers
    │   ├── WhatsApp/                           # WhatsAppClient (HttpClient), WebhookSignatureVerifier
    │   └── Workers/                            # OutboxDispatcherWorker (BackgroundService), IOutboxWakeupSignal
    │
    └── Api/                                    # Presentation Layer
        ├── Controllers/                        # SystemMetadataController, Users, Catalog, Inventory, Accounts, Orders, Invoices, AiChat
        ├── Webhooks/                           # WhatsAppWebhookController (Meta ingress & verification)
        └── Hubs/                               # LedgerHub (SignalR WebSocket hub for UI telemetry & alerts)
```

---

## 4. Domain Feature Modules

| Module | Core Entities | Responsibilities & Capabilities |
| :--- | :--- | :--- |
| **`TenantAdmin`** | `Tenant`, `User` | Tenant isolation root, onboarding, user provisioning, and 5-tier RBAC (`Owner`, `Admin`, `Manager`, `Operator`, `Viewer`). |
| **`Catalog`** | `Category`, `UnitOfMeasure`, `Product` | Master catalog, two-tier UOM conversions (`Base` + `Secondary` pack), fractional constraints, and JSONB Roman Urdu aliases. |
| **`Inventory`** | `Warehouse`, `StockItem`, `StockBatch`, `StockMovement`, `StockReservation` | Multi-warehouse FEFO batch tracking, atomic order reservations (`fn_reserve_batch_stock`), and trigger-maintained aggregate stock. |
| **`Accounts`** | `Account`, `LedgerEntry`, `LedgerAllocation` | Unified party register (`CUSTOMER`, `SUPPLIER`, `TRANSPORTER`), *Udhaar Khata* running balances, single-reversal entries, and automated FIFO payment allocation. |
| **`Orders`** | `Order`, `OrderItem` | B2B sales order state machine (`PENDING_APPROVAL`, `VALIDATED`, `COMMITTED`, `REJECTED`, `CANCELLED`), confidence scoring, and credit limit exposure checks. |
| **`Invoicing`** | `Invoice`, `InvoiceItem`, `InvoiceCharge` | Dual-series vouchers (`00` Purchase / `01` Sale), landed cost proration into WAC, stock commits, and localized wholesale charges (`Bilty`, `Mazdoori`, `WHT`, `Kasar`). |
| **`Operations`** | `InboundMessage`, `OutboxEvent`, `AuditLog` | Lifecycle orchestration (`LedgerLifecycleService`, `OrderLifecycleService`, `InvoiceLifecycleService`, `StockOperationsService`), WhatsApp ingress, Transactional Outbox, and immutable audit trails. |

---

## 5. Persistence Layer & Strict DTO Separation

### Database Setup & Migration Workflow

LedgerAI uses a **hybrid Code-First + SQL Hardening** workflow.

1. Run EF Core migrations to create/update the baseline 21 `snake_case` tables, computed columns, and indexes:
   ```bash
   dotnet ef database update
   ```
2. When creating a fresh database or resetting the schema through the EF Core Code-First migration path, run the hardening patch immediately afterward:
   ```bash
   psql "$CONNECTION_STRING" -f docs/schemas/patch-update-efcore.sql
   ```

`docs/schemas/patch-update-efcore.sql` is needed **only for the EF Core Code-First migration path**. It is not needed when bootstrapping directly from the complete standalone SQL schema (`Docs/Schemas/LedgerAI_Schema_v2.sql`). The patch installs `FORCE ROW LEVEL SECURITY` policies, `stock_items` synchronization and direct-write guards, immutable `audit_logs`, ledger allocation validation, security-invoker views, composite tenant/batch-tuple foreign keys, `CHECK` constraints, and atomic `fn_*` stock/credit lock functions.

Verify RLS and FORCE RLS on the 21 tenant tables:

```sql
SELECT c.relname AS table_name,
       c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
  AND c.relname IN (
    'tenants','users','categories','units_of_measure','products','warehouses',
    'stock_items','stock_batches','stock_movements','orders','order_items',
    'stock_reservations','accounts','invoices','invoice_items','invoice_charges',
    'ledger_entries','ledger_allocations','inbound_messages','outbox_events','audit_logs'
  )
ORDER BY c.relname;
```

Before seeding or manually inserting tenant-scoped data, set the session context:
`SELECT set_config('app.current_tenant', '<tenant-id>', false);`

### Per-Module Entities & EF Configuration

Domain entities live inside bounded modules under `src/Modules/*/`. Each module may own entity-specific `IEntityTypeConfiguration<T>` classes beside the module or shared mappings may live in `src/Data/Configurations/`. All mappings are discovered through:

```csharp
modelBuilder.ApplyConfigurationsFromAssembly(typeof(LedgerDbContext).Assembly);
```

Keep existing table names, column names, precision, conversions, and computed columns unchanged; configuration moves must not introduce migration drift. The convention is documented in `src/Data/Configurations/README.md`.

### Database & Connection Logging Layer

`src/Data/Interceptors/` contains the tenant RLS connection interceptor, while `src/Data/Configuration/` contains the startup readiness check. The layer enforces tenant context, logs connection open/close/failure events and elapsed database target information, emits warnings for missing tenant context, and reports pending EF Core migrations at startup through `ILogger<T>`. Secrets and connection-string credentials are never logged.

### Master Tenant & Mock Data Seed

With `SeedData:Enabled=true` and `SeedData:IncludeMockData=true` in `appsettings.Development.json`, development startup runs `DbSeeder` automatically. On a fresh database it creates tenant `MASTER-PKR` (`11111111-1111-4111-8111-111111111111`) and these users:

| Role | User code | Email | Deterministic ID |
| :--- | :--- | :--- | :--- |
| Owner | `OWNER-001` | `owner@ledgerai.local` | `8a47cb3a-79f8-2abd-5636-20ed11d64497` |
| Admin | `ADMIN-001` | `admin@ledgerai.local` | `07a77b60-b2ff-8ded-bd34-529f131d10e2` |
| Operator | `OPERATOR-001` | `operator@ledgerai.local` | `1a804678-0fcc-faec-7d0c-c395d49209be` |

User IDs are `md5('user:<USER-CODE>')::uuid`, with the Owner key `user:owner`. The default local seed password is `LedgerAI@2026!`; the seeder stores it as a salted PBKDF2-HMAC-SHA256 hash (100,000 iterations, 32-byte output, 16-byte random salt, encoded as `base64(salt):base64(hash)`). That is the only password-hashing implementation currently in the codebase; there is no login handler or password-verification service yet. New seed records use the specified deterministic IDs; existing tenant/user rows found by their natural keys are retained rather than having primary keys rewritten.

The seeder also inserts interlinked catalog, inventory, account, order, invoice, ledger, inbound-message, outbox, and audit records. It sets `app.current_tenant` transaction-locally before tenant-scoped inserts.

### Entity-DTO Decoupling Standard
Internal EF Core entity models (`src/Modules/*/Entities`) are strictly decoupled from external consumers:
* **Controllers & Hubs** only accept and return strongly typed DTOs (`src/Data/Dtos/*`).
* **Entities** are never serialized directly into HTTP responses, preventing accidental leakage of internal keys, password hashes, or sensitive financial state.

### PostgreSQL Row-Level Security Connection & SaveChanges Interceptor
`TenantRlsInterceptor` implements both `DbConnectionInterceptor` and `ISaveChangesInterceptor` so `app.current_tenant` is set on connection open and re-applied on already-open pooled connections before `SaveChanges` / `SaveChangesAsync`:
```csharp
public override async Task ConnectionOpenedAsync(
    DbConnection connection,
    ConnectionEndEventData eventData,
    CancellationToken cancellationToken = default)
{
    var tenantId = _tenantProvider.GetCurrentTenantId();
    if (tenantId.HasValue && tenantId.Value != Guid.Empty)
    {
        await SetTenantContextAsync(connection, tenantId.Value, cancellationToken);
    }
    await base.ConnectionOpenedAsync(connection, eventData, cancellationToken);
}
```

---

## 6. Multi-Agent AI Orchestration & Tool-Calling Airgap

The AI subsystem operates in a secure sandbox isolated from direct database access:

```mermaid
flowchart LR
    subgraph Inbound["1. Ingress"]
        Msg["Raw Roman Urdu / Voice Note"] --> STT["Whisper STT"]
    end

    subgraph Pipeline["2. Pipeline Sanitization & Parsing"]
        STT --> Clean["TextSanitizerPipeline\n(Injection Filter)"]
        Clean --> LLM["IntentExtractorAgent\n(Groq LPU llama-3.3-70b)"]
        LLM --> Gate["IntentValidationPipeline\n(Confidence >= 0.85)"]
    end

    subgraph Airgap["3. Strict Airgap Tool Dispatch"]
        Gate --> Supervisor["SupervisorAgent"]
        Supervisor --> Tools["Typed C# Tools\n(OrderTools, LedgerTools, CatalogTools)"]
    end

    subgraph Core["4. Deterministic Business Execution"]
        Tools --> Services["OrderService / AccountService"]
        Services --> DB["PostgreSQL 16+ Engine\n(Atomic Locks & Force RLS)"]
    end

    subgraph Observability["5. Observability"]
        Supervisor -.-> Telemetry["AiDecisionLogger"]
        Telemetry -.-> Hub["SignalR LedgerHub (Live Trace)"]
    end
```

* **No Raw SQL / No DbContext:** Agents invoke typed methods in `src/AI/Tools/`, which invoke domain services (`IOrderService`, `IAccountService`).
* **Resilience & Key Rotation:** `LlmFailoverRouter` (backed by Polly v8) rotates Groq API keys on HTTP `429` rate limits and falls back to HuggingFace on timeouts.
* **Human-in-the-Loop Gating:** If `ai_confidence_score < 0.85` or the customer breaches their `credit_limit`, the order is flagged `requires_approval = true` with status `PENDING_APPROVAL`.

---

## 7. External Communication & Background Workers

### Meta WhatsApp Cloud API Client
* **Inbound:** Handled via `WhatsAppWebhookController` at `/api/webhooks/whatsapp`. Inbound payloads are verified using HMAC-SHA256 (`WebhookSignatureVerifier`) and deduplicated via unique `wamid` idempotency keys.
* **Outbound:** `WhatsAppClient` handles outbound template notifications and interactive order confirmation messages.

### Transactional Outbox Background Worker
`OutboxDispatcherWorker` runs as an ASP.NET Core `BackgroundService` using `IServiceScopeFactory` to resolve scoped `LedgerDbContext` and `TenantContext` instances:
1. Waits on `IOutboxWakeupSignal` (signaled by `OutboxCommitInterceptor` **only after** `SaveChanges` / `TransactionCommitted` completes) with a **60-second fallback interval** (`TimeSpan.FromSeconds(60)`), draining `outbox_events` (`ProcessedAt == null && AttemptCount < 5 && AvailableAt <= UtcNow && (LockedAt == null || LockedAt < UtcNow - 2m)`).
2. Sets `TenantContext` per event, acquires an optimistic `LockedAt` lease, and increments `AttemptCount`.
3. Dispatches the event and marks `ProcessedAt`, or records `LastError` and schedules a 1-minute retry delay on failure.
4. Ensures database transactions commit reliably without distributed 2-phase commit overhead or idle SQL polling noise.

---

## 8. API Endpoints, Webhooks & SignalR Hubs

### Standard Headers & Response Envelope

* **Required Tenant Header (all tenant-scoped endpoints):** `X-Tenant-Id: <uuid>` (resolved by `TenantResolutionMiddleware` and validated against active `tenants`; invalid/inactive tenants return `401 Unauthorized` with `ApiResponseDto<object>`).
* **Optional Tracing Header (all endpoints):** `X-Correlation-ID: <string>` (echoed in response headers and Serilog context; defaults to `HttpContext.TraceIdentifier`).
* **Public Endpoints (no `X-Tenant-Id` required):** `/health`, `/api/metadata`, `/api/webhooks/whatsapp`, and Development-only `/openapi/v1.json`, `/scalar/v1`.
* **Standard Response Envelope (`ApiResponseDto<T>`):**
  ```json
  {
    "success": true,
    "message": null,
    "data": { },
    "errors": null,
    "timestamp": "2026-11-28T14:00:00Z"
  }
  ```

### Complete REST, Webhook, Hub & Docs Endpoints

> **81 endpoints** across System, Auth (JWT), Company (Tenant) Management & Permissions, Users, Catalog, Inventory & Stock Operations, Accounts & Udhaar Khata Ledger Lifecycle, Orders Lifecycle, Dual-Series Invoicing (`00`/`01`), AI, Webhooks & SignalR.

* **Authentication:** Protected endpoints require `Authorization: Bearer <jwt>` (issued via `POST /api/auth/login` or `POST /api/company/register`). When authenticated, `X-Tenant-Id` (if sent) must match the JWT's `tenant_id` claim (`403 Forbidden` on mismatch).
* **Public Endpoints:** `/health`, `/api/metadata`, `/api/webhooks/whatsapp`, `/api/auth/login`, `/api/company/register`, and `GET /api/catalog/products` (kept anonymous with `X-Tenant-Id` for `cron-job.org` keep-alive).

| # | Area | Method | Endpoint | Headers / Auth | Route / Query Params | Request Body (DTO Fields) | Response & Status Codes |
| :---: | :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | **System** | `GET` | `/api/metadata` | Optional `X-Correlation-ID` *(public)* | — | — | `200 OK`: `ApiResponseDto<object>` (`Application`, `Version`, `Framework`, `Status`, `Environment`, `DatabaseEngine`, `ServerTimeUtc`) |
| 2 | **System** | `GET` | `/health` | Optional `X-Correlation-ID` *(public)* | — | — | `200 OK`: `text/plain` (`Healthy`) |
| 3 | **Docs** *(Dev)* | `GET` | `/openapi/v1.json` | — | — | — | `200 OK`: OpenAPI 3.x JSON specification |
| 4 | **Docs** *(Dev)* | `GET` | `/scalar/v1` | — | — | — | `200 OK`: Scalar interactive API documentation UI |
| | | | | | | | |
| 5 | **Auth** | `POST` | `/api/auth/login` | Optional `X-Tenant-Id` *(public)*, `Content-Type: application/json` | — | `LoginRequestDto`: `Identifier` (email or `userCode`), `Password`, `TenantId?`, `TenantCode?` | `200 OK`: `ApiResponseDto<LoginResponseDto>` (`AccessToken`, `TokenType`, `ExpiresInSeconds`, `ExpiresAtUtc`, `User`)<br>`401 Unauthorized`: invalid credentials |
| 6 | **Auth** | `GET` | `/api/auth/me` | `Authorization: Bearer <jwt>` | — | — | `200 OK`: `ApiResponseDto<AuthUserDto>` (profile + effective `Permissions[]`)<br>`401` / `403`: failure |
| 7 | **Auth** | `POST` | `/api/auth/refresh` | `Authorization: Bearer <jwt>` | — | — | `200 OK`: `ApiResponseDto<LoginResponseDto>`<br>`401` / `403`: failure |
| 8 | **Auth** | `POST` | `/api/auth/logout` | `Authorization: Bearer <jwt>` | — | — | `200 OK`: `ApiResponseDto<object>` (`{ loggedOut: true }`) |
| | | | | | | | |
| 9 | **Company** | `POST` | `/api/company/register` | Public, `Content-Type: application/json` | — | `RegisterCompanyRequestDto`: `TenantCode`, `BusinessName`, `DomainSlug?`, `WhatsAppPhoneNumberId?`, `NtnNo?`, `StrnNo?`, `CurrencyCode`, `OwnerUserCode`, `OwnerFullName`, `OwnerEmail`, `OwnerPassword` | `201 Created`: `ApiResponseDto<RegisterCompanyResponseDto>` (`Company`, `Owner`, `AccessToken`, `ExpiresAtUtc`)<br>`400` / `409 Conflict`: failure |
| 10 | **Company** | `GET` | `/api/company` | `Authorization: Bearer <jwt>` | — | — | `200 OK`: `ApiResponseDto<CompanyProfileDto>`<br>`401` / `403` / `404`: failure |
| 11 | **Company** | `PUT` | `/api/company` | `Bearer <jwt>`, `perm:company.manage` | — | `UpdateCompanyProfileDto`: `BusinessName`, `DomainSlug?`, `WhatsAppPhoneNumberId?`, `NtnNo?`, `StrnNo?`, `CurrencyCode` | `200 OK`: `ApiResponseDto<CompanyProfileDto>`<br>`400` / `403` / `409`: failure |
| 12 | **Company** | `GET` | `/api/company/permissions` | `Bearer <jwt>`, `perm:company.manage` | — | — | `200 OK`: `ApiResponseDto<PermissionMatrixDto>` (`AvailablePermissions[]`, `Roles[]`)<br>`401` / `403`: failure |
| 13 | **Company** | `PUT` | `/api/company/permissions/roles/{role}` | `Bearer <jwt>`, `perm:company.manage` | Route: `role` (`Owner`\|`Admin`\|`Manager`\|`Operator`\|`Viewer`) | `UpdatePermissionsDto`: `Permissions[]` (`PermissionKey`, `IsGranted`) | `200 OK`: `ApiResponseDto<RolePermissionsDto>`<br>`400` / `403`: failure |
| | | | | | | | |
| 14 | **Users** | `GET` | `/api/users` | `Bearer <jwt>`, `perm:users.manage` | Query: `role` (`string?`), `isActive` (`bool?`) | — | `200 OK`: `ApiResponseDto<IReadOnlyList<UserDto>>` (`Id`, `TenantId`, `UserCode`, `FullName`, `Email`, `Role`, `IsActive`, `HasPassword`, `CreatedAt`)<br>`400` / `401` / `403`: failure |
| 15 | **Users** | `GET` | `/api/users/{id}` | `Bearer <jwt>`, `perm:users.manage` | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<UserDto>`<br>`404 Not Found` / `401` / `403`: failure |
| 16 | **Users** | `POST` | `/api/users` | `Bearer <jwt>`, `perm:users.manage` | — | `CreateUserDto`: `UserCode`, `FullName`, `Email`, `Role` (`Owner`\|`Admin`\|`Manager`\|`Operator`\|`Viewer`), `Password?`, `IsActive` | `201 Created` (`Location: /api/users/{id}`): `ApiResponseDto<UserDto>`<br>`400` / `409 Conflict` / `401` / `403`: failure |
| 17 | **Users** | `PUT` | `/api/users/{id}` | `Bearer <jwt>`, `perm:users.manage` | Route: `id` (`Guid`) | `UpdateUserDto`: `UserCode`, `FullName`, `Email`, `Role`, `Password?`, `IsActive` | `200 OK`: `ApiResponseDto<UserDto>`<br>`404` / `409` / `400` / `401` / `403`: failure |
| 18 | **Users** | `DELETE` | `/api/users/{id}` | `Bearer <jwt>`, `perm:users.manage` | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<UserDto>` (deactivated, `IsActive=false`)<br>`404` / `400`/`409` / `401` / `403`: failure |
| 19 | **Users** | `GET` | `/api/users/{id}/permissions` | `Bearer <jwt>`, `perm:users.manage` | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<UserPermissionsDto>` (`UserId`, `UserCode`, `Role`, `EffectivePermissions[]`, `Overrides[]`)<br>`404` / `403`: failure |
| 20 | **Users** | `PUT` | `/api/users/{id}/permissions` | `Bearer <jwt>`, `perm:users.manage` | Route: `id` (`Guid`) | `UpdatePermissionsDto`: `Permissions[]` (`PermissionKey`, `IsGranted`) | `200 OK`: `ApiResponseDto<UserPermissionsDto>`<br>`400` / `404` / `403`: failure |
| | | | | | | | |
| 21 | **Catalog — Products** | `GET` | `/api/catalog/products` | `X-Tenant-Id` *(public for `cron-job.org`)* | — | — | `200 OK`: `ApiResponseDto<IReadOnlyList<ProductDto>>` (`Id`, `ProductCode`, `Name`, `CategoryId`, `CategoryName`, `BaseUnitId`, `BaseUnitCode`, `DefaultSalesPrice`, `DefaultPurchasePrice`, `MinimumStock`, `IsActive`)<br>`400` / `401`: failure |
| 11 | **Catalog — Products** | `GET` | `/api/catalog/products/{id}` | `X-Tenant-Id` *(required)* | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<ProductDto>`<br>`404` / `401`: failure |
| 12 | **Catalog — Products** | `POST` | `/api/catalog/products` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | — | `CreateProductDto`: `ProductCode`, `Name`, `CategoryId?`, `BaseUnitId`, `SecondaryUnitId?`, `PackSize`, `Barcode?`, `DefaultPurchasePrice`, `DefaultSalesPrice`, `MinimumStock`, `IsService`, `IsActive`, `AttributesJson?` | `201 Created`: `ApiResponseDto<ProductDto>`<br>`400` / `409` / `401`: failure |
| 13 | **Catalog — Products** | `PUT` | `/api/catalog/products/{id}` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | Route: `id` (`Guid`) | `UpdateProductDto`: `ProductCode`, `Name`, `CategoryId?`, `BaseUnitId`, `SecondaryUnitId?`, `PackSize`, `Barcode?`, `DefaultPurchasePrice`, `DefaultSalesPrice`, `MinimumStock`, `IsService`, `IsActive`, `AttributesJson?` | `200 OK`: `ApiResponseDto<ProductDto>`<br>`404` / `409` / `400` / `401`: failure |
| 14 | **Catalog — Products** | `DELETE` | `/api/catalog/products/{id}` | `X-Tenant-Id` *(required)* | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<ProductDto>` (soft-deleted: `IsDeleted=true`, `IsActive=false`)<br>`404` / `401`: failure |
| | | | | | | | |
| 15 | **Catalog — Categories** | `GET` | `/api/catalog/categories` | `X-Tenant-Id` *(required)* | — | — | `200 OK`: `ApiResponseDto<IReadOnlyList<CategoryDto>>` (`Id`, `Name`, `Description`, `IsActive`)<br>`400` / `401`: failure |
| 16 | **Catalog — Categories** | `GET` | `/api/catalog/categories/{id}` | `X-Tenant-Id` *(required)* | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<CategoryDto>`<br>`404` / `401`: failure |
| 17 | **Catalog — Categories** | `POST` | `/api/catalog/categories` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | — | `CreateCategoryDto`: `Name`, `Description?`, `IsActive` | `201 Created`: `ApiResponseDto<CategoryDto>`<br>`400` / `409` / `401`: failure |
| 18 | **Catalog — Categories** | `PUT` | `/api/catalog/categories/{id}` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | Route: `id` (`Guid`) | `UpdateCategoryDto`: `Name`, `Description?`, `IsActive` | `200 OK`: `ApiResponseDto<CategoryDto>`<br>`404` / `409` / `400` / `401`: failure |
| 19 | **Catalog — Categories** | `DELETE` | `/api/catalog/categories/{id}` | `X-Tenant-Id` *(required)* | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<CategoryDto>` (deactivated)<br>`404` / `401`: failure |
| | | | | | | | |
| 20 | **Catalog — UOM** | `GET` | `/api/catalog/uom` | `X-Tenant-Id` *(required)* | — | — | `200 OK`: `ApiResponseDto<IReadOnlyList<UnitOfMeasureDto>>` (`Id`, `UnitCode`, `Name`, `AllowFractional`)<br>`400` / `401`: failure |
| 21 | **Catalog — UOM** | `GET` | `/api/catalog/uom/{id}` | `X-Tenant-Id` *(required)* | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<UnitOfMeasureDto>`<br>`404` / `401`: failure |
| 22 | **Catalog — UOM** | `POST` | `/api/catalog/uom` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | — | `CreateUnitOfMeasureDto`: `UnitCode`, `Name`, `AllowFractional`, `AliasesJson?`, `IsActive` | `201 Created`: `ApiResponseDto<UnitOfMeasureDto>`<br>`400` / `409` / `401`: failure |
| 23 | **Catalog — UOM** | `PUT` | `/api/catalog/uom/{id}` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | Route: `id` (`Guid`) | `UpdateUnitOfMeasureDto`: `UnitCode`, `Name`, `AllowFractional`, `AliasesJson?`, `IsActive` | `200 OK`: `ApiResponseDto<UnitOfMeasureDto>`<br>`404` / `409` / `400` / `401`: failure |
| 24 | **Catalog — UOM** | `DELETE` | `/api/catalog/uom/{id}` | `X-Tenant-Id` *(required)* | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<UnitOfMeasureDto>` (deactivated)<br>`404` / `401`: failure |
| | | | | | | | |
| 25 | **Inventory — Warehouses** | `GET` | `/api/inventory/warehouses` | `X-Tenant-Id` *(required)* | — | — | `200 OK`: `ApiResponseDto<IReadOnlyList<WarehouseDto>>` (`Id`, `WarehouseCode`, `Name`, `Address`, `IsActive`)<br>`400` / `401`: failure |
| 26 | **Inventory — Warehouses** | `GET` | `/api/inventory/warehouses/{id}` | `X-Tenant-Id` *(required)* | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<WarehouseDto>`<br>`404` / `401`: failure |
| 27 | **Inventory — Warehouses** | `POST` | `/api/inventory/warehouses` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | — | `CreateWarehouseDto`: `WarehouseCode`, `Name`, `Address?`, `IsActive` | `201 Created`: `ApiResponseDto<WarehouseDto>`<br>`400` / `409` / `401`: failure |
| 28 | **Inventory — Warehouses** | `PUT` | `/api/inventory/warehouses/{id}` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | Route: `id` (`Guid`) | `UpdateWarehouseDto`: `WarehouseCode`, `Name`, `Address?`, `IsActive` | `200 OK`: `ApiResponseDto<WarehouseDto>`<br>`404` / `409` / `400` / `401`: failure |
| 29 | **Inventory — Warehouses** | `DELETE` | `/api/inventory/warehouses/{id}` | `X-Tenant-Id` *(required)* | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<WarehouseDto>` (deactivated)<br>`404` / `401`: failure |
| | | | | | | | |
| 30 | **Inventory — Stock** | `GET` | `/api/inventory/stock` | `X-Tenant-Id` *(required)* | Query: `warehouseId` (`Guid?`, optional) | — | `200 OK`: `ApiResponseDto<IReadOnlyList<StockItemDto>>` (`Id`, `WarehouseId`, `WarehouseName`, `ProductId`, `ProductCode`, `ProductName`, `QuantityOnHand`, `QuantityReserved`)<br>`400` / `401`: failure |
| | | | | | | | |
| 31 | **Inventory — Batches** | `GET` | `/api/inventory/batches` | `X-Tenant-Id` *(required)* | Query: `productId` (`Guid`), `warehouseId` (`Guid`) | — | `200 OK`: `ApiResponseDto<IReadOnlyList<StockBatchDto>>` (`Id`, `WarehouseId`, `ProductId`, `BatchCode`, `UnitCost`, `QuantityOnHand`, `QuantityReserved`, `QuantityAvailable`, `ExpiresAt`)<br>`400` / `401`: failure |
| 32 | **Inventory — Batches** | `GET` | `/api/inventory/batches/{id}` | `X-Tenant-Id` *(required)* | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<StockBatchDto>`<br>`404` / `401`: failure |
| 33 | **Inventory — Batches** | `POST` | `/api/inventory/batches` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | — | `CreateStockBatchDto`: `WarehouseId`, `ProductId`, `BatchCode`, `UnitCost`, `QuantityOnHand`, `ManufacturedAt?`, `ExpiresAt?` | `201 Created`: `ApiResponseDto<StockBatchDto>`<br>`400` / `409` / `401`: failure |
| 34 | **Inventory — Batches** | `PUT` | `/api/inventory/batches/{id}` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | Route: `id` (`Guid`) | `UpdateStockBatchDto`: `UnitCost`, `ManufacturedAt?`, `ExpiresAt?` | `200 OK`: `ApiResponseDto<StockBatchDto>`<br>`404` / `400` / `401`: failure |
| | | | | | | | |
| 35 | **Inventory — Movements** | `GET` | `/api/inventory/movements` | `X-Tenant-Id` *(required)* | Query: `productId` (`Guid?`), `warehouseId` (`Guid?`) | — | `200 OK`: `ApiResponseDto<IReadOnlyList<StockMovementDto>>` (`Id`, `WarehouseId`, `ProductId`, `BatchId`, `MovementType`, `QuantityDelta`, `UnitCost`, `ReferenceType`, `ReferenceId`, `Notes`, `CreatedAt`)<br>`400` / `401`: failure |
| 36 | **Inventory — Movements** | `POST` | `/api/inventory/movements` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | — | `RecordStockMovementDto`: `WarehouseId`, `ProductId`, `BatchId`, `MovementType` (`PURCHASE`\|`SALE`\|`ADJUSTMENT`\|`TRANSFER_IN`\|`TRANSFER_OUT`\|`DAMAGE_EXPIRY`\|`SALES_RETURN`\|`PURCHASE_RETURN`), `QuantityDelta`, `UnitCost`, `ReferenceType`, `ReferenceId`, `Notes?` | `201 Created`: `ApiResponseDto<StockMovementDto>` (append-only, no update/delete)<br>`400` / `401`: failure |
| 37 | **Inventory — Operations** | `POST` | `/api/inventory/adjustments` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | — | `StockAdjustmentDto`: `WarehouseId`, `ProductId`, `BatchId`, `QuantityDelta` (`!= 0`), `IsDamageOrExpiry`, `Notes?` | `201 Created`: `ApiResponseDto<StockMovementDto>` (`ADJUSTMENT` or `DAMAGE_EXPIRY`)<br>`400` / `404` / `409` / `401`: failure |
| 38 | **Inventory — Operations** | `POST` | `/api/inventory/transfers` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | — | `StockTransferDto`: `SourceWarehouseId`, `DestinationWarehouseId`, `ProductId`, `SourceBatchId`, `Quantity` (`> 0`), `Notes?` | `201 Created`: `ApiResponseDto<StockTransferResultDto>` (`TransferReferenceId`, `SourceBatchId`, `DestinationBatchId`, `QuantityTransferred`, `OutMovement`, `InMovement`)<br>`400` / `404` / `409` / `401`: failure |
| | | | | | | | |
| 39 | **Accounts** | `GET` | `/api/accounts` | `X-Tenant-Id` *(required)* | — | — | `200 OK`: `ApiResponseDto<IReadOnlyList<AccountDto>>` (`Id`, `AccountCode`, `AccountType`, `Name`, `PhoneNo`, `MobileNo`, `CurrentBalance`, `CreditLimit`, `RiskTier`, `IsActive`)<br>`400` / `401`: failure |
| 40 | **Accounts** | `GET` | `/api/accounts/{id}` | `X-Tenant-Id` *(required)* | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<AccountDto>`<br>`404` / `401`: failure |
| 41 | **Accounts** | `POST` | `/api/accounts` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | — | `CreateAccountDto`: `AccountCode`, `AccountType` (`CUSTOMER`\|`SUPPLIER`\|`BANK`\|`CASH`\|`EXPENSE`\|`TRANSPORTER`\|`INVESTOR`), `SubCategory?`, `Name`, `CnicNo?`, `PhoneNo?`, `MobileNo?`, `WhatsAppWamidRef?`, `Email?`, `NtnNo?`, `StrnNo?`, `IbanNo?`, `BankAccountNo?`, `ContactPerson?`, `CpContactNo?`, `Address?`, `BusinessAddress?`, `Remarks?`, `OpeningBalance`, `OpeningBalanceType?`, `CreditLimit`, `RiskTier` (`LOW`\|`MEDIUM`\|`HIGH`\|`CRITICAL`), `IsActive`, `MetadataJson?` | `201 Created`: `ApiResponseDto<AccountDto>`<br>`400` / `409` / `401`: failure |
| 42 | **Accounts** | `PUT` | `/api/accounts/{id}` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | Route: `id` (`Guid`) | `UpdateAccountDto`: `AccountCode`, `AccountType`, `SubCategory?`, `Name`, `CnicNo?`, `PhoneNo?`, `MobileNo?`, `WhatsAppWamidRef?`, `Email?`, `NtnNo?`, `StrnNo?`, `IbanNo?`, `BankAccountNo?`, `ContactPerson?`, `CpContactNo?`, `Address?`, `BusinessAddress?`, `Remarks?`, `CreditLimit`, `RiskTier`, `IsActive`, `MetadataJson?` *(never overwrites `CurrentBalance`/`ReservedCredit`)* | `200 OK`: `ApiResponseDto<AccountDto>`<br>`404` / `409` / `400` / `401`: failure |
| 43 | **Accounts** | `DELETE` | `/api/accounts/{id}` | `X-Tenant-Id` *(required)* | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<AccountDto>` (soft-deleted: `IsDeleted=true`, `IsActive=false`)<br>`404` / `401`: failure |
| 44 | **Accounts — Ledger** | `GET` | `/api/accounts/{id}/ledger` | `X-Tenant-Id` *(required)* | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<IReadOnlyList<LedgerEntryDto>>` (`Id`, `AccountId`, `OrderId`, `InvoiceId`, `EntryType`, `Amount`, `RunningBalance`, `Notes`, `CreatedAt`)<br>`400` / `401`: failure |
| 45 | **Accounts — Ledger** | `POST` | `/api/accounts/{id}/ledger` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | Route: `id` (`Guid`) | `PostLedgerEntryDto`: `EntryType` (`DEBIT`\|`CREDIT`), `Amount` (`> 0`), `OrderId?`, `InvoiceId?`, `Notes?`, `IdempotencyKey?`, `EnforceCreditLimit`, `AutoAllocateFifo` | `201 Created`: `ApiResponseDto<LedgerPostingResultDto>` (`Entry`, `AccountCurrentBalance`, `Allocations[]`, `UnallocatedCreditAmount`)<br>`400` / `404` / `409` / `401`: failure |
| 46 | **Accounts — Ledger** | `POST` | `/api/accounts/{id}/ledger/{entryId}/reverse` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | Route: `id` (`Guid`), `entryId` (`Guid`) | `ReverseLedgerEntryDto?`: `Notes?`, `IdempotencyKey?` | `201 Created`: `ApiResponseDto<LedgerPostingResultDto>` (single counter-entry via `reverses_entry_id`)<br>`400` / `404` / `409` / `401`: failure |
| 47 | **Accounts — Ledger** | `POST` | `/api/accounts/{id}/ledger/allocate` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | Route: `id` (`Guid`) | `AllocatePaymentDto`: `CreditEntryId` (`Guid`) | `200 OK`: `ApiResponseDto<FifoAllocationResultDto>` (`CreditEntryId`, `TotalAllocated`, `RemainingUnallocated`, `Allocations[]`)<br>`400` / `404` / `401`: failure |
| 48 | **Accounts — Ledger** | `GET` | `/api/accounts/{id}/ledger/allocations` | `X-Tenant-Id` *(required)* | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<IReadOnlyList<PaymentAllocationDto>>` (`Id`, `AccountId`, `DebitEntryId`, `CreditEntryId`, `Amount`, `CreatedAt`)<br>`400` / `401`: failure |
| | | | | | | | |
| 49 | **Orders** | `GET` | `/api/orders` | `X-Tenant-Id` *(required)* | — | — | `200 OK`: `ApiResponseDto<IReadOnlyList<OrderDto>>` (`Id`, `OrderCode`, `AccountId`, `OrderStatus`, `PaymentTerms`, `TotalAmount`, `UpfrontPaidAmount`, `AiConfidenceScore`, `RequiresApproval`, `ApprovalReason`, `CreatedAt`)<br>`400` / `401`: failure |
| 50 | **Orders** | `GET` | `/api/orders/{id}` | `X-Tenant-Id` *(required)* | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<OrderDto>`<br>`404` / `401`: failure |
| 51 | **Orders** | `GET` | `/api/orders/{id}/reservations` | `X-Tenant-Id` *(required)* | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<IReadOnlyList<StockReservationDto>>` (`ReservedQuantity`, `ReleasedQuantity`, `CommittedQuantity`, `OpenReservedQuantity`, `Status`)<br>`404` / `401`: failure |
| 52 | **Orders** | `POST` | `/api/orders` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | — | `CreateOrderDto`: `AccountId`, `PaymentTerms`, `UpfrontPaidAmount`, `AiConfidenceScore?`, `IdempotencyKey?`, `RawIntentSummary?`, `ExecutionMetadataJson?`, `Items[]` (`ProductId`, `WarehouseId`, `BatchId?`, `OrderedUnitId`, `OrderedQuantity`, `OrderedUnitPrice`) | `201 Created` (`Location: /api/orders/{id}`): `ApiResponseDto<OrderLifecycleResultDto>` (`Order`, `CreditExposure`, `Reservations[]`)<br>`400` / `404` / `409` / `401`: failure |
| 53 | **Orders** | `PUT` | `/api/orders/{id}` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | Route: `id` (`Guid`) | `UpdatePendingOrderDto`: `PaymentTerms`, `UpfrontPaidAmount`, `AiConfidenceScore?`, `RawIntentSummary?`, `ExecutionMetadataJson?`, `Items[]` | `200 OK`: `ApiResponseDto<OrderLifecycleResultDto>` *(only `PENDING_APPROVAL` orders)*<br>`400` / `404` / `409` / `401`: failure |
| 54 | **Orders** | `POST` | `/api/orders/{id}/approve` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | Route: `id` (`Guid`) | `ApproveOrderDto?`: `ApprovedBy?`, `Notes?` | `200 OK`: `ApiResponseDto<OrderLifecycleResultDto>` (`PENDING_APPROVAL` -> `VALIDATED` + FEFO reservations + `reserved_credit`)<br>`400` / `404` / `409` / `401`: failure |
| 55 | **Orders** | `POST` | `/api/orders/{id}/reject` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | Route: `id` (`Guid`) | `RejectOrderDto?`: `Reason?` | `200 OK`: `ApiResponseDto<OrderLifecycleResultDto>` (`PENDING_APPROVAL` -> `REJECTED`)<br>`404` / `409` / `401`: failure |
| 56 | **Orders** | `POST` | `/api/orders/{id}/cancel` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | Route: `id` (`Guid`) | `CancelOrderDto?`: `Reason?` | `200 OK`: `ApiResponseDto<OrderLifecycleResultDto>` (releases open `stock_reservations` & `reserved_credit`, -> `CANCELLED`)<br>`404` / `409` / `401`: failure |
| 57 | **Orders** | `DELETE` | `/api/orders/{id}` | `X-Tenant-Id` *(required)* | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<object>` *(only unreserved `PENDING_APPROVAL`/`REJECTED`/`CANCELLED` with no linked invoices/ledger)*<br>`404` / `409` / `401`: failure |
| | | | | | | | |
| 58 | **Invoicing** | `GET` | `/api/invoices` | `X-Tenant-Id` *(required)* | — | — | `200 OK`: `ApiResponseDto<IReadOnlyList<InvoiceDto>>` (`Id`, `InvoiceType`, `VoucherSeries`, `InvoiceNumber`, `OrderId`, `AccountId`, `InvoiceStatus`, `SubtotalAmount`, `DiscountAmount`, `TaxAmount`, `GrandTotal`, `AmountPaid`, `BalanceDue`, `DueDate`, `IssuedAt`)<br>`400` / `401`: failure |
| 59 | **Invoicing** | `GET` | `/api/invoices/{id}` | `X-Tenant-Id` *(required)* | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<InvoiceDto>`<br>`404` / `401`: failure |
| 60 | **Invoicing** | `POST` | `/api/invoices` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | — | `CreateInvoiceDto`: `InvoiceType` (`Purchase`\|`Sale`), `InvoiceNumber`, `OrderId?`, `AccountId`, `WarehouseId?`, `TransporterAccountId?`, `BiltyNumber?`, `DiscountAmount`, `InitialPaymentAmount`, `DueDate?`, `IdempotencyKey?`, `Notes?`, `Items[]` (`ProductId`, `WarehouseId`, `BatchId?`, `BatchCode?`, `ManufacturedAt?`, `ExpiresAt?`, `UnitId`, `Quantity`, `UnitPrice`, `DiscountAmount`, `TaxRate`), `Charges[]` (`ChargeType`, `ChargeDirection`, `AccountingTreatment`, `PayableAccountId?`, `Amount`, `Notes?`) | `201 Created` (`Location: /api/invoices/{id}`): `ApiResponseDto<InvoiceLifecycleResultDto>` (`Invoice`, `AccountCurrentBalance`, `InvoiceLedgerEntry`, `PaymentLedgerEntry`)<br>`400` / `404` / `409` / `401`: failure |
| 61 | **Invoicing** | `POST` | `/api/invoices/from-order/{orderId}` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | Route: `orderId` (`Guid`) | `IssueInvoiceFromOrderDto?`: `InvoiceNumber?`, `TransporterAccountId?`, `BiltyNumber?`, `DiscountAmount`, `PaymentAmount?`, `DueDate?`, `IdempotencyKey?`, `Notes?`, `Charges[]` | `201 Created`: `ApiResponseDto<InvoiceLifecycleResultDto>` (commits `stock_reservations`, -> `COMMITTED`, posts `DEBIT`)<br>`400` / `404` / `409` / `401`: failure |
| 62 | **Invoicing** | `PUT` | `/api/invoices/{id}` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | Route: `id` (`Guid`) | `UpdateDraftInvoiceDto`: `TransporterAccountId?`, `BiltyNumber?`, `DiscountAmount`, `DueDate?`, `Notes?` | `200 OK`: `ApiResponseDto<InvoiceDto>` *(only `DRAFT` invoices; `409 Conflict` for `ISSUED`/`PARTIALLY_PAID`/`PAID`/`VOID`)*<br>`400` / `404` / `409` / `401`: failure |
| 63 | **Invoicing** | `DELETE` | `/api/invoices/{id}` | `X-Tenant-Id` *(required)* | Route: `id` (`Guid`) | — | `200 OK`: `ApiResponseDto<object>` *(only `DRAFT` with zero ledger/stock effects; `409 Conflict` otherwise)*<br>`404` / `409` / `401`: failure |
| 64 | **Invoicing** | `POST` | `/api/invoices/{id}/payments` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | Route: `id` (`Guid`) | `RecordInvoicePaymentDto`: `Amount` (`> 0`), `Notes?`, `IdempotencyKey?` | `200 OK`: `ApiResponseDto<InvoiceLifecycleResultDto>` (updates `AmountPaid`/`InvoiceStatus`, posts ledger + `LedgerAllocation`)<br>`400` / `404` / `409` / `401`: failure |
| 65 | **Invoicing** | `POST` | `/api/invoices/{id}/return` | `Bearer <jwt>`, `perm:invoices.return` | Route: `id` (`Guid`) | `RecordInvoiceReturnDto`: `Notes?`, `IdempotencyKey?`, `AutoAllocateToInvoice`, `Items[]` (`InvoiceItemId`, `Quantity`) | `200 OK`: `ApiResponseDto<InvoiceReturnResultDto>` (`Invoice`, `ReturnTotal`, `AccountCurrentBalance`, `ReturnLedgerEntry`)<br>`400` / `404` / `409` / `401` / `403`: failure |
| 66 | **Invoicing** | `POST` | `/api/invoices/{id}/void` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | Route: `id` (`Guid`) | `VoidInvoiceDto?`: `Reason?`, `IdempotencyKey?` | `200 OK`: `ApiResponseDto<InvoiceLifecycleResultDto>` (reverses ledger via `reverses_entry_id`, restores/deducts stock, -> `VOID`)<br>`400` / `404` / `409` / `401`: failure |
| | | | | | | | |
| 67 | **AI Chat** | `POST` | `/api/aichat/message` | `X-Tenant-Id` *(required)*, `Content-Type: application/json` | — | `string` (JSON string message body) | `200 OK`: `ApiResponseDto<NormalizedIntentDto>` (`IntentType`, `ConfidenceScore`, `CustomerIdentifier`, `Items[]`, `Parameters`, `RawText`)<br>`400` / `401`: failure *(currently stubbed)* |
| | | | | | | | |
| 68 | **Webhooks** | `GET` | `/api/webhooks/whatsapp` | — *(public)* | Query: `hub.mode`, `hub.verify_token`, `hub.challenge` | — | `200 OK`: `challenge` string (if `hub.mode=subscribe` & non-empty token)<br>`403 Forbidden`: otherwise |
| 69 | **Webhooks** | `POST` | `/api/webhooks/whatsapp` | — *(public; Meta HMAC signature header)* | — | `object` (Meta Cloud API webhook JSON payload) | `200 OK`: empty body *(currently stubbed)* |
| 70 | **SignalR** | `WSS` | `/hubs/ledger` | `X-Tenant-Id` (optional) | — | WebSocket / SignalR messages | Real-time ERP stock & AI decision trace events |

### Interactive Documentation & Live Deployment
* **Live Production API (Render):** `https://ledgerai-api-mc15.onrender.com`
* **Live Metadata Endpoint:** [https://ledgerai-api-mc15.onrender.com/api/metadata](https://ledgerai-api-mc15.onrender.com/api/metadata)
* **Live Health Probe:** `https://ledgerai-api-mc15.onrender.com/health`
* **Scalar Interactive UI (Local Dev):** `http://localhost:5284/scalar/v1` (or `https://localhost:7274/scalar/v1`)
* **OpenAPI 3.x Document (Local Dev):** `http://localhost:5284/openapi/v1.json`

---

## 9. Configuration & Environment Variables

Configure local settings in `appsettings.Development.json` and production secrets via environment variables (see `appsettings.Production.example.json` for a safe template—never commit real credentials).

| Environment Variable | Required in Prod | Description |
| :--- | :---: | :--- |
| `ConnectionStrings__DefaultConnection` | Yes | PostgreSQL 16+ / Supabase connection string (`SSL Mode=Require`) |
| `JwtSettings__Secret` | Yes | JWT signing key (minimum 32 characters; enforced on startup outside Development) |
| `JwtSettings__Issuer` | Recommended | Token issuer (`LedgerAI.Api`) |
| `JwtSettings__Audience` | Recommended | Token audience (`LedgerAI.Clients`) |
| `JwtSettings__ExpiryMinutes` | Optional | Access token lifetime in minutes (default `120`) |
| `CorsSettings__AllowedOrigins__0` | Yes | Frontend origin URL (e.g. `https://ledgerai-ims.vercel.app`) |
| `SeedData__Enabled` | Optional | Set `false` in production unless explicitly seeding |
| `GroqSettings__ApiKey` | Optional | Groq LLM API key for `/api/aichat/message` intent extraction |
| `WhatsAppSettings__PhoneNumberId` | Optional | Meta WhatsApp Business phone number ID |
| `WhatsAppSettings__AccessToken` | Optional | Meta WhatsApp permanent access token |
| `WhatsAppSettings__WebhookVerifyToken` | Optional | Webhook verification token |
| `WhatsAppSettings__AppSecret` | Optional | Meta HMAC-SHA256 webhook signature secret |

Serilog writes structured console and rolling file logs (`logs/ledgerai-.log`). Request logging includes `TenantId` and `CorrelationId`; secrets, API keys, raw tokens, passwords, and connection-string credentials must not be written to logs.

---

## 10. Local Build, Run & Verification Guide

### Prerequisites
* [.NET 9 SDK](https://dotnet.microsoft.com/download/dotnet/9.0)
* [PostgreSQL 16+](https://www.postgresql.org/) (Local instance or Supabase)

### Build & Execution Commands

```bash
# 1. Navigate to the API root
cd LedgerAI.Api

# 2. Restore NuGet dependencies
dotnet restore

# 3. Compile the solution (0 Warnings, 0 Errors)
dotnet build

# 4. Run the API under the local Kestrel profile
dotnet run --launch-profile http
```

### Database Setup, Seeding & Verification

LedgerAI uses the hybrid **EF Core Code-First + SQL Hardening** workflow:

```bash
cd LedgerAI.Api
dotnet ef database update
psql "$CONNECTION_STRING" -f ../Docs/Schemas/patch-update-efcore.sql
```

The SQL hardening patch is required only after an EF Core migration-created/fresh/reset database. It is not required if the database was bootstrapped directly from `../Docs/Schemas/LedgerAI_Schema_v2.sql`.

Enable local seed data with `appsettings.Development.json`:

```json
{
  "SeedData": {
    "Enabled": true,
    "IncludeMockData": true
  }
}
```

Starting the API in Development runs the idempotent `DbSeeder` when enabled: it creates the `MASTER-PKR` tenant and core users, then interlinks categories, UOMs, products, warehouses, stock batches/movements, accounts, orders/items/reservations, invoices/items/charges, ledger entries/allocations, inbound messages, outbox events, and audit records. Seeded `created_by`, `issued_by`, and audit `user_id` fields use the Master Owner's actual seeded ID. Runtime endpoints currently do not resolve an authenticated current user, so actor IDs for future write endpoints should be derived from authenticated identity rather than trusted from request data. `app.current_tenant` is set before tenant-scoped writes and must be set for manual seed/administrative inserts too.

### Verification Endpoints
Once running (or against the live Render deployment), verify the backend via curl or browser:

```bash
# 0. Live Production Metadata Check (Render)
curl.exe -s https://ledgerai-api-mc15.onrender.com/api/metadata

# 1. Local System Metadata Check
curl.exe -s -H "X-Tenant-Id: 11111111-1111-4111-8111-111111111111" -H "X-Correlation-ID: dev-master-metadata" http://localhost:5284/api/metadata

# 2. ASP.NET Core Health Probe
curl.exe -s -H "X-Tenant-Id: 11111111-1111-4111-8111-111111111111" -H "X-Correlation-ID: dev-master-health" http://localhost:5284/health

# 3. Tenant-scoped API request
curl.exe -s -H "X-Tenant-Id: 11111111-1111-4111-8111-111111111111" -H "X-Correlation-ID: dev-master-catalog" http://localhost:5284/api/catalog/products

# 4. Scalar API Interactive Documentation
open http://localhost:5284/scalar/v1
```

When sending requests from Scalar, include `X-Tenant-Id: 11111111-1111-4111-8111-111111111111` in the request headers (and optionally an `X-Correlation-ID`). The same tenant header is included in the repository's `LedgerAI.Api.http` requests.

### Phase 2 Deployment Notes (Render + Supabase)
* **Additive SQL Migration:** Run `Docs/Schemas/add-tenant-permissions.sql` against Supabase/PostgreSQL to create `tenant_permissions` with `ENABLE` + `FORCE ROW LEVEL SECURITY`.
* **Required Render Environment Variables:**
  * `JwtSettings__Secret` *(required, ≥ 32 random characters; API fails loudly at startup in non-Development if missing)*
  * `JwtSettings__Issuer` *(optional, defaults to `LedgerAI.Api`)*
  * `JwtSettings__Audience` *(optional, defaults to `LedgerAI.Clients`)*
  * `JwtSettings__ExpiryMinutes` *(optional, defaults to `120`)*
* **CORS Origins:** Configured via `CorsSettings:AllowedOrigins` (`http://localhost:5173`, `http://localhost:4173`, `https://ledgerai-ims.vercel.app`) with `UseForwardedHeaders()` enabled for Render's proxy.

### External Keep-Alive & Uptime Jobs (Render + Supabase Free Tier)
Two lightweight external jobs keep the production Render container and Supabase PostgreSQL instance warm without any GitHub Actions workflow or extra backend code:

* **Job 1 — UptimeRobot (`GET /health` every 5 minutes):** Pings `https://ledgerai-api-mc15.onrender.com/health` to keep the Render container awake and avoid cold starts without touching the database.
* **Job 2 — cron-job.org (`GET /api/catalog/products` every 5th day):** Sends a lightweight read query to `https://ledgerai-api-mc15.onrender.com/api/catalog/products` with header `X-Tenant-Id: 11111111-1111-4111-8111-111111111111` so the free-tier Supabase database stays active across quiet weeks.

---

## License

This project is licensed under the [MIT License](../LICENSE).
