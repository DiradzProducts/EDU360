"""
Generate updated ABOUT_EDU360.docx and PRD Word Documents
Synchronized with Production Architecture v3.0 (Cross-Role Synchronizations, 8 Canonical Roles,
Morning Absence Alerts, Homework Dual Fan-Out, Substitution Proxy Routing, Atomic SIS Onboarding,
Financial Fee Hold on Admit Cards, Bank Reconcile Settlement, and ClockProvider).
"""

import os
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls

def set_cell_background(cell, fill_hex):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    tcPr.append(shd)

def set_cell_margins(cell, top=100, bottom=100, left=140, right=140):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = parse_xml(
        f'<w:tcMar {nsdecls("w")}>'
        f'<w:top w:w="{top}" w:type="dxa"/>'
        f'<w:bottom w:w="{bottom}" w:type="dxa"/>'
        f'<w:left w:w="{left}" w:type="dxa"/>'
        f'<w:right w:w="{right}" w:type="dxa"/>'
        f'</w:tcMar>'
    )
    tcPr.append(tcMar)

def add_heading(doc, text, level):
    h = doc.add_heading(text, level=level)
    h.paragraph_format.keep_with_next = True
    if level == 1:
        h.paragraph_format.space_before = Pt(16)
        h.paragraph_format.space_after = Pt(6)
        for r in h.runs:
            r.font.name = 'Calibri'
            r.font.size = Pt(16)
            r.font.bold = True
            r.font.color.rgb = RGBColor(0x1E, 0x3A, 0x8A)
    elif level == 2:
        h.paragraph_format.space_before = Pt(12)
        h.paragraph_format.space_after = Pt(4)
        for r in h.runs:
            r.font.name = 'Calibri'
            r.font.size = Pt(13)
            r.font.bold = True
            r.font.color.rgb = RGBColor(0x02, 0x84, 0xC7)
    elif level == 3:
        h.paragraph_format.space_before = Pt(8)
        h.paragraph_format.space_after = Pt(2)
        for r in h.runs:
            r.font.name = 'Calibri'
            r.font.size = Pt(11)
            r.font.bold = True
            r.font.color.rgb = RGBColor(0x33, 0x41, 0x55)
    return h

def add_callout(doc, title, text, bg_hex="F0FDF4", border_hex="16A34A"):
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = tbl.cell(0, 0)
    set_cell_background(cell, bg_hex)
    set_cell_margins(cell, top=120, bottom=120, left=180, right=180)
    
    tcPr = cell._tc.get_or_add_tcPr()
    borders = parse_xml(
        f'<w:tcBorders {nsdecls("w")}>'
        f'<w:top w:val="none"/>'
        f'<w:left w:val="single" w:sz="36" w:space="0" w:color="{border_hex}"/>'
        f'<w:bottom w:val="none"/>'
        f'<w:right w:val="none"/>'
        f'</w:tcBorders>'
    )
    tcPr.append(borders)
    
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(2)
    run_t = p.add_run(f"📌 {title}\n")
    run_t.bold = True
    run_t.font.name = 'Calibri'
    run_t.font.size = Pt(10)
    run_t.font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)
    
    run_b = p.add_run(text)
    run_b.font.name = 'Calibri'
    run_b.font.size = Pt(9.5)
    run_b.font.color.rgb = RGBColor(0x33, 0x41, 0x55)
    
    doc.add_paragraph().paragraph_format.space_after = Pt(3)

def format_table(table, col_widths, headers, data, header_bg="1E3A8A"):
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    hdr_cells = table.rows[0].cells
    for i, title in enumerate(headers):
        hdr_cells[i].text = title
        set_cell_background(hdr_cells[i], header_bg)
        set_cell_margins(hdr_cells[i], top=100, bottom=100, left=120, right=120)
        for r in hdr_cells[i].paragraphs[0].runs:
            r.font.name = 'Calibri'
            r.font.size = Pt(10)
            r.font.bold = True
            r.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)

    for row_idx, row_data in enumerate(data):
        row_cells = table.add_row().cells
        bg_color = "F8FAFC" if row_idx % 2 == 1 else "FFFFFF"
        for col_idx, cell_value in enumerate(row_data):
            row_cells[col_idx].text = str(cell_value)
            set_cell_background(row_cells[col_idx], bg_color)
            set_cell_margins(row_cells[col_idx], top=80, bottom=80, left=100, right=100)
            for r in row_cells[col_idx].paragraphs[0].runs:
                r.font.name = 'Calibri'
                r.font.size = Pt(9.5)
                r.font.color.rgb = RGBColor(0x1E, 0x29, 0x3B)

    for row in table.rows:
        for idx, width in enumerate(col_widths):
            row.cells[idx].width = Inches(width)

def generate_doc():
    doc = docx.Document()
    
    # Page Margins
    for sec in doc.sections:
        sec.top_margin = Inches(0.8)
        sec.bottom_margin = Inches(0.8)
        sec.left_margin = Inches(0.8)
        sec.right_margin = Inches(0.8)

    # Document Header Box
    tbl_title = doc.add_table(rows=1, cols=1)
    tbl_title.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = tbl_title.cell(0, 0)
    set_cell_background(cell, "0F172A")
    set_cell_margins(cell, top=200, bottom=200, left=240, right=240)
    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r1 = p.add_run("PRODUCT REQUIREMENTS DOCUMENT (PRD)\n")
    r1.font.name = 'Calibri'
    r1.font.size = Pt(18)
    r1.font.bold = True
    r1.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)

    r2 = p.add_run("EDU360 — K–12 Institutional Management, Live Education & Unified SIS Ecosystem\n")
    r2.font.name = 'Calibri'
    r2.font.size = Pt(13)
    r2.font.bold = True
    r2.font.color.rgb = RGBColor(0x38, 0xBD, 0xF8)

    r3 = p.add_run("Document Version: 4.0 (Hybrid Modular Architecture Baseline) | Platforms: Core & Modular Hybrid Portals (Web & Mobile)")
    r3.font.name = 'Calibri'
    r3.font.size = Pt(10)
    r3.font.color.rgb = RGBColor(0x94, 0xA3, 0xB8)

    doc.add_paragraph().paragraph_format.space_after = Pt(8)

    # 1. Executive Summary & Product Vision
    add_heading(doc, "1. Executive Summary & Product Vision", level=1)
    p = doc.add_paragraph(
        "EDU360 is an enterprise-grade, cloud-native Educational Operating System & Student Outcomes Platform engineered for K–12 institutions. "
        "Traditional School ERPs operate as disconnected, static digital registers that spam users with notifications and leave leadership blind to operational risks. "
        "EDU360 functions as a Unified Hybrid Action & Intelligence System connecting Administration, Core Coordinators, Modular Operations Wings "
        "(Operation Coordinator, Campus Ops, Transport, Inventory/Store), Teachers, Parents, and Students around six core principles:"
    )
    p.paragraph_format.space_after = Pt(4)

    p1 = doc.add_paragraph()
    r = p1.add_run("1. Actionable Management Intelligence & Universal Escalation Loop: ")
    r.bold = True
    p1.add_run("Highlights what needs attention today via a Red / Orange / Green Priority Triage Engine, 100% DB-Aggregated Executive Pulse, and a Universal Staff Escalation System (POST /api/admin/escalations) routing staff exceptions to Principal and assigning tracked AdminTask directives back to target roles.")

    p2 = doc.add_paragraph()
    r = p2.add_run("2. Hybrid Modular Architecture & Reduced Role Complexity: ")
    r.bold = True
    p2.add_run("Schools dynamically toggle institutional wings via SchoolModuleConfig (admissions_crm, finance, exams, lms, transport, inventory, campus_ops). Front-office Library, Visitor Gate-Pass, and Ops Tasks are consolidated into Operation Coordinator (/operation_coordinator) and Campus Ops (/campus_ops), while Teachers are cleanly scoped by Class Teacher vs Subject Teacher (TeacherClassAssignment).")

    p3 = doc.add_paragraph()
    r = p3.add_run("3. Outcome-Oriented Parent Involvement & Tri-Directional Communications: ")
    r.bold = True
    p3.add_run("Eliminates spam via an anti-spam moving-slider dashboard on mobile for routine updates, coupled with a shared Student Focus Table, multi-student family profile switching, and high-signal alerts (morning absence warnings, missing homework reminders, remedial excuses/escalations, and late join gatekeeper alerts).")

    p4 = doc.add_paragraph()
    r = p4.add_run("4. Zero Extra Burden for Teachers & Real T0 Telemetry: ")
    r.bold = True
    p4.add_run("Automated WebRTC attendance via a real-time 4-Tier Gatekeeper & Auto-Lock engine calculated against true PostgreSQL class start timestamps (T0) (<=10m Present, 10-15m Late, 15-20m Gatekeeper Lobby, >20m Auto-Lock Absent).")

    p5 = doc.add_paragraph()
    r = p5.add_run("5. Deterministic Time-Alignment & Governance-First Security: ")
    r.bold = True
    p5.add_run("Centralized ClockProvider simulation engine, HMAC-SHA256 tokens, hardened exam RBAC guards, configurable Grading & Moderation Policies (GradingModerationPolicy), Portion Lock exam sync, four-eye payroll revision loops (PATCH /api/finance/payroll/slips/{id}), and pessimistic row locking.")

    p6 = doc.add_paragraph()
    r = p6.add_run("6. Zero-Disruption Atomic SIS Onboarding & Reversible Exit Lifecycle: ")
    r.bold = True
    p6.add_run("Single-pass and Bulk CSV onboarding, live FeeDefaulter verification on student exits, dynamic SHA-256 certificates, and Administrative Rollback (DELETE /api/admin/exit-clearances/{id}) restoring student status to Active.")

    # 2. Platform Strategy
    add_heading(doc, "2. Platform Strategy & Multi-Portal Architecture (Hybrid Model)", level=1)
    p = doc.add_paragraph("EDU360 follows a Hybrid Modular Role Strategy combining Core Institutional Portals with Configurable Operations Wings controlled by SchoolModuleConfig:")
    
    strat_headers = ["User Role", "Route / Portal", "Primary Platform", "Secondary Platform", "Operational Rationale"]
    strat_widths = [1.3, 1.2, 1.3, 1.2, 2.2]
    strat_data = [
        ["Super Admin / Principal", "/admin", "Web App (Desktop 1080p+)", "Core (Always On)", "Live DB Executive Pulse, Universal Escalations Inbox, Hybrid Module Toggles, Grading Policies, Bulk CSV, and Overrides/Rollbacks."],
        ["Academic Coordinator", "/academic_coordinator", "Web App (Desktop/Laptop)", "Core (Always On)", "Curriculum pacing audit, Exam Sync & Portion Lock/Trim, Timetable Builder, Study Materials Vault, and teacher substitutions."],
        ["Exam Coordinator", "/exam_coordinator", "Web App (Desktop/Laptop)", "Core (Always On)", "Atomic batch class exam scheduling, hardened RBAC paper vault, Moderation Analytics, MediaPipe proctoring, and admit cards."],
        ["Accounts Coordinator", "/accounts_coordinator", "Web App (Desktop/Laptop)", "Core (Always On)", "3-tier fee aging, counter & UPI payments, PDC clear/bounce lifecycle, PO/Store settlement, Tally XML export, and Payroll Slip Revision."],
        ["Admissions Coordinator", "/admissions_coordinator", "Web App (Desktop/Laptop)", "Core / Module-Gated", "24/7 AI chatbot lead CRM, relational follow-up queue (AdmissionFollowup), and 1-click atomic SIS conversion with 15% sibling waiver."],
        ["Operation Coordinator", "/operation_coordinator", "Web App (Desktop/Laptop)", "Hybrid Consolidated", "Consolidated front-office desk managing Library Books/Loans, Visitor & Early-Pickup Gate Passes, and Campus Ops Tasks."],
        ["Campus Ops / Transport / Store", "/campus_ops, /transport_coordinator, /inventory_coordinator", "Web App (Desktop/Laptop)", "Hybrid Modular Wings", "Module-gated wings for shared library/gatepass, fleet RTO/driver compliance, student kit billing, and teacher equipment requests."],
        ["Teachers", "/teacher", "Web App (Desktop/Laptop)", "Core (Always On)", "Scoped by Class Teacher vs Subject Teacher (TeacherClassAssignment); hosts LiveKit 4-Tier Gatekeeper, SpeedGrader, and Remedial escalation."],
        ["Parents", "/parent", "Mobile App (Android / iOS)", "Core (Always On)", "Multi-child family switching, anti-spam slider, UPI QR payments, PTM booking, medical re-exams, and transport change requests."],
        ["Students (Secondary)", "/student", "Web App (Desktop/Laptop)", "Core (Always On)", "LiveKit classes with gatekeeper lobby, Study Materials Vault, dynamic admit cards, MediaPipe proctored exams, and multi-page homework."]
    ]
    t = doc.add_table(rows=1, cols=5)
    format_table(t, strat_widths, strat_headers, strat_data, header_bg="1E3A8A")

    # 3. User Roles & Permission Matrix
    add_heading(doc, "3. User Roles & Permission Matrix (RBAC & Governance)", level=1)
    add_callout(doc, "Strict Document Security & Administrative Override Rule", 
                "1. Official student documents in the Student Information System (SIS) can ONLY be uploaded, edited, or replaced by Administration. Teachers, Parents, and Students have strictly View/Download-Only access.\n"
                "2. The Administrative Override Engine grants Principal/Super Admin ultimate executive authority over student leaves, institutional SLAs, exam moderation, and fee overrides. When an executive override is stamped (is_admin_override=True), downstream roles (Teachers/Coordinators) are locked out (403 Forbidden) from reversing the action.\n"
                "3. Secondary Profile Lock: Only authenticated students (role='student') may edit their secondary extracurricular profile and 2nd guardian emergency details.")

    rbac_headers = ["Module / Capability", "Principal / Admin", "Academic Coord.", "Exam Coord.", "Accounts Coord.", "Admissions Coord.", "Teacher", "Student", "Parent"]
    rbac_widths = [1.6, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7]
    rbac_data = [
        ["Priority Triage & Tasks", "Full (Exec)", "View/Act", "View/Act", "View/Act", "View/Act", "None", "None", "None"],
        ["SIS Document Vault Control", "Full (Lock)", "View Only", "View Only", "View Only", "View Only", "View Only", "View Only", "View Only"],
        ["Administrative Override Engine", "Full (Bypass)", "None", "None", "None", "None", "None", "None", "None"],
        ["Atomic SIS Onboarding", "Full (Audit)", "Auto-Roster", "Auto-Roster", "Auto-Invoice", "1-Click Convert", "Auto-Roster", "View Profile", "Multi-Child"],
        ["Sibling 15% Fee Waiver", "Full (Audit)", "None", "None", "Auto-Invoice", "Apply Link", "None", "None", "Verify Link"],
        ["Batch Exam Scheduling & Hall Alloc.", "Full (Audit)", "Sync Pacing", "Full (Batch)", "Fee Clearance", "None", "View Duty", "View Admit", "View Admit"],
        ["Financial Fee Hold on Admit Cards", "Override Hold", "None", "Enforce Hold", "Manage Dues", "None", "None", "Gated Card", "View Hold Alert"],
        ["Medical Re-Exam Protocol", "Approve", "Pacing Sync", "Schedule Hall", "Fee Audit", "None", "Invigilate", "View Admit", "Apply (Docs)"],
        ["Teacher Exam & Substitution Sync", "Full (Audit)", "Manage Proxy", "Invigilation Sync", "None", "None", "Live Schedule", "None", "None"],
        ["Teacher Homework Assignment Fan-out", "Full (Audit)", "Audit Pacing", "None", "None", "None", "Assign HW", "Receive Alert", "Receive Alert"],
        ["Multi-Page Homework Ingestion", "Full (Audit)", "None", "None", "None", "None", "Upload & Grade", "Submit Multi-page", "View Child"],
        ["Morning Absence Critical Alert", "Full (Audit)", "None", "None", "None", "None", "Trigger Alert", "Status Stamp", "Receive Alert"],
        ["Bank Reconcile Ledger Auto-Settle", "Full (Audit)", "None", "None", "Reconcile", "None", "None", "View Receipt", "Scan & Pay"],
        ["Staff Payroll & LOP Deductions", "Authorize (Check)", "Workload Sync", "None", "Draft Batch (Maker)", "None", "View Payslip", "None", "None"],
        ["Staff Payslip Line-Item Revision", "Request Revision", "None", "None", "Adjust Slips (Maker)", "None", "View Updated", "None", "None"],
        ["Live Online Class Hosting", "Full (Audit)", "Monitor Class", "None", "None", "None", "Full (Host)", "Join/Replay", "None"],
        ["Live WebRTC 4-Tier Gatekeeper", "Full (Audit)", "None", "None", "None", "None", "Gatekeeper Control", "Lobby / Locked", "Alert on Lock"],
        ["Auto-Attendance (Real T0 Telemetry)", "Full (Audit)", "View Register", "None", "None", "None", "Live Roster", "Status Stamp", "View Child"],
        ["SpeedGrader Inline Canvas", "Full (Audit)", "Audit Pacing", "None", "None", "None", "Grade & Mark", "Submit/View", "View Child"],
        ["Staff Leave (CL/SL/EL/LOP)", "Approve/Reject", "Substitute Match", "None", "Payroll LOP Sync", "None", "Apply/Track", "None", "None"],
        ["PTM Concurrency Booking & Notes", "Full (Audit)", "Faculty Audit", "None", "None", "None", "Create & Notes", "None", "Hold, Cancel, Notes"],
        ["Dual-Signature Student Exit/TC", "Sign & Seal", "Inventory Sync", "None", "Dues Clearance", "None", "View Only", "Withdrawn", "Digital Sign"],
        ["Exit Clearance Admin Rollback", "Rollback to Active", "None", "None", "None", "None", "None", "None", "None"],
        ["Admissions Follow-up Queue CRM", "Full (Audit)", "None", "None", "None", "Full (Schedule & Call)", "None", "None", "None"],
        ["Hybrid Module Feature Toggles", "Enable / Hold", "View Config", "View Config", "View Config", "View Config", "View Config", "Gated", "Gated"],
        ["Universal Staff Escalation & Tasks", "Review & Assign", "Escalate / Act", "Escalate / Act", "Escalate / Act", "Escalate / Act", "Escalate / Act", "Blocked", "Blocked"],
        ["Exam Portion Lock & Trim Sync", "Full (Audit)", "Trim & Lock", "Enforce Lock", "None", "None", "View Locked", "None", "None"],
        ["Grading Policy & Moderation Guard", "Set Policy", "View Only", "Apply Moderation", "None", "None", "View Marks", "View Grades", "View Grades"],
        ["PDC Lifecycle, PO & Tally Export", "Approve PO", "None", "None", "PDC / PO / Tally", "None", "Request Equip", "None", "Issue Cheque"],
        ["Class vs Subject Teacher Scoping", "Full (Audit)", "View Scope", "None", "None", "None", "Scoped Cockpit", "None", "None"],
        ["Operation Coord / Campus Ops Wing", "Full (Audit)", "Campus Ops", "None", "None", "None", "Campus Ops", "Borrow / Pass", "Early Pickup"],
        ["Transport & Store Modular Wings", "Approve Req", "None", "None", "Fee Ledger Sync", "Route Seed", "Equip Request", "Kit / Bus Info", "Bus Change Req"]
    ]
    t = doc.add_table(rows=1, cols=9)
    format_table(t, rbac_widths, rbac_headers, rbac_data, header_bg="0284C7")

    # 4. Detailed Functional Requirements
    add_heading(doc, "4. Detailed Functional Requirements by Role", level=1)
    
    add_heading(doc, "4.1 Student Portal & Mobile App", level=2)
    doc.add_paragraph("• Live Classroom Cockpit & 4-Tier Gatekeeper: Direct LiveKit WebRTC connection with active speaker spotlighting. Evaluates real class start epoch (T0): joins <=10m mark Present, 10-15m mark Late, 15-20m held in Gatekeeper lobby, and >20m locks out with Session Locked (Absent).\n"
                      "• Period-Wise Subject Attendance Ledger: Real-time visibility into period-level statuses across all subjects; period-level statuses auto-excused on approved leave.\n"
                      "• Dynamic Admit Cards & Financial Fee Hold Gating: Live dynamic hall tickets with designated hall, seat number, chief invigilator, and QR code. Gated with fee resolution banner if student has unpaid arrears.\n"
                      "• Medical Re-Exam Admit Card: Rescheduled hall tickets delivered upon administrative medical approval.\n"
                      "• Multi-Page Homework Vault & Submission Dropzone: Real-time homework alerts, mobile camera capture upload, and SpeedGrader feedback viewer.\n"
                      "• Sequential Roll Numbering & Multi-Year Ledger: Clean sequential roll numbers without gaps and fully seeded annual fee milestones from Day 1.\n"
                      "• Shared Student Focus Table: Weekly study timetable highlighting weak concepts co-tracked with parents and teachers.")

    add_heading(doc, "4.2 Teacher Portal & SpeedGrader", level=2)
    doc.add_paragraph("• Teacher Home Dashboard: Dynamic schedule ticker driven by ClockProvider highlighting active period, homework grading, and invigilation duties.\n"
                      "• Live Classroom 4-Tier Gatekeeper Cockpit: Integrated LiveKit WebRTC broadcaster with live attendee roster. 1-click controls for Allow (Critical) and Deny (Absent) for students in the 15-20m lobby, plus Auto-Lock Session button.\n"
                      "• Multi-Page Homework Upload & SpeedGrader Studio: Uploads multi-page PDF homework templates (POST /api/teacher/homework/upload) and evaluates submissions page-by-page (GET /api/teacher/homework-file-pages) with stylus annotations.\n"
                      "• Homework Assignment Dual Fan-Out: Assigns homework with deadline and rubric, auto-dispatching dual alerts to student cohort and parents.\n"
                      "• Automated Morning Absence Alert: Marking a student absent during roll call immediately triggers a critical push alert to the parent with an excused leave deep-link.\n"
                      "• Conflict-Free Substitution Proxy Injection: Injects proxy cover periods strictly into selected substitute teacher schedules without cross-faculty schedule corruption.\n"
                      "• Curriculum Delivery Check-Off: Logs unit completion directly into PostgreSQL CurriculumPacing, auto-calculating Ahead/On Track/Lagging status.\n"
                      "• PTM Attendance & Summary Notes Governance: Marks teacher/parent attendance and saves meeting summary notes delivered to parent app.")

    add_heading(doc, "4.3 Parent Portal & Family Engagement", level=2)
    doc.add_paragraph("• Multi-Student Family Account Switching: Seamless switching between enrolled siblings without re-authenticating via Student.parent_user_id.\n"
                      "• High-Signal Alert Center: Morning roll call absence warnings, live class lockout notices (>20m late), homework deadline reminders, and PTM cancellation notices.\n"
                      "• Authentic QR Code Fee Checkout: Dynamic UPI QR code generator (authentic-qr.tsx), instant settlements, counter payment history receipts, and PDF tax receipts.\n"
                      "• Medical Re-Exam Application: Apply for missed examination re-scheduling with attached medical certificate.\n"
                      "• PTM Closed-Loop Booking & Notes: 15-minute slot selector with 5-minute lock timer, cancellation with reason logging, and conference summary notes.")

    add_heading(doc, "4.4 Super Admin & Principal Console", level=2)
    doc.add_paragraph("• 100% Live DB Executive Pulse: Consolidates real-time morning vitals queried directly from PostgreSQL (collections, aging tiers, fee waiver queue, and payroll status) with zero static fallbacks.\n"
                      "• Atomic Single-Pass SIS Onboarding: Converts admission leads into enrolled students in a single transaction (sequential roll no, fee milestone seeding, sibling discount, and parent linkage).\n"
                      "• Student Exit Clearance & Administrative Rollback: Dual-signature verification (Parent OTP + Principal Seal) with live fee checks against FeeDefaulter and dynamic hashing (#TC-{id.padStart(4, '0')}-REG). Admin can execute rollback (DELETE /api/admin/exit-clearances/{id}) restoring student to Active status.\n"
                      "• Administrative Override Engine: 5 concrete executive bypass domains enabling Principal to override student leaves, force-close stalled tasks, and decouple exam locks with downstream lockout (403 Forbidden).\n"
                      "• Four-Eye Payroll Authorization & Revision: Reviews monthly salary batch; if discrepancies are found, requests revision with audit remarks before final authorization.")

    add_heading(doc, "4.5 Exam Coordinator Portal", level=2)
    doc.add_paragraph("• Atomic Batch Class Exam Scheduling: Schedule all subjects for a class in one atomic transaction, generating batch_id and series_name.\n"
                      "• Teacher Invigilation Schedule Synchronization: Synchronizes exam duties with teacher personal timetables.\n"
                      "• Dynamic Exam Surveillance Cockpit: Proctored surveillance WebSocket rooms dynamically resolve based on class and section.\n"
                      "• Financial Fee Hold Gating on Admit Cards: Enforces fee clearance gates preventing admit card generation for defaulters unless overridden.\n"
                      "• Inter-Coordinator Exam Sync Protocol: Resolves syllabus cut-offs and reschedules lagging exams with Academic Coordinator.\n"
                      "• Medical Re-Exam Scheduling: Assigns exam dates, time slots, halls, and chief invigilators for approved medical re-exam candidates.")

    add_heading(doc, "4.6 Accounts Coordinator Portal", level=2)
    doc.add_paragraph("• Institutional Fee Structure Configurator: Standardized class-wise fee structures (FeeStructure) across tuition, term milestones, and lab/library fees.\n"
                      "• Dynamic Fee Aging Days Calculation: Real-time days_overdue calculated against current UTC date vs student created_at.\n"
                      "• Bank Reconciliation Auto-Settlement: Reconciling an online payment transaction automatically settles the student's FeeDefaulter balance, marks it Paid upon zero balance, and clears exam holds.\n"
                      "• Physical Counter Collection Engine: Cashier modal for recording manual cash, cheque, Demand Draft, or POS card payments with zero-overpayment guards and row locks.\n"
                      "• Staff Payroll & LOP Deduction Engine with Granular Slip Revision: Computes monthly payroll cross-referencing LOP leaves. During revision, Accounts Coordinator can patch individual payslips (PATCH /api/finance/payroll/slips/{id}) adjusting LOP days, TDS, and allowances with automated parent batch recalculation prior to resubmission.")

    add_heading(doc, "4.7 Admissions Coordinator Portal", level=2)
    doc.add_paragraph("• 24/7 AI Chatbot & Lead Ingestion CRM: Captures incoming parent inquiries and routes high-intent prospects to counselors.\n"
                      "• Scheduled Follow-Up CRM Engine (AdmissionFollowup): Relational CRM pipeline for scheduling calls, tracking daily reminder queues, and logging call disposition outcomes (Active/Passive).\n"
                      "• Single-Click Atomic SIS Conversion: Converts admitted candidates directly into enrolled students with sequential roll no, fee milestone seeding, and parent_user_id linkage.\n"
                      "• Sibling Linking & Automated Discount Engine: Detects enrolled siblings and applies a 15% tuition fee waiver automatically.\n"
                      "• Secondary Student Dossier: Captures emergency contacts, languages, dietary preferences, and career ambitions into SIS.")

    add_heading(doc, "4.8 Academic Coordinator Portal", level=2)
    doc.add_paragraph("• Curriculum Pacing & Syllabus Tracker: Monitors chapter completion percentages against lesson plans across all sections reading live from PostgreSQL.\n"
                      "• Inter-Coordinator Exam Sync Protocol: Initiates consultation meetings (ExamSyncRequest) when class syllabus delivery lags.\n"
                      "• PTM Faculty Attendance Audit: Monitors institutional compliance for Parent-Teacher Meetings tracking faculty attendance rates and completed conferences.\n"
                      "• Conflict-Free Teacher Substitution Matching: Real-time substitution engine injecting proxy periods into the selected substitute's timetable without period collisions.")

    add_heading(doc, "4.9 Hybrid Modular Operations Wings (Operation Coord, Campus Ops, Transport & Store)", level=2)
    doc.add_paragraph("• Operation Coordinator (/operation_coordinator): Consolidated front-office desk managing Library Books/Loans, Visitor & Early-Pickup Gate Passes (GP-xxxx), and Campus Ops Tasks.\n"
                      "• Shared Campus Operations Wing (/campus_ops): Module-gated wing (campus_ops in SchoolModuleConfig) accessible to admin, academic_coordinator, inventory_coordinator, and teacher.\n"
                      "• Transport Coordinator Wing (/transport_coordinator): Fleet routes, RTO fitness/insurance compliance, driver PSV/PCC/medical verification, bulk route CSV import, and parent route change requests.\n"
                      "• Inventory & Campus Store Wing (/inventory_coordinator): StudentKitIssue billing to fee ledger, StoreVendors, StoreExpenditures, TeacherEquipmentRequests, and low-stock reorder alerts.")

    # 5. Key System Workflows
    add_heading(doc, "5. Key System Workflows & Execution Matrices", level=1)
    
    wf_headers = ["Workflow Code & Title", "Core Actors Involved", "Architectural Invariant / Execution Rule", "Primary Outcome"]
    wf_widths = [1.8, 1.6, 2.2, 1.6]
    wf_data = [
        ["Workflow 5.1: Auto-Attendance & Morning Absence", "Teacher, Student, LiveKit, Parent", "10-Minute WebRTC rule; roll call absence triggers critical parent alert.", "Automated attendance + parent absence notice with leave deep-link."],
        ["Workflow 5.2: Homework Fan-Out & SpeedGrader", "Teacher, Student, Parent, S3 Vault", "Homework creation triggers dual alert; in-browser canvas evaluation.", "Student/Parent deadline oversight + evaluated PDF feedback."],
        ["Workflow 5.3: PTM Closed-Loop Governance", "Parent, Teacher, DB Lock, Academics", "SELECT ... FOR UPDATE locks; cancellation protocol; attendance & summary notes.", "Zero double-bookings; meeting notes delivered to parent; audited by Academics."],
        ["Workflow 5.4: Dual-Signature Student Exit", "Parent, Principal, Library, Finance", "All dues verified; Parent Digital OTP + Principal Scanned Physical Seal.", "Tamper-evident digital TC issuance + transition to Withdrawn status."],
        ["Workflow 5.5: Batch Exam & Financial Fee Hold", "Exam Coord, Accounts, Student, DB", "Atomic batch creation; financial fee hold gating on hall ticket download.", "Gated admit card for defaulters; live QR hall ticket for cleared students."],
        ["Workflow 5.6: Four-Eye Staff Payroll & LOP", "Accounts (Maker), Principal (Checker), Staff", "Separation of duties; dynamic LOP leave deduction calculation.", "Executive-authorized monthly salary disbursement + itemized payslips."],
        ["Workflow 5.7: Administrative Override Cascade", "Principal, Teacher, Parent, DB Lockout", "Hierarchical bypass; downstream roles locked out (403 Forbidden).", "Executive override stamped in SecurityAuditLog + dual notification cascade."],
        ["Workflow 5.8: Inter-Coord Exam Sync & Portion Lock", "Academic Coord, Exam Coord, Teacher", "ExamSyncRequest + portion_locked=True on trim-portion.", "Exam papers locked to taught syllabus without student disadvantage."],
        ["Workflow 5.9: Medical Re-Examination Lifecycle", "Parent, Principal, Exam Coord, Student", "ReExamRequest submitted with medical certificate; Admin approval.", "Dedicated re-exam hall, date, and invigilator assigned; live admit card."],
        ["Workflow 5.10: 4-Tier Live Gatekeeper & Auto-Lock", "Teacher, Student, LiveKit, DB", "Real T0 calculation: <=10m Present, 10-15m Late, 15-20m Lobby, >20m Auto-Lock.", "Dynamic WebRTC attendance without simulators + instant parent absence notice."],
        ["Workflow 5.11: Four-Eye Payroll Audit Revision", "Accounts (Maker), Admin (Checker), DB", "Admin request-revision -> PATCH /payroll/slips/{id} -> Auto batch recalculate -> Resubmit.", "Granular audit slip adjustments without batch recreation + executive sign-off."],
        ["Workflow 5.12: Universal Staff Escalation & Tasks", "Staff/Coord, Admin, Target Role, DB", "EscalateToAdminButton -> TriageAlert -> assign-task -> Auto-resolve on completion.", "Closed-loop staff exception handling with full Admin directive traceability."],
        ["Workflow 5.13: Hybrid Modules, Grading & PDC/PO", "Admin, Exam, Accounts, DB", "SchoolModuleConfig toggles; GradingModerationPolicy guardrails; PDC clear/bounce & PO.", "Configurable hybrid school wings + guardrailed moderation + Tally XML export."]
    ]
    t = doc.add_table(rows=1, cols=4)
    format_table(t, wf_widths, wf_headers, wf_data, header_bg="1E3A8A")

    # 6. Technology Stack & Roadmap
    add_heading(doc, "6. Recommended Technology Stack & Architecture", level=1)
    tech_headers = ["Architecture Layer", "Production Technology", "Operational Role & Justification"]
    tech_widths = [1.8, 2.2, 3.2]
    tech_data = [
        ["Web Frontend", "Next.js 14/16 (React 18/19)", "SSR for blazing initial loads + Client components for high-density administrative dashboards."],
        ["Mobile Application", "React Native (Expo) + TypeScript", "Cross-platform iOS/Android parent app sharing data types, schemas, and API contracts."],
        ["Backend API", "FastAPI (Python 3.11+)", "High-throughput asynchronous ASGI runtime handling SIS, Attendance, Fees, Academic, and Exams endpoints."],
        ["Primary Database", "PostgreSQL 15+ (asyncpg)", "Enterprise relational database with ACID compliance, JSON column indexing, and foreign keys."],
        ["ORM & Concurrency", "SQLAlchemy 2.0 Async", "Single-pass JOIN queries + Pessimistic Row Locking (SELECT ... FOR UPDATE) for zero race conditions."],
        ["Live Video & Audio", "LiveKit WebRTC Server & SDK", "Embedded in-browser live classrooms, screen sharing, auto-recording, and attendance webhooks."],
        ["Dynamic Timekeeping", "Centralized ClockProvider", "Reactive simulation hook with 30-second ticker aligning class timetables, period switches, and exam lifecycles."],
        ["Real-Time Notifications", "In-App WebSocket + Web Audio", "Targeted role & user-id dispatching with live sound chimes, unread count badges, and deep-link action navigation."],
        ["Financial Ledger Engine", "fee-ledger.ts + authentic-qr.tsx", "Real-time bank reconciliation, counter POS collection guards, and dynamic QR code generation."],
        ["Security & Auth", "HMAC-SHA256 Signed Tokens", "Dual-mode authentication (Bearer Tokens + Scoped Role Headers) with zero unauthorized bypasses."],
        ["Artificial Intelligence", "Google Gemini 1.5/2.0 Flash Vision", "Multimodal diagram inspection, student notebook OCR analysis, remedial sprint generation, and Socratic doubt solving."],
        ["Compliance & Storage", "S3-Compatible Encrypted Vault", "Cloudflare R2 / AWS S3 for zero-egress storage of homework uploads, evaluated PDFs, and transfer certificates."]
    ]
    t = doc.add_table(rows=1, cols=3)
    format_table(t, tech_widths, tech_headers, tech_data, header_bg="0284C7")

    # Save to both paths
    out_docx_1 = os.path.abspath("docs/ABOUT_EDU360.docx")
    out_docx_2 = os.path.abspath("docs/prd/ABOUT_EDU360.docx")
    os.makedirs(os.path.dirname(out_docx_1), exist_ok=True)
    os.makedirs(os.path.dirname(out_docx_2), exist_ok=True)
    doc.save(out_docx_1)
    doc.save(out_docx_2)
    print(f"Generated DOCX: {out_docx_1} and {out_docx_2}")

if __name__ == "__main__":
    generate_doc()
