# **Chapter 1: Project Feasibility Report**

## **1.1. Introduction**

Wholesale distribution in Pakistan still runs largely on informal, relationship-based trade. Retailers place orders through WhatsApp text and voice notes in Roman Urdu, and distributors record sales on credit in a paper or spreadsheet *Udhaar Khata* (credit ledger). Orders are re-typed by hand, stock is tracked per warehouse in separate books, and credit limits are enforced from memory. This causes data-entry errors, overselling, unnoticed overdue balances and bad debt.

**LedgerAI** is a multi-tenant B2B ERP and wholesale credit ledger that digitizes this workflow. Its core is a deterministic .NET 9 Web API covering catalog, multi-warehouse inventory (FEFO batches), the Udhaar Khata ledger with FIFO payment allocation, order lifecycle and purchase/sale invoicing. On top of it sits an isolated AI layer (Microsoft Semantic Kernel with Groq and HuggingFace models, plus Whisper speech-to-text) that converts Roman Urdu/English text and voice orders into structured, human-verifiable orders. The AI layer has no database access: it can only call typed C\# tool wrappers, so credit limits, stock reservation and rounding rules are always enforced by deterministic code and PostgreSQL. Tenant isolation is enforced inside PostgreSQL through Row-Level Security (RLS), and a React Progressive Web App (PWA) with SignalR provides live dashboards, chat and voice recording.

This chapter assesses whether LedgerAI is feasible, defines its scope, estimates its cost and schedule, and records the planning artifacts (task dependencies, critical path, Gantt chart, team allocation, tools, vision and risks). The project runs over Semesters 7 and 8 using an Agile iterative approach.

## **1.2. Project/Product Feasibility Report**

Feasibility was assessed along the eight dimensions required by the template. The overall conclusion is that **LedgerAI is feasible**, provided the AI-dependent features stay optional layers on top of a fully working manual ERP core (a deliberate design decision, see 1.2.1).

### **1.2.1. Technical Feasibility**

Every technology in the stack is mature, documented and available free or at low cost for students.

* **Backend:** .NET 9 (C\# 13\) with EF Core 9 and Npgsql supports Clean/Modular architecture, dependency injection, ACID transactions and a built-in SignalR hub.  
* **Database:** PostgreSQL 16+ natively provides FORCE Row-Level Security, JSONB columns, triggers, generated columns and advisory/row locks, which cover multi-tenancy, audit immutability and stock/credit concurrency.  
* **AI:** Microsoft Semantic Kernel offers typed \[KernelFunction\] tool-calling in C\#, so no separate Python service is needed. Groq (LPU inference) and HuggingFace Inference are reached through OpenAI-compatible connectors, and Polly v8 provides retry, circuit breaker and key/provider failover.  
* **Frontend:** React, Vite, TypeScript and Tailwind build the installable PWA; the browser MediaRecorder API captures voice notes.  
* **Hardware:** development needs an i7/Ryzen 7 class workstation with 16 GB RAM and a 512 GB SSD; production needs a Linux VPS with 2 vCPU and 4 GB RAM running Docker (see 1.10).

Main technical risks and how the design addresses them:

| Risk | Mitigation built into the design |
| :---- | :---- |
| LLM/STT provider downtime or rate limits | The ERP core is AI-independent; manual entry always works. Multi-key Groq rotation with HuggingFace fallback. |
| Wrong AI extraction could corrupt financial data | Strict tool-calling airgap, schema validation, confidence gate (orders below 0.85 confidence go to PENDING\_APPROVAL), human-in-the-loop approval. |
| Roman Urdu spelling/dialect variation | Roman Urdu alias table per product/unit (JSONB \+ GIN index), fuzzy alias resolution, evaluation and prompt tuning in FYP-II. |
| Concurrent orders overselling stock or breaching credit | Atomic PostgreSQL lock functions (fn\_reserve\_batch\_stock, fn\_apply\_account\_balance\_delta). |
| Cross-tenant data leakage | RLS policies on all 21 tables plus composite (tenant\_id, id) foreign keys. |

The team members own distinct modules (backend/ledger/AI, inventory/database/STT, frontend/documentation), described in 1.8 and 1.9.

### **1.2.2. Operational Feasibility**

The problem is worth solving: informal credit and manual order entry are daily pain points for wholesale distributors, and the proposed solution fits existing behavior. Retailers already order through WhatsApp, so they need no new app or training; they keep sending the same text or voice messages. Distributor staff work through a PWA that installs on a phone or desktop without an app store, with a dashboard, an approval queue for low-confidence AI orders and a familiar ledger (*khata*) statement view. Because every AI-created order can be reviewed before it commits, managers stay in control, which should ease acceptance. The system uses concepts users already know (bori/carton units, Udhaar Khata, bilty/freight, kasar).

### **1.2.3. Economic Feasibility**

**Development cost (one-time).** Section 1.4 estimates labour at PKR 0.92 million (activity-based, bottom-up) to PKR 2.72 million (COCOMO Intermediate), with the function-point estimate at PKR 1.59 million. As an FYP, no salaries are actually paid, so the real cash outlay is only the overhead of about **PKR 109,000** (VPS, domain/SSL, API usage during testing, internet and power, printing).

**Running cost (ongoing).** One Linux VPS (2 vCPU / 4 GB), a domain with SSL, and pay-per-use API calls. Groq and HuggingFace offer free/low tiers suitable for demo traffic, WhatsApp Cloud API and Whisper are billed by usage, and the architecture does not need a paid message broker (the transactional outbox is polled by a .NET background service).

**Benefits.**

* *Tangible:* less manual order-entry time, fewer stock/billing errors, lower bad-debt exposure through real-time credit limits and aging-based risk tiers, and no per-seat licence cost compared with commercial ERP suites.  
* *Intangible:* trustworthy records for distributors who currently have none, faster customer response, better visibility of stock across warehouses, and a reusable multi-tenant platform for future SaaS offering.

Benefits clearly outweigh the small cash outlay, so the project is economically feasible.

### **1.2.4. Schedule Feasibility**

The plan spans 28 Sep 2026 to 14 May 2027 (32 active weeks across two semesters). The critical path computed in 1.6 gives a minimum duration of **192 calendar days (about 27 weeks)**, leaving roughly five weeks of buffer. Work is parallelized (frontend and AI/gateway tracks in Semester 8\) and optional units (predictive risk scorer, RabbitMQ-style async worker extras) can be dropped without breaking the core deliverable. The schedule is feasible but has limited slack, so scope discipline matters.

### **1.2.5. Specification Feasibility**

Requirements are clear and bounded. The scope covers the five-tier architecture, 21-table schema, module boundaries, order state machine, accounting formulas (unit conversion, WAC landed cost, invoice totals, risk tiers) and AI pipeline. Scope boundaries and exclusions are explicit (see 1.3), and the order lifecycle and credit rules are deterministic, so they can be specified and tested precisely.

### **1.2.6. Information Feasibility**

The information needed is available, reliable and sufficient: wholesale credit and inventory practice (Udhaar Khata, FEFO, FIFO settlement, WAC costing, local charges such as freight/bilty, mazdoori, kanta, withholding tax 236G/H and kasar waiver) is well understood; vendor documentation exists for every API used; and sample Roman Urdu orders can be generated and collected for testing. The elicitation of wholesale ledger rules is an explicit first task (1.1) of the schedule.

### **1.2.7. Motivational Feasibility**

The team is motivated: the topic combines real market need, modern engineering (event-driven architecture, RLS multi-tenancy, agentic AI) and a deployable product with commercial potential. Roles are clearly split, and weekly reviews and defined milestones (Prototype, FYP-I PoC, E2E, Release Candidate) keep progress visible.

### **1.2.8. Legal & Ethical Feasibility**

* **Data protection:** the system stores business and customer contact data per tenant. RLS isolation, JWT authentication, role policies, immutable audit logs and HTTPS reduce exposure. Only demo/seeded or consented data is used during development and testing.  
* **Third-party terms:** use of the Meta WhatsApp Business/Cloud API, Groq, HuggingFace and OpenAI Whisper follows their published terms; API keys are kept in configuration/secrets, never in the repository.  
* **Licensing:** the project is open-source (MIT licence) and uses only libraries with permissive or compatible licences.  
* **AI ethics:** the AI cannot silently change financial records; low-confidence or over-limit orders require human approval, every AI step is logged and traceable, and prompt-injection filtering is applied to inbound text.  
* **Financial/tax:** the system records withholding tax and charges as configured values and does not file taxes or move money; direct banking integration is excluded.

No infringement or unacceptable liability is expected.

## **1.3. Project/Product Scope**

**Context (outside the system boundary):** retail buyers using WhatsApp, Meta WhatsApp Cloud API, Groq/HuggingFace LLM endpoints, OpenAI Whisper, banks and tax authorities (data entered manually), and the distributor's existing paper ledgers.

**In scope (inside the boundary):**

1. Multi-tenant tenant/user management with JWT authentication and role-based access.  
2. Catalog: categories, units of measure with two-tier conversion, products with Roman Urdu aliases.  
3. Multi-warehouse inventory: stock batches, FEFO picking, reservations, movements, stock adjustments.  
4. Accounts and Udhaar Khata: customer/supplier accounts, credit limits, ledger entries, FIFO payment allocation, aging and credit risk tiers.  
5. Orders: lifecycle state machine (PENDING\_APPROVAL, VALIDATED, COMMITTED, REJECTED, CANCELLED) with credit exposure checks.  
6. Invoicing: 00 Purchase and 01 Sale vouchers, landed-cost proration, WAC, charges and gross profit views.  
7. AI agentic pipeline: text sanitizer, intent extractor, validation gate, supervisor/order/ledger agents with safe tool wrappers, failover router, AI decision logging.  
8. Communication gateway: WhatsApp webhook (HMAC verification, idempotency), Whisper STT for .ogg/.wav/.mp3, transactional outbox dispatcher.  
9. React PWA: dashboard, Udhaar Khata screens, AI chat with voice recording, live AI telemetry console, SignalR real-time updates.  
10. PostgreSQL RLS, triggers, atomic lock functions, immutable audit log; Docker/Nginx deployment on a Linux VPS.

**Optional/secondary units:** predictive credit risk scorer, asynchronous background processing pipeline extensions, immutable audit logging enhancements.

**Out of scope (exclusions):** direct integration with commercial banking switches or interbank transfers; native Swift/Kotlin mobile apps (the client is strictly a cross-platform React PWA).

Scope is managed by priority: the AI-independent ERP core is the minimum viable product; AI, WhatsApp and optional units are added in priority order.

## **1.4. Project/Product Costing**

Three complementary techniques were used: Function Point Analysis (functional size), COCOMO'81 (code size), and Activity Based Costing (bottom-up from the project schedule). **Assumptions:** labour rate PKR 60,000 per person-month (junior developer equivalent, about PKR 2,000 per day), productivity 15 FP per person-month, and about 12 KLOC of hand-written code (backend C\#, SQL and TypeScript frontend, excluding generated migrations and boilerplate).

### **1.4.1. Project Cost Estimation by Function Point Analysis**

**Information domain counts (average complexity weights):**

| Characteristic | Count | Weight | Total |
| :---- | :---- | :---- | :---- |
| External inputs (login, product/UOM/category/warehouse maintenance, stock adjustment, purchase and sale invoice, create/approve/reject/cancel order, record payment, party registration, user management, chat text, voice upload, WhatsApp inbound message, etc.) | 24 | 4 | 96 |
| External outputs (dashboard, ledger statement, invoice, order confirmation, stock report, aging/risk report, profit summary, AI telemetry console, WhatsApp confirmation, notifications, alerts, error messages) | 12 | 5 | 60 |
| External inquiries (product search, stock lookup, party balance, order status, invoice list, ledger entries, audit log view, AI decision trace, alias lookup, etc.) | 10 | 4 | 40 |
| Internal logical files (tenants/users, catalog, warehouses/stock, batches/movements/reservations, accounts, ledger/allocations, orders, invoices/charges, inbound messages, outbox events, audit logs) | 11 | 10 | 110 |
| External interface files (Groq, HuggingFace, OpenAI Whisper, Meta WhatsApp Cloud API) | 4 | 7 | 28 |
| **Count total** |  |  | **334** |

**Value adjustment factor (14 general system characteristics, rated 0 to 5):**

| \# | Characteristic | Rating |
| :---- | :---- | :---- |
| 1 | Data communications | 5 |
| 2 | Distributed data processing | 4 |
| 3 | Performance | 4 |
| 4 | Heavily used configuration | 3 |
| 5 | Transaction rate | 4 |
| 6 | On-line data entry | 5 |
| 7 | End-user efficiency | 4 |
| 8 | On-line update | 5 |
| 9 | Complex processing | 5 |
| 10 | Reusability | 3 |
| 11 | Installation ease | 2 |
| 12 | Operational ease | 3 |
| 13 | Multiple sites | 3 |
| 14 | Facilitate change | 4 |
|  | **ΣFi** | **54** |

**Calculation:**

* FP est. \= Count Total × \[0.65 \+ 0.01 × ΣFi\] \= 334 × \[0.65 \+ 0.54\] \= 334 × 1.19 \= **397.46 FP**  
* Cost / FP \= labour rate / productivity \= 60,000 / 15 \= **PKR 4,000**  
* Total Project Cost \= 397.46 × 4,000 \= **PKR 1,589,840**  
* Total Estimated Effort \= 397.46 / 15 \= **26.5 person-months**

### **1.4.2. Project Cost Estimation by using COCOMO'81**

Size is taken as **12 KLOC**. The **organic** mode is selected: a small (3-member) in-house team, guided by a supervisor, building a well-understood ERP/ledger domain, with the new AI components confined behind a narrow tool-calling interface.

**Basic COCOMO (organic):**

* Effort PM \= 2.4 × (12)^1.05 \= 2.4 × 13.59 \= **32.61 person-months**  
* Duration TD \= 2.5 × (32.61)^0.38 \= **9.40 months**  
* People required \= 32.61 / 9.40 \= **3.47 persons**

**Intermediate COCOMO:** cost drivers differing from nominal (1.00):

| Cost driver | Rating | Multiplier |
| :---- | :---- | :---- |
| RELY (required reliability: financial data) | High | 1.15 |
| DATA (database size) | High | 1.08 |
| CPLX (product complexity) | High | 1.15 |
| VEXP (virtual machine experience) | Low | 1.10 |
| LEXP (language experience) | Low | 1.07 |
| MODP (modern programming practices) | High | 0.91 |
| TOOL (use of software tools) | High | 0.91 |
| **EAF (product of all drivers)** |  | **1.39** |

* Effort \= 32.61 × 1.39 \= **45.40 person-months**  
* Duration \= 2.5 × (45.40)^0.38 \= **10.66 months**  
* People required \= 45.40 / 10.66 \= **4.26 persons**  
* Cost \= 45.40 × 60,000 \= **PKR 2,723,839**

### **1.4.3. Activity Based Costing**

Resources are assigned to schedule activities (persons × duration × PKR 2,000 per person-day); durations are calendar days from the schedule in 1.5.

| Activity | Resources | Duration (days) | Labour cost (PKR) |
| :---- | :---- | :---- | :---- |
| 1\. Requirements & domain analysis | 3 members | 20 | 120,000 |
| 2\. System & architectural design | Haider, Ibtisam | 25 | 80,000 |
| 3\. Core backend development | Haider, Ibtisam | 71 | 142,000 |
| 4\. FYP-I deliverable & mid-term defense | All / Fazina | 21 | 82,000 |
| 5\. Frontend & UI development | Fazina | 45 | 90,000 |
| 6\. AI agent & ingress gateway | Haider, Ibtisam | 45 | 90,000 |
| 7\. Testing, security audit & refactoring | All | 24 | 120,000 |
| 8\. Deployment, thesis & final defense | All | 51 | 196,000 |
| **Total labour (460 person-days)** |  |  | **920,000** |

**Overhead and direct costs (estimates):**

| Item | Cost (PKR) |
| :---- | :---- |
| Cloud VPS (2 vCPU / 4 GB), 4 months | 20,000 |
| Domain and SSL | 4,000 |
| LLM / STT / WhatsApp API usage during testing | 15,000 |
| Internet and power (3 members x 8 months) | 60,000 |
| Printing, binding, defense materials | 10,000 |
| **Total overhead** | **109,000** |

**Total activity-based project cost: PKR 1,029,000.**

**Summary of estimates:**

| Technique | Effort | Cost (PKR) |
| :---- | :---- | :---- |
| Function Points | 26.5 PM | 1,589,840 |
| COCOMO Basic (organic) | 32.6 PM | 1,956,603 |
| COCOMO Intermediate (organic) | 45.4 PM | 2,723,839 |
| Activity Based Costing (labour \+ overhead) | about 15.3 PM | 1,029,000 |

The industry-model figures (FP, COCOMO) represent the notional market value of building the product with salaried professionals. The activity-based figure reflects what the student team will actually spend, because the plan prioritizes the core first and keeps optional units deferrable.

## **1.5. Task Dependency Table**

Durations are in calendar days. A task can start only when all its predecessors have finished.

| ID | Task | Duration (days) | Predecessors | Assigned to |
| :---- | :---- | :---- | :---- | :---- |
| 1.1 | Elicit B2B wholesale ledger rules | 10 | None | All members |
| 1.2 | Define DTO contracts and Swagger schemas | 10 | 1.1 | All members |
| 2.1 | PostgreSQL ERD and Row-Level Security | 15 | 1.1 | Haider, Ibtisam |
| 2.2 | 5-tier architecture design specs | 10 | 1.1 | Haider |
| 3.1 | .NET 9 Web API clean core setup | 20 | 1.2, 2.2 | Haider |
| 3.2 | Inventory Management System (IMS) API | 26 | 3.1, 2.1 | Ibtisam |
| 3.3 | Udhaar Khata ledger engine core | 25 | 3.1, 2.1 | Haider |
| 4.1 | Core backend integration and demo prep | 10 | 3.2, 3.3 | All members |
| 4.2 | FYP-I documentation and mid-term defense | 11 | 4.1 | Fazina (lead) |
| 5.1 | React PWA, Vite and Tailwind CSS setup | 15 | 4.2 | Fazina |
| 5.2 | Chat interface and MediaRecorder UI | 18 | 5.1 | Fazina |
| 5.3 | Client state management and dashboard wiring | 12 | 5.2 | Fazina |
| 6.1 | WhatsApp Cloud API webhook gateway | 10 | 4.2 | Haider |
| 6.2 | Whisper STT audio transcription pipeline | 14 | 6.1 | Ibtisam |
| 6.3 | Semantic Kernel agent and Groq engine | 13 | 6.2 | Haider |
| 6.4 | SignalR real-time WebSocket hub | 8 | 6.3 | Haider |
| 7.1 | Multi-tenant RLS security verification | 12 | 5.3, 6.4 | Haider, Ibtisam |
| 7.2 | System stress testing and bug fixes | 12 | 7.1 | All members |
| 8.1 | Docker containerization and cloud VPS setup | 15 | 7.2 | Haider, Ibtisam |
| 8.2 | Final thesis documentation and report | 20 | 7.2 | Fazina (lead) |
| 8.3 | Final system defense preparation and presentation | 16 | 8.1, 8.2 | All members |

## **1.6. CPM \- Critical Path Method**

The activities of 1.5 were modeled as an activity-on-node network and the six CPM parameters were computed with the forward and backward pass: ES(K) \= max EF of predecessors; EF \= ES \+ duration; LF(K) \= min LS of successors; LS \= LF \- duration; TS \= LS \- ES; FS \= min ES of successors \- EF.

| Activity | Duration | ES | EF | LS | LF | TS | FS |
| :---- | :---- | :---- | :---- | :---- | :---- | :---- | :---- |
| 1.1 | 10 | 0 | 10 | 0 | 10 | 0 | 0 |
| 1.2 | 10 | 10 | 20 | 10 | 20 | 0 | 0 |
| 2.1 | 15 | 10 | 25 | 25 | 40 | 15 | 15 |
| 2.2 | 10 | 10 | 20 | 10 | 20 | 0 | 0 |
| 3.1 | 20 | 20 | 40 | 20 | 40 | 0 | 0 |
| 3.2 | 26 | 40 | 66 | 40 | 66 | 0 | 0 |
| 3.3 | 25 | 40 | 65 | 41 | 66 | 1 | 1 |
| 4.1 | 10 | 66 | 76 | 66 | 76 | 0 | 0 |
| 4.2 | 11 | 76 | 87 | 76 | 87 | 0 | 0 |
| 5.1 | 15 | 87 | 102 | 87 | 102 | 0 | 0 |
| 5.2 | 18 | 102 | 120 | 102 | 120 | 0 | 0 |
| 5.3 | 12 | 120 | 132 | 120 | 132 | 0 | 0 |
| 6.1 | 10 | 87 | 97 | 87 | 97 | 0 | 0 |
| 6.2 | 14 | 97 | 111 | 97 | 111 | 0 | 0 |
| 6.3 | 13 | 111 | 124 | 111 | 124 | 0 | 0 |
| 6.4 | 8 | 124 | 132 | 124 | 132 | 0 | 0 |
| 7.1 | 12 | 132 | 144 | 132 | 144 | 0 | 0 |
| 7.2 | 12 | 144 | 156 | 144 | 156 | 0 | 0 |
| 8.1 | 15 | 156 | 171 | 161 | 176 | 5 | 5 |
| 8.2 | 20 | 156 | 176 | 156 | 176 | 0 | 0 |
| 8.3 | 16 | 176 | 192 | 176 | 192 | 0 | 0 |

**Critical path:** 1.1 → (1.2, 2.2) → 3.1 → 3.2 → 4.1 → 4.2 → (5.1 → 5.2 → 5.3, and 6.1 → 6.2 → 6.3 → 6.4) → 7.1 → 7.2 → 8.2 → 8.3.

**Minimum project duration: 192 days (about 27 weeks).** Observations:

* Activities with slack are 2.1 ERD and RLS design (15 days), 3.3 ledger engine (1 day) and 8.1 Docker/VPS setup (5 days). Delays beyond these slacks delay the whole project.  
* In Semester 8 the frontend track (45 days) and the AI/gateway track (45 days) are both critical; a slip in either delays testing.  
* The 192-day path fits inside the 32 active weeks of the academic calendar, leaving about five weeks of contingency.  
* The CPM network should be re-computed at the end of each iteration, as the template recommends.

## **1.7. Gantt Chart**

The Gantt chart (**Figure 1.1: LedgerAI Agile Delivery Gantt**) shows the schedule from 28 Sep 2026 to 14 May 2027: 16 active weeks for Semester 7 (FYP-I), an inter-semester recess, then 16 active weeks for Semester 8 (FYP-II). Bars overlap by design because testing and refinement run iteratively. It is organized in seven workstreams:

| Workstream | Main content | Owners |
| :---- | :---- | :---- |
| Requirements & Analysis | Ledger rules, backlog, DTO/REST contract, sprint planning | All members |
| Architecture & Data | 5-tier architecture, PostgreSQL ERD and RLS design, typed AI tool boundary | Haider, Ibtisam |
| Core Backend | .NET 9 clean architecture, IMS APIs, Udhaar Khata ledger, RLS migrations, backend prototype, agent tool adapters, webhook/STT ingress | Haider, Ibtisam |
| AI Agents & Integrations | Semantic Kernel \+ Groq agent, WhatsApp Cloud API, Whisper STT, HuggingFace fallback, tool-call safety and Roman Urdu evaluation, SignalR hub; optional RabbitMQ worker and predictive risk scorer (dashed bars) | Haider, Ibtisam |
| Frontend UI | React/Vite/TypeScript foundation, dashboard, PWA build, agent chat with MediaRecorder, state wiring | Fazina |
| QA & Testing | Unit/DTO/API contract tests with CI, usability testing, RLS tenant isolation verification, cross-system regression, load and resilience tests, UAT | All members |
| Deployment & Delivery | Docker/Compose and CI, FYP-I report, cloud VPS deployment, final thesis, defense rehearsal | Haider, Ibtisam, Fazina |

**Milestones:** Scope, Design, Prototype, FYP-I PoC (end of Semester 7), E2E (end-to-end integration) and Release Candidate/Final (end of Semester 8). Dashed bars mark optional or proof-of-concept scope that can be dropped without endangering the main deliverable.

## **1.8. Introduction to Team Members and Their Skill Set**

**Haider Ali (23014198-097), Project Manager.** Leads architecture and the critical backend path. Responsible for the five-tier design, the .NET 9 clean core, the Udhaar Khata ledger engine, the WhatsApp webhook gateway, the Semantic Kernel/Groq agent, the SignalR hub, RLS verification and deployment. Skill set: C\# and .NET 9, software architecture, PostgreSQL and RLS, LLM agent orchestration and tool-calling, Docker/Linux deployment.

**Ibtisam Kashif (23014198-083), Backend and Data Engineer.** Responsible for the inventory management API, PostgreSQL ERD, RLS migrations and verification, Whisper speech-to-text pipeline, HuggingFace fallback and the optional predictive credit risk scorer. Skill set: C\# and EF Core, relational database design and SQL, third-party API integration, audio/speech processing pipelines, testing.

**Fazina Mukhtar (23014198-088), Frontend Engineer and Documentation Lead.** Responsible for the React PWA (dashboard, chat interface, MediaRecorder voice capture, state management and SignalR client wiring), usability testing and the FYP-I/FYP-II documentation. Skill set: React, TypeScript, Vite, Tailwind CSS, UI/UX design, REST/SignalR client integration, technical writing.

**Supervisor:** Prof. Muhammad Tauqeer ul Amin, Department of Software Engineering, University of Gujrat.

## **1.9. Task and Member Assignment Table**

| Task | Description | Assigned to | Duration (days) |
| :---- | :---- | :---- | :---- |
| 1 | Requirements & domain analysis (1.1 ledger rules, 1.2 DTO contracts) | All members | 20 |
| 2 | System & architectural design (2.1 ERD and RLS, 2.2 5-tier specs) | Haider, Ibtisam / Haider | 25 |
| 3 | Core backend (3.1 clean core, 3.2 IMS API, 3.3 ledger engine) | Haider, Ibtisam | 71 |
| 4 | FYP-I deliverable (4.1 integration and demo, 4.2 documentation and defense) | All / Fazina | 21 |
| 5 | Frontend (5.1 PWA setup, 5.2 chat and MediaRecorder, 5.3 state and dashboard) | Fazina | 45 |
| 6 | AI agent and gateway (6.1 WhatsApp, 6.2 Whisper, 6.3 agent and Groq, 6.4 SignalR) | Haider, Ibtisam | 45 |
| 7 | Testing and security (7.1 RLS verification, 7.2 stress testing) | Haider, Ibtisam / All | 24 |
| 8 | Deployment, thesis, defense (8.1 Docker/VPS, 8.2 thesis, 8.3 defense prep) | Haider, Ibtisam / Fazina / All | 51 |

**Staff allocation (person-days of assigned work, 460 in total):**

| Member | Tasks | Person-days |
| :---- | :---- | :---- |
| Haider Ali | 1.1, 1.2, 2.1, 2.2, 3.1, 3.3, 4.1, 6.1, 6.3, 6.4, 7.1, 7.2, 8.1, 8.3 | 186 |
| Ibtisam Kashif | 1.1, 1.2, 2.1, 3.2, 4.1, 6.2, 7.1, 7.2, 8.1, 8.3 | 140 |
| Fazina Mukhtar | 1.1, 1.2, 4.1, 4.2, 5.1, 5.2, 5.3, 7.2, 8.2, 8.3 | 134 |

Haider carries the largest share, mostly on critical-path tasks, so any slip in his tasks delays the project; this is recorded in the risk list (1.12).

## **1.10. Tools and Technology with Reasoning**

**Tool-support needs.** Development process: Agile iterative over two semesters, so automated tests and CI are needed. Host platform: Windows 11 or Ubuntu/WSL2 workstations. Target platform: Linux VPS (Docker) and PWA-capable browsers on Android, iOS, Windows and Linux. Languages: C\# 13, TypeScript, SQL. Team: three members, co-located, working in parallel tracks through Git. Constraints: student budget (free or low-cost tools) and a fixed 32-week calendar.

| Layer | Tool / technology | Reasoning |
| :---- | :---- | :---- |
| Application core | .NET 9 Web API (C\# 13), EF Core 9, Npgsql | Type safety, speed, built-in dependency injection, Clean/Modular architecture support, ACID transactions for ledger consistency, and a built-in SignalR hub. |
| Persistence | PostgreSQL 16+ | Native FORCE Row-Level Security for tenant isolation even if application code fails, JSONB for AI metadata and Roman Urdu aliases, triggers, generated columns and row/advisory locks for stock and credit concurrency. |
| AI orchestration | Microsoft Semantic Kernel (.NET SDK) | Enterprise C\# abstractions for prompts, agents and strict typed \[KernelFunction\] tool-calling, with no extra Python microservice. |
| LLM inference | Groq LPU API, HuggingFace Inference API | Very low-latency inference through OpenAI-compatible connectors; HuggingFace acts as fallback provider. |
| Speech-to-text | OpenAI Whisper API | Robust recognition of accented, noisy and code-switched (Urdu/English) speech from .ogg, .wav and .mp3 voice notes. |
| Messaging | Meta WhatsApp Cloud API webhooks | Retailers already use WhatsApp daily, which removes the adoption barrier. |
| Real time | SignalR (LedgerHub) | Pushes live order, stock, ledger and AI trace events to the dashboard without polling. |
| Resilience | Polly v8 (Microsoft.Extensions.Http.Resilience) | Retries, circuit breaker and multi-key/provider failover for LLM and WhatsApp calls. |
| Backend support | FluentValidation, JWT Bearer, Swashbuckle/Scalar, Serilog | Declarative DTO validation, stateless authentication, interactive API documentation, structured logs with correlation and tenant IDs. |
| Frontend | React 18, Vite, TypeScript, Tailwind CSS, vite-plugin-pwa | Fast HMR and optimized builds, compile-time type safety, rapid responsive UI and an installable PWA without app-store distribution. |
| Frontend support | TanStack Query, Axios, @microsoft/signalr, lucide-react | Server-state caching, JWT interceptors, live updates and ERP iconography. |
| Deployment | Docker, Docker Compose, Nginx, Ubuntu LTS VPS | Reproducible environments, SSL termination and WebSocket upgrade for SignalR, parity between development and production. |
| Development | Visual Studio 2022 / VS Code / Cursor, Git and GitHub, Postman or Bruno, pgAdmin or DBeaver | Productive C\# and TypeScript editing, version control for three parallel tracks, API and WebSocket testing, schema and policy verification. |

## **1.11. Vision Document**

**Problem statement.** Wholesale distributors in Pakistan manage credit sales, stock and orders manually. Orders arrive as informal Roman Urdu text and voice messages, are re-typed by hand, and credit limits are not enforced systematically. This leads to errors, overselling, unseen overdue balances and bad debt.

**Product position.** For wholesale distributors who sell on credit, LedgerAI is a multi-tenant ERP and Udhaar Khata ledger that turns WhatsApp and chat orders into verified transactions, unlike spreadsheets or generic ERP suites that cannot read informal local-language orders or enforce credit limits automatically.

**Stakeholders and key needs.**

| Stakeholder | Key needs |
| :---- | :---- |
| Distributor owner / manager | Real-time credit exposure and risk, control over AI-created orders, profit visibility. |
| Inventory / warehouse staff | Accurate multi-warehouse stock, batch and expiry (FEFO) handling. |
| Accountant / ledger clerk | Reliable Khata statements, FIFO payment allocation, invoices and charges. |
| Retail buyer | Ordering by familiar WhatsApp text or voice note and getting a confirmation. |
| Supervisor / department | A technically sound, well-documented and demonstrable FYP. |

**Key features.** AI-independent ERP core; Roman Urdu/English text and voice order parsing; credit limit enforcement and risk tiers; multi-warehouse FEFO inventory; purchase and sale invoicing with landed cost and WAC; real-time PWA dashboard with AI trace console; database-enforced multi-tenancy; immutable audit log.

**Constraints.** Two-semester schedule, three-member team, student budget, dependence on third-party API quotas, tool-calling airgap (AI cannot access the database), no native mobile apps and no banking integration.

**Alternatives considered.** (1) Continue with paper/spreadsheet ledgers: no automation or credit control. (2) Commercial ERP: costly, not built for Roman Urdu voice orders or informal credit practice. (3) A WhatsApp chatbot only: no inventory, ledger or approval control. LedgerAI combines the strengths of all three.

**Vision checkpoints.** The problem behind the problem (informal, unverifiable records) is identified; the stakeholder list and system boundary are defined in 1.3; actors are retail buyers, distributor staff and external services; constraints (economic, technical, schedule, legal) are covered in 1.2; features map to the problems above and are consistent with the constraints.

## **1.12. Risk List**

Risks are sorted in decreasing order of importance and are revisited at the end of every iteration.

| \# | Risk | Probability | Impact | Mitigation / contingency |
| :---- | :---- | :---- | :---- | :---- |
| 1 | Critical-path slippage; workload concentrated on one member | High | High | Weekly progress reviews, shift non-critical tasks (testing, docs) to others, drop optional units first, use the five-week buffer. |
| 2 | Poor Roman Urdu extraction or speech transcription accuracy | High | High | Alias dictionary, prompt tuning and evaluation set, confidence gate (below 0.85 goes to approval), text fallback to voice. |
| 3 | LLM/STT API downtime, rate limits or free-tier quotas | Medium | High | AI-independent ERP core, multi-key rotation, HuggingFace fallback, circuit breaker, caching and request throttling during tests. |
| 4 | Concurrency bugs (overselling stock, breaching credit limits) | Medium | High | Atomic PostgreSQL lock functions, idempotency keys, concurrent load tests in QA. |
| 5 | Financial calculation errors (rounding, WAC, FIFO allocation) | Medium | High | decimal with 4-place rounding, unit tests on the formulas, database guards and generated columns. |
| 6 | Cross-tenant data leakage through RLS misconfiguration | Low | Very high | FORCE RLS on all tables, composite tenant foreign keys, dedicated RLS verification task (7.1), automated tenant-isolation tests. |
| 7 | Prompt injection or unsafe AI actions | Medium | High | Text sanitizer, tool-calling airgap, schema validation, human approval, full AI decision logging. |
| 8 | Scope creep from optional features | Medium | Medium | Priority-based backlog, optional units marked dashed in the Gantt, scope freeze after FYP-I PoC. |
| 9 | WhatsApp Cloud API setup or webhook delivery problems | Medium | Medium | Early sandbox setup, HMAC verification and idempotent inbound handling, PWA chat as alternative channel for demos. |
| 10 | Team unavailability (exams, illness) | Medium | Medium | Cross-training on core modules, documented code and API contracts, shared repository and CI. |
| 11 | Deployment or VPS failure, data loss | Low | Medium | Docker images, scripted deployment, database backups, local demo environment as backup. |

## **1.13. Product Features / Product Decomposition**

Functional requirements capture what the system must do. The product is decomposed into modules and features:

* **F1. Tenant, user and security management:** tenant onboarding; user accounts and roles; JWT login; tenant context and RLS enforcement; audit log.  
* **F2. Catalog:** categories; units of measure and conversion factors; products; Roman Urdu aliases.  
* **F3. Inventory (multi-warehouse):** warehouses; stock batches with expiry; FEFO picking; stock reservations; stock movements; stock adjustments; stock summary views and low-stock alerts.  
* **F4. Accounts and Udhaar Khata:** customer and supplier accounts; credit limits; ledger entries (debit/credit); FIFO payment allocation; ledger statements; aging and credit risk tiers.  
* **F5. Order management:** manual order creation; order lifecycle (pending approval, validated, committed, rejected, cancelled); credit exposure check; manager approve/reject.  
* **F6. Invoicing:** purchase (00) and sale (01) invoices; landed-cost charge proration; WAC; wholesale charges and taxes; kasar waiver; profit summary.  
* **F7. AI agentic order pipeline:** text sanitization; intent extraction; validation and confidence gate; supervisor, order and ledger agents; safe tool wrappers; LLM failover; AI decision logging.  
* **F8. Communication gateway:** WhatsApp webhook with signature check and idempotency; Whisper transcription of voice notes; outbound confirmations; transactional outbox dispatcher.  
* **F9. React PWA client:** executive dashboard; inventory and Khata screens; approval queue; AI chat with voice recording; live AI telemetry console; real-time updates through SignalR.  
* **F10. Optional units:** predictive credit risk scorer; extended background processing; enhanced immutable audit reporting.  
* **F11. Platform and delivery:** Docker/Compose and Nginx deployment; CI; automated tests; API documentation.