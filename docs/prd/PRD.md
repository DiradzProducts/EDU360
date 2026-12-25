# PRODUCT REQUIREMENTS DOCUMENT (PRD)
## EDU360 — K–12 Institutional Management, Live Education & Unified SIS Ecosystem

**Document Version:** 4.0 (Hybrid Modular Architecture — Escalations, Role Consolidation & Governance)  
**Target Segment:** K–12 Education (Nursery to Class 12)  
**Platforms:** Web Application (Admin, Core & Modular Coordinators, Teachers, Secondary Students) & Mobile Application (Parents, Companion PWA for Students/Teachers)  
**Target Audience:** Executive Leadership, System Architects, Full-Stack Engineers, UI/UX Designers, QA Engineers  
**File Location:** [`docs/prd/PRD.md`](file:///e:/Diradz/EDU360/docs/prd/PRD.md)  
**Synchronized Architectural Reference:** [`docs/architecture/ROLE_WISE_ARCHITECTURE_AND_WORKFLOWS.md`](file:///e:/Diradz/EDU360/docs/architecture/ROLE_WISE_ARCHITECTURE_AND_WORKFLOWS.md)

---

## 1. Executive Summary & Product Vision

**EDU360** is an enterprise-grade, cloud-native **Educational Operating System & Student Outcomes Platform** engineered for K–12 institutions. Traditional School ERPs operate as disconnected, static digital registers that spam users with notifications and leave leadership blind to operational risks. 

EDU360 functions as a **Unified Hybrid Action & Intelligence System** connecting **Administration, Core Academic/Finance/Exam/Admissions Coordinators, Modular Operations Roles (`operation_coordinator`, `campus_ops`, `transport_coordinator`, `inventory_coordinator`), Teachers, Parents, and Students** around six foundational product principles:

1. **Actionable Management Intelligence & Universal Escalation Loop:** Highlights *what needs attention today, why it matters, and who needs to take action* via a real-time **Red / Orange / Green Priority Triage Engine**, a **100% Database-Aggregated Executive Pulse**, and a **Universal Staff Escalation System** (`POST /api/admin/escalations`) where any staff/coordinator can escalate exceptions directly to the Principal's inbox and receive back-linked `AdminTask` directives.
2. **Hybrid Modular Architecture & Reduced Role Complexity:** Schools can dynamically enable or hold institutional wings (`admissions_crm`, `finance`, `exams`, `lms`, `transport`, `inventory`, `campus_ops`) via `SchoolModuleConfig`. Front-office Library, Visitor Gate-Pass, and Operations Tasks are consolidated into the **Operation Coordinator (`/operation_coordinator`)** and shared **Campus Ops (`/campus_ops`)** wing, while Teachers are cleanly scoped by **Class Teacher vs. Subject Teacher** (`TeacherClassAssignment`) to eliminate UI clutter.
3. **Outcome-Oriented Parent Involvement & Tri-Directional Communications:** Instead of spamming parents with 15 disconnected notifications a day, EDU360 provides an **anti-spam moving-slider dashboard** on mobile for routine updates, coupled with a shared **Student Focus Table**, multi-student family profile switching, and high-signal alerts (morning absence warnings, missing homework reminders, remedial excuses/escalations, and late join gatekeeper alerts).
4. **Zero Extra Burden for Teachers & Real $T_0$ Telemetry:** Online class attendance is governed by a **4-Tier WebRTC Gatekeeper & Auto-Lock Engine** calculated against true PostgreSQL class start timestamps ($T_0$) ($\le 10\text{m}$ Present, $10\text{--}15\text{m}$ Late, $15\text{--}20\text{m}$ Gatekeeper Lobby, $>20\text{m}$ Auto-Lock Absent). Period-wise subject attendance is auto-excused upon approved leave, curriculum delivery is checked off into PostgreSQL, homework assignment triggers dual notification fan-out, and submissions are evaluated inside a browser-based multi-page **SpeedGrader canvas**.
5. **Deterministic Time-Alignment & Governance-First Security:** Centralized **ClockProvider** simulation engine, HMAC-SHA256 tokens, hardened role-based access guards across exam/finance routers, configurable **Grading & Moderation Policies** (`GradingModerationPolicy`), **Portion Lock** exam synchronization, four-eye payroll revision loops (`PATCH /api/finance/payroll/slips/{id}`), and pessimistic row locks (`SELECT ... FOR UPDATE`).
6. **Zero-Disruption Atomic SIS Onboarding & Reversible Exit Lifecycle:** Admissions conversions execute as single-pass transactional inceptions (plus Bulk CSV onboarding for students and transport routes), while student exits enforce live `FeeDefaulter` verification, dynamic SHA-256 certificates (`#TC-{id.padStart(4, '0')}-REG`), and **Administrative Rollback** (`DELETE /api/admin/exit-clearances/{id}`).

---

## 2. Platform Strategy & Multi-Portal Architecture (Hybrid Model)

EDU360 follows a **Hybrid Modular Role Strategy** combining **8 Core Institutional Portals** with **Configurable Operations Wings** controlled by `SchoolModuleConfig`:

| User Role | Route / Portal | Tier / Activation | Primary Platform | Operational Rationale |
| :--- | :--- | :---: | :--- | :--- |
| **Super Admin / Principal** | `/admin` | **Core (Always On)** | **Web App (Desktop 1080p+)** | Live DB Executive Pulse, Universal Escalations Inbox & Task Assignment, Hybrid Module Toggles, Grading Policies, Bulk CSV Onboarding, and Administrative Overrides/Rollbacks. |
| **Academic Coordinator** | `/academic_coordinator` | **Core (Always On)** | **Web App (Desktop/Laptop)** | Curriculum pacing audit, Exam Sync & **Portion Lock / Trim**, conflict-free teacher substitutions, Timetable Builder, and PTM faculty compliance. |
| **Exam Coordinator** | `/exam_coordinator` | **Core (Always On)** | **Web App (Desktop/Laptop)** | Atomic batch exam scheduling, hardened RBAC question paper vault, **Moderation Analytics**, MediaPipe AI proctoring, dynamic admit cards, and re-exams. |
| **Accounts Coordinator** | `/accounts_coordinator` | **Core (Always On)** | **Web App (Desktop/Laptop)** | 3-tier fee aging, counter & UPI payments, **Post-Dated Cheques (PDC)** clear/bounce lifecycle, **PO / Store Expenditure** settlement, **Tally XML** export, and Payroll Maker + Slip Revision. |
| **Admissions Coordinator** | `/admissions_coordinator` | **Core / Module-Gated** | **Web App (Desktop/Laptop)** | 24/7 AI chatbot lead CRM, relational follow-up queue (`AdmissionFollowup`), and 1-click atomic SIS conversion with 15% sibling discount. |
| **Operation Coordinator** | `/operation_coordinator` | **Hybrid Consolidated** | **Web App (Desktop/Laptop)** | Consolidated front-office operations role managing **Library Books/Loans**, **Visitor & Early-Pickup Gate Passes**, and **Campus Ops Tasks** in one unified desk. |
| **Campus Ops Wing** | `/campus_ops` | **Hybrid (Optional Hold)** | **Web App (Shared Wing)** | Shared modular wing accessible by `admin`, `academic_coordinator`, `inventory_coordinator`, and `teacher` when `campus_ops` module is enabled. |
| **Transport Coordinator** | `/transport_coordinator` | **Hybrid Modular Wing** | **Web App (Desktop/Laptop)** | Fleet routes, RTO fitness/insurance compliance, driver PSV/PCC/medical verification, bulk route CSV import, and parent route change requests. |
| **Inventory / Store Lead** | `/inventory_coordinator` | **Hybrid Modular Wing** | **Web App (Desktop/Laptop)** | Lab consumables, **Student Kit Issues** (uniform/book billing to fee ledger), **Store Vendors & Expenditures**, **Teacher Equipment Requests**, and PO/GRN custody. |
| **Teachers** | `/teacher` | **Core (Always On)** | **Web App (Desktop/Laptop)** | Scoped by **Class Teacher vs Subject Teacher** (`TeacherClassAssignment`); hosts LiveKit 4-Tier Gatekeeper, multi-page SpeedGrader, missing HW reminders, and Remedial escalation. |
| **Parents** | `/parent` | **Core (Always On)** | **Mobile App (Android / iOS)** | Multi-child switching, anti-spam slider, UPI QR payments, PTM booking, medical re-exam petitions, and transport change requests. |
| **Students (Secondary)** | `/student` | **Core (Always On)** | **Web App (Desktop/Laptop)** | LiveKit classes with gatekeeper lobby, Study Materials Vault, dynamic admit cards, online exams with local MediaPipe proctoring, and multi-page homework uploads. |

---

## 3. User Roles & Permission Matrix (RBAC & Cross-Role Governance)

> ⚠️ **Strict Document Security & Administrative Override Rule**:  
> 1. Official student documents in the **Student Information System (SIS)** can **ONLY** be uploaded, edited, or replaced by **Administration**. Teachers, Parents, and Students have strictly **View/Download-Only** access.  
> 2. The **Administrative Override Engine** grants Principal/Super Admin ultimate executive authority over student leaves, institutional SLAs, exam moderation, and fee overrides. When an executive override is stamped (`is_admin_override=True`), downstream roles (Teachers/Coordinators) are locked out (`403 Forbidden`) from reversing the action.  
> 3. **Secondary Profile Lock**: Only authenticated students (`role='student'`) may edit their secondary extracurricular profile and 2nd guardian emergency details (`POST /api/student/{id}/secondary-profile`). Unauthorized roles receive `403 Forbidden`.

| Module / System Capability | Super Admin / Principal | Academic Coordinator | Exam Coordinator | Accounts Coordinator | Admissions Coordinator | Teacher | Student | Parent |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Institutional Priority Triage & Tasks** | **Full (Executive)** | View / Action | View / Action | View / Action | View / Action | None | None | None |
| **SIS Official Document Vault Control** | **Full (Exclusive)** | View Only | View Only | View Only | View Only | View Only | View Only | View Only |
| **Administrative Override Engine** | **Full (Tier-3 Bypass)**| None | None | None | None | None | None | None |
| **Admissions CRM & SIS Conversion** | Full (Audit) | View Only | View Only | Fee Handshake | **Full (Lead CRM)** | None | None | None |
| **Atomic SIS Onboarding (Milestones/Roll)**| Full (Audit) | Auto-Roster | Auto-Roster | Auto-Invoice | **1-Click Convert**| Auto-Roster| View Profile| Multi-Child |
| **Sibling Linking & 15% Fee Discount** | Full (Audit) | None | None | Auto-Invoice | **Apply Link** | None | None | **Verify Link** |
| **Batch Exam Scheduling & Hall Alloc.** | Full (Audit) | Sync Pacing | **Full (Batch Eng)**| Fee Clearance | None | View Duty | View Admit | View Admit |
| **Inter-Coordinator Exam Sync Protocol**| Full (Audit) | **Request / Align**| **Resolve / Cutoff**| None | None | Pacing Feed | None | None |
| **Financial Fee Hold on Admit Cards** | **Override Hold** | None | **Enforce Hold** | **Manage Dues** | None | None | Gated Card | View Hold Alert|
| **Medical Re-Exam Scheduling** | **Approve Request** | Pacing Sync | **Schedule Hall/Date**| Fee Audit | None | Invigilate | View Admit | **Apply (Docs)**|
| **Dynamic Admit Card Generation** | Full (Audit) | View Only | **Full (Publish)** | Fee Clearance | None | View Only | **Download (Live)**| View Only |
| **Teacher Exam & Substitution Sync** | Full (Audit) | Manage Proxy | Invigilation Sync| None | None | **Live Schedule**| None | None |
| **Teacher Homework Assignment Fan-out** | Full (Audit) | Audit Pacing | None | None | None | **Assign HW** | **Receive Alert**| **Receive Alert**|
| **3-Tier Fee Aging & Counter Payment** | Full (Audit) | None | Clearance Lock | **Full (Counter Pay)**| None | None | View Status | **Pay (Online)**|
| **Bank Reconcile Ledger Auto-Settlement**| Full (Audit) | None | None | **Reconcile Ledger**| None | None | View Receipt| **Scan & Pay** |
| **Staff Payroll & LOP Deductions** | **Authorize (Checker)**| Workload Sync| None | **Draft Batch (Maker)**| None | View Payslip | None | None |
| **Live Online Class Hosting (WebRTC)** | Full (Audit) | Monitor Class | None | None | None | **Full (Host)** | Join / Replay | None |
| **Live WebRTC 4-Tier Gatekeeper & Auto-Lock** | Full (Audit) | None | None | None | None | **Gatekeeper Control**| Lobby / Locked | Alert on Lock |
| **Auto-Attendance (Real T0 Telemetry)**| Full (Audit) | View Register | None | None | None | **Live Roster** | Status Stamp | View Child |
| **Morning Absence Critical Alert** | Full (Audit) | None | None | None | None | **Trigger Alert**| Status Stamp | **Receive Alert**|
| **SpeedGrader Inline Canvas Correction** | Full (Audit) | Audit Pacing | None | None | None | **Grade & Mark** | Submit / View| View Child |
| **Multi-Page Homework Ingestion & Canvas**| Full (Audit) | None | None | None | None | **Multi-Page Upload**| Multi-Page Submit| View Annotated|
| **Staff Leave (CL/SL/EL/LOP) Application**| **Approve / Reject** | Substitute Match| None | Payroll LOP Sync | None | **Apply / Track**| None | None |
| **PTM Slot Concurrency Booking (Locks)**| Full (Audit) | Faculty Audit | None | None | None | **Create Slots** | None | **Hold & Book** |
| **PTM Completion & Notes Governance** | Full (Audit) | **Attendance Audit**| None | None | None | **Mark & Summary** | None | **Receive Notes**|
| **Dual-Signature Student Exit / TC** | **Sign & Seal** | Inventory Sync| None | Dues Clearance | None | View Only | View Status | **Digital Sign** |
| **Exit Clearance Admin Rollback & Reset**| **Rollback to Active**| None | None | None | None | None | None | None |
| **Staff Payslip Line-Item Revision** | **Request Revision**| None | None | **Adjust Slips (Maker)**| None | View Updated | None | None |
| **Admissions Follow-up Queue CRM** | Full (Audit) | None | None | None | **Full (Schedule & Call)**| None | None | None |
| **Hybrid Module Feature Toggles** | **Enable / Hold** | View Config | View Config | View Config | View Config | View Config | Gated | Gated |
| **Universal Staff Escalation & Tasks** | **Review & Assign** | **Escalate / Act**| **Escalate / Act**| **Escalate / Act**| **Escalate / Act**| **Escalate / Act**| Blocked | Blocked |
| **Exam Portion Lock & Trim Sync** | Full (Audit) | **Trim & Lock** | **Enforce Lock** | None | None | View Locked | None | None |
| **Grading Policy & Moderation Guard** | **Set Policy** | View Only | **Apply Moderation**| None | None | View Marks | View Grades | View Grades |
| **PDC Lifecycle, PO & Tally Export** | **Approve PO** | None | None | **PDC / Issue PO / Tally**| None | Request Equip | None | Issue Cheque |
| **Class vs Subject Teacher Scoping** | Full (Audit) | View Scope | None | None | None | **Scoped Cockpit**| None | None |
| **Operation Coord / Campus Ops Wing** | **Full (Audit)** | **Campus Ops** | None | None | None | **Campus Ops** | Borrow / Pass| Early Pickup |
| **Transport & Store Modular Wings** | **Approve Req** | None | None | Fee Ledger Sync | Route Seed | **Equip Request**| Kit / Bus Info| **Bus Change Req**|

---

## 4. Detailed Functional Requirements by Role

### 4.1 Role 1: Student Portal (`/student` — Web-First)
1. **Live Classroom Cockpit (LMS):** 1-click in-browser LiveKit WebRTC connection with active speaker spotlighting, screen share reception, and live doubts chat.
2. **Dynamic 4-Tier Auto-Attendance & Gatekeeper Protocol:** Real-time background telemetry calculates elapsed minutes against PostgreSQL `LiveClass.started_at` ($T_0$):
   - **$0\text{--}10\text{ min}$:** Auto-verified as `Present` (Green badge) and synced to SIS.
   - **$10\text{--}15\text{ min}$:** Auto-flagged as `Late` (Amber badge) with teacher notification.
   - **$15\text{--}20\text{ min}$:** Placed in `Pending Gatekeeper` holding state (`pending_gatekeeper: true`) with locked media stream awaiting 1-click teacher admittance.
   - **$>20\text{ min}$:** Automated `Session Locked` lockout (`admitted: false, locked: true`), automatically stamped as `Absent`, and parent alerted immediately.
3. **Period-Wise Subject Attendance Ledger:** Real-time visibility into period-level statuses across all subjects (`MATH-801`, `PHY-802`, etc.) with automatic parent-excused annotations backfilled upon approved leave.
4. **Dynamic Admit Cards & Financial Fee Hold Gating:** Real-time hall tickets pulling directly from the Exam Coordinator's batch database. If the student has overdue fee arrears and lacks an administrative clearance override, the admit card download is locked with an informative fee resolution banner.
5. **Medical Re-Examination Hall Ticket:** In cases where missed exams are approved by Administration, students receive updated re-exam tickets showing rescheduled date, time, and venue.
6. **Multi-Page Homework Vault & Submission Engine:** Real-time alerts on new homework assignments. Multi-file upload dropzone with mobile camera capture, multi-page PDF compression, and SpeedGrader canvas review with teacher stylus corrections.
7. **Sequential Roll Numbering & Multi-Year Ledger:** Newly enrolled students receive clean sequential roll numbers without class gaps and view fully populated annual fee milestones from Day 1.
8. **Side-by-Side Portfolio (Participations & Achievements):** 2-pane portfolio separating institutional event participation from student-uploaded merit awards and competition certificates.
9. **Personalized 'Focus Table' & Remedial Drills:** Actionable weekly study timetable highlighting low-scoring subject concepts co-tracked with parents and teachers.

---

### 4.2 Role 2: Teacher Portal (`/teacher` — Web-First)
1. **Class Teacher vs. Subject Teacher Role Scoping (`TeacherClassAssignment`):** `GET /api/teacher/me/scope` resolves whether the teacher is the designated Class Teacher (Homeroom) or a Subject Teacher for each section, tailoring attendance, leave, and day timetable (`GET /api/teacher/day-timetable`) views to reduce dashboard complexity.
2. **Teacher Home Dashboard & Dynamic Schedule Ticker:** Driven by `ClockProvider` highlighting active period, upcoming lectures, pending homework grading, Study Materials Vault (`GET /api/teacher/materials`), and assigned examination invigilation duties synchronized with the Exam Coordinator.
3. **Live Lecture Broadcaster & 4-Tier Gatekeeper Cockpit:** Integrated LiveKit WebRTC room broadcaster with digital whiteboard controls, mute-all capability, and real-time student gatekeeper management:
   - Evaluates real elapsed time from room inception ($T_0$).
   - 1-click **Allow (Critical)** to admit students joining between 15–20 minutes with a critical tardiness stamp.
   - 1-click **Deny (Absent)** to reject entry and persist `Absent` status to SIS.
   - **Auto-Lock Session** trigger (`POST /api/teacher/live-classes/{id}/auto-lock`) for immediate security lockdown.
4. **SpeedGrader Studio & Multi-Page Document Pipeline:** 2-pane evaluation workspace with server-side multi-page PDF decomposition (`GET /api/teacher/homework-file-pages`). Teachers upload multi-page assignments (`POST /api/teacher/homework/upload`), inspect submissions page-by-page, draw freehand stylus corrections, write remarks, and assign scores directly in the browser.
5. **Homework Assignment Fan-Out & Missing Reminders:** When a teacher assigns homework (`POST /api/teacher/homework`), the system dispatches dual notifications to Students and Parents. Teachers can also trigger targeted missing-submission reminders (`POST /api/teacher/homework/remind-missing`) directly to parents.
6. **Automated Morning Absence Alert & Remedial Escalation:** Marking a student `Absent` dispatches a **CRITICAL** alert to the parent (`/parent?tab=leave`). For remedial non-compliance, teachers can excuse (`POST /api/remedial/{id}/excuse`), resume, or escalate (`POST /api/remedial/{id}/escalate`) directly to the Principal's Triage Inbox.
7. **Universal Staff Escalation & Equipment Requests:** Built-in `EscalateToAdminButton` (`POST /api/admin/escalations`) for urgent classroom/discipline exceptions, plus direct equipment/consumable requests (`TeacherEquipmentRequest`) to the Inventory/Store desk.
8. **Curriculum Delivery Logging & Conflict-Free Substitution:** Unit check-off (`POST /api/teacher/curriculum/log-unit`) persists into PostgreSQL `CurriculumPacing`; proxy periods inject strictly into the selected substitute's timetable.
9. **PTM Attendance & Staff Leave Management:** Mark PTM `COMPLETED`/`TEACHER_ABSENT`/`PARENT_NO_SHOW` with summary notes; apply for CL/SL/EL/LOP leaves feeding payroll LOP deductions.

---

### 4.3 Role 3: Parent Application (`/parent` — Mobile-First)
1. **Multi-Student Family Account Switching:** Parents with multiple enrolled children switch between student profiles seamlessly without re-authenticating, powered by relational `Student.parent_user_id` mapping.
2. **Anti-Spam 'Moving Slider' Carousel:** Routine announcements, holiday notices, and event banners glide as top interactive slides, onboarding parents to open the app once daily without notification fatigue.
3. **High-Signal Push Alerts & Targeted Notifications:** Push notifications reserved exclusively for urgent alerts:
   - **Morning Roll Call Absence Warnings** with 1-click excuse submission.
   - **Late Class Gatekeeper & Session Lockout Notices**.
   - **Homework Assignment Oversight Alerts** indicating submission deadlines.
   - **Teacher Remarks & Focus Table Updates**.
   - **PTM Cancellations & Conference Summary Notes**.
   - **Administrative Fee Arrears Reminders**.
4. **Dynamic Child Admit Card Viewer:** Parents inspect their child's official exam admit card, hall location, seat allocation, and fee clearance status before term exams.
5. **Medical Re-Exam Application Modal:** Parents submit re-exam requests (`ReExamRequest`) with medical certificate upload for missed examinations, tracking administrative review in real time.
6. **PTM Booking & Cancellation Protocol:** 15-minute slot selector with a 5-minute temporary reservation timer backed by pessimistic database row locks. Parents can cancel slots with reason logging, triggering immediate slot reopening and teacher notifications.
7. **Authentic QR Code & Fee Payment Cashier:** Installment breakdown, dynamic UPI QR code generator (`authentic-qr.tsx`), instant settlements, counter payment history receipts, and automated PDF tax receipts delivered to registered email.

---

### 4.4 Role 4: Super Admin / Principal Console (`/admin` — Web-First)
1. **100% Live DB-Aggregated Executive Pulse & Hybrid Module Toggles (`SchoolModuleConfig`):** Consolidates live institutional metrics queried directly from PostgreSQL (`PaymentTransaction`, `FeeDefaulter`, `PayrollBatch`, `ExitClearance`). Admin controls institutional feature gating via `GET /api/admin/modules` and `PATCH /api/admin/modules/{module_key}` to enable/hold wings (`admissions_crm`, `finance`, `exams`, `lms`, `transport`, `inventory`, `campus_ops`).
2. **Universal Staff Escalations Inbox & Triage-to-Task Delegation:** Receives staff/coordinator escalations (`POST /api/admin/escalations`) and remedial non-compliance alerts (`TriageAlert`). Admin assigns alerts directly to target roles as tracked `AdminTask` directives via `POST /api/admin/triage/{alert_id}/assign-task`, which auto-resolve the alert upon task completion.
3. **Configurable Grading & Moderation Policies (`GradingModerationPolicy`):** Admin defines class-tier pass percentages, CBSE grading schemes (`CBSE_A1_E`), max grace marks per subject, and cohort moderation thresholds via `GET/PUT /api/admin/grading-policies`.
4. **Atomic Single-Pass & Bulk CSV SIS Onboarding:** Converts admissions leads (`POST /api/admin/crm/enquiries/{id}/convert`) or imports cohorts in bulk via `POST /api/admin/onboarding/students/bulk` and `POST /api/admin/onboarding/routes/bulk`, seeding sequential roll numbers and 6 annual fee milestones.
5. **Student Lifecycle Termination & Administrative Rollback (`DELETE /api/admin/exit-clearances/{id}`):** Transitions completed exits to `Withdrawn` and filters them from active rosters; supports **Administrative Rollback** restoring student status back to `Active`.
6. **Administrative Override & Homeroom Notification Cascade:** Five executive bypass domains with downstream `403 Forbidden` lockout and targeted `ADMIN_OVERRIDE_ALERT` notifications to the exact homeroom teacher.
7. **Medical Re-Exam Adjudication, PO Decisions & Self-Service Password Reset:** Reviews `ReExamRequest` petitions, approves/rejects Purchase Orders (`POST /api/finance/purchase-orders/{po_id}/admin-decision`), and resets staff/student passwords (`POST /api/auth/admin-reset-password`).
8. **Four-Eye Payroll Authorization & Dual-Signature TC Clearance:** Requests payroll revisions or authorizes batches; validates live `FeeDefaulter` dues, formats dynamic SHA-256 scan certificates (`#TC-{id.padStart(4, '0')}-REG`), and seals exits.

---

### 4.5 Role 5: Exam Coordinator Portal (`/exam_coordinator` — Web-First)
1. **Atomic Batch Class Exam Scheduling & Hardened RBAC:** Schedules all subjects for a class in one atomic transaction (`batch_id`, `series_name`) protected by strict `require_role` guards across all question paper, schedule, gradebook, hall-ticket, and report-card endpoints.
2. **Teacher Invigilation Schedule Synchronization:** Synchronizes scheduled exam sessions with teacher personal timetables, publishing invigilator duties with room and period timings.
3. **Dynamic Exam Surveillance & Local MediaPipe Proctoring:** Proctoring rooms dynamically resolve by class/section (`exam-room-{class}-{section}`), backed by local MediaPipe WASM/model assets (`frontend/public/mediapipe/`), candidate AI explanations (`POST /api/exams/candidates/{id}/explain`), and proctor analysis sheets (`GET /api/exams/students/{id}/proctor-analysis-sheet`).
4. **Financial Fee Hold Gating on Admit Cards:** Enforces fee clearance gates. Students with outstanding arrears are prevented from generating admit cards unless overridden by Administration.
5. **Inter-Coordinator Exam Sync & Portion Lock Protocol:** Receives alignment requests (`ExamSyncRequest`) and portion trim/locks (`portion_locked`, `locked_portion_summary`) from Academic Coordinator so assessments match taught syllabus.
6. **Examination Session Lifecycle Engine:** Controls live examination execution via `session_status`: `SCHEDULED` $\to$ `LOBBY_OPEN` $\to$ `COMMENCED` $\to$ `CONCLUDED` with timestamping and chief invigilator authentication.
7. **Medical Re-Examination Allocation:** Assigns exam dates, time slots, examination halls, and chief invigilators for approved medical re-exam candidates.
8. **Moderation Analytics & Guardrailed Gradebook Locking:** Evaluates cohort pass/fail distributions via `GET /api/exams/{exam_id}/moderation-analytics` and applies `raw_marks`, `moderation_delta`, and `grace_marks` within Admin's `GradingModerationPolicy` via `POST /api/exams/{exam_id}/apply-moderation`.

---

### 4.6 Role 6: Accounts Coordinator Portal (`/accounts_coordinator` — Web-First)
1. **Institutional Fee Structure & Dynamic Aging Engine:** Configures `FeeStructure` milestones and calculates real-time `days_overdue` across 3-tier aging buckets (1–30d, 31–60d, 60+d).
2. **Physical Counter Collection & Bank Reconciliation Auto-Settlement:** Counter POS payments (`POST /api/finance/defaulters/{id}/pay`) with zero-overpayment guards and online reconciliation (`POST /api/finance/transactions/{id}/reconcile`) that auto-settle `FeeDefaulter` balances and lift admit card holds.
3. **Post-Dated Cheque (PDC) Lifecycle (`PostDatedCheque`):** Tracks incoming post-dated cheques (`GET/POST /api/finance/pdc`), marks clearances (`POST /api/finance/pdc/{id}/clear`), or processes bounces (`POST /api/finance/pdc/{id}/bounce`) with automated bounce fine assessment.
4. **Purchase Order (PO) & Store Expenditure Settlement:** Reviews Admin-approved purchase orders and store expenditures, issuing settlements (`POST /api/finance/purchase-orders/{po_id}/issue`).
5. **Tally XML Accounting Export:** Generates statutory accounting vouchers via `GET /api/finance/export/tally-xml` for external ERP/Tally integration.
6. **Staff Payroll, LOP Deductions & Granular Slip Revision (`PATCH /api/finance/payroll/slips/{id}`):** Computes monthly payroll (`Maker`), adjusts individual payslip LOP/TDS/allowances during Admin revision loops with automatic batch recalculation, and resubmits (`POST /payroll/batches/{id}/resubmit`) for Principal sign-off (`Checker`).

---

### 4.7 Role 7: Admissions Coordinator Portal (`/admissions_coordinator` — Web-First)
1. **24/7 AI Chatbot & Lead Ingestion CRM:** Captures incoming parent admission inquiries, answers standard queries (fee brackets, curriculum, transport routes), and routes high-intent prospects to human counselors.
2. **Scheduled Follow-Up CRM Engine (`AdmissionFollowup`):** Relational pipeline for scheduling prospective parent callbacks (`POST /api/admin/crm/enquiries/{id}/followups`), accessing today's active reminder queue (`GET /api/admin/crm/followups`), completing follow-ups with call disposition notes and outcomes (`Active`/`Passive`), and purging invalid leads (`DELETE /api/admin/crm/enquiries/{id}`).
3. **Single-Click Atomic SIS Conversion:** Converts admitted candidates directly into enrolled students (`POST /api/admin/crm/enquiries/{id}/convert`). Generates sequential roll numbers, seeds annual fee milestones, links `parent_user_id`, assigns bus routes, and vaults compliance documents.
4. **Sibling Linking & Automated Discount Engine:** Detects enrolled siblings and applies a 15% tuition fee waiver automatically, generating the initial Admission & Registration Fee invoice in Accounts Coordinator automatically.
5. **Secondary Dossier Synchronization:** Captures comprehensive secondary student information (emergency contacts, medical history, dietary preferences, languages, career ambitions) into the student's global SIS record.

---

### 4.8 Role 8: Academic Coordinator Portal (`/academic_coordinator` — Web-First)
1. **Curriculum Pacing, Study Materials & Academic Calendar:** Monitors chapter completion in `CurriculumPacing`, verifies institutional study materials (`/api/admin/materials/{id}/verify`), and oversees the institutional Academic Calendar (`AcademicCalendarView`).
2. **Timetable Builder & Conflict-Free Teacher Substitution:** Builds and publishes class/teacher timetables (`/api/admin/timetable/slots`, `/publish`) via `TimetableBuilder` and injects proxy periods for absent teachers without period collisions.
3. **Inter-Coordinator Exam Sync & Portion Lock (`POST /api/exams/schedules/{id}/trim-portion`):** Initiates `ExamSyncRequest` when syllabus lags, trims exam portions, and stamps `portion_locked=True` with `locked_portion_summary` so Exam Coordinator and Teachers stay aligned.
4. **PTM Faculty Attendance Audit Engine:** Monitors institutional compliance via `GET /api/academic/ptm/faculty-attendance-summary`, tracking faculty attendance rates, completed sessions, and parent no-shows.
5. **Student Focus Table Oversight:** Audits teacher-student recovery timetables, tracking remedial score progression and flagging chronic learning gaps.

---

### 4.9 Hybrid Modular Operations Wings (`/operation_coordinator`, `/campus_ops`, `/transport_coordinator`, `/inventory_coordinator`)
1. **Operation Coordinator (`/operation_coordinator` — Consolidated Front-Office Role):** Reduces multi-role complexity by unifying three operational workflows in one portal:
   - **Library Desk (`LibraryBook`, `LibraryLoan`):** Book catalog management (single & bulk CSV), student book issuance, and return tracking (`/api/campus/library/...`).
   - **Visitor & Early-Pickup Gate Pass (`VisitorGatePass`):** Check-in/check-out visitor badge tracking (`GP-xxxx`) and verified student early-pickup outpasses (`/api/campus/visitors/...`).
   - **Campus Ops Tasks & Escalation:** Manages assigned `AdminTask` directives and escalates exceptions via `EscalateToAdminButton`.
2. **Shared Campus Operations Wing (`/campus_ops`):** Module-gated wing (`campus_ops` in `SchoolModuleConfig`, held by default) accessible to `admin`, `academic_coordinator`, `inventory_coordinator`, and `teacher` for library circulation, visitor passes, and library PO requests (`/api/campus-ops/...`).
3. **Transport Coordinator Wing (`/transport_coordinator` — Hybrid Module `transport`):** Manages `BusRoute` capacity/status/monthly fees, `TransportDriver` statutory compliance (RTO fitness days, insurance expiry, PSV badge, PCC, medical fitness, verified attendant), student route assignment, and parent route change requests (`/api/transport/...`).
4. **Inventory & Campus Store Wing (`/inventory_coordinator` — Hybrid Module `inventory`):** Manages lab/IT assets, reorder-level low-stock alerts, `StoreVendor` registry, `StudentKitIssue` (uniform/book kits billed directly to student fee ledger), `StoreExpenditure` settlement requests, and `TeacherEquipmentRequest` fulfillment/escalation (`/api/inventory/...`).

---

## 5. Key System Workflows & Flow Diagrams

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                          EDU360 MASTER WORKFLOW PIPELINE                               │
├────────────────────┬────────────────────┬────────────────────┬─────────────────────────┤
│ 5.1 Auto-Class Att │ 5.2 SpeedGrader    │ 5.3 PTM Full Loop  │ 5.4 Dual Exit TC        │
├────────────────────┼────────────────────┼────────────────────┼─────────────────────────┤
│ 5.5 Batch Exam &   │ 5.6 Four-Eye Staff │ 5.7 Administrative │ 5.8 Inter-Coord Exam    │
│     Admit Card Gate│     Payroll & LOP  │     Override State │     Sync & Portion Lock │
├────────────────────┴────────────────────┴────────────────────┴─────────────────────────┤
│ 5.9 Medical Re-Exam Protocol (Parent -> Admin -> Exam Coordinator)                     │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ 5.10 4-Tier Live Gatekeeper & Session Auto-Lock (Real T0 WebRTC Attendance)            │
│ 5.11 Four-Eye Payroll Audit Revision Loop (Admin Reject -> Slip Patch -> Resubmit)     │
│ 5.12 Universal Staff Escalation & Admin Directive Assignment Loop                      │
│ 5.13 Hybrid Module Gating, Grading Policy Moderation & PDC/PO Financial Workflows      │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

### 5.1 Online Class Auto-Attendance & Morning Absence Parent Alert

```mermaid
sequenceDiagram
    autonumber
    actor Teacher as Class Teacher
    participant FE as Teacher Portal
    participant API as FastAPI Backend
    participant LK as LiveKit WebRTC
    actor Student as Student
    actor Parent as Parent (Mobile)
    participant Triage as Priority Triage Engine

    Teacher->>FE: Conducts Morning Roll Call / Starts Live Class
    alt Student Joins Live Class within 10 Mins
        Student->>FE: Connects via LiveKit WebRTC
        LK->>API: Telemetry Webhook (Duration >= 10 mins)
        API->>API: Auto-marks Student as PRESENT
    else Student is Absent
        Teacher->>API: POST /api/teacher/live-classes/{id}/attendance/{rec_id}/override (Status: Absent)
        API->>API: UPDATE attendance SET status='Absent'
        API->>Parent: Dispatches CRITICAL Push Notification: "Morning Absence Notice"
        Note over Parent: Parent taps notification -> Deep-links to /parent?tab=leave
        Parent->>API: Submits Excused Sick Leave Request
        API->>Teacher: Alerts Teacher of pending medical excuse
    end
    API->>API: Check Consecutive Absence History (3+ Days)
    Note over API,Triage: Consecutive absences trigger Red Alert on Admin Console
```

| Step | Actor / System | Rule / Action Executed | System Output & State Transition |
| :---: | :--- | :--- | :--- |
| **Step 1** | Teacher | Conducts morning homeroom attendance or initiates LiveKit online class. | Session initialized; WebRTC 10-minute telemetry tracking begins. |
| **Step 2** | Attendance Engine | Evaluates connection duration; marks on-time students as **PRESENT**. | Attendance record stamped in PostgreSQL database. |
| **Step 3** | Absence Trigger | If student is marked absent, system fires automated **CRITICAL** alert to parent. | Parent mobile app receives push notification with deep-link `/parent?tab=leave`. |
| **Step 4** | Parent Action | Parent reviews alert and submits formal excused leave request with reason. | Leave request recorded; alerts teacher; excuses period attendance upon approval. |

---

### 5.2 Homework Assignment Fan-Out, Submission & SpeedGrader Studio

```mermaid
sequenceDiagram
    autonumber
    actor Teacher as Teacher
    participant API as FastAPI Backend
    actor Student as Student
    actor Parent as Parent
    participant S3 as Encrypted Vault
    participant Analytics as Outcomes Engine

    Teacher->>API: POST /api/teacher/homework (Title, Class 8-B, Math, Due Date, Rubric)
    API->>API: INSERT INTO homework
    API->>Student: Notification: "New Homework Assigned: Geometry Proofs"
    API->>Parent: Notification: "New Homework Posted for Class 8-B: Due 28 Nov"
    Student->>API: POST /api/student/homework/submit (FOR UPDATE, Photos/PDF)
    API->>S3: Stream compressed images to encrypted vault
    API->>API: UPSERT INTO homework_submissions (status='Submitted')
    Teacher->>API: Opens SpeedGrader Studio (Split-Screen Canvas)
    Teacher->>API: POST /api/teacher/grade-submission (Vector stylus annotations + Score 45/50)
    API->>API: UPDATE homework_submissions (status='Graded')
    API->>Student: Toast Notification: "Homework Graded (45/50)"
    API->>Parent: Push Notification: "Homework Evaluated: Geometry Proofs (45/50)"
```

| Step | Actor / System | Rule / Action Executed | System Output & State Transition |
| :---: | :--- | :--- | :--- |
| **Step 1** | Teacher | Publishes assignment specifying subject, class, deadline, and rubric criteria. | Homework record written to DB; triggers dual notification fan-out. |
| **Step 2** | Notification Svc | Simultaneously alerts student cohort and registered parents. | Student sees pending task; parent receives deadline oversight alert. |
| **Step 3** | Student | Solves homework on paper, captures photos, and submits via mobile camera dropzone. | Image compressed; uploaded to S3 vault; submission locked via row lock. |
| **Step 4** | Teacher | Grades submission inside browser SpeedGrader canvas with freehand annotations. | Evaluated PDF replaces raw upload; student GPA recalculated; parents notified. |

---

### 5.3 Parent-Teacher Meeting (PTM) Closed-Loop Lifecycle & Attendance Governance

```mermaid
sequenceDiagram
    autonumber
    actor Teacher as Teacher
    participant API as FastAPI Backend
    participant DB as PostgreSQL (Row Lock)
    actor Parent as Parent (Mobile)
    actor Acad as Academic Coordinator

    Teacher->>API: POST /api/teacher/ptm/slots/generate (15-min slots, 10:00 to 12:00)
    API->>DB: Bulk INSERT 8 slots (status='AVAILABLE')
    Parent->>API: POST /api/parent/ptm/slots/hold (10:15 AM)
    API->>DB: SELECT * FROM ptm_slots WHERE id=4 FOR UPDATE
    API->>DB: UPDATE ptm_slots SET status='HELD', held_by='Parent', expires_at=NOW()+5m
    Parent->>API: POST /api/parent/ptm/slots/confirm (agenda="Mathematics Progress")
    API->>DB: UPDATE ptm_slots SET status='BOOKED', parent_id='Parent'
    Note over Parent,Teacher: Optional: Parent cancels slot with reason
    alt Parent Cancels Slot
        Parent->>API: POST /api/parent/ptm/slots/4/cancel (Reason: Travel delay)
        API->>DB: UPDATE ptm_slots SET status='AVAILABLE', cancellation_reason='Travel delay'
        API->>Teacher: Targeted Notification: "PTM Slot Cancelled by Parent"
    else Conference Conducted
        Teacher->>API: POST /api/teacher/ptm/slots/4/mark-attendance (Status: COMPLETED, Notes: "Discussed algebra drills")
        API->>DB: UPDATE ptm_slots SET teacher_attended=TRUE, parent_attended=TRUE, attendance_status='COMPLETED'
        API->>Parent: Notification: "PTM Completed: Teacher Summary Notes Recorded"
        Acad->>API: GET /api/academic/ptm/faculty-attendance-summary
        API-->>Acad: Return Faculty PTM Compliance Metrics
    end
```

| Step | Actor / System | Rule / Action Executed | System Output & State Transition |
| :---: | :--- | :--- | :--- |
| **Step 1** | Teacher | Configures PTM availability slots with buffer intervals. | System generates slots in `AVAILABLE` state linked to teacher profile. |
| **Step 2** | Parent | Selects preferred slot; backend initiates `SELECT ... FOR UPDATE` row lock. | Row lock acquired; slot transitions to `HELD` with 5-minute reservation timer. |
| **Step 3** | Parent | Submits discussion agenda and confirms booking before timer expires. | Slot transitions to `BOOKED`; WebRTC link and calendar invitations dispatched. |
| **Step 4** | Cancellation (Opt) | Parent cancels slot; slot reopens as `AVAILABLE` with cancellation reason. | Targeted alert sent to assigned teacher user ID; slot released for others. |
| **Step 5** | Governance | Teacher marks conference completion and records meeting notes. | Slot marked `COMPLETED`; summary notes delivered to parent; audited by Academics. |

---

### 5.4 Student Exit & Dual-Signature Legal Clearance

```mermaid
sequenceDiagram
    autonumber
    actor Parent as Parent / Student
    participant API as FastAPI Backend
    participant DB as PostgreSQL DB
    actor Lib as Librarian / Inventory
    actor Fin as Accounts Coordinator
    actor Admin as Principal / Head of School

    Parent->>API: POST /api/student/exit-request (Reason: Relocation)
    API->>DB: INSERT INTO exit_clearance (status='PENDING_CLEARANCE')
    API->>Lib: Task: "Verify Library Books & Lab Equipment"
    API->>Fin: Task: "Verify Fee Milestone Settlement"
    Lib->>API: POST /api/admin/exit/library-signoff (Books Returned: YES)
    API->>DB: UPDATE exit_clearance SET library_cleared=TRUE
    Fin->>API: POST /api/admin/exit/finance-signoff (Balance Due: ₹0.00)
    API->>DB: UPDATE exit_clearance SET finance_cleared=TRUE
    Note over DB: Checks: library_cleared AND finance_cleared == TRUE
    Admin->>Parent: Prepares original Transfer Certificate & marks sheets
    Parent->>API: Step 1: Submits Digital Approval via Mobile App (OTP Confirmed)
    Parent->>Admin: Step 2: Signs physical handover register at campus office
    Admin->>API: POST /api/admin/exit/upload-physical-seal (Scanned form)
    API->>DB: UPDATE exit_clearance SET status='COMPLETED & PERMANENTLY ARCHIVED', tc_issued=TRUE
    API->>DB: UPDATE students SET status='Withdrawn' WHERE id=clearance.student_id
    API->>Parent: Issues Cryptographically Signed PDF Transfer Certificate
```

| Step | Actor / System | Rule / Action Executed | System Output & State Transition |
| :---: | :--- | :--- | :--- |
| **Step 1** | Parent | Submits formal withdrawal application citing official reason and effective date. | Creates exit clearance record in `PENDING_CLEARANCE` status. |
| **Step 2** | Department Officers | Library and Finance officers verify zero asset loss and complete fee settlement. | Departmental clearance flags updated to `TRUE` in clearance ledger. |
| **Step 3** | Parent & Principal | Parent provides Digital OTP approval; signs physical register at campus. | Physical signed form scanned and uploaded to permanent document vault. |
| **Step 4** | System | Seals student record; transitions status to `Withdrawn`. | Student purged from active rosters; Transfer Certificate delivered to parent. |

---

### 5.5 Batch Class Examination Scheduling & Financial Fee Hold Gating

```mermaid
sequenceDiagram
    autonumber
    actor Coord as Exam Coordinator
    participant API as FastAPI Backend
    participant DB as PostgreSQL DB
    actor Accounts as Accounts Coordinator
    actor Student as Student
    actor Parent as Parent

    Coord->>API: POST /api/exams/batch-class-schedules (Class 8, "Term 1 Finals", 5 slots)
    API->>DB: Transactional INSERT into exam_schedules (batch_id='BATCH-CLASS8-TERM1', schedule_type='BATCH')
    DB-->>API: 200 OK (5 exam slots generated atomically)
    Student->>API: GET /api/exams/hall-tickets/{student_id}
    API->>DB: Query FeeDefaulter WHERE student_id=student_id
    alt Outstanding Fee Arrears Exist (exam_clearance == FALSE)
        API-->>Student: 403 Forbidden: "Financial Fee Hold Active. Please settle dues."
        API->>Parent: Notification: "Admit Card Locked: Outstanding Fee Milestone"
    else Fees Cleared OR Admin Clearance Override Granted
        API->>DB: SELECT schedules + hall_allocation + invigilator + seat_no
        DB-->>Student: Deliver Live Dynamic Admit Card Data with Verification QR Code
    end
```

| Step | Actor / System | Rule / Action Executed | System Output & State Transition |
| :---: | :--- | :--- | :--- |
| **Step 1** | Exam Coordinator | Schedules entire term series for class in single atomic batch request. | All subject slots written to DB with unique `batch_id` and `series_name`. |
| **Step 2** | Student Portal | Student attempts to view or download examination hall ticket. | Backend executes financial fee clearance audit against `FeeDefaulter`. |
| **Step 3** | Fee Hold Check | If student has overdue arrears without administrative waiver, hold is enforced. | HTTP 403 returned; student and parent alerted to resolve pending dues. |
| **Step 4** | Admit Card Issue | Upon fee settlement or admin clearance, hall ticket is dynamically rendered. | Student receives admit card with designated hall, seat number, and QR code. |

---

### 5.6 Four-Eye Staff Payroll Generation & LOP Deduction Clearance

```mermaid
sequenceDiagram
    autonumber
    actor Accounts as Accounts Coordinator (Maker)
    participant API as FastAPI Backend
    participant DB as PostgreSQL DB
    actor Admin as Principal / Super Admin (Checker)
    actor Teacher as Teacher / Staff Member

    Accounts->>API: POST /api/finance/payroll/batches/generate (Month: "November 2026")
    API->>DB: Query staff attendance & approved Loss of Pay (LOP) leaves
    API->>API: Calculate: Gross - (PF + PT + TDS + LOP Deductions) = Net Payable
    API->>DB: INSERT into payroll_batches (status='DRAFT_PENDING_APPROVAL')
    API->>Admin: High-Priority Notification: "November 2026 Payroll Ready for Authorization"
    Admin->>API: POST /api/finance/payroll/batches/{id}/authorize (Principal Digital Seal)
    API->>DB: UPDATE payroll_batches SET status='AUTHORIZED', authorized_by='Principal'
    API->>DB: Write Statutory Security Audit Log (Maker-Checker Verified)
    API->>Accounts: Notification: "Payroll Authorized - Ready for Bank Wire"
    Accounts->>API: POST /api/finance/payroll/batches/{id}/disburse
    API->>DB: UPDATE payroll_batches SET status='PAID'
    API->>Teacher: Dispatches Individual Digital Payslip to Teacher Portal
```

| Step | Actor / System | Rule / Action Executed | System Output & State Transition |
| :---: | :--- | :--- | :--- |
| **Step 1** | Accounts Coordinator | Initiates monthly payroll computation; system factors in approved LOP leaves. | Generates draft payroll batch with detailed deductions; status set to `DRAFT`. |
| **Step 2** | System Router | Enforces Four-Eye Principle; alerts Principal that high-value batch requires authorization. | Push notification dispatched to Principal dashboard with batch summary figures. |
| **Step 3** | Principal / Super Admin | Reviews payroll breakdown, audits LOP deductions, and applies executive sign-off. | Batch status transitions to `AUTHORIZED`; action stamped in `SecurityAuditLog`. |
| **Step 4** | Accounts Coordinator | Executes corporate bank disbursement wire and closes batch. | Status set to `PAID`; itemized digital payslips released to all staff dashboards. |

---

### 5.7 Administrative Override & Governance Cascade

```mermaid
sequenceDiagram
    autonumber
    actor Teacher as Class Teacher
    actor Student as Student / Parent
    participant API as FastAPI Backend
    participant DB as PostgreSQL DB
    actor Admin as Principal / Super Admin
    actor Parent as Parent

    Student->>API: Submits 4-day emergency medical leave application
    Teacher->>API: Rejects leave application ("Insufficient documentary evidence")
    API->>DB: UPDATE leave_requests SET status='Rejected'
    Parent->>Admin: Appeals to Principal with hospital admission certificate
    Admin->>API: POST /api/admin/student-leaves/{id}/override (Status: Approved, Notes: "Medical emergency confirmed")
    API->>DB: UPDATE leave_requests SET status='Approved', is_admin_override=TRUE, admin_notes='...'
    API->>DB: UPDATE attendance_records SET status='Leave', admin_override=TRUE (Across all 4 dates)
    API->>DB: UPDATE subject_attendance_entries SET status='Excused', rule_stipulation='PARENT_EXCUSED'
    API->>DB: INSERT into security_audit_logs (action_type='ADMIN_STUDENT_LEAVE_OVERRIDE')
    API->>Teacher: High-Priority Alert: "Leave decision overridden by Principal"
    API->>Parent: Notification: "Leave application approved by Principal via Executive Override"
    Note over Teacher,API: If Teacher attempts to re-reject: Returns HTTP 403 Forbidden
```

| Step | Actor / System | Rule / Action Executed | System Output & State Transition |
| :---: | :--- | :--- | :--- |
| **Step 1** | Frontline Action | Class teacher rejects student leave due to documentation delay. | Leave status marked `Rejected` in database. |
| **Step 2** | Executive Appeal | Parent presents certified documentation to Principal for emergency review. | Principal inspects case in Administrative Override console. |
| **Step 3** | Executive Override | Principal executes override; sets `is_admin_override=TRUE` with justification. | Attendance and period subject records automatically backfilled as `Excused`. |
| **Step 4** | Downstream Lockout | System locks record; prevents downstream teacher reversal (`403 Forbidden`). | Dual notification cascade alerts teacher and parent; logged in audit ledger. |

---

### 5.8 Inter-Coordinator Exam & Curriculum Pacing Sync (Academic $\times$ Exam $\times$ Teacher)

```mermaid
sequenceDiagram
    autonumber
    actor Teacher as Subject Teacher
    participant API as FastAPI Backend
    participant DB as PostgreSQL DB
    actor Acad as Academic Coordinator
    actor Exam as Exam Coordinator

    Teacher->>API: POST /api/teacher/curriculum/log-unit (Class 9-A, Physics: Unit 3 Complete)
    API->>DB: UPDATE curriculum_pacing SET completed_units=3, status='Lagging (2 Units Behind)'
    Acad->>API: GET /api/academic/pacing/audit
    API-->>Acad: Flag Class 9-A Physics syllabus lag (< 50% vs target)
    Acad->>API: POST /api/academic/exam-sync/request (Subject: Physics, Proposed: POSTPONE_EXAM)
    API->>DB: INSERT INTO exam_sync_requests (status='PENDING_MEETING')
    API->>Exam: High-Priority Notification: "Curriculum Lag Alert: Class 9-A Physics"
    Exam->>API: POST /api/academic/exam-sync/resolve (Resolution: "Rescheduled exam by 4 days")
    API->>DB: UPDATE exam_sync_requests SET status='RESOLVED'
    API->>DB: UPDATE exam_schedules SET exam_date='2026-11-28'
    API->>Teacher: Notification: "Physics Exam Postponed — Conduct Extra Remedial Session"
```

| Step | Actor / System | Rule / Action Executed | System Output & State Transition |
| :---: | :--- | :--- | :--- |
| **Step 1** | Subject Teacher | Checks off completed lesson units in Teacher Portal. | Persists directly to PostgreSQL `curriculum_pacing`; status recalculates. |
| **Step 2** | Academic Coordinator | Monitors pacing velocities; detects critical lag prior to examination series. | Dispatches inter-coordinator consultation request (`ExamSyncRequest`). |
| **Step 3** | Exam Coordinator | Reviews syllabus shortfall and selects resolution (*Postpone Exam* or *Trim Cut-Off*). | Atomic timetable adjustment executed; resolution notes recorded in audit ledger. |
| **Step 4** | System Notification | Alerts subject teacher and students of revised exam schedule. | Timetable and student admit cards automatically update with new date. |

---

### 5.9 Medical Re-Examination Lifecycle (Parent $\to$ Admin $\to$ Exam Coordinator)

```mermaid
sequenceDiagram
    autonumber
    actor Parent as Parent (Mobile)
    participant API as FastAPI Backend
    participant DB as PostgreSQL DB
    actor Admin as Principal / Super Admin
    actor Exam as Exam Coordinator
    actor Student as Student

    Parent->>API: POST /api/parent/re-exam/apply (Subject: Mathematics, Reason: Hospitalization, Doc: MedCert.pdf)
    API->>DB: INSERT INTO re_exam_requests (status='Pending Admin Review')
    API->>Admin: High-Priority Alert: "Medical Re-Exam Petition: Aarav Sharma"
    Admin->>API: POST /api/admin/re-exam/{id}/adjudicate (Action: APPROVED, Remarks: "Valid hospital discharge summary")
    API->>DB: UPDATE re_exam_requests SET status='Approved by Admin'
    API->>Exam: Notification: "Schedule Re-Exam: Aarav Sharma (Class 8-B Math)"
    Exam->>API: POST /api/exams/re-exam/{id}/schedule (Date: "2026-11-30", Venue: "Hall B", Invigilator: "Mr. Raman")
    API->>DB: UPDATE re_exam_requests SET status='Scheduled', schedule_id=...
    API->>Student: Deliver Dynamic Medical Re-Exam Admit Card
    API->>Parent: Notification: "Re-Exam Scheduled: 30 Nov in Hall B"
```

| Step | Actor / System | Rule / Action Executed | System Output & State Transition |
| :---: | :--- | :--- | :--- |
| **Step 1** | Parent | Submits re-exam petition with attached certified medical documentation. | Creates `ReExamRequest` record in `Pending Admin Review` status. |
| **Step 2** | Principal / Admin | Reviews documentary evidence and approves petition for scheduling. | Status transitions to `Approved by Admin`; alerts Exam Coordinator. |
| **Step 3** | Exam Coordinator | Allocates dedicated re-examination date, venue, and chief invigilator. | Status transitions to `Scheduled`; generates linked `ExamSchedule`. |
| **Step 4** | Student & Parent | Student portal generates updated medical re-exam admit card with QR code. | Real-time notification dispatched to parent mobile app. |

---

### 5.10 Live Classroom 4-Tier Gatekeeper & Automated Session Auto-Lock Workflow

```mermaid
sequenceDiagram
    autonumber
    actor Teacher as Teacher (Host)
    participant FE as Teacher Cockpit
    participant API as FastAPI Backend
    participant DB as PostgreSQL DB
    actor Student as Student (Candidate)
    actor Parent as Parent (Mobile)

    Teacher->>FE: Clicks "Start Live Class" (Subject: Math, Class 8-B)
    FE->>API: POST /api/livekit/rooms/start
    API->>DB: INSERT/UPDATE live_classes SET status='live', started_at=NOW() (T0)
    Note over API,DB: Room T0 clock locked into PostgreSQL
    alt Join within 0 to 10 Minutes (Elapsed <= 10m)
        Student->>API: POST /api/livekit/rooms/{name}/join
        API->>API: Elapsed = Now - T0 <= 10m
        API->>DB: UPSERT attendance_records (status='Present', teacher_override=FALSE)
        API-->>Student: Return admitted=TRUE, status='Present' (Green badge)
    else Join between 10 to 15 Minutes (10m < Elapsed <= 15m)
        Student->>API: POST /api/livekit/rooms/{name}/join
        API->>DB: UPSERT attendance_records (status='Late', minutes_late=Elapsed)
        API->>Teacher: Dispatches URGENT Notification: "Late Join: Student joined +12.5m"
        API-->>Student: Return admitted=TRUE, status='Late' (Amber badge)
    else Join between 15 to 20 Minutes (15m < Elapsed <= 20m)
        Student->>API: POST /api/livekit/rooms/{name}/join
        API->>DB: UPSERT attendance_records (status='Pending Gatekeeper')
        API->>Teacher: Dispatches CRITICAL Notification: "Gatekeeper Lobby Hold: Student"
        API-->>Student: Return admitted=FALSE, pending_gatekeeper=TRUE (Lobby Hold Screen)
        alt Teacher Admits Student
            Teacher->>API: POST /api/teacher/live-classes/{id}/attendance/{rec_id}/override (Status: Critical)
            API->>DB: UPDATE attendance_records SET status='Critical (Too Late)', teacher_override=TRUE
            API-->>Student: Next poll admits to live room with Critical status stamp
        else Teacher Rejects Student
            Teacher->>API: POST /api/teacher/live-classes/{id}/attendance/{rec_id}/override (Status: Absent)
            API->>DB: UPDATE attendance_records SET status='Absent', teacher_override=TRUE
            API-->>Student: Next poll disconnects with Absent lock reason
        end
    else Join after 20 Minutes (Elapsed > 20m) OR Auto-Lock Triggered
        opt Teacher manual or scheduled lock
            Teacher->>API: POST /api/teacher/live-classes/{id}/auto-lock
        end
        Student->>API: POST /api/livekit/rooms/{name}/join
        API->>DB: UPSERT attendance_records (status='Absent')
        API->>Parent: Dispatches CRITICAL Alert: "Live Class Entry Locked (>20m). Marked Absent."
        API-->>Student: Return admitted=FALSE, locked=TRUE ("Session Locked (>20m threshold).")
    end
```

| Step | Actor / System | Rule / Action Executed | System Output & State Transition |
| :---: | :--- | :--- | :--- |
| **Step 1** | Teacher | Launches live online lecture room from Teacher Portal. | PostgreSQL stamps `LiveClass.started_at` ($T_0$); sets room status to `live`. |
| **Step 2** | Tier 1 (0–10m) | Student connects within 10 minutes of session start. | Auto-verified as `Present`; attendance record written to database and synced to SIS. |
| **Step 3** | Tier 2 (10–15m) | Student joins between 10–15 minutes into class. | Auto-flagged as `Late`; alert dispatched to teacher with quick override options. |
| **Step 4** | Tier 3 (15–20m) | Student joins between 15–20 minutes into class. | Placed in `Pending Gatekeeper` lobby; teacher must explicitly click **Allow** or **Deny**. |
| **Step 5** | Tier 4 (>20m) | Student joins >20 minutes late or room is locked. | Entry locked (`admitted: false, locked: true`); marked `Absent`; critical alert to parent. |

---

### 5.11 Four-Eye Payroll Audit Revision & Slip Recalculation Loop

```mermaid
sequenceDiagram
    autonumber
    actor Accounts as Accounts Coordinator (Maker)
    participant API as FastAPI Backend
    participant DB as PostgreSQL DB
    actor Admin as Principal / Super Admin (Checker)
    actor Teacher as Faculty Member

    Accounts->>API: POST /api/finance/payroll/batches/generate (Month: "November 2026")
    API->>DB: Query LOP days & compute initial batch (gross_total, deductions, net_payable)
    API->>DB: INSERT INTO payroll_batches (status='DRAFT_PENDING_APPROVAL')
    API->>Admin: Alert: "Payroll Batch Ready for Executive Audit"
    Admin->>API: Reviews batch in Executive Pulse; discovers LOP discrepancy for 1 teacher
    Admin->>API: POST /api/finance/payroll/batches/{id}/request-revision (Remarks: "Verify medical certificate for Teacher X LOP")
    API->>DB: UPDATE payroll_batches SET status='UNDER_REVISION', audit_comments='...'
    API->>Accounts: Alert: "Payroll Batch Returned for Revision by Principal"
    Accounts->>API: PATCH /api/finance/payroll/slips/{slip_id} (loss_of_pay_days=0, loss_of_pay_deduction=0.0)
    API->>DB: Recalculate slip: gross, total_deductions, net_salary
    API->>DB: Aggregate all active slips -> Recalculate batch gross_total, total_deductions, net_payable
    Accounts->>API: POST /api/finance/payroll/batches/{id}/resubmit
    API->>DB: UPDATE payroll_batches SET status='SUBMITTED_FOR_AUDIT'
    API->>Admin: Alert: "Revised Payroll Batch Resubmitted for Authorization"
    Admin->>API: POST /api/finance/payroll/batches/{id}/authorize (Principal Digital Seal)
    API->>DB: UPDATE payroll_batches SET status='AUTHORIZED', authorized_by='Principal'
    Accounts->>API: POST /api/finance/payroll/batches/{id}/disburse
    API->>DB: UPDATE payroll_batches SET status='DISBURSED'
    API->>Teacher: Releases Updated Individual Payslip to Teacher Portal
```

| Step | Actor / System | Rule / Action Executed | System Output & State Transition |
| :---: | :--- | :--- | :--- |
| **Step 1** | Accounts Coordinator | Compiles initial monthly draft batch with LOP calculations; submits for review. | Status set to `DRAFT_PENDING_APPROVAL`; figures visible in Principal Executive Pulse. |
| **Step 2** | Principal (Checker) | Inspects payslip itemizations; identifies discrepancy; requests revision. | Batch transitions to `UNDER_REVISION`; audit comments recorded. |
| **Step 3** | Accounts (Maker) | Modifies specific payslip via `PATCH /payroll/slips/{id}` (adjusts LOP/TDS/allowances). | Slip net salary recalculates; parent batch totals automatically updated. |
| **Step 4** | Accounts (Maker) | Resubmits revised batch to Administration (`POST /payroll/batches/{id}/resubmit`). | Batch status transitions to `SUBMITTED_FOR_AUDIT`; Principal re-notified. |
| **Step 5** | Principal (Checker) | Authorizes validated batch; Accounts Coordinator executes bank disbursement wire. | Status transitions to `AUTHORIZED` then `DISBURSED`; individual payslips unlocked. |

---

### 5.12 Universal Staff Escalation & Admin Directive Assignment Loop

```mermaid
sequenceDiagram
    autonumber
    actor Staff as Coordinator / Teacher
    participant UI as EscalateToAdminButton
    participant API as FastAPI Backend
    participant DB as PostgreSQL DB
    actor Admin as Principal / Super Admin
    actor Target as Assigned Coordinator / Teacher

    Staff->>UI: Clicks "Escalate to Admin" (Selects Preset / Reason, Priority: Red/Orange)
    UI->>API: POST /api/admin/escalations (source_role, escalation_type, entity_ref)
    API->>DB: INSERT INTO triage_alerts (category='escalations', resolved=FALSE)
    API->>Admin: Dispatches High-Priority Notification to Admin Escalations Inbox
    Admin->>API: POST /api/admin/triage/{alert_id}/assign-task (target_role, instruction)
    API->>DB: INSERT INTO admin_tasks (assigned_to_role=target_role)
    API->>DB: UPDATE triage_alerts SET assigned_task_id=task.id, assigned_to_role=target_role
    API->>Target: Notification + Directive appears in AssignedDirectivesPanel
    Target->>API: Completes assigned AdminTask
    API->>DB: UPDATE admin_tasks SET status='Completed' -> Auto-resolves linked TriageAlert
```

| Step | Actor / System | Rule / Action Executed | System Output & State Transition |
| :---: | :--- | :--- | :--- |
| **Step 1** | Staff / Coordinator | Triggers `EscalateToAdminButton` (or `POST /api/remedial/{id}/escalate`). | Persists `TriageAlert` (`category='escalations'`) with `source_role` and `entity_ref`; alerts Admin. |
| **Step 2** | Principal / Admin | Reviews escalation in Priority Triage Inbox and assigns directive to a target role. | Creates `AdminTask` linked via `assigned_task_id` on `TriageAlert`. |
| **Step 3** | Target Role | Views directive in `AssignedDirectivesPanel` and executes resolution. | Completing the task automatically resolves the parent `TriageAlert`. |

---

### 5.13 Hybrid Module Gating, Grading Policy Moderation & PDC/PO Financial Workflows

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Principal / Super Admin
    participant API as FastAPI Backend
    participant DB as PostgreSQL DB
    actor Exam as Exam / Academic Coord
    actor Accounts as Accounts Coordinator

    Admin->>API: PATCH /api/admin/modules/campus_ops (enabled=TRUE)
    API->>DB: UPDATE school_module_configs SET enabled=TRUE
    Admin->>API: PUT /api/admin/grading-policies (class_group='Classes 6-8', max_grace=3, max_cohort_pct=5.0)
    API->>DB: UPSERT grading_moderation_policies
    Exam->>API: POST /api/exams/schedules/{id}/trim-portion (locked_portion_summary)
    API->>DB: UPDATE exam_schedules SET portion_locked=TRUE, academic_clearance=TRUE
    Exam->>API: POST /api/exams/{exam_id}/apply-moderation (raw_marks -> moderation_delta + grace_marks)
    API->>DB: Enforce GradingModerationPolicy guardrails & persist moderated marks
    Accounts->>API: POST /api/finance/pdc/{id}/clear (or /bounce with bounce_fine)
    Accounts->>API: POST /api/finance/purchase-orders/{po_id}/issue (after Admin approval)
    API->>DB: Update PDC / PO ledger & export Tally XML (/api/finance/export/tally-xml)
```

| Step | Actor / System | Rule / Action Executed | System Output & State Transition |
| :---: | :--- | :--- | :--- |
| **Step 1** | Principal / Admin | Toggles hybrid modules (`SchoolModuleConfig`) and configures `GradingModerationPolicy`. | Dynamically activates/holds wings (`/campus_ops`) and locks class-tier grading guardrails. |
| **Step 2** | Academic & Exam | Academic trims/locks exam portion (`portion_locked=TRUE`); Exam applies guardrailed moderation. | Exam papers align to taught units; cohort moderation remains within Principal limits. |
| **Step 3** | Accounts & Admin | Tracks PDC clear/bounce fines, settles Admin-approved POs, and exports Tally XML. | Full statutory financial reconciliation across fees, cheques, and campus store POs. |

---

## 6. UI/UX Screen Checklist (Figma Design Specifications)

| Portal / Module | Primary Device | Core Screens Required in Figma |
| :--- | :--- | :--- |
| **Super Admin / Principal Console** | Web (Desktop 1080p+) | 1. **Priority Command Center & Escalations Inbox** (Red/Orange/Green Triage + Assign-to-Task Modal)<br>2. **Hybrid Module Entitlements Matrix** (`SchoolModuleConfig` Enable/Hold Toggles)<br>3. **Grading & Moderation Policy Configurator** (Class-Tier Pass %, Grace Marks, Cohort Limits)<br>4. **Single-Pass & Bulk CSV SIS Onboarding Modal** (`BulkCsvModal` for Students & Routes)<br>5. **Administrative Override Console & Payroll Checker** (Slip Revision Request & Sign-Off)<br>6. **Exit Clearance & Rollback Vault** (Dynamic `#TC-xxxx-REG` + Revert to Active) |
| **Academic Coordinator Portal** | Web (Desktop/Laptop) | 1. **Curriculum Pacing Matrix & Study Materials Vault** (`StudyMaterialsVault` + Verification)<br>2. **Timetable Builder & Academic Calendar** (`TimetableBuilder` + `AcademicCalendarView`)<br>3. **Inter-Coordinator Exam Sync & Portion Lock Modal** (Trim Portion & Lock Summary)<br>4. **PTM Faculty Attendance Audit & Teacher Substitution Recommender** |
| **Exam Coordinator Portal** | Web (Desktop/Laptop) | 1. **Atomic Batch Class Exam Scheduler** (Portion-Locked Schedule Integration)<br>2. **Moderation Analytics & Guardrailed Gradebook** (Raw vs Grace vs Cohort Moderation)<br>3. **Dynamic Surveillance Cockpit** (Local MediaPipe Proctoring + Proctor Analysis Sheet)<br>4. **Dynamic Admit Card Generator, Financial Hold & Medical Re-Exam Board** |
| **Accounts Coordinator Portal** | Web (Desktop/Laptop) | 1. **Institutional Fee Structure & 3-Tier Fee Aging Ledger**<br>2. **Post-Dated Cheque (PDC) Clear/Bounce Manager** (`PostDatedCheque` + Bounce Fines)<br>3. **Purchase Order (PO) & Store Expenditure Settlement Queue** + **Tally XML Export**<br>4. **Monthly Staff Payroll Engine & Payslip Line-Item Revision Drawer** (`PATCH /payroll/slips/{id}`) |
| **Admissions Coordinator Portal** | Web (Desktop/Laptop) | 1. **24/7 AI Chatbot Ingestion CRM** (Live Lead Triage & Qualification Funnel)<br>2. **Scheduled Follow-Up Queue Card** (`AdmissionFollowup` Reminder Queue & Call Outcomes)<br>3. **Single-Click SIS Conversion Modal** (Sibling Discount 15%, Bus Route, Auto-Invoice)<br>4. **Secondary Student Dossier Form** (Emergency Contacts, Languages, Ambitions) |
| **Operation Coordinator & Campus Ops** | Web (Desktop/Laptop) | 1. **Library Books & Loan Circulation Desk** (`LibraryBook`, `LibraryLoan`, Bulk CSV)<br>2. **Visitor & Early-Pickup Gate Pass Console** (`VisitorGatePass` Badge `GP-xxxx`)<br>3. **Campus Ops Tasks & Escalate-to-Admin Drawer** (Module-Gated via `SchoolModuleConfig`) |
| **Transport & Inventory Wings (Hybrid)**| Web (Desktop/Laptop) | 1. **Fleet Compliance & Driver Verification Board** (RTO, Insurance, PSV, PCC, Medical)<br>2. **Parent Transport Change Request Queue** (`ParentTransportChangePanel`)<br>3. **Store Kit Issuance & Teacher Equipment Queue** (`StudentKitIssue`, `TeacherEquipmentRequest`) |
| **Teacher Portal** | Web (Desktop/Laptop) | 1. **Scoped Teacher Cockpit** (Class Teacher vs Subject Teacher via `/me/scope` + Day Timetable)<br>2. **Live Lecture 4-Tier Gatekeeper Cockpit** (Allow Critical / Deny Absent / Auto-Lock)<br>3. **Multi-Page SpeedGrader Studio & Missing HW Reminder Trigger**<br>4. **Remedial Excuse/Escalate Controls & Universal Escalate-to-Admin Modal** |
| **Student Portal** | Web (Desktop/Laptop) | 1. **Student Home Dashboard & Study Materials Vault**<br>2. **Live Classroom Cockpit with Gatekeeper Lobby & Session Lock Screen**<br>3. **Dynamic Admit Card Modal & Online Exam Modal** (Local MediaPipe Proctoring)<br>4. **Multi-Page Homework Vault & Secondary Profile Form** |
| **Parent Application** | Mobile App (Android/iOS) | 1. **Parent Home Dashboard** (Moving Banner Sliders & Multi-Student Switcher)<br>2. **High-Signal Alert Center** (Morning Absence, Missing HW Reminders, Gatekeeper Lockout)<br>3. **Dynamic Child Admit Card, Medical Re-Exam Petition & Transport Change Request**<br>4. **PTM Closed-Loop Modal & Authentic QR Code Fee Checkout** |
| **Cross-Cutting Global** | All Devices / Portals | 1. **In-App Notification Center** (Sound Alerts, Unread Badges, Action Deep-Links)<br>2. **Navbar Self-Service Change Password Modal** (`/api/auth/change-password`)<br>3. **Dynamic ClockProvider Ticker** (30-Second Timetable & Exam Lifecycle Clock) |

---

## 7. Recommended Technology Stack & Architecture

| Architecture Layer | Production Technology | Operational Role & Justification |
| :--- | :--- | :--- |
| **Web Frontend** | Next.js 14/16 (React 18/19) | Server-Side Rendering (SSR) for blazing initial loads + Client components for high-density administrative dashboards. |
| **Mobile Application** | React Native (Expo) + TypeScript | Cross-platform iOS/Android parent app sharing data types, schemas, and API contracts with the web frontend. |
| **Language & Typing** | TypeScript (Strict Mode) | Full compile-time type safety across all 8 portals (0 errors on `tsc --noEmit`). |
| **Styling & Icons** | Tailwind CSS + Lucide React | Institutional design tokens with responsive grid layouts, high-contrast badges, and micro-interactions. |
| **Backend API** | FastAPI (Python 3.11+) | Monolithic asynchronous ASGI runtime handling SIS, Attendance, Fees, Academic, and Exams endpoints with high concurrency. |
| **Primary Database** | PostgreSQL 15+ (`asyncpg`) | Enterprise relational database with ACID compliance, JSON column indexing, foreign keys, and CHECK constraints. |
| **ORM & Concurrency** | SQLAlchemy 2.0 Async | Single-pass JOIN queries paired with pessimistic database row locks (`SELECT ... FOR UPDATE`) to eliminate race conditions. |
| **Live Video & Audio** | LiveKit WebRTC Server & SDK | Embedded in-browser live classrooms, screen sharing, automatic cloud recording, and attendance webhooks. |
| **Dynamic Timekeeping** | Centralized `ClockProvider` | Reactive simulation hook with 30-second ticker aligning class timetables, period switches, and exam lifecycles. |
| **Real-Time Notification** | In-App WebSocket + Web Audio | Targeted role & user-id dispatching with live sound chimes, unread count badges, and deep-link action navigation. |
| **Security & Auth** | HMAC-SHA256 Signed Tokens | Scoped role verification headers (`X-User-Role`, `X-User-Id`) with strict router-level authorization guards. |
| **Financial Ledger Engine**| `fee-ledger.ts` + `authentic-qr.tsx`| Real-time bank reconciliation, counter POS collection guards, and dynamic QR code generation. |
| **Artificial Intelligence** | Google Gemini 1.5/2.0 Flash Vision | Multimodal diagram inspection, student notebook OCR analysis, remedial sprint generation, and Socratic chatbot. |
| **Compliance & Storage** | S3-Compatible Encrypted Vault | Cloudflare R2 / AWS S3 for zero-egress storage of homework uploads, evaluated PDFs, and transfer certificates. |

---

## 8. Phased Implementation Roadmap

| Phase / Milestone | Timeline | Core Deliverables & Production Gates | Status |
| :--- | :--- | :--- | :---: |
| **Milestone 1: Core SIS, Security & Governance** | Weeks 1–5 | • Cryptographic Role-Based Auth (HMAC tokens + scoped role guards)<br>• Central Student Information System (SIS) Profile Engine<br>• Admin-Only Document Vault security lockdown<br>• Admissions CRM Inquiry Funnel & Sibling Linking (15% waiver)<br>• 3-Tier Fee Aging Ledger & Counter Cashier Modal with overpayment guards<br>• Staff Payroll Engine with Four-Eye Principal Authorization<br>• Dual-Signature Student Exit / Transfer Certificate (TC) Clearance | **Completed** |
| **Milestone 2: Classroom, Grading, Exams & App** | Weeks 6–10 | • Live Online Classes via embedded LiveKit WebRTC cluster<br>• 10-Minute Automated Attendance Engine via webhooks<br>• Period-Wise Granular Subject Attendance Ledger with leave sync<br>• Student Homework Upload with mobile camera compression<br>• Teacher SpeedGrader Studio with browser-based canvas annotations<br>• Atomic Batch Class Examination Scheduling & Dynamic Admit Cards<br>• Parent Mobile Portal with Moving Banner Sliders & Bus Radar<br>• PTM Slot Concurrency Row Locks (`SELECT ... FOR UPDATE`) | **Completed** |
| **Milestone 3: Cross-Role Hardening & Live Pilot**| Weeks 11–14 | • Atomic Single-Pass SIS Onboarding (`_next_sequential_roll_no` + Milestone Seeding)<br>• Automated Morning Absence Alert with Excused Leave Deep-Link<br>• Homework Dual Notification Fan-Out to Students and Parents<br>• Conflict-Free Substitution Proxy Timetable Injection<br>• Financial Fee Hold Gating on Admit Cards & Bank Reconcile Auto-Settlement<br>• Admin Red/Orange/Green Priority Action Triage Engine & Administrative Override Engine<br>• Inter-Coordinator Exam & Curriculum Pacing Sync Protocol (`ExamSyncRequest`)<br>• Medical Re-Examination Lifecycle (`ReExamRequest`) & PTM Closed-Loop Notes<br>• 4-Tier Live WebRTC Gatekeeper & Auto-Lock Engine (`T0` Telemetry)<br>• Four-Eye Payroll Audit Revision Loop (`PATCH /payroll/slips/{id}`) & Exit Clearance Rollback | **Completed** |
| **Milestone 4: Hybrid Modularity & Escalations** | Weeks 15–18 | • Hybrid School Module Feature Gating (`SchoolModuleConfig`: 7 toggleable wings)<br>• Consolidated `operation_coordinator` Portal & Shared `/campus_ops` Wing (Library & Gate Pass)<br>• Universal Staff Escalation System (`POST /api/admin/escalations`) & Triage-to-Task Delegation<br>• Role Complexity Reduction (`TeacherClassAssignment` Class vs Subject Teacher Scoping)<br>• Exam Portion Lock & Trim (`portion_locked`), Hardened Exam RBAC & `GradingModerationPolicy`<br>• Local MediaPipe AI Proctoring Assets & Proctor Analysis Sheets<br>• Post-Dated Cheques (`PostDatedCheque`), PO Settlement Flow & Tally XML Export<br>• Modular Transport Compliance & Store Kit/Equipment Extensions<br>• Timetable Builder, Study Materials Vault, Bulk CSV Onboarding & Self-Service Password Reset | **Active Baseline** |

---

## Document Sign-Off & Architectural Verification
- **Lead System Architect**: Approved & Synchronized
- **Lead Backend Architect**: Approved & Synchronized
- **Database Optimizer**: Approved & Synchronized
- **Lead Frontend Developer**: Approved & Synchronized
- **Codebase Archaeologist**: Verified & Drift Cleared
- **Head of Product**: Approved & Synchronized
