# ABOUT EDU360 — Master Product Requirements Document (PRD)
## Unified Multi-Portal Institutional Management, Live Education, and Student Information System (SIS)

**Document Version:** 4.0 (Hybrid Modular Architecture — Escalations, Role Consolidation & Governance)  
**Target Segment:** K–12 Education (Nursery to Class 12)  
**Platforms:** Web Application (Admin, Core & Modular Coordinators, Teachers, Secondary Students) & Mobile Application (Parents, Companion PWA for Students/Teachers)  
**Target Audience:** Executive Leadership, System Architects, Full-Stack Engineers, UI/UX Designers, QA Engineers  
**Canonical File Locations:**
- Primary Canonical PRD: [`docs/prd/PRD.md`](file:///e:/Diradz/EDU360/docs/prd/PRD.md)
- About EDU360 Markdown: [`docs/ABOUT_EDU360.md`](file:///e:/Diradz/EDU360/docs/ABOUT_EDU360.md)
- Architectural Reference: [`docs/architecture/ROLE_WISE_ARCHITECTURE_AND_WORKFLOWS.md`](file:///e:/Diradz/EDU360/docs/architecture/ROLE_WISE_ARCHITECTURE_AND_WORKFLOWS.md)

---

## 1. Executive Summary & Product Vision

**EDU360** is an enterprise-grade, cloud-native **Educational Operating System & Student Outcomes Platform** engineered for K–12 institutions. Traditional School ERPs operate as disconnected, static digital registers that spam users with notifications and leave leadership blind to operational risks. 

EDU360 functions as a **Unified Hybrid Action & Intelligence System** connecting **Administration, Core Coordinators, Modular Operations Wings (`operation_coordinator`, `campus_ops`, `transport_coordinator`, `inventory_coordinator`), Teachers, Parents, and Students** around six foundational product principles:

1. **Actionable Management Intelligence & Universal Escalation Loop:** Highlights *what needs attention today, why it matters, and who needs to take action* via a real-time **Red / Orange / Green Priority Triage Engine**, a **100% Database-Aggregated Executive Pulse**, and a **Universal Staff Escalation System** (`POST /api/admin/escalations`) routing staff exceptions to Principal and assigning tracked `AdminTask` directives back to target roles.
2. **Hybrid Modular Architecture & Reduced Role Complexity:** Institutional wings (`admissions_crm`, `finance`, `exams`, `lms`, `transport`, `inventory`, `campus_ops`) are toggled via `SchoolModuleConfig`. Front-office Library, Visitor Gate-Pass, and Campus Ops Tasks are consolidated into **Operation Coordinator (`/operation_coordinator`)** and shared **Campus Ops (`/campus_ops`)**, while Teachers are cleanly scoped by **Class Teacher vs. Subject Teacher** (`TeacherClassAssignment`).
3. **Outcome-Oriented Parent Involvement & Tri-Directional Communications:** Eliminates spam via an **anti-spam moving-slider dashboard** on mobile, coupled with a shared **Student Focus Table**, multi-student family switching, and high-signal alerts (morning absence warnings, missing homework reminders, remedial excuses/escalations, and late join gatekeeper alerts).
4. **Zero Extra Burden for Teachers & Real $T_0$ Telemetry:** Automated attendance via a **4-Tier WebRTC Gatekeeper & Auto-Lock Engine** calculated against true PostgreSQL class start timestamps ($T_0$) ($\le 10\text{m}$ Present, $10\text{--}15\text{m}$ Late, $15\text{--}20\text{m}$ Gatekeeper Lobby, $>20\text{m}$ Auto-Lock Absent).
5. **Deterministic Time-Alignment & Governance-First Security:** Centralized **ClockProvider** simulation engine, HMAC-SHA256 tokens, hardened exam RBAC guards, configurable **Grading & Moderation Policies** (`GradingModerationPolicy`), **Portion Lock** exam synchronization, four-eye payroll revision loops (`PATCH /api/finance/payroll/slips/{id}`), and pessimistic row locks (`SELECT ... FOR UPDATE`).
6. **Zero-Disruption Atomic SIS Onboarding & Reversible Exit Lifecycle:** Single-pass and Bulk CSV onboarding, live `FeeDefaulter` verification on student exits, dynamic SHA-256 certificates (`#TC-{id.padStart(4, '0')}-REG`), and **Administrative Rollback** (`DELETE /api/admin/exit-clearances/{id}`).

---

## 2. Platform Strategy & Multi-Portal Architecture (Hybrid Model)

EDU360 follows a **Hybrid Modular Role Strategy** combining **Core Institutional Portals** with **Configurable Operations Wings**:

| User Role | Route / Portal | Tier / Activation | Primary Platform | Operational Rationale |
| :--- | :--- | :---: | :--- | :--- |
| **Super Admin / Principal** | `/admin` | **Core (Always On)** | **Web App (Desktop 1080p+)** | Live DB Executive Pulse, Universal Escalations Inbox & Task Assignment, Hybrid Module Toggles, Grading Policies, Bulk CSV Onboarding, and Overrides/Rollbacks. |
| **Academic Coordinator** | `/academic_coordinator` | **Core (Always On)** | **Web App (Desktop/Laptop)** | Curriculum pacing audit, Exam Sync & **Portion Lock / Trim**, Timetable Builder, Study Materials Vault, and conflict-free teacher substitutions. |
| **Exam Coordinator** | `/exam_coordinator` | **Core (Always On)** | **Web App (Desktop/Laptop)** | Atomic batch exam scheduling, hardened RBAC question paper vault, **Moderation Analytics**, MediaPipe AI proctoring, dynamic admit cards, and re-exams. |
| **Accounts Coordinator** | `/accounts_coordinator` | **Core (Always On)** | **Web App (Desktop/Laptop)** | 3-tier fee aging, counter & UPI payments, **Post-Dated Cheques (PDC)** clear/bounce lifecycle, **PO / Store Expenditure** settlement, **Tally XML** export, and Payroll Maker + Slip Revision. |
| **Admissions Coordinator** | `/admissions_coordinator` | **Core / Module-Gated** | **Web App (Desktop/Laptop)** | 24/7 AI chatbot lead CRM, relational follow-up queue (`AdmissionFollowup`), and 1-click atomic SIS conversion with sibling discounts (15%). |
| **Operation Coordinator** | `/operation_coordinator` | **Hybrid Consolidated** | **Web App (Desktop/Laptop)** | Consolidated front-office operations role managing **Library Books/Loans**, **Visitor & Early-Pickup Gate Passes**, and **Campus Ops Tasks**. |
| **Campus Ops Wing** | `/campus_ops` | **Hybrid (Optional Hold)** | **Web App (Shared Wing)** | Shared modular wing accessible by `admin`, `academic_coordinator`, `inventory_coordinator`, and `teacher` when `campus_ops` module is enabled. |
| **Transport Coordinator** | `/transport_coordinator` | **Hybrid Modular Wing** | **Web App (Desktop/Laptop)** | Fleet routes, RTO fitness/insurance compliance, driver PSV/PCC/medical verification, bulk route CSV import, and parent route change requests. |
| **Inventory / Store Lead** | `/inventory_coordinator` | **Hybrid Modular Wing** | **Web App (Desktop/Laptop)** | Lab consumables, **Student Kit Issues** (billed to fee ledger), **Store Vendors & Expenditures**, **Teacher Equipment Requests**, and PO/GRN custody. |
| **Teachers** | `/teacher` | **Core (Always On)** | **Web App (Desktop/Laptop)** | Scoped by **Class Teacher vs Subject Teacher** (`TeacherClassAssignment`); LiveKit 4-Tier Gatekeeper, multi-page SpeedGrader, missing HW reminders, and Remedial escalation. |
| **Parents** | `/parent` | **Core (Always On)** | **Mobile App (Android / iOS)** | Multi-child switching, anti-spam slider, UPI QR payments, PTM booking, medical re-exam petitions, and transport change requests. |
| **Students (Secondary)** | `/student` | **Core (Always On)** | **Web App (Desktop/Laptop)** | LiveKit classes with gatekeeper lobby, Study Materials Vault, dynamic admit cards, online exams with local MediaPipe proctoring, and multi-page homework uploads. |

---

## 3. User Roles & Permission Matrix (RBAC & Governance)

> ⚠️ **Strict Document Security & Administrative Override Rule**:  
> 1. Official student documents in the **Student Information System (SIS)** can **ONLY** be uploaded, edited, or replaced by **Administration**. Teachers, Parents, and Students have strictly **View/Download-Only** access.  
> 2. The **Administrative Override Engine** grants Principal/Super Admin ultimate executive authority over student leaves, institutional SLAs, exam moderation, and fee overrides. When an executive override is stamped (`is_admin_override=True`), downstream roles (Teachers/Coordinators) are locked out (`403 Forbidden`) from reversing the action.  
> 3. **Secondary Profile Lock**: Only authenticated students (`role='student'`) may edit their secondary extracurricular profile and 2nd guardian emergency details.

| Module / System Capability | Super Admin / Principal | Academic Coordinator | Exam Coordinator | Accounts Coordinator | Admissions Coordinator | Teacher | Student | Parent |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Hybrid Module Feature Toggles** | **Enable / Hold** | View Config | View Config | View Config | View Config | View Config | Gated | Gated |
| **Universal Staff Escalation & Tasks** | **Review & Assign** | **Escalate / Act**| **Escalate / Act**| **Escalate / Act**| **Escalate / Act**| **Escalate / Act**| Blocked | Blocked |
| **SIS Official Document Vault Control** | **Full (Exclusive)** | View Only | View Only | View Only | View Only | View Only | View Only | View Only |
| **Administrative Override Engine** | **Full (Tier-3 Bypass)**| None | None | None | None | None | None | None |
| **Admissions CRM & SIS Conversion** | Full (Audit) | View Only | View Only | Fee Handshake | **Full (Lead CRM)** | None | None | None |
| **Exam Portion Lock & Trim Sync** | Full (Audit) | **Trim & Lock** | **Enforce Lock** | None | None | View Locked | None | None |
| **Grading Policy & Moderation Guard** | **Set Policy** | View Only | **Apply Moderation**| None | None | View Marks | View Grades | View Grades |
| **Financial Fee Hold on Admit Cards** | **Override Hold** | None | **Enforce Hold** | **Manage Dues** | None | None | Gated Card | View Hold Alert|
| **PDC Lifecycle, PO & Tally Export** | **Approve PO** | None | None | **PDC / Issue PO / Tally**| None | Request Equip | None | Issue Cheque |
| **Staff Payroll & Payslip Revision** | **Authorize / Reject**| Workload Sync| None | **Maker / Adjust Slips**| None | View Payslip | None | None |
| **Class vs Subject Teacher Scoping** | Full (Audit) | View Scope | None | None | None | **Scoped Cockpit**| None | None |
| **Live WebRTC 4-Tier Gatekeeper & Auto-Lock** | Full (Audit) | None | None | None | None | **Gatekeeper Control**| Lobby / Locked | Alert on Lock |
| **Multi-Page Homework & Missing Reminders**| Full (Audit) | Audit Pacing | None | None | None | **Upload & Remind**| Multi-Page Submit| **Receive Alert**|
| **PTM Slot Concurrency & Notes** | Full (Audit) | **Attendance Audit**| None | None | None | **Create & Summary** | None | **Hold / Cancel**|
| **Dual-Signature Exit & Admin Rollback** | **Sign / Rollback** | Inventory Sync| None | Dues Clearance | None | View Only | View Status | **Digital Sign** |
| **Operation Coord / Campus Ops Wing** | **Full (Audit)** | **Campus Ops** | None | None | None | **Campus Ops** | Borrow / Pass| Early Pickup |
| **Transport & Store Modular Wings** | **Approve Req** | None | None | Fee Ledger Sync | Route Seed | **Equip Request**| Kit / Bus Info| **Bus Change Req**|

---

## 4. Key System Workflows

*All 13 workflows include detailed Mermaid sequence diagrams and execution matrices in [`docs/prd/PRD.md`](file:///e:/Diradz/EDU360/docs/prd/PRD.md):*
- **Workflow 5.1**: Online Class Auto-Attendance & Morning Absence Parent Alert
- **Workflow 5.2**: Homework Assignment Fan-Out, Submission & SpeedGrader Studio
- **Workflow 5.3**: Parent-Teacher Meeting (PTM) Closed-Loop Lifecycle & Attendance Governance
- **Workflow 5.4**: Student Exit & Dual-Signature Legal Clearance (Withdrawn Status Transition)
- **Workflow 5.5**: Batch Class Examination Scheduling & Financial Fee Hold Gating
- **Workflow 5.6**: Four-Eye Staff Payroll Generation & LOP Deduction Clearance
- **Workflow 5.7**: Administrative Override & Governance Cascade
- **Workflow 5.8**: Inter-Coordinator Exam & Curriculum Pacing Sync + Portion Lock
- **Workflow 5.9**: Medical Re-Examination Lifecycle (Parent $\to$ Admin $\to$ Exam Coordinator)
- **Workflow 5.10**: Live Classroom 4-Tier Gatekeeper & Automated Session Auto-Lock (Real $T_0$ Telemetry)
- **Workflow 5.11**: Four-Eye Payroll Audit Revision Loop (Admin Reject $\to$ Slip Patch $\to$ Resubmit)
- **Workflow 5.12**: Universal Staff Escalation & Admin Directive Assignment Loop
- **Workflow 5.13**: Hybrid Module Gating, Grading Policy Moderation & PDC/PO Financial Workflows

---

## 5. UI/UX Screen Checklist & Technology Stack
- Full Screen checklist for all Core Portals, Hybrid Operations Wings (`/operation_coordinator`, `/campus_ops`, `/transport_coordinator`, `/inventory_coordinator`), Notification Center & Self-Service Password Modal.
- Production Tech Stack: Next.js 14/16 (React 18/19), FastAPI, PostgreSQL 15+ Async, LiveKit WebRTC, Local MediaPipe Proctoring WASM/Models, Centralized ClockProvider, Google Gemini Flash Vision API, `fee-ledger.ts`, and Authentic QR components.

---

*Verified & Synchronized for EDU360 Engineering, Design, and Product Operations.*
