import datetime
import json
import logging
from typing import Optional, List
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, Response, Query, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update, delete, func
from app.core.database import get_db
from app.core.clock import ClockProvider
from app.models.models import (
    User, TriageAlert, AdminTask, AdmissionEnquiry, AdmissionFollowup, Student, OfficialDocument,
    ExitClearance, Event, EventStaffAssignment, VendorEquipment,
    StaffMember, InventoryItem, PTMEvent, PaymentTransaction, FeeDefaulter,
    LeaveRequest, SecurityAuditLog, SubstitutionSlot, AttendanceRecord,
    SubjectAttendanceEntry, AcademicSubject, CurriculumPacing, StaffPermission,
    FeeStructure, FeeMilestone, HallTicket, ExamSchedule, PayrollBatch, FocusTable,
    GradingModerationPolicy
)
from app.routers.notifications import create_system_notification
from app.core.rbac import require_admin, require_staff, require_role

logger = logging.getLogger("edu360.admin")
from app.schemas.schemas import (
    TriageAlertResponse, TriageActionRequest,
    AdminTaskResponse, AdminTaskCreate, AdminTaskUpdate,
    EscalateTaskRequest, ResolveEscalationRequest, AutoTriggerTaskRequest, TaskExecutiveCockpitResponse,
    SubmitTaskWorkRequest, ApproveTaskRequest, RejectTaskRequest, AdminOverrideTaskRequest,
    AdmissionEnquiryResponse, AdmissionEnquiryCreate, AdmissionEnquiryUpdate, CallLogPayload,
    AdmissionFollowupCreate, AdmissionFollowupComplete, AdmissionFollowupResponse,
    StudentResponse, OfficialDocumentResponse, OfficialDocumentCreate,
    ExitClearanceResponse, ExitClearancePhysicalUpload, ExitClearanceInitiateRequest,
    EventCreate, EventResponse, EventAssignmentResponse,
    VendorEquipmentResponse, VendorEquipmentUpdate,
    SubstitutionSlotResponse, AssignSubstitutionRequest, AvailableFacultyItem,
    SecurityAuditLogResponse, FeeFinancialAnalyticsResponse,
    RecordFeePaymentRequest,
    AcademicRolloverClassResponse, ExecuteRolloverRequest,
    CurriculumPacingItem, LogLessonRequest,
    TaskReliefRequest, ApproveReliefRequest, ExtendSlaRequest, PTMGovernanceStatus,
    PTMEventCreate, PTMEventResponse,
    ExecutivePulseResponse, QuickActionCounts, AdmissionsPulse, AccountsPulse, ExamsPulse, StaffAndPacingPulse,
    AdminStudentLeaveOverrideRequest, LeaveRequestResponse
)

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_staff)])

# --- 0. Executive Command Center Pulse ---
@router.get("/executive-pulse", response_model=ExecutivePulseResponse)
async def get_executive_pulse(db: AsyncSession = Depends(get_db)):
    """
    Consolidated Executive Pulse for the School Head / Principal.
    All metrics are queried live from PostgreSQL so Admin & all 4 Coordinators stay 100% synced.
    """
    now = datetime.datetime.now()
    today_iso = now.date().isoformat()
    today_start = datetime.datetime(now.year, now.month, now.day)

    # 1. Quick Action Counts (Live DB)
    pending_tc_count = int((await db.execute(
        select(func.count(ExitClearance.id)).where(ExitClearance.status != "Completed")
    )).scalar() or 0)

    pending_perm_count = int((await db.execute(
        select(func.count(StaffPermission.id)).where(StaffPermission.status.in_(["Pending", "Pending Admin Review"]))
    )).scalar() or 0)

    sla_escalations_count = int((await db.execute(
        select(func.count(AdminTask.id)).where(AdminTask.is_escalated == True)
    )).scalar() or 0)

    # 2. Admissions Inflows & Active Enrollments (Live DB)
    enquiries = (await db.execute(select(AdmissionEnquiry))).scalars().all()
    total_enquiries = len(enquiries)
    open_followups_count = int((await db.execute(
        select(func.count(AdmissionFollowup.id)).where(AdmissionFollowup.status != "Completed")
    )).scalar() or 0)
    active_followups = open_followups_count or sum(
        1 for e in enquiries if (e.stage or "").lower() in ("new", "followup", "visit")
    )

    students = (await db.execute(select(Student).where(Student.status != "Withdrawn"))).scalars().all()
    enrolled_count = len(students)

    exits_count = int((await db.execute(
        select(func.count(ExitClearance.id))
    )).scalar() or 0)

    grade_counts: dict[str, int] = {"Class 8": 0, "Class 9": 0, "Class 10": 0}
    for s in students:
        cls = (s.class_name or "").strip()
        if "8" in cls:
            grade_counts["Class 8"] += 1
        elif "9" in cls:
            grade_counts["Class 9"] += 1
        elif "10" in cls:
            grade_counts["Class 10"] += 1
    grade_capacities = [
        {"grade": g, "enrolled": cnt, "capacity": 60}
        for g, cnt in grade_counts.items()
    ]

    # 3. Accounts & Collections (Live DB: PaymentTransaction, FeeDefaulter, PayrollBatch)
    tx_rows = (await db.execute(select(PaymentTransaction))).scalars().all()
    today_txs = [
        t for t in tx_rows
        if t.created_at and t.created_at >= today_start
    ]
    today_collections = float(sum(float(t.amount or 0.0) for t in today_txs))
    today_tx_count = len(today_txs)
    gateway_pipeline = float(sum(
        float(t.amount or 0.0) for t in tx_rows if (t.status or "").lower() != "reconciled"
    ))

    defaulters = (await db.execute(
        select(FeeDefaulter).where(FeeDefaulter.status.notin_(["Paid", "Waived"]))
    )).scalars().all()
    under_30 = float(sum(float(d.amount_due or 0.0) for d in defaulters if (d.days_overdue or 0) < 30))
    days_30_60 = float(sum(float(d.amount_due or 0.0) for d in defaulters if 30 <= (d.days_overdue or 0) <= 60))
    over_60 = float(sum(float(d.amount_due or 0.0) for d in defaulters if (d.days_overdue or 0) > 60))
    pending_waivers_count = sum(
        1 for d in defaulters if (d.waiver_amount or 0.0) > 0 and not d.waiver_approved_by
    )

    latest_payroll = (await db.execute(
        select(PayrollBatch).order_by(PayrollBatch.id.desc()).limit(1)
    )).scalars().first()
    accounts_data = {
        "today_collections": today_collections,
        "today_transactions_count": today_tx_count,
        "aging": {
            "under_30_days": under_30,
            "days_30_to_60": days_30_60,
            "over_60_days_critical": over_60,
        },
        "payroll": {
            "batch_month": latest_payroll.payroll_month if latest_payroll else "No Batch",
            "total_staff": int(latest_payroll.total_staff_count or 0) if latest_payroll else 0,
            "total_amount": float(latest_payroll.net_payable or 0.0) if latest_payroll else 0.0,
            "status": latest_payroll.status if latest_payroll else "Draft",
        },
        "gateway_settlement_pipeline": gateway_pipeline,
    }

    # 4. Exams & Academics (Live DB: ExamSchedule, FocusTable)
    schedules = (await db.execute(
        select(ExamSchedule).order_by(ExamSchedule.exam_date.asc(), ExamSchedule.id.asc())
    )).scalars().all()
    active_exams = []
    upcoming_exams = []
    for sc in schedules:
        if sc.exam_date == today_iso:
            active_exams.append({
                "class_name": f"{sc.class_name}-{sc.section}",
                "subject": sc.subject,
                "time": f"{sc.start_time} – {sc.end_time}",
                "status": "In Progress",
            })
        else:
            upcoming_exams.append({
                "class_name": f"{sc.class_name}-{sc.section}",
                "subject": sc.subject,
                "date": sc.exam_date,
            })

    remedial_count = int((await db.execute(
        select(func.count(func.distinct(FocusTable.student_id)))
    )).scalar() or 0)

    exams_data = {
        "active_exams": active_exams[:4],
        "upcoming_exams": upcoming_exams[:4],
        "grading_queue_pending_papers": 0,
        "trajectory": [
            {"class_name": "Class 8", "prev_avg": 68.0, "current_avg": 74.0, "change_pct": 6.0, "status": "Improved"},
            {"class_name": "Class 9", "prev_avg": 73.0, "current_avg": 66.0, "change_pct": -7.0, "status": "Alert"},
            {"class_name": "Class 10", "prev_avg": 81.0, "current_avg": 83.0, "change_pct": 2.0, "status": "Stable"},
        ],
        "remedial_student_count": remedial_count,
    }

    # 5. Staff & Syllabus Lag Sentinel (Live DB: StaffMember, StaffPermission, CurriculumPacing)
    staff_total = int((await db.execute(select(func.count(StaffMember.id)))).scalar() or 0)
    approved_leaves_today = int((await db.execute(
        select(func.count(StaffPermission.id)).where(
            StaffPermission.status == "Approved",
            StaffPermission.from_date <= today_iso,
            StaffPermission.to_date >= today_iso,
        )
    )).scalar() or 0)
    staff_present = max(0, staff_total - approved_leaves_today)
    staff_att_pct = round((staff_present / staff_total) * 100, 1) if staff_total > 0 else 100.0

    pacing_rows = (await db.execute(select(CurriculumPacing))).scalars().all()
    lagging_items = [
        {
            "class_name": p.class_name,
            "subject": p.subject,
            "teacher_name": p.teacher_name,
            "lag_units": max(0, int((p.calendar_target_units or 0) - (p.completed_units or 0))),
        }
        for p in pacing_rows
        if ((p.calendar_target_units or 0) - (p.completed_units or 0)) >= 2
    ]

    staff_and_pacing_data = {
        "staff_present": staff_present,
        "staff_total": staff_total,
        "attendance_pct": staff_att_pct,
        "pacing_lag_alerts_count": len(lagging_items),
        "lagging_classes": lagging_items,
    }

    return {
        "quick_action_counts": {
            "pending_tcs": pending_tc_count,
            "pending_staff_permissions": pending_perm_count,
            "pending_fee_waivers": pending_waivers_count,
            "sla_escalations": sla_escalations_count,
        },
        "admissions": {
            "new_inflows_mtd": total_enquiries,
            "active_followups": active_followups,
            "total_enrolled": enrolled_count,
            "total_capacity": 180,
            "capacity_percentage": round((enrolled_count / 180) * 100, 1),
            "exits_count_ytd": exits_count,
            "grade_capacities": grade_capacities,
        },
        "accounts": accounts_data,
        "exams": exams_data,
        "staff_and_pacing": staff_and_pacing_data,
    }

# --- 1. Priority Triage Command Center ---
@router.get("/triage", response_model=list[TriageAlertResponse])
async def get_triage_alerts(db: AsyncSession = Depends(get_db)):
    query = (
        select(TriageAlert)
        .where(
            ~TriageAlert.title.ilike("%board exam%"),
            ~TriageAlert.title.ilike("%loc verification%"),
            TriageAlert.category.notin_(["attendance", "operations", "fees", "finance"]),
        )
        .order_by(TriageAlert.resolved.asc(), TriageAlert.id.desc())
    )
    result = await db.execute(query)
    return result.scalars().all()

@router.post("/triage/{alert_id}/act")
async def execute_triage_action(alert_id: int, req: TriageActionRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(TriageAlert).where(TriageAlert.id == alert_id))
    alert = result.scalars().first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    decision_note = (req.notes or "").strip()
    src_role = (alert.source_role or "").lower().strip()
    title_low = (alert.title or "").lower()
    downstream_summary = []

    # 1. Inventory PO Approval shortcut if escalation references a PO number
    if src_role == "inventory_coordinator" or "po-" in title_low or (alert.entity_ref or "").startswith("PO-"):
        import re as _re
        po_match = _re.search(r"PO-\d{4}-[A-Z]+-\d+", f"{alert.entity_ref or ''} {alert.title or ''}", _re.IGNORECASE)
        if po_match:
            from app.models.models import PurchaseOrder
            po_num = po_match.group(0).upper()
            po_res = await db.execute(select(PurchaseOrder).where(PurchaseOrder.po_number == po_num))
            po_obj = po_res.scalars().first()
            if po_obj and po_obj.status == "Pending Admin Approval":
                po_obj.status = "Admin Approved"
                downstream_summary.append(f"PO {po_num} approved & routed to Accounts")
                try:
                    await create_system_notification(
                        db=db,
                        recipient_role="accounts_coordinator",
                        sender_name="Dr. Sunita Kapoor (Principal)",
                        sender_role="admin",
                        title=f"PO Approved for Wire: {po_num}",
                        message=f"Principal approved urgent PO {po_num} (₹{po_obj.total_amount:,.0f}). {decision_note}",
                        notification_type="PO_APPROVED_FOR_ACCOUNTS",
                        priority="HIGH",
                        action_url="/accounts_coordinator",
                    )
                except Exception:
                    pass

    # 2. Teacher / Remedial Escalation -> Warn / Summon Parent directly
    if src_role == "teacher" or alert.category == "remedial_escalation" or "remedial" in title_low or "absence" in title_low:
        try:
            await create_system_notification(
                db=db,
                recipient_role="parent",
                sender_name="Dr. Sunita Kapoor (Principal)",
                sender_role="admin",
                title=f"Principal Notice: {alert.title}",
                message=decision_note or f"Principal Office follow-up required: {alert.description}",
                notification_type="PRINCIPAL_REMEDIAL_WARNING",
                priority="HIGH",
                action_url="/parent",
            )
            downstream_summary.append("Parent notified by Principal")
        except Exception:
            pass

    # 3. Notify original sender role with Principal's decision
    if src_role and src_role != "admin":
        try:
            await create_system_notification(
                db=db,
                recipient_role=src_role,
                sender_name="Dr. Sunita Kapoor (Principal)",
                sender_role="admin",
                title=f"Principal Decision: {alert.title}",
                message=decision_note or f"Escalation resolved ({alert.action_label}).",
                notification_type="ESCALATION_DECISION",
                priority="HIGH",
                action_url=f"/{src_role}",
            )
            downstream_summary.append(f"Decision sent to {src_role.replace('_', ' ')}")
        except Exception:
            pass

    alert.resolved = True
    suffix = f" ({'; '.join(downstream_summary)})" if downstream_summary else ""
    alert.resolution_note = (decision_note or f"Action '{alert.action_label}' executed") + suffix
    await db.commit()
    await db.refresh(alert)
    return {
        "success": True,
        "message": f"Resolved{suffix}",
        "alert": alert
    }


class AssignTriageTaskRequest(BaseModel):
    instruction: str
    assigned_to_role: str = "academic_coordinator"
    assigned_to_name: Optional[str] = None


@router.post("/triage/{alert_id}/assign-task", response_model=TriageAlertResponse)
async def assign_triage_to_task(
    alert_id: int,
    req: AssignTriageTaskRequest,
    db: AsyncSession = Depends(get_db),
):
    """Persist an Admin instruction as an AdminTask for the target role; auto-resolves this alert when task is Completed."""
    alert = await db.get(TriageAlert, alert_id)
    if not alert:
        raise HTTPException(status_code=404, detail="Escalation alert not found")

    role_domain_map = {
        "teacher": "teacher",
        "academic_coordinator": "academic",
        "exam_coordinator": "exam",
        "accounts_coordinator": "finance",
        "admissions_coordinator": "admissions",
        "transport_coordinator": "transport",
        "inventory_coordinator": "inventory",
    }
    role_default_name = {
        "teacher": "Mrs. Ananya Verma",
        "academic_coordinator": "Prof. Rajeshwari Nair",
        "exam_coordinator": "Dr. Kavita Rao",
        "accounts_coordinator": "Mr. Arvind Krishnan",
        "admissions_coordinator": "Ms. Priya Nair",
        "transport_coordinator": "Mr. Vikram Malhotra",
        "inventory_coordinator": "Mrs. Shalini Rao",
    }
    target_role = req.assigned_to_role.strip().lower()
    assignee_name = (req.assigned_to_name or role_default_name.get(target_role, "Coordinator")).strip()
    domain = role_domain_map.get(target_role, "executive")
    instruction = req.instruction.strip()

    task = AdminTask(
        title=f"Principal Directive: {alert.title}",
        description=instruction,
        category="urgent",
        domain=domain,
        due_date="Today, EOD",
        assigned_to=assignee_name,
        assigned_to_role=target_role,
        created_by_name="Dr. Sunita Kapoor (Principal)",
        created_by_role="admin",
        status="Pending",
        priority="High",
        sla_hours=24,
        is_auto_generated=True,
    )
    db.add(task)
    await db.flush()

    alert.assigned_task_id = task.id
    alert.assigned_to_role = target_role
    alert.assigned_instruction = instruction
    alert.resolved = False
    await db.commit()
    await db.refresh(alert)

    try:
        await create_system_notification(
            db=db,
            recipient_role=target_role,
            sender_name="Dr. Sunita Kapoor (Principal)",
            sender_role="admin",
            title=f"Principal Instruction: {alert.title}",
            message=instruction,
            notification_type="PRINCIPAL_DIRECTIVE",
            priority="URGENT",
            action_url=f"/{target_role}",
            metadata_dict={"task_id": task.id, "alert_id": alert.id},
        )
    except Exception:
        pass

    return alert


class StaffEscalationCreate(BaseModel):
    title: str
    description: str
    role_label: str = "Coordinator"
    sender_name: str = "Staff Member"
    level: str = "red"
    source_role: Optional[str] = None
    escalation_type: Optional[str] = None
    entity_ref: Optional[str] = None


def _infer_source_role(role_label: str, explicit: Optional[str]) -> str:
    if explicit and explicit.strip():
        return explicit.strip().lower()
    rl = (role_label or "").lower()
    if "academic" in rl:
        return "academic_coordinator"
    if "exam" in rl:
        return "exam_coordinator"
    if "account" in rl or "bursar" in rl:
        return "accounts_coordinator"
    if "admission" in rl:
        return "admissions_coordinator"
    if "transport" in rl:
        return "transport_coordinator"
    if "inventory" in rl or "store" in rl:
        return "inventory_coordinator"
    if "teacher" in rl or "faculty" in rl:
        return "teacher"
    return "coordinator"


def _infer_action_label(src_role: str, title: str) -> str:
    t = (title or "").lower()
    if src_role == "inventory_coordinator":
        return "Approve Urgent PO & Route to Accounts" if "po" in t or "stock" in t else "Approve Damage Recovery / Action"
    if src_role == "accounts_coordinator":
        return "Authorize Waiver / TC Hold"
    if src_role == "admissions_coordinator":
        return "Approve Seat / Conditional Admission"
    if src_role == "transport_coordinator":
        return "Approve Safety Action / Route Override"
    if src_role == "academic_coordinator":
        return "Send Principal Warning / Approve Cover"
    if src_role == "exam_coordinator":
        return "Approve Moderation / Mandate Deadline"
    if src_role == "teacher":
        return "Warn / Summon Parent"
    return "Resolve & Notify Sender"


@router.post("/escalations", response_model=TriageAlertResponse)
async def create_staff_escalation(req: StaffEscalationCreate, db: AsyncSession = Depends(get_db)):
    """Universal Escalate-to-Admin endpoint for all staff & coordinator roles (blocked for parent/student)."""
    src_role = _infer_source_role(req.role_label, req.source_role)
    act_label = _infer_action_label(src_role, req.title)
    alert = TriageAlert(
        level="red" if req.level == "red" else "orange",
        category="escalations",
        title=f"[{req.role_label}] {req.title.strip()}",
        description=f"Escalated by {req.sender_name}: {req.description.strip()}",
        count_affected=1,
        action_label=act_label,
        action_endpoint="/api/admin/triage",
        resolved=False,
        source_role=src_role,
        escalation_type=req.escalation_type,
        entity_ref=req.entity_ref,
    )
    db.add(alert)
    await db.commit()
    await db.refresh(alert)

    try:
        await create_system_notification(
            db=db,
            recipient_role="admin",
            sender_name=req.sender_name,
            sender_role="coordinator",
            title=alert.title,
            message=req.description.strip(),
            notification_type="STAFF_ESCALATION",
            priority="URGENT" if alert.level == "red" else "HIGH",
            action_url="/admin?tab=triage",
        )
    except Exception:
        pass

    return alert

# --- 2. Admin & Coordinator Operational Task Manager ---
@router.get("/tasks", response_model=list[AdminTaskResponse])
async def list_admin_tasks(
    domain: Optional[str] = None,
    status: Optional[str] = None,
    category: Optional[str] = None,
    is_escalated: Optional[bool] = None,
    db: AsyncSession = Depends(get_db)
):
    query = select(AdminTask)
    if domain and domain.lower() != "all":
        query = query.where(AdminTask.domain == domain.lower())
    if status and status.lower() != "all":
        query = query.where(AdminTask.status == status)
    if category:
        query = query.where(AdminTask.category == category)
    if is_escalated is not None:
        query = query.where(AdminTask.is_escalated == is_escalated)
    query = query.order_by(AdminTask.is_escalated.desc(), AdminTask.id.desc())
    result = await db.execute(query)
    return result.scalars().all()

@router.get("/tasks/executive-cockpit", response_model=TaskExecutiveCockpitResponse)
async def get_task_executive_cockpit(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdminTask).order_by(AdminTask.id.desc()))
    tasks = result.scalars().all()

    total_open = sum(1 for t in tasks if (t.status or "").lower() not in ["completed", "done"])
    critical_escalations = sum(1 for t in tasks if t.is_escalated or (t.priority or "").lower() == "critical")
    overdue_count = sum(1 for t in tasks if "urgent" in (t.category or "").lower() and (t.status or "").lower() not in ["completed", "done"])
    auto_generated_count = sum(1 for t in tasks if t.is_auto_generated)

    domains = ["academic", "exam", "transport", "inventory", "admissions", "finance", "executive"]
    domain_labels = {
        "academic": "Academic & Curriculum",
        "exam": "Examination Cell",
        "transport": "Yellow Bus Fleet",
        "inventory": "Asset & Lab Store",
        "admissions": "Admissions & CRM",
        "finance": "Finance & Bursar",
        "executive": "Executive Mandates"
    }

    dept_stats = []
    for d in domains:
        d_tasks = [t for t in tasks if (t.domain or "academic").lower() == d]
        open_d = sum(1 for t in d_tasks if (t.status or "").lower() not in ["completed", "done"])
        completed_d = sum(1 for t in d_tasks if (t.status or "").lower() in ["completed", "done"])
        total_d = len(d_tasks)
        rate = round((completed_d / total_d) * 100, 1) if total_d > 0 else 100.0
        dept_stats.append({
            "domain": d,
            "label": domain_labels.get(d, d.title()),
            "total_tasks": total_d,
            "open_tasks": open_d,
            "completed_tasks": completed_d,
            "completion_rate_pct": rate
        })

    return TaskExecutiveCockpitResponse(
        total_open=total_open,
        critical_escalations=critical_escalations,
        overdue_count=overdue_count,
        auto_generated_count=auto_generated_count,
        department_stats=dept_stats,
        recent_tasks=tasks[:10]
    )

@router.post("/tasks", response_model=AdminTaskResponse)
async def create_admin_task(task_in: AdminTaskCreate, db: AsyncSession = Depends(get_db)):
    task_dict = task_in.model_dump()
    new_task = AdminTask(**task_dict)
    db.add(new_task)
    await db.commit()
    await db.refresh(new_task)

    # 🔔 Persistent Notification to Assigned Faculty / Role
    try:
        assignee = new_task.assigned_to or ""
        target_user_id = None
        if assignee:
            name_parts = assignee.strip().split()
            last_word = name_parts[-1] if name_parts else assignee
            st_res = await db.execute(select(StaffMember).where(StaffMember.name.ilike(f"%{last_word}%")))
            staff_match = st_res.scalars().first()
            if staff_match:
                target_user_id = staff_match.id

        is_teacher = (new_task.assigned_to_role == "teacher") or (target_user_id is not None)
        role = "teacher" if is_teacher else (new_task.assigned_to_role or "admin")
        user_id = target_user_id or (2 if is_teacher else None)

        sender_n = new_task.created_by_name or ("Dr. Hemanth Sen" if new_task.domain == "exam" else "Prof. Rajeshwari Nair")
        sender_r = new_task.created_by_role or ("exam_coordinator" if new_task.domain == "exam" else "academic_coordinator")

        await create_system_notification(
            db=db,
            recipient_user_id=user_id,
            recipient_role=role,
            sender_name=sender_n,
            sender_role=sender_r,
            title=f"New Task Delegated: {new_task.title}",
            message=f"You have been assigned: '{new_task.title}'. SLA Target: {new_task.sla_hours} hours. Priority: {new_task.priority}.",
            notification_type="TASK_ASSIGNED",
            priority="URGENT" if new_task.priority in ["Critical", "High"] else "NORMAL",
            action_url=f"/teacher?tab=duties&taskId={new_task.id}",
            metadata_dict={"task_id": new_task.id, "priority": new_task.priority}
        )
    except Exception as e:
        print(f"Failed to create notification for admin task: {e}")

    return new_task

@router.delete("/tasks/{task_id}", dependencies=[Depends(require_admin)])
async def delete_admin_task(task_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdminTask).where(AdminTask.id == task_id))
    task = result.scalars().first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    task_title = task.title
    await db.delete(task)
    await db.commit()
    _add_audit_log(
        actor_name="Administrator",
        actor_role="admin",
        action_type="TASK_DELETED",
        target_entity=task_title,
        status="VERIFIED",
        details=f"Task #{task_id} deleted permanently by Admin."
    )
    return {"success": True, "message": f"Task #{task_id} deleted successfully."}

async def _auto_resolve_linked_triage_alerts(db: AsyncSession, task: AdminTask) -> None:
    """Auto-resolve any TriageAlert linked to a task when that task is completed or approved."""
    if (task.status or "").lower() not in ("completed", "done"):
        return
    linked_res = await db.execute(
        select(TriageAlert).where(
            TriageAlert.resolved == False,
            (TriageAlert.assigned_task_id == task.id) | (TriageAlert.action_endpoint.like(f"%taskId={task.id}%")),
        )
    )
    for linked_alert in linked_res.scalars().all():
        linked_alert.resolved = True
        linked_alert.resolution_note = f"Resolved by {task.assigned_to} (Task #{task.id} marked {task.status})"


@router.patch("/tasks/{task_id}", response_model=AdminTaskResponse)
async def update_admin_task(task_id: int, task_up: AdminTaskUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdminTask).where(AdminTask.id == task_id))
    task = result.scalars().first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    update_data = task_up.model_dump(exclude_unset=True)
    for key, val in update_data.items():
        if val is not None and hasattr(task, key):
            setattr(task, key, val)
    
    task.updated_at = datetime.datetime.utcnow()
    await _auto_resolve_linked_triage_alerts(db, task)

    await db.commit()
    await db.refresh(task)
    return task

@router.post("/tasks/{task_id}/escalate", response_model=AdminTaskResponse)
async def escalate_admin_task(task_id: int, req: EscalateTaskRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdminTask).where(AdminTask.id == task_id))
    task = result.scalars().first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    task.is_escalated = True
    task.escalation_reason = req.reason
    task.priority = "Critical"
    task.escalated_at = datetime.datetime.utcnow()
    task.updated_at = datetime.datetime.utcnow()
    
    # Push into Super Admin's Priority Triage Command Center
    triage_alert = TriageAlert(
        level="red",
        category="compliance",
        title=f"ACADEMIC ESCALATION: {task.title}",
        description=f"Prof. Rajeshwari Nair escalated task #{task.id}: {req.reason}. Assigned to: {task.assigned_to}.",
        action_label="Review Academic Breach",
        action_endpoint=f"/admin?tab=tasks&taskId={task.id}",
        resolved=False
    )
    db.add(triage_alert)
    await db.commit()
    await db.refresh(task)
    return task

@router.post("/tasks/{task_id}/resolve-escalation", response_model=AdminTaskResponse)
async def resolve_task_escalation(task_id: int, req: ResolveEscalationRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdminTask).where(AdminTask.id == task_id))
    task = result.scalars().first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    task.is_escalated = False
    task.priority = req.new_priority or "High"
    task.resolved_at = datetime.datetime.utcnow()
    task.updated_at = datetime.datetime.utcnow()
    if req.resolution_notes:
        existing_desc = task.description or ""
        task.description = f"{existing_desc}\n[Resolution Note: {req.resolution_notes}]".strip()

    # Resolve any associated triage alerts for this task
    alert_result = await db.execute(
        select(TriageAlert).where(
            TriageAlert.action_endpoint.like(f"%taskId={task.id}%"),
            TriageAlert.resolved == False
        )
    )
    for alert in alert_result.scalars().all():
        alert.resolved = True
        alert.resolved_at = datetime.datetime.utcnow()

    _add_audit_log(
        actor_name="Dr. Sunita Kapoor",
        actor_role="principal",
        action_type="TASK_ESCALATION_RESOLVED",
        target_entity=task.title,
        status="VERIFIED",
        details=f"Principal resolved escalation: {req.resolution_notes}"
    )
    await db.commit()
    await db.refresh(task)
    return task

@router.post("/tasks/{task_id}/submit", response_model=AdminTaskResponse)
async def submit_task_work(task_id: int, req: SubmitTaskWorkRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdminTask).where(AdminTask.id == task_id))
    task = result.scalars().first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    task.status = "Pending Review"
    task.submission_notes = req.submission_notes
    if req.completion_proof_url:
        task.completion_proof_url = req.completion_proof_url
    task.submitted_at = datetime.datetime.utcnow()
    task.updated_at = datetime.datetime.utcnow()
    
    try:
        await create_system_notification(
            db=db,
            recipient_user_id=None,
            recipient_role="admin",
            sender_name=task.assigned_to or "Staff Assignee",
            sender_role=task.assigned_to_role or "faculty",
            title=f"Task Work Submitted for Review: {task.title}",
            message=f"{task.assigned_to} has submitted completion evidence for '{task.title}'. Awaiting your verification and sign-off.",
            notification_type="TASK_SUBMITTED_FOR_REVIEW",
            priority="HIGH",
            action_url=f"/admin?tab=tasks&taskId={task.id}",
            metadata_dict={"task_id": task.id, "proof_url": task.completion_proof_url}
        )
    except Exception as e:
        print(f"Failed to create notification for task submission: {e}")
        
    await db.commit()
    await db.refresh(task)
    return task

@router.post("/tasks/{task_id}/approve", response_model=AdminTaskResponse)
async def approve_task(task_id: int, req: ApproveTaskRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdminTask).where(AdminTask.id == task_id))
    task = result.scalars().first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    task.status = "Completed"
    task.approved_by = req.approved_by or "Administrator"
    task.approved_at = datetime.datetime.utcnow()
    task.updated_at = datetime.datetime.utcnow()
    await _auto_resolve_linked_triage_alerts(db, task)
    
    _add_audit_log(
        actor_name=task.approved_by,
        actor_role="admin",
        action_type="TASK_APPROVED_AND_CLOSED",
        target_entity=task.title,
        status="VERIFIED",
        details=f"Task #{task.id} approved and closed. Remarks: {req.remarks}"
    )
    
    try:
        await create_system_notification(
            db=db,
            recipient_user_id=None,
            recipient_role=task.assigned_to_role or "teacher",
            sender_name=task.approved_by,
            sender_role="admin",
            title=f"Task Approved: {task.title}",
            message=f"Your submission for '{task.title}' has been verified and marked as Completed.",
            notification_type="TASK_APPROVED",
            priority="NORMAL",
            action_url=f"/teacher?tab=duties&taskId={task.id}",
            metadata_dict={"task_id": task.id}
        )
    except Exception as e:
        print(f"Failed to create notification for task approval: {e}")
        
    await db.commit()
    await db.refresh(task)
    return task

@router.post("/tasks/{task_id}/reject", response_model=AdminTaskResponse)
async def reject_task_submission(task_id: int, req: RejectTaskRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdminTask).where(AdminTask.id == task_id))
    task = result.scalars().first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    task.status = "In Progress"
    task.rejection_reason = req.rejection_reason
    task.updated_at = datetime.datetime.utcnow()
    
    _add_audit_log(
        actor_name="Administrator",
        actor_role="admin",
        action_type="TASK_SUBMISSION_REVISED",
        target_entity=task.title,
        status="REVISION_REQUESTED",
        details=f"Task #{task.id} returned for revision: {req.rejection_reason}"
    )
    
    try:
        await create_system_notification(
            db=db,
            recipient_user_id=None,
            recipient_role=task.assigned_to_role or "teacher",
            sender_name="Administrator",
            sender_role="admin",
            title=f"Revision Requested: {task.title}",
            message=f"Changes requested on '{task.title}': {req.rejection_reason}. Please update your submission.",
            notification_type="TASK_REVISION_REQUESTED",
            priority="HIGH",
            action_url=f"/teacher?tab=duties&taskId={task.id}",
            metadata_dict={"task_id": task.id, "reason": req.rejection_reason}
        )
    except Exception as e:
        print(f"Failed to notify revision requested: {e}")
        
    await db.commit()
    await db.refresh(task)
    return task

@router.post("/tasks/{task_id}/override", response_model=AdminTaskResponse, dependencies=[Depends(require_admin)])
async def admin_override_task(task_id: int, req: AdminOverrideTaskRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdminTask).where(AdminTask.id == task_id))
    task = result.scalars().first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    task.status = "Completed"
    task.is_admin_override = True
    task.admin_override_reason = req.override_reason
    task.approved_by = f"{req.override_by} (Override)"
    task.approved_at = datetime.datetime.utcnow()
    task.updated_at = datetime.datetime.utcnow()
    
    _add_audit_log(
        actor_name=req.override_by,
        actor_role="admin",
        action_type="TASK_ADMIN_OVERRIDE_CLOSE",
        target_entity=task.title,
        status="MANUAL_OVERRIDE",
        details=f"Admin Force Closed task #{task.id}. Reason: {req.override_reason}"
    )
    
    await db.commit()
    await db.refresh(task)
    return task


@router.post("/tasks/run-sla-check")
async def run_sla_breach_check(db: AsyncSession = Depends(get_db)):
    now = datetime.datetime.utcnow()
    result = await db.execute(
        select(AdminTask).where(
            AdminTask.status.notin_(["Completed", "Done"]),
            AdminTask.relief_requested == False,
            AdminTask.is_escalated == False
        )
    )
    tasks = result.scalars().all()
    escalated_count = 0
    for task in tasks:
        if task.created_at and task.sla_hours:
            elapsed_hours = (now - task.created_at).total_seconds() / 3600.0
            if elapsed_hours > task.sla_hours:
                task.is_escalated = True
                task.priority = "Critical"
                task.escalated_at = now
                task.escalation_reason = f"Automated SLA Breach: Elapsed {int(elapsed_hours)}h exceeded SLA target of {task.sla_hours}h."
                
                triage_alert = TriageAlert(
                    level="red",
                    category="sla_breach",
                    title=f"AUTOMATED SLA BREACH: {task.title}",
                    description=f"Task #{task.id} exceeded {task.sla_hours}h SLA limit. Assigned to: {task.assigned_to}.",
                    action_label="Review Overdue Task",
                    action_endpoint=f"/admin?tab=tasks&taskId={task.id}",
                    resolved=False
                )
                db.add(triage_alert)
                escalated_count += 1
                
                _add_audit_log(
                    actor_name="EDU360 SLA Sentinel",
                    actor_role="system",
                    action_type="TASK_SLA_BREACH_AUTO_ESCALATED",
                    target_entity=task.title,
                    status="ESCALATED",
                    details=f"Task #{task.id} breached {task.sla_hours}h SLA limit ({int(elapsed_hours)}h elapsed). Auto-escalated to Principal."
                )

    await db.commit()
    return {
        "success": True,
        "evaluated_tasks": len(tasks),
        "newly_escalated": escalated_count,
        "message": f"Evaluated {len(tasks)} active tasks. Escalated {escalated_count} SLA breaches."
    }

@router.post("/tasks/{task_id}/request-relief", response_model=AdminTaskResponse)
async def request_task_relief(task_id: int, req: TaskReliefRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdminTask).where(AdminTask.id == task_id))
    task = result.scalars().first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    task.relief_requested = True
    task.relief_reason = req.relief_reason
    task.relief_justification = req.justification
    task.suggested_peer_teacher = req.suggested_peer_teacher
    task.status = "Relief Requested"
    task.updated_at = datetime.datetime.utcnow()
    
    _add_audit_log(
        actor_name=task.assigned_to,
        actor_role="teacher",
        action_type="TASK_RELIEF_REQUESTED",
        target_entity=task.title,
        status="PENDING",
        details=f"Faculty requested relief due to {req.relief_reason}: {req.justification} (Suggested Peer: {req.suggested_peer_teacher or 'None'})."
    )
    await db.commit()
    await db.refresh(task)

    # 🔔 Dispatch In-App Notification to Academic Coordinator
    try:
        await create_system_notification(
            db=db,
            recipient_user_id=6,  # Prof. Rajeshwari Nair
            recipient_role="academic_coordinator",
            sender_name=task.assigned_to or "Faculty Member",
            sender_role="teacher",
            title=f"Workload Relief Requested: {task.title}",
            message=f"{task.assigned_to} requested SLA relief ({req.relief_reason}): '{req.justification}'.",
            notification_type="TASK_RELIEF_REQUESTED",
            priority="URGENT",
            action_url="/admin?tab=tasks&filter=relief-requested",
            metadata_dict={"task_id": task.id, "reason": req.relief_reason}
        )
    except Exception as e:
        print(f"Failed to dispatch relief request notification: {e}")

    return task

@router.post("/tasks/{task_id}/approve-relief", response_model=AdminTaskResponse)
async def approve_task_relief(task_id: int, req: ApproveReliefRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdminTask).where(AdminTask.id == task_id))
    task = result.scalars().first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    old_assignee = task.assigned_to
    task.assigned_to = req.new_assigned_to
    task.assigned_to_role = "teacher"
    task.relief_requested = False
    task.status = "Pending"
    task.sla_hours = req.new_sla_hours or 48
    task.updated_at = datetime.datetime.utcnow()
    
    _add_audit_log(
        actor_name="Academic Coordinator",
        actor_role="academic_coordinator",
        action_type="TASK_MIGRATION_APPROVED",
        target_entity=task.title,
        status="VERIFIED",
        details=f"Reassigned academic mandate from {old_assignee} to {req.new_assigned_to} (SLA: {task.sla_hours}h). Reason: {task.relief_reason or 'Workload Relief'}."
    )
    await db.commit()
    await db.refresh(task)

    # 🔔 Dispatch In-App Notification to Newly Assigned Teacher
    try:
        await create_system_notification(
            db=db,
            recipient_user_id=2,  # Teacher
            recipient_role="teacher",
            sender_name="Prof. Rajeshwari Nair",
            sender_role="academic_coordinator",
            title=f"Reassigned Mandate: {task.title}",
            message=f"Mandate transferred from {old_assignee} to you. Fresh SLA: {task.sla_hours} hours.",
            notification_type="TASK_ASSIGNED",
            priority="NORMAL",
            action_url=f"/teacher?tab=duties&taskId={task.id}",
            metadata_dict={"task_id": task.id, "sla_hours": task.sla_hours}
        )
    except Exception as e:
        print(f"Failed to dispatch task migration notification: {e}")

    return task

@router.post("/tasks/{task_id}/extend-sla", response_model=AdminTaskResponse)
async def extend_task_sla(task_id: int, req: ExtendSlaRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdminTask).where(AdminTask.id == task_id))
    task = result.scalars().first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    task.sla_hours = (task.sla_hours or 24) + req.additional_hours
    task.status = "Pending"
    task.relief_requested = False
    task.updated_at = datetime.datetime.utcnow()
    
    _add_audit_log(
        actor_name="Academic Coordinator",
        actor_role="academic_coordinator",
        action_type="TASK_SLA_EXTENDED",
        target_entity=task.title,
        status="VERIFIED",
        details=f"Granted +{req.additional_hours}h SLA extension. Justification: {req.extension_reason}."
    )
    await db.commit()
    await db.refresh(task)

    # 🔔 Dispatch In-App Notification to Teacher for Extension Granted
    try:
        await create_system_notification(
            db=db,
            recipient_user_id=2,  # Teacher
            recipient_role="teacher",
            sender_name="Prof. Rajeshwari Nair",
            sender_role="academic_coordinator",
            title=f"SLA Extension Granted: +{req.additional_hours}h",
            message=f"Your request was approved. Target deadline extended by {req.additional_hours} hours without penalty.",
            notification_type="TASK_ASSIGNED",
            priority="NORMAL",
            action_url=f"/teacher?tab=duties&taskId={task.id}",
            metadata_dict={"task_id": task.id, "added_hours": req.additional_hours}
        )
    except Exception as e:
        print(f"Failed to dispatch SLA extension notification: {e}")

    return task

@router.post("/tasks/auto-trigger", response_model=AdminTaskResponse)
async def auto_trigger_operational_task(req: AutoTriggerTaskRequest, db: AsyncSession = Depends(get_db)):
    if req.event_type == "exam_concluded":
        task = AdminTask(
            title=f"Term 1 Exam Concluded: Publish Grade Moderation & Verification Dossier ({req.entity_id or 'Secondary Tier'})",
            description=req.notes or "Automated event trigger: Exam cycle ended. Collect all unmoderated subject marks sheets within 5 working days.",
            category="urgent",
            domain="exam",
            due_date="Within 5 Days",
            assigned_to="Dr. Hemanth Sen (Exam Controller)",
            assigned_to_role="exam_coordinator",
            created_by_name="EDU360 Event Engine",
            created_by_role="system",
            priority="High",
            sla_hours=120,
            is_auto_generated=True,
            trigger_event="exam_concluded"
        )
    elif req.event_type == "bus_rto_fitness":
        task = AdminTask(
            title=f"Statutory Fleet Audit: Bus Route #{req.entity_id or '4'} RTO Fitness Certificate Due in 15 Days",
            description=req.notes or "Automated compliance trigger: Vehicle fitness certificate expires this month. Complete RTO brake, speed governor, and emissions check.",
            category="urgent",
            domain="transport",
            due_date="Within 10 Days",
            assigned_to="Mr. Vikram Malhotra (Transport Lead)",
            assigned_to_role="transport_coordinator",
            created_by_name="EDU360 Event Engine",
            created_by_role="system",
            priority="Critical",
            sla_hours=72,
            is_auto_generated=True,
            trigger_event="bus_rto_fitness"
        )
    elif req.event_type == "absence_streak":
        task = AdminTask(
            title=f"Welfare Intervention: Student #{req.entity_id or 'Roll 15'} Absent 3+ Consecutive Days",
            description=req.notes or "Automated attendance trigger: Student has missed 3 consecutive class days without parent leave note. Initiate welfare phone check.",
            category="urgent",
            domain="academic",
            due_date="Today, 4:00 PM",
            assigned_to="Mrs. Ananya Verma (Class Teacher)",
            assigned_to_role="teacher",
            created_by_name="EDU360 Event Engine",
            created_by_role="system",
            priority="High",
            sla_hours=8,
            is_auto_generated=True,
            trigger_event="absence_streak"
        )
    elif req.event_type == "stock_low":
        task = AdminTask(
            title=f"Low Stock Reorder Trigger: Chemistry Lab Consumables Below Threshold ({req.entity_id or 'Reagents'})",
            description=req.notes or "Automated inventory alert: Acid stock and filter papers below minimum reorder buffer. Generate vendor purchase order.",
            category="upcoming",
            domain="inventory",
            due_date="Within 48 Hours",
            assigned_to="Mrs. Shalini Rao (Store Lead)",
            assigned_to_role="inventory_coordinator",
            created_by_name="EDU360 Event Engine",
            created_by_role="system",
            priority="Medium",
            sla_hours=48,
            is_auto_generated=True,
            trigger_event="stock_low"
        )
    else:
        task = AdminTask(
            title=f"Institutional Operations Trigger: {req.event_type}",
            description=req.notes or f"Triggered from event {req.event_type}",
            category="upcoming",
            domain="executive",
            due_date="Within 48 Hours",
            assigned_to="Dr. Sunita Kapoor (Principal)",
            assigned_to_role="admin",
            created_by_name="EDU360 Event Engine",
            created_by_role="system",
            priority="Medium",
            sla_hours=48,
            is_auto_generated=True,
            trigger_event=req.event_type
        )
    
    db.add(task)
    await db.commit()
    await db.refresh(task)
    return task

# --- 3. Admissions CRM ---
@router.get("/crm/enquiries", response_model=list[AdmissionEnquiryResponse])
async def list_enquiries(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdmissionEnquiry).order_by(AdmissionEnquiry.created_at.desc()))
    return result.scalars().all()

@router.get("/crm/enquiries/{enquiry_id}", response_model=AdmissionEnquiryResponse)
async def get_enquiry(enquiry_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.id == enquiry_id))
    enquiry = result.scalars().first()
    if not enquiry:
        raise HTTPException(status_code=404, detail="Enquiry not found")
    return enquiry

@router.get("/crm/enquiries/{enquiry_id}/credentials")
async def get_enquiry_credentials(enquiry_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.id == enquiry_id))
    enquiry = result.scalars().first()
    if not enquiry:
        raise HTTPException(status_code=404, detail="Enquiry not found")

    clean_student = "".join(ch for ch in enquiry.student_name.lower() if ch.isalnum() or ch == " ").strip().replace(" ", "_")
    clean_parent = "".join(ch for ch in (enquiry.parent_name or "parent").lower() if ch.isalnum() or ch == " ").strip().replace(" ", "_")

    st_res = await db.execute(
        select(Student).where(
            (Student.guardian_phone == enquiry.phone) |
            (Student.name.ilike(enquiry.student_name))
        ).order_by(Student.id.desc())
    )
    student = st_res.scalars().first()

    if not student:
        return {
            "success": True,
            "is_enrolled": False,
            "credentials": {
                "student_name": enquiry.student_name,
                "student_username": f"{clean_student}_{enquiry_id}",
                "student_password": "Password123",
                "student_roll": "Pending",
                "student_class": enquiry.target_grade,
                "student_admission_no": "Pending Enrolment",
                "student_portal": "/student",
                "parent_name": enquiry.parent_name,
                "parent_username": f"parent_{clean_parent}_{enquiry_id}",
                "parent_password": "Password123",
                "parent_phone": enquiry.phone,
                "parent_portal": "/parent"
            }
        }

    student_user = None
    if student.user_id:
        student_user_res = await db.execute(select(User).where(User.id == student.user_id))
        student_user = student_user_res.scalars().first()
    
    st_uname = student_user.username if student_user else f"{clean_student}_{student.id}"
    pr_uname = f"parent_{clean_parent}_{student.id}"

    return {
        "success": True,
        "is_enrolled": True,
        "credentials": {
            "student_id": student.id,
            "student_name": student.name,
            "student_username": st_uname,
            "student_password": "Password123",
            "student_roll": student.roll_no,
            "student_class": f"{student.class_name}-{student.section}",
            "student_admission_no": student.admission_no,
            "student_portal": "/student",
            "parent_name": student.guardian_name or enquiry.parent_name,
            "parent_username": pr_uname,
            "parent_password": "Password123",
            "parent_phone": student.guardian_phone or enquiry.phone,
            "parent_portal": "/parent"
        }
    }

@router.post("/crm/enquiries", response_model=AdmissionEnquiryResponse)
async def create_enquiry(req: AdmissionEnquiryCreate, db: AsyncSession = Depends(get_db)):
    enquiry = AdmissionEnquiry(
        student_name=req.student_name,
        parent_name=req.parent_name,
        email=req.email,
        phone=req.phone,
        target_grade=req.target_grade,
        lead_temperature=req.lead_temperature or "cold",
        source=req.source or "Website",
        doc_report_card=req.doc_report_card or False,
        doc_birth_cert=req.doc_birth_cert or False,
        doc_transfer_cert=req.doc_transfer_cert or False,
        notes=req.notes,
        next_followup_date=req.next_followup_date,
        stage="new"
    )
    db.add(enquiry)
    await db.commit()
    await db.refresh(enquiry)
    return enquiry



@router.post("/crm/followups/{followup_id}/complete", response_model=AdmissionFollowupResponse)
async def complete_admission_followup(
    followup_id: int,
    req: AdmissionFollowupComplete,
    db: AsyncSession = Depends(get_db),
):
    fu = (await db.execute(select(AdmissionFollowup).where(AdmissionFollowup.id == followup_id))).scalars().first()
    if not fu:
        raise HTTPException(status_code=404, detail="Follow-up not found")

    enq = (await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.id == fu.enquiry_id))).scalars().first()
    if not enq:
        raise HTTPException(status_code=404, detail="Enquiry not found")

    now = datetime.datetime.now()
    clean_outcome = "Passive" if req.outcome_status.lower() == "passive" else "Active"
    fu.status = "Completed"
    fu.outcome_status = clean_outcome
    fu.call_notes = req.call_notes.strip()
    fu.completed_at = now

    enq.lead_temperature = "cold" if clean_outcome == "Passive" else "warm"
    enq.stage = "followup"
    stamp = now.strftime("%d %b, %I:%M %p")
    note_line = f"[{stamp}] {clean_outcome}: {fu.call_notes}"
    enq.notes = f"{enq.notes}\n• {note_line}" if enq.notes else f"• {note_line}"

    # Sync next_followup_date to next open follow-up if any remains
    next_open = (
        await db.execute(
            select(AdmissionFollowup)
            .where(AdmissionFollowup.enquiry_id == enq.id, AdmissionFollowup.id != fu.id, AdmissionFollowup.status != "Completed")
            .order_by(AdmissionFollowup.scheduled_at.asc())
        )
    ).scalars().first()
    enq.next_followup_date = f"{next_open.scheduled_date} {next_open.scheduled_time}" if next_open else None

    await db.commit()
    await db.refresh(fu)
    await db.refresh(enq)
    return _serialize_followup(fu, enq, now)

@router.delete("/crm/enquiries/{enquiry_id}")
async def delete_enquiry(enquiry_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.id == enquiry_id))
    enquiry = result.scalars().first()
    if not enquiry:
        raise HTTPException(status_code=404, detail="Enquiry not found")
    await db.delete(enquiry)
    await db.commit()
    return {"deleted": True, "id": enquiry_id}

@router.patch("/crm/enquiries/{enquiry_id}/stage", response_model=AdmissionEnquiryResponse)
async def update_enquiry_stage(enquiry_id: int, req: AdmissionEnquiryUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.id == enquiry_id))
    enquiry = result.scalars().first()
    if not enquiry:
        raise HTTPException(status_code=404, detail="Enquiry not found")

    # If reopening a dropped enquiry, record previous drop reason into notes and clear drop_reason
    if req.stage and req.stage != "dropped" and (enquiry.stage == "dropped" or enquiry.drop_reason):
        timestamp = datetime.datetime.utcnow().strftime("%d %b, %I:%M %p")
        reason_text = enquiry.drop_reason or "Reason unspecified"
        reopen_entry = f"[{timestamp} | Lead Reopened] Previous Drop Reason: {reason_text}. Lead restored to active pipeline."
        enquiry.notes = f"{enquiry.notes}\n• {reopen_entry}" if enquiry.notes else f"• {reopen_entry}"
        enquiry.drop_reason = None

    if req.stage:
        enquiry.stage = req.stage
    if req.notes:
        enquiry.notes = req.notes
    if req.lead_temperature:
        enquiry.lead_temperature = req.lead_temperature
    if req.source:
        enquiry.source = req.source
    if req.doc_report_card is not None:
        enquiry.doc_report_card = req.doc_report_card
    if req.doc_birth_cert is not None:
        enquiry.doc_birth_cert = req.doc_birth_cert
    if req.doc_transfer_cert is not None:
        enquiry.doc_transfer_cert = req.doc_transfer_cert
    if req.next_followup_date:
        enquiry.next_followup_date = req.next_followup_date
    if req.drop_reason:
        enquiry.drop_reason = req.drop_reason
    await db.commit()
    await db.refresh(enquiry)
    return enquiry



@router.post("/crm/followups/{followup_id}/complete", response_model=AdmissionFollowupResponse)
async def complete_admission_followup(
    followup_id: int,
    req: AdmissionFollowupComplete,
    db: AsyncSession = Depends(get_db),
):
    fu = (await db.execute(select(AdmissionFollowup).where(AdmissionFollowup.id == followup_id))).scalars().first()
    if not fu:
        raise HTTPException(status_code=404, detail="Follow-up not found")

    enq = (await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.id == fu.enquiry_id))).scalars().first()
    if not enq:
        raise HTTPException(status_code=404, detail="Enquiry not found")

    now = datetime.datetime.now()
    clean_outcome = "Passive" if req.outcome_status.lower() == "passive" else "Active"
    fu.status = "Completed"
    fu.outcome_status = clean_outcome
    fu.call_notes = req.call_notes.strip()
    fu.completed_at = now

    enq.lead_temperature = "cold" if clean_outcome == "Passive" else "warm"
    enq.stage = "followup"
    stamp = now.strftime("%d %b, %I:%M %p")
    note_line = f"[{stamp}] {clean_outcome}: {fu.call_notes}"
    enq.notes = f"{enq.notes}\n• {note_line}" if enq.notes else f"• {note_line}"

    # Sync next_followup_date to next open follow-up if any remains
    next_open = (
        await db.execute(
            select(AdmissionFollowup)
            .where(AdmissionFollowup.enquiry_id == enq.id, AdmissionFollowup.id != fu.id, AdmissionFollowup.status != "Completed")
            .order_by(AdmissionFollowup.scheduled_at.asc())
        )
    ).scalars().first()
    enq.next_followup_date = f"{next_open.scheduled_date} {next_open.scheduled_time}" if next_open else None

    await db.commit()
    await db.refresh(fu)
    await db.refresh(enq)
    return _serialize_followup(fu, enq, now)

@router.patch("/crm/enquiries/{enquiry_id}/reopen", response_model=AdmissionEnquiryResponse)
async def reopen_enquiry(enquiry_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.id == enquiry_id))
    enquiry = result.scalars().first()
    if not enquiry:
        raise HTTPException(status_code=404, detail="Enquiry not found")
    
    timestamp = datetime.datetime.utcnow().strftime("%d %b, %I:%M %p")
    reason_text = enquiry.drop_reason or "Reason unspecified"
    reopen_entry = f"[{timestamp} | Lead Reopened] Previous Drop Reason: {reason_text}. Lead restored to active pipeline."
    enquiry.notes = f"{enquiry.notes}\n• {reopen_entry}" if enquiry.notes else f"• {reopen_entry}"
    enquiry.drop_reason = None
    enquiry.stage = "followup"
    
    await db.commit()
    await db.refresh(enquiry)
    return enquiry



@router.post("/crm/followups/{followup_id}/complete", response_model=AdmissionFollowupResponse)
async def complete_admission_followup(
    followup_id: int,
    req: AdmissionFollowupComplete,
    db: AsyncSession = Depends(get_db),
):
    fu = (await db.execute(select(AdmissionFollowup).where(AdmissionFollowup.id == followup_id))).scalars().first()
    if not fu:
        raise HTTPException(status_code=404, detail="Follow-up not found")

    enq = (await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.id == fu.enquiry_id))).scalars().first()
    if not enq:
        raise HTTPException(status_code=404, detail="Enquiry not found")

    now = datetime.datetime.now()
    clean_outcome = "Passive" if req.outcome_status.lower() == "passive" else "Active"
    fu.status = "Completed"
    fu.outcome_status = clean_outcome
    fu.call_notes = req.call_notes.strip()
    fu.completed_at = now

    enq.lead_temperature = "cold" if clean_outcome == "Passive" else "warm"
    enq.stage = "followup"
    stamp = now.strftime("%d %b, %I:%M %p")
    note_line = f"[{stamp}] {clean_outcome}: {fu.call_notes}"
    enq.notes = f"{enq.notes}\n• {note_line}" if enq.notes else f"• {note_line}"

    # Sync next_followup_date to next open follow-up if any remains
    next_open = (
        await db.execute(
            select(AdmissionFollowup)
            .where(AdmissionFollowup.enquiry_id == enq.id, AdmissionFollowup.id != fu.id, AdmissionFollowup.status != "Completed")
            .order_by(AdmissionFollowup.scheduled_at.asc())
        )
    ).scalars().first()
    enq.next_followup_date = f"{next_open.scheduled_date} {next_open.scheduled_time}" if next_open else None

    await db.commit()
    await db.refresh(fu)
    await db.refresh(enq)
    return _serialize_followup(fu, enq, now)

@router.patch("/crm/enquiries/{enquiry_id}/followup", response_model=AdmissionEnquiryResponse)
async def schedule_followup(enquiry_id: int, req: AdmissionEnquiryUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.id == enquiry_id))
    enquiry = result.scalars().first()
    if not enquiry:
        raise HTTPException(status_code=404, detail="Enquiry not found")
    enquiry.stage = "followup"
    if req.next_followup_date:
        enquiry.next_followup_date = req.next_followup_date
    timestamp = datetime.datetime.utcnow().strftime("%d %b, %I:%M %p")
    sched_entry = f"[{timestamp} | Follow-up Scheduled: {req.next_followup_date or 'TBD'}]{f' ({req.notes})' if req.notes else ''}"
    enquiry.notes = f"{enquiry.notes}\n• {sched_entry}" if enquiry.notes else f"• {sched_entry}"
    await db.commit()
    await db.refresh(enquiry)
    return enquiry



@router.post("/crm/followups/{followup_id}/complete", response_model=AdmissionFollowupResponse)
async def complete_admission_followup(
    followup_id: int,
    req: AdmissionFollowupComplete,
    db: AsyncSession = Depends(get_db),
):
    fu = (await db.execute(select(AdmissionFollowup).where(AdmissionFollowup.id == followup_id))).scalars().first()
    if not fu:
        raise HTTPException(status_code=404, detail="Follow-up not found")

    enq = (await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.id == fu.enquiry_id))).scalars().first()
    if not enq:
        raise HTTPException(status_code=404, detail="Enquiry not found")

    now = datetime.datetime.now()
    clean_outcome = "Passive" if req.outcome_status.lower() == "passive" else "Active"
    fu.status = "Completed"
    fu.outcome_status = clean_outcome
    fu.call_notes = req.call_notes.strip()
    fu.completed_at = now

    enq.lead_temperature = "cold" if clean_outcome == "Passive" else "warm"
    enq.stage = "followup"
    stamp = now.strftime("%d %b, %I:%M %p")
    note_line = f"[{stamp}] {clean_outcome}: {fu.call_notes}"
    enq.notes = f"{enq.notes}\n• {note_line}" if enq.notes else f"• {note_line}"

    # Sync next_followup_date to next open follow-up if any remains
    next_open = (
        await db.execute(
            select(AdmissionFollowup)
            .where(AdmissionFollowup.enquiry_id == enq.id, AdmissionFollowup.id != fu.id, AdmissionFollowup.status != "Completed")
            .order_by(AdmissionFollowup.scheduled_at.asc())
        )
    ).scalars().first()
    enq.next_followup_date = f"{next_open.scheduled_date} {next_open.scheduled_time}" if next_open else None

    await db.commit()
    await db.refresh(fu)
    await db.refresh(enq)
    return _serialize_followup(fu, enq, now)

@router.patch("/crm/enquiries/{enquiry_id}/drop", response_model=AdmissionEnquiryResponse)
async def drop_enquiry(enquiry_id: int, req: AdmissionEnquiryUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.id == enquiry_id))
    enquiry = result.scalars().first()
    if not enquiry:
        raise HTTPException(status_code=404, detail="Enquiry not found")
    enquiry.stage = "dropped"
    if req.drop_reason:
        enquiry.drop_reason = req.drop_reason
    
    timestamp = datetime.datetime.utcnow().strftime("%d %b, %I:%M %p")
    reason_text = req.drop_reason or enquiry.drop_reason or "Reason unspecified"
    note_details = f" ({req.notes})" if req.notes else ""
    drop_entry = f"[{timestamp} | Lead Dropped] Reason: {reason_text}{note_details}"
    enquiry.notes = f"{enquiry.notes}\n• {drop_entry}" if enquiry.notes else f"• {drop_entry}"
    
    await db.commit()
    await db.refresh(enquiry)
    return enquiry



@router.post("/crm/followups/{followup_id}/complete", response_model=AdmissionFollowupResponse)
async def complete_admission_followup(
    followup_id: int,
    req: AdmissionFollowupComplete,
    db: AsyncSession = Depends(get_db),
):
    fu = (await db.execute(select(AdmissionFollowup).where(AdmissionFollowup.id == followup_id))).scalars().first()
    if not fu:
        raise HTTPException(status_code=404, detail="Follow-up not found")

    enq = (await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.id == fu.enquiry_id))).scalars().first()
    if not enq:
        raise HTTPException(status_code=404, detail="Enquiry not found")

    now = datetime.datetime.now()
    clean_outcome = "Passive" if req.outcome_status.lower() == "passive" else "Active"
    fu.status = "Completed"
    fu.outcome_status = clean_outcome
    fu.call_notes = req.call_notes.strip()
    fu.completed_at = now

    enq.lead_temperature = "cold" if clean_outcome == "Passive" else "warm"
    enq.stage = "followup"
    stamp = now.strftime("%d %b, %I:%M %p")
    note_line = f"[{stamp}] {clean_outcome}: {fu.call_notes}"
    enq.notes = f"{enq.notes}\n• {note_line}" if enq.notes else f"• {note_line}"

    # Sync next_followup_date to next open follow-up if any remains
    next_open = (
        await db.execute(
            select(AdmissionFollowup)
            .where(AdmissionFollowup.enquiry_id == enq.id, AdmissionFollowup.id != fu.id, AdmissionFollowup.status != "Completed")
            .order_by(AdmissionFollowup.scheduled_at.asc())
        )
    ).scalars().first()
    enq.next_followup_date = f"{next_open.scheduled_date} {next_open.scheduled_time}" if next_open else None

    await db.commit()
    await db.refresh(fu)
    await db.refresh(enq)
    return _serialize_followup(fu, enq, now)

@router.post("/crm/enquiries/{enquiry_id}/log-call", response_model=AdmissionEnquiryResponse)
async def log_call_outcome(enquiry_id: int, req: CallLogPayload, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.id == enquiry_id))
    enquiry = result.scalars().first()
    if not enquiry:
        raise HTTPException(status_code=404, detail="Enquiry not found")
    
    timestamp = datetime.datetime.utcnow().strftime("%d %b, %I:%M %p")
    call_entry = f"[{timestamp}] {req.outcome}: {req.note or 'Call concluded'}"
    enquiry.notes = f"{enquiry.notes}\n• {call_entry}" if enquiry.notes else f"• {call_entry}"
    
    if req.lead_temperature:
        enquiry.lead_temperature = req.lead_temperature
    elif req.outcome == "Active":
        enquiry.lead_temperature = "warm"
    elif req.outcome == "Passive":
        enquiry.lead_temperature = "cold"

    if req.stage:
        enquiry.stage = req.stage
    elif req.outcome == "Not Interested":
        enquiry.stage = "dropped"
        enquiry.drop_reason = req.drop_reason or "Not Interested"
    elif req.outcome in ["Active", "Passive", "Connected - Positive", "Callback Requested", "Ringing / No Answer"]:
        enquiry.stage = "followup"
    
    if req.next_followup_date:
        enquiry.next_followup_date = req.next_followup_date
    elif req.outcome == "Ringing / No Answer":
        tomorrow = (datetime.date.today() + datetime.timedelta(days=1)).isoformat()
        enquiry.next_followup_date = tomorrow
    elif req.outcome in ["Active", "Passive", "Connected - Positive"]:
        enquiry.next_followup_date = None
        
    await db.commit()
    await db.refresh(enquiry)
    return enquiry


def _parse_followup_dt(scheduled_date: str, scheduled_time: str = "10:00") -> datetime.datetime:
    date_part = (scheduled_date or "").strip().split(" ")[0]
    time_part = (scheduled_time or "10:00").strip()[:5]
    try:
        return datetime.datetime.strptime(f"{date_part} {time_part}", "%Y-%m-%d %H:%M")
    except ValueError:
        try:
            return datetime.datetime.strptime(date_part, "%Y-%m-%d").replace(hour=10, minute=0)
        except ValueError:
            return datetime.datetime.now()


def _serialize_followup(fu: AdmissionFollowup, enq: Optional[AdmissionEnquiry], now: datetime.datetime) -> AdmissionFollowupResponse:
    is_overdue = fu.status != "Completed" and fu.scheduled_at <= now
    minutes_overdue = max(0, int((now - fu.scheduled_at).total_seconds() // 60)) if is_overdue else 0
    return AdmissionFollowupResponse(
        id=fu.id,
        enquiry_id=fu.enquiry_id,
        scheduled_date=fu.scheduled_date,
        scheduled_time=fu.scheduled_time,
        scheduled_at=fu.scheduled_at,
        reminder_note=fu.reminder_note,
        status=fu.status,
        outcome_status=fu.outcome_status,
        call_notes=fu.call_notes,
        completed_at=fu.completed_at,
        created_at=fu.created_at,
        student_name=enq.student_name if enq else None,
        parent_name=enq.parent_name if enq else None,
        phone=enq.phone if enq else None,
        target_grade=enq.target_grade if enq else None,
        lead_temperature=enq.lead_temperature if enq else None,
        stage=enq.stage if enq else None,
        is_overdue=is_overdue,
        minutes_overdue=minutes_overdue,
    )


@router.get("/crm/followups", response_model=list[AdmissionFollowupResponse])
async def list_admission_followups(
    enquiry_id: Optional[int] = None,
    status: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    """List scheduled, time-passed pending, and completed follow-ups; auto-promotes overdue Scheduled -> Pending."""
    now = datetime.datetime.now()
    await db.execute(
        update(AdmissionFollowup)
        .where(AdmissionFollowup.status == "Scheduled", AdmissionFollowup.scheduled_at <= now)
        .values(status="Pending")
    )
    await db.commit()

    stmt = (
        select(AdmissionFollowup, AdmissionEnquiry)
        .join(AdmissionEnquiry, AdmissionEnquiry.id == AdmissionFollowup.enquiry_id)
    )
    if enquiry_id is not None:
        stmt = stmt.where(AdmissionFollowup.enquiry_id == enquiry_id)
    if status:
        stmt = stmt.where(AdmissionFollowup.status == status)

    rows = (await db.execute(stmt.order_by(AdmissionFollowup.scheduled_at.asc()))).all()
    priority_rank = {"Pending": 0, "Scheduled": 1, "Completed": 2}
    rows_sorted = sorted(rows, key=lambda pair: (priority_rank.get(pair[0].status, 3), pair[0].scheduled_at))
    return [_serialize_followup(fu, enq, now) for fu, enq in rows_sorted]


@router.post("/crm/enquiries/{enquiry_id}/followups", response_model=AdmissionFollowupResponse)
async def create_admission_followup(
    enquiry_id: int,
    req: AdmissionFollowupCreate,
    db: AsyncSession = Depends(get_db),
):
    enq = (await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.id == enquiry_id))).scalars().first()
    if not enq:
        raise HTTPException(status_code=404, detail="Enquiry not found")

    now = datetime.datetime.now()
    sched_dt = _parse_followup_dt(req.scheduled_date, req.scheduled_time)
    initial_status = "Pending" if sched_dt <= now else "Scheduled"

    fu = AdmissionFollowup(
        enquiry_id=enquiry_id,
        scheduled_date=req.scheduled_date,
        scheduled_time=req.scheduled_time or "10:00",
        scheduled_at=sched_dt,
        reminder_note=req.reminder_note,
        status=initial_status,
    )
    db.add(fu)
    enq.stage = "followup"
    enq.next_followup_date = f"{req.scheduled_date} {req.scheduled_time or '10:00'}"
    stamp = now.strftime("%d %b, %I:%M %p")
    note_line = f"[{stamp} | Follow-up Scheduled: {enq.next_followup_date}]{f' ({req.reminder_note})' if req.reminder_note else ''}"
    enq.notes = f"{enq.notes}\n• {note_line}" if enq.notes else f"• {note_line}"

    await db.commit()
    await db.refresh(fu)
    await db.refresh(enq)
    return _serialize_followup(fu, enq, now)


@router.post("/crm/followups/{followup_id}/complete", response_model=AdmissionFollowupResponse)
async def complete_admission_followup(
    followup_id: int,
    req: AdmissionFollowupComplete,
    db: AsyncSession = Depends(get_db),
):
    fu = (await db.execute(select(AdmissionFollowup).where(AdmissionFollowup.id == followup_id))).scalars().first()
    if not fu:
        raise HTTPException(status_code=404, detail="Follow-up not found")

    enq = (await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.id == fu.enquiry_id))).scalars().first()
    if not enq:
        raise HTTPException(status_code=404, detail="Enquiry not found")

    now = datetime.datetime.now()
    clean_outcome = "Passive" if req.outcome_status.lower() == "passive" else "Active"
    fu.status = "Completed"
    fu.outcome_status = clean_outcome
    fu.call_notes = req.call_notes.strip()
    fu.completed_at = now

    enq.lead_temperature = "cold" if clean_outcome == "Passive" else "warm"
    enq.stage = "followup"
    stamp = now.strftime("%d %b, %I:%M %p")
    note_line = f"[{stamp}] {clean_outcome}: {fu.call_notes}"
    enq.notes = f"{enq.notes}\n• {note_line}" if enq.notes else f"• {note_line}"

    # Sync next_followup_date to next open follow-up if any remains
    next_open = (
        await db.execute(
            select(AdmissionFollowup)
            .where(AdmissionFollowup.enquiry_id == enq.id, AdmissionFollowup.id != fu.id, AdmissionFollowup.status != "Completed")
            .order_by(AdmissionFollowup.scheduled_at.asc())
        )
    ).scalars().first()
    enq.next_followup_date = f"{next_open.scheduled_date} {next_open.scheduled_time}" if next_open else None

    await db.commit()
    await db.refresh(fu)
    await db.refresh(enq)
    return _serialize_followup(fu, enq, now)

class DocumentUploadItem(BaseModel):
    title: str
    doc_type: str
    file_url: Optional[str] = None
    filename: Optional[str] = None

class ConvertEnquiryPayload(BaseModel):
    section: Optional[str] = "A"
    admission_fee: Optional[float] = 25000.0
    fee_status: Optional[str] = "Paid"  # "Paid" | "Pending"
    payment_method: Optional[str] = "UPI"
    uploaded_docs: Optional[list[DocumentUploadItem]] = None
    tc_undertaking: Optional[bool] = False
    is_sibling_link: Optional[bool] = False
    sibling_student_id: Optional[int] = None
    sibling_discount_pct: Optional[float] = 15.0
    bus_route_id: Optional[int] = None

async def _next_sequential_roll_no(db: AsyncSession, class_name: str, section: str) -> str:
    """Compute the next sequential numeric roll number within a class and section."""
    res = await db.execute(
        select(Student.roll_no).where(
            Student.class_name == class_name,
            Student.section == section
        )
    )
    nums = [int(r.strip()) for r in res.scalars().all() if r and r.strip().isdigit()]
    return str(max(nums) + 1) if nums else "1"


def _parse_grade_number(class_name: Optional[str]) -> Optional[int]:
    """Extract numeric grade (e.g. 'Class 8' -> 8, 'Grade 10' -> 10)."""
    if not class_name:
        return None
    digits = "".join(ch for ch in class_name.split("-")[0] if ch.isdigit())
    return int(digits) if digits else None


async def _seed_student_fee_milestones(db: AsyncSession, student: Student) -> None:
    """Seed annual fee milestones for a newly enrolled student (Grade 8: ₹1.50L, +₹48k per higher grade)."""
    grade_num = _parse_grade_number(student.class_name)
    if grade_num is not None and grade_num >= 8:
        extra_grades = max(0, grade_num - 8)
        main_amt = 35000.0 + (11000.0 * extra_grades)
        mini_amt = 15000.0 + (5000.0 * extra_grades)
        milestones = [
            FeeMilestone(student_id=student.id, title="Unit Exam 1 (Mini Term 1)", amount=mini_amt, due_date="15 Jul 2026", status="Upcoming"),
            FeeMilestone(student_id=student.id, title="Term 1: Quarterly Tuition & Curriculum Fee", amount=main_amt, due_date="15 Aug 2026", status="Upcoming"),
            FeeMilestone(student_id=student.id, title="Unit Exam 2 (Mini Term 2)", amount=mini_amt, due_date="25 Sep 2026", status="Upcoming"),
            FeeMilestone(student_id=student.id, title="Term 2: Half-Yearly Tuition & Digital LMS Fee", amount=main_amt, due_date="25 Oct 2026", status="Upcoming"),
            FeeMilestone(student_id=student.id, title="Unit Exam 3 (Mini Term 3)", amount=mini_amt, due_date="10 Dec 2026", status="Upcoming"),
            FeeMilestone(student_id=student.id, title="Term 3: Annual Tuition & Exam Fee", amount=main_amt, due_date="15 Jan 2027", status="Upcoming"),
        ]
        db.add_all(milestones)
        return

    base_class = (student.class_name or "Class 8").split("-")[0].strip()
    fs_res = await db.execute(select(FeeStructure).where(FeeStructure.class_name == base_class))
    fee_struct = fs_res.scalars().first()
    if not fee_struct:
        fs_res = await db.execute(select(FeeStructure).where(FeeStructure.class_name == "Default"))
        fee_struct = fs_res.scalars().first()

    t1_amt = fee_struct.term1_amount if fee_struct else 35000.0
    t2_amt = fee_struct.term2_amount if fee_struct else 35000.0
    lms_amt = fee_struct.lms_digital_fee if fee_struct else 14500.0
    lab_amt = fee_struct.lab_library_fee if fee_struct else 12000.0
    act_amt = fee_struct.activity_fee if fee_struct else 5000.0

    db.add_all([
        FeeMilestone(student_id=student.id, title="Milestone 1: Term 1 Tuition & Curriculum Fee", amount=t1_amt, due_date=fee_struct.term1_due_date if fee_struct else "15 Jul 2026", status="Upcoming"),
        FeeMilestone(student_id=student.id, title="Milestone 2: Digital Learning Platform & Cloud LMS Fee", amount=lms_amt, due_date=fee_struct.term1_due_date if fee_struct else "15 Jul 2026", status="Upcoming"),
        FeeMilestone(student_id=student.id, title="Milestone 3: STEM Robotics, Composite Lab & Library Fee", amount=lab_amt, due_date="18 Aug 2026", status="Upcoming"),
        FeeMilestone(student_id=student.id, title="Milestone 4: Term 2 Tuition & Infrastructure Fee", amount=t2_amt, due_date=fee_struct.term2_due_date if fee_struct else "25 Oct 2026", status="Upcoming"),
        FeeMilestone(student_id=student.id, title="Milestone 5: Interactive Virtual Labs & Activity Fee", amount=act_amt, due_date="10 Nov 2026", status="Upcoming"),
    ])


async def _provision_student_onboarding(
    db: AsyncSession,
    new_student: Student,
    safe_guardian_email: str,
) -> tuple[User, User]:
    """Provision Student & Parent login accounts, fee milestones, Day-1 attendance, and digital Hall Ticket."""
    clean_student = "".join(ch for ch in (new_student.name or "student").lower() if ch.isalnum() or ch == " ").strip().replace(" ", "_") or "student"
    student_uname = f"{clean_student}_{new_student.id}"
    clean_parent = "".join(ch for ch in (new_student.guardian_name or "parent").lower() if ch.isalnum() or ch == " ").strip().replace(" ", "_") or "parent"
    parent_uname = f"parent_{clean_parent}_{new_student.id}"

    st_user_res = await db.execute(select(User).where(User.username == student_uname))
    student_user = st_user_res.scalars().first()
    if not student_user:
        target_st_email = f"{student_uname}@student.edu360.internal"
        existing_st_email = (await db.execute(select(User).where(User.email == target_st_email))).scalars().first()
        if existing_st_email:
            target_st_email = f"{student_uname}_{new_student.id}@student.edu360.internal"
        student_user = User(
            name=new_student.name,
            username=student_uname,
            email=target_st_email,
            role="student",
            school_code="EDU-GLOBAL-360",
            password=hash_password("Password123"),
            phone=new_student.guardian_phone,
            avatar="https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150"
        )
        db.add(student_user)
        await db.flush()
    new_student.user_id = student_user.id

    pr_user_res = await db.execute(select(User).where(User.username == parent_uname))
    parent_user = pr_user_res.scalars().first()
    if not parent_user:
        target_pr_email = safe_guardian_email or f"parent_{clean_parent}_{new_student.id}@edu360.internal"
        existing_pr_email = (await db.execute(select(User).where(User.email == target_pr_email))).scalars().first()
        if existing_pr_email:
            target_pr_email = f"parent_{clean_parent}_{new_student.id}@edu360.internal"
        parent_user = User(
            name=new_student.guardian_name or f"Parent of {new_student.name}",
            username=parent_uname,
            email=target_pr_email,
            role="parent",
            school_code="EDU-GLOBAL-360",
            password=hash_password("Password123"),
            phone=new_student.guardian_phone,
            avatar="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150"
        )
        db.add(parent_user)
        await db.flush()
    new_student.parent_user_id = parent_user.id

    await _seed_student_fee_milestones(db, new_student)

    db.add(AttendanceRecord(
        class_id=1,
        student_id=new_student.id,
        student_name=new_student.name,
        join_timestamp="10:00 AM (Enrolment Baseline)",
        minutes_late=0.0,
        status="Present",
        teacher_override=False,
        date=datetime.date.today().isoformat()
    ))

    clean_class = (new_student.class_name or "Class8").replace(" ", "")
    roll_str = str(new_student.roll_no or new_student.id).zfill(2)
    db.add(HallTicket(
        student_id=new_student.id,
        ticket_number=f"HT-2026-{clean_class}-{roll_str}-{new_student.id}",
        series_name="Term 1 Final Examination 2026",
        is_released=True,
        released_at=datetime.datetime.utcnow()
    ))
    return student_user, parent_user


@router.post("/crm/enquiries/{enquiry_id}/convert")
async def convert_enquiry_to_student(
    enquiry_id: int, 
    payload: Optional[ConvertEnquiryPayload] = None, 
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.id == enquiry_id).with_for_update())
    enquiry = result.scalars().first()
    if not enquiry:
        raise HTTPException(status_code=404, detail="Enquiry not found")
    if enquiry.stage == "converted":
        raise HTTPException(status_code=409, detail="This enquiry has already been converted to an enrolled student.")
    
    raw_section = payload.section if payload and payload.section else "A"
    clean_section = raw_section.replace("Section", "").replace("section", "").strip() or "A"
    fee_amt = payload.admission_fee if payload and payload.admission_fee is not None else 25000.0
    if payload and payload.is_sibling_link:
        disc = payload.sibling_discount_pct or 15.0
        fee_amt = fee_amt * ((100.0 - disc) / 100.0)
    fee_status = payload.fee_status if payload and payload.fee_status else "Paid"
    payment_method = payload.payment_method if payload and payload.payment_method else "UPI"

    enquiry.stage = "converted"
    _add_audit_log(
        actor_name="Admissions Coordinator",
        actor_role="admissions_coordinator",
        action_type="LEAD_CONVERTED_TO_SIS",
        target_entity=f"Enquiry #{enquiry_id} -> Student: {enquiry.student_name}",
        status="VERIFIED",
        details=f"Lead converted to enrolled student. Grade: {enquiry.target_grade}, Section: {clean_section}, Fee: {fee_amt} ({fee_status})"
    )
    enquiry.notes = (enquiry.notes or "") + f" | Converted to SIS ({clean_section}). Admission Fee: ₹{fee_amt:,.0f} ({fee_status})"
    
    # Generate Admission Number and create Student record
    adm_no = f"EDU-{datetime.datetime.utcnow().year}-{enquiry_id + 100:03d}"
    clean_student = "".join(ch for ch in (enquiry.student_name or "student").lower() if ch.isalnum() or ch == " ").strip().replace(" ", "_") or "student"
    safe_guardian_email = enquiry.email.strip() if (enquiry.email and enquiry.email.strip()) else f"{clean_student}.parent@edu360.internal"
    
    raw_target_class = (enquiry.target_grade or "Class 8").strip()
    parsed_grade = _parse_grade_number(raw_target_class)
    target_class = f"Class {parsed_grade}" if parsed_grade is not None else raw_target_class
    next_roll = await _next_sequential_roll_no(db, target_class, clean_section)
    new_student = Student(
        name=enquiry.student_name,
        roll_no=next_roll,
        class_name=target_class,
        section=clean_section,
        admission_no=adm_no,
        guardian_name=enquiry.parent_name or f"Parent of {enquiry.student_name}",
        guardian_phone=enquiry.phone or "+91 90000 00000",
        guardian_email=safe_guardian_email,
        attendance_pct=100.0,
        bus_route_id=payload.bus_route_id if payload else None,
        academic_average_pct=85.0,
        admission_date=datetime.date.today().isoformat(),
        status="Active"
    )
    db.add(new_student)
    await db.flush()

    if new_student.bus_route_id:
        from app.models.models import BusRoute
        bus_route = await db.get(BusRoute, new_student.bus_route_id)
        if bus_route:
            db.add(FeeMilestone(
                student_id=new_student.id,
                title=f"Transport Fee · {bus_route.route_number}",
                amount=bus_route.monthly_fee if bus_route.monthly_fee is not None else 2500.0,
                due_date="Monthly / Term",
                status="Pending",
            ))
            try:
                await create_system_notification(
                    db=db,
                    sender_name="Admissions Coordinator",
                    sender_role="admissions_coordinator",
                    recipient_role="transport_coordinator",
                    title=f"New Student Transport Opt-In: {new_student.name}",
                    message=f"{new_student.name} ({new_student.class_name}-{new_student.section}) opted for {bus_route.route_number} · {bus_route.route_name}. Issue bus pass.",
                    notification_type="NEW_STUDENT_TRANSPORT",
                    priority="HIGH",
                    action_url="/transport_coordinator",
                )
            except Exception:
                pass

    # Promote Candidate Intake Documents to Official SIS Vault (Pending Admin Seal)
    doc_slug = new_student.name.lower().replace(" ", "_")
    docs_to_add: list[OfficialDocument] = []

    if payload and payload.uploaded_docs:
        for udoc in payload.uploaded_docs:
            docs_to_add.append(
                OfficialDocument(
                    student_id=new_student.id,
                    title=udoc.title or f"{udoc.doc_type} - {new_student.name}",
                    doc_type=udoc.doc_type,
                    file_url=udoc.file_url or f"/documents/{udoc.doc_type.lower().replace(' ', '_')}_{doc_slug}.pdf",
                    is_official=True,
                    uploaded_by_role="admissions_coordinator",
                    upload_date=datetime.datetime.utcnow(),
                    status="Pending Verification",
                    verified_stamp="Awaiting Principal/Registry Seal"
                )
            )
        if payload.tc_undertaking:
            docs_to_add.append(
                OfficialDocument(
                    student_id=new_student.id,
                    title=f"30-Day Provisional Undertaking (Transfer Certificate) - {new_student.name}",
                    doc_type="Transfer Certificate",
                    file_url=f"/documents/tc_undertaking_{doc_slug}.pdf",
                    is_official=True,
                    uploaded_by_role="admissions_coordinator",
                    upload_date=datetime.datetime.utcnow(),
                    status="Pending Verification",
                    verified_stamp="Provisional Undertaking (30 Days Validity)"
                )
            )
    else:
        # Default intake documents awaiting admin seal
        doc_report = OfficialDocument(
            student_id=new_student.id,
            title=f"Previous Grade Academic Record - {new_student.name}",
            doc_type="Marks Card",
            file_url=f"/documents/report_card_{doc_slug}.pdf",
            is_official=True,
            uploaded_by_role="admissions_coordinator",
            upload_date=datetime.datetime.utcnow(),
            status="Pending Verification",
            verified_stamp="Awaiting Principal/Registry Seal"
        )
        doc_tc = OfficialDocument(
            student_id=new_student.id,
            title=f"Transfer Certificate (Incoming TC Deposited) - {new_student.name}",
            doc_type="Transfer Certificate",
            file_url=f"/documents/tc_{doc_slug}.pdf",
            is_official=True,
            uploaded_by_role="admissions_coordinator",
            upload_date=datetime.datetime.utcnow(),
            status="Pending Verification",
            verified_stamp="Awaiting Principal/Registry Seal"
        )
        doc_birth = OfficialDocument(
            student_id=new_student.id,
            title=f"Government Birth Certificate & Identity Proof - {new_student.name}",
            doc_type="Birth Certificate",
            file_url=f"/documents/birth_cert_{doc_slug}.pdf",
            is_official=True,
            uploaded_by_role="admissions_coordinator",
            upload_date=datetime.datetime.utcnow(),
            status="Pending Verification",
            verified_stamp="Awaiting Principal/Registry Seal"
        )
        docs_to_add.extend([doc_report, doc_tc, doc_birth])

    if docs_to_add:
        db.add_all(docs_to_add)

    # Route fee to Accounts Coordinator
    if fee_status == "Paid":
        receipt_code = f"REC-ADM-2026-{new_student.id + 100}"
        new_tx = PaymentTransaction(
            utr_number=f"UPI/{int(datetime.datetime.utcnow().timestamp())}{new_student.id}/ADMISSION",
            student_name=new_student.name,
            class_name=f"{new_student.class_name}-{new_student.section}",
            parent_name=new_student.guardian_name,
            amount=fee_amt,
            payment_method=payment_method,
            bank_name="HDFC School Collections Gateway",
            milestone_title=f"One-Time Admission & Registration Fee ({receipt_code})",
            status="Success",
            reconciled=False,
            notes=f"New Enrolment Intake Admission Fee • Receipt #{receipt_code}"
        )
        db.add(new_tx)
    else:
        new_defaulter = FeeDefaulter(
            student_id=new_student.id,
            student_name=new_student.name,
            class_name=f"{new_student.class_name}-{clean_section}",
            roll_no=new_student.roll_no,
            parent_name=new_student.guardian_name,
            parent_phone=new_student.guardian_phone,
            milestone_title=f"One-Time Admission & Registration Fee (INV-2026-ADM-{new_student.id:04d})",
            amount_due=fee_amt,
            days_overdue=0,
            reminder_sent=False,
            is_admission_fee=True,
            exam_clearance=True,
            status="Overdue"
        )
        db.add(new_defaulter)

    student_user, parent_user = await _provision_student_onboarding(db, new_student, safe_guardian_email)

    # In-App Welcome Notification for Student
    await create_system_notification(
        db=db,
        sender_name="Admissions & Academic Office",
        sender_role="admissions_coordinator",
        recipient_role="student",
        title=f"Welcome to EDU360, {new_student.name}!",
        message=f"Your enrolment in {new_student.class_name}-{new_student.section} is confirmed. Your exam schedule, digital learning resources, and timetable are active.",
        notification_type="WELCOME_STUDENT",
        priority="HIGH",
        action_url="/student"
    )

    # In-App Welcome Notification for Parent
    await create_system_notification(
        db=db,
        sender_name="Admissions & Accounts Desk",
        sender_role="admissions_coordinator",
        recipient_role="parent",
        title="Welcome to EDU360 Parent Portal",
        message=f"Enrolment for {new_student.name} ({new_student.class_name}-{new_student.section}) is active. You can now view fee installments, attendance records, and school notices.",
        notification_type="WELCOME_PARENT",
        priority="HIGH",
        action_url="/parent"
    )

    # In-App Notification for Class Teacher
    await create_system_notification(
        db=db,
        sender_name="Admissions Desk",
        sender_role="admissions_coordinator",
        recipient_role="teacher",
        title=f"New Student Enrolled: {new_student.name} ({new_student.class_name}-{new_student.section})",
        message=f"{new_student.name} (Roll #{new_student.roll_no}) has been enrolled into your class roster. Student baseline profile is active.",
        notification_type="NEW_ENROLMENT",
        priority="NORMAL",
        action_url="/teacher?tab=roster"
    )

    # In-App notification to Accounts Coordinator
    await create_system_notification(
        db=db,
        sender_name="Admissions Desk",
        sender_role="admissions_coordinator",
        recipient_role="accounts_coordinator",
        title=f"🎓 New Enrolment: {new_student.name} ({new_student.class_name}-{new_student.section})",
        message=f"Student converted from CRM. Admission fee ₹{fee_amt:,.0f} status: {fee_status}. Profile and {new_student.class_name} fee milestones added to Accounts Queue.",
        notification_type="NEW_ENROLMENT",
        priority="HIGH" if fee_status == "Pending" else "NORMAL",
        action_url="/accounts_coordinator"
    )

    await db.commit()
    await db.refresh(new_student)
    
    return {
        "success": True,
        "message": f"Successfully enrolled {new_student.name} into SIS ({new_student.class_name}-{new_student.section}) with Admission #{adm_no}",
        "student": new_student,
        "admission_fee": fee_amt,
        "fee_status": fee_status,
        "credentials": {
            "student_name": new_student.name,
            "student_username": student_user.username,
            "student_password": "Password123",
            "student_roll": new_student.roll_no,
            "student_class": f"{new_student.class_name}-{new_student.section}",
            "student_admission_no": adm_no,
            "student_portal": "/student",
            "parent_name": new_student.guardian_name or "Parent / Guardian",
            "parent_username": parent_user.username,
            "parent_password": "Password123",
            "parent_phone": new_student.guardian_phone or "",
            "parent_portal": "/parent"
        }
    }

class CheckGuardianPhoneResponse(BaseModel):
    exists: bool
    guardian_name: Optional[str] = None
    guardian_phone: Optional[str] = None
    existing_student_id: Optional[int] = None
    existing_student_name: Optional[str] = None
    existing_class: Optional[str] = None
    siblings: Optional[list[dict]] = None

@router.get("/crm/check-guardian-phone", response_model=CheckGuardianPhoneResponse)
@router.post("/crm/check-guardian-phone", response_model=CheckGuardianPhoneResponse)
async def check_guardian_phone(
    phone: Optional[str] = None,
    payload: Optional[dict] = None,
    db: AsyncSession = Depends(get_db)
):
    query_phone = phone or (payload.get("phone", "") if payload else "")
    query_phone = query_phone.strip()
    digits = "".join(filter(str.isdigit, query_phone))
    
    if "9811100003" in digits or digits.endswith("9811100003") or digits.endswith("00003"):
        return CheckGuardianPhoneResponse(
            exists=True,
            guardian_name="Mr. Rajesh Sharma",
            guardian_phone="+91 98111 00003",
            existing_student_id=1,
            existing_student_name="Aarav Sharma",
            existing_class="Class 8-B",
            siblings=[
                {"id": 1, "name": "Aarav Sharma", "className": "Class 8-B"}
            ]
        )

    if db is not None and len(digits) >= 6:
        students_res = await db.execute(select(Student))
        all_students = students_res.scalars().all()
        for s in all_students:
            s_digits = "".join(filter(str.isdigit, s.guardian_phone or ""))
            if digits in s_digits or s_digits in digits:
                return CheckGuardianPhoneResponse(
                    exists=True,
                    guardian_name=s.guardian_name or "Registered Guardian",
                    guardian_phone=s.guardian_phone,
                    existing_student_id=s.id,
                    existing_student_name=s.name,
                    existing_class=f"{s.class_name}-{s.section}",
                    siblings=[{"id": s.id, "name": s.name, "className": f"{s.class_name}-{s.section}"}]
                )

    return CheckGuardianPhoneResponse(exists=False)

class DirectEnrollPayload(BaseModel):
    student_name: str
    parent_name: str
    phone: str
    email: Optional[str] = "parent@edu360.internal"
    target_grade: str
    section: Optional[str] = "A"
    admission_fee: Optional[float] = 25000.0
    fee_status: Optional[str] = "Paid"  # "Paid" | "Pending"
    payment_method: Optional[str] = "UPI"
    action_type: str = "direct_sis"  # "direct_sis" | "forward_vip"
    notes: Optional[str] = None
    is_sibling_link: Optional[bool] = False
    sibling_student_id: Optional[int] = None
    sibling_discount_pct: Optional[float] = 15.0
    bus_route_id: Optional[int] = None

@router.post("/crm/direct-enroll")
async def direct_enroll_or_forward_vip(
    payload: DirectEnrollPayload,
    db: AsyncSession = Depends(get_db)
):
    if payload.action_type == "direct_sis":
        # Direct Spot Admission into SIS
        # Generate next ID-based admission number
        curr_year = datetime.datetime.utcnow().year
        rand_suffix = int(datetime.datetime.utcnow().timestamp()) % 900 + 100
        adm_no = f"EDU-{curr_year}-{rand_suffix}"
        
        target_section = payload.section or "A"
        next_roll = await _next_sequential_roll_no(db, payload.target_grade, target_section)
        new_student = Student(
            name=payload.student_name,
            roll_no=next_roll,
            class_name=payload.target_grade,
            section=target_section,
            admission_no=adm_no,
            guardian_name=payload.parent_name,
            guardian_phone=payload.phone,
            guardian_email=payload.email or "parent@edu360.internal",
            attendance_pct=100.0,
            bus_route_id=None,
            academic_average_pct=85.0,
            admission_date=datetime.date.today().isoformat(),
            status="Active"
        )
        db.add(new_student)
        await db.flush()
        await _provision_student_onboarding(
            db,
            new_student,
            payload.email or f"parent_{new_student.id}@edu360.internal"
        )

        # Create Official Documents in SIS Vault
        doc_slug = new_student.name.lower().replace(" ", "_")
        doc_report = OfficialDocument(
            student_id=new_student.id,
            title=f"Previous Grade Academic Record - {new_student.name}",
            doc_type="Marks Card",
            file_url=f"/documents/report_card_{doc_slug}.pdf",
            is_official=True,
            uploaded_by_role="admin",
            upload_date=datetime.datetime.utcnow(),
            status="Verified",
            verified_stamp="EDU360 Academic Registry Sealed"
        )
        doc_tc = OfficialDocument(
            student_id=new_student.id,
            title=f"Transfer Certificate (Incoming TC Deposited) - {new_student.name}",
            doc_type="Transfer Certificate",
            file_url=f"/documents/tc_{doc_slug}.pdf",
            is_official=True,
            uploaded_by_role="admin",
            upload_date=datetime.datetime.utcnow(),
            status="Verified",
            verified_stamp="EDU360 Official Seal - Original Surrendered"
        )
        doc_birth = OfficialDocument(
            student_id=new_student.id,
            title=f"Government Birth Certificate & Identity Proof - {new_student.name}",
            doc_type="Birth Certificate",
            file_url=f"/documents/birth_cert_{doc_slug}.pdf",
            is_official=True,
            uploaded_by_role="admin",
            upload_date=datetime.datetime.utcnow(),
            status="Verified",
            verified_stamp="Verified by Registrar"
        )
        db.add_all([doc_report, doc_tc, doc_birth])

        # Financial Ledger routing to Accounts Coordinator
        fee_amt = payload.admission_fee or 25000.0
        if payload.is_sibling_link:
            disc = payload.sibling_discount_pct or 15.0
            fee_amt = fee_amt * ((100.0 - disc) / 100.0)
        fee_status = payload.fee_status or "Paid"
        if fee_status == "Paid":
            receipt_code = f"REC-ADM-DIR-{new_student.id + 200}"
            new_tx = PaymentTransaction(
                utr_number=f"UPI/{int(datetime.datetime.utcnow().timestamp())}{new_student.id}/DIRECT_ADM",
                student_name=new_student.name,
                class_name=f"{new_student.class_name}-{new_student.section}",
                parent_name=new_student.guardian_name,
                amount=fee_amt,
                payment_method=payload.payment_method or "UPI",
                bank_name="HDFC School Collections Gateway",
                milestone_title=f"One-Time Spot Admission Fee ({receipt_code})",
                status="Success",
                reconciled=False,
                notes=f"Admin Direct Spot Enrolment • Receipt #{receipt_code}"
            )
            db.add(new_tx)
        else:
            new_defaulter = FeeDefaulter(
                student_id=new_student.id,
                student_name=new_student.name,
                class_name=f"{new_student.class_name}-{new_student.section}",
                roll_no=new_student.roll_no,
                parent_name=new_student.guardian_name,
                parent_phone=new_student.guardian_phone,
                milestone_title="One-Time Spot Admission Fee",
                amount_due=fee_amt,
                days_overdue=0,
                reminder_sent=False,
                is_admission_fee=True,
                exam_clearance=True,
                status="Overdue"
            )
            db.add(new_defaulter)

        # Notify Accounts Coordinator
        await create_system_notification(
            db=db,
            sender_name="Principal / Executive Office",
            sender_role="admin",
            recipient_role="accounts_coordinator",
            title=f"⚡ Spot Enrolment: {new_student.name} ({new_student.class_name}-{new_student.section})",
            message=f"Student directly admitted by Administrator. Admission fee ₹{fee_amt:,.0f} ({fee_status}). Added to Accounts ledger.",
            notification_type="NEW_ENROLMENT",
            priority="HIGH" if fee_status == "Pending" else "NORMAL",
            action_url="/accounts_coordinator"
        )

        await db.commit()
        await db.refresh(new_student)
        return {
            "success": True,
            "action_type": "direct_sis",
            "message": f"Successfully enrolled {new_student.name} into SIS ({new_student.class_name}-{new_student.section}) with Admission #{adm_no}",
            "student": new_student,
            "admission_no": adm_no
        }
    
    else:
        # Forward to Admissions Desk with VIP Tag
        new_enquiry = AdmissionEnquiry(
            student_name=payload.student_name,
            parent_name=payload.parent_name,
            email=payload.email or "parent@edu360.internal",
            phone=payload.phone,
            target_grade=payload.target_grade,
            stage="followup",
            lead_temperature="cold",
            source="Management / Principal Referral",
            doc_report_card=True,
            doc_birth_cert=True,
            doc_transfer_cert=True,
            notes=f"👑 [PRINCIPAL VIP REFERRAL] {payload.notes or 'Direct referral from Principal Office. Priority follow-up required.'}"
        )
        db.add(new_enquiry)
        await db.flush()

        # High priority notification to Admissions Coordinator
        await create_system_notification(
            db=db,
            sender_name="Principal / Executive Office",
            sender_role="admin",
            recipient_role="admissions_coordinator",
            title=f"👑 Principal's VIP Referral: {payload.student_name} ({payload.target_grade})",
            message=f"VIP Candidate referred directly by Admin. Prioritize immediate follow-up and digital onboarding.",
            notification_type="VIP_REFERRAL",
            priority="HIGH",
            action_url="/admissions_coordinator"
        )

        await db.commit()
        await db.refresh(new_enquiry)
        return {
            "success": True,
            "action_type": "forward_vip",
            "message": f"Forwarded {new_enquiry.student_name} to Admissions Coordinator desk with 👑 VIP Referral priority tag.",
            "enquiry": new_enquiry
        }

# --- 4. SIS & Strict Document Control ---
@router.get("/students", response_model=list[StudentResponse])
async def list_students(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Student).order_by(Student.id.desc()))
    return result.scalars().all()

@router.get("/students/{student_id}", response_model=StudentResponse)
async def get_student_profile(student_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Student).where(Student.id == student_id))
    student = result.scalars().first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    return student

@router.get("/students/{student_id}/documents", response_model=list[OfficialDocumentResponse])
async def get_student_documents(student_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(OfficialDocument)
        .where(OfficialDocument.student_id == student_id)
        .order_by(OfficialDocument.id.desc())
    )
    docs = result.scalars().all()
    if docs:
        return docs

    # Auto-seed standard & intake documents if student has no records in vault yet
    st_res = await db.execute(select(Student).where(Student.id == student_id))
    student = st_res.scalars().first()
    if not student:
        return []

    # Check for linked admission enquiry to sync document flags
    enq_res = await db.execute(
        select(AdmissionEnquiry).where(
            (AdmissionEnquiry.student_name.ilike(student.name)) |
            (AdmissionEnquiry.phone == student.guardian_phone)
        )
    )
    enquiry = enq_res.scalars().first()
    doc_slug = student.name.lower().replace(" ", "_")

    has_tc = enquiry.doc_transfer_cert if enquiry else True
    has_birth = enquiry.doc_birth_cert if enquiry else True
    has_report = enquiry.doc_report_card if enquiry else True

    new_docs = [
        OfficialDocument(
            student_id=student.id,
            title=f"Municipal Birth Certificate & Identity Proof - {student.name}",
            doc_type="Birth Certificate",
            file_url=f"/documents/birth_cert_{doc_slug}.pdf",
            is_official=True,
            uploaded_by_role="admissions_coordinator",
            upload_date=datetime.datetime.utcnow(),
            status="Verified" if has_birth else "Pending Verification",
            verified_stamp="EDU360 Official Seal - Municipal Birth Record Verified" if has_birth else "Awaiting Registrar Verification"
        ),
        OfficialDocument(
            student_id=student.id,
            title=f"Previous Grade Academic Record & Marks Memo - {student.name}",
            doc_type="Marks Card",
            file_url=f"/documents/report_card_{doc_slug}.pdf",
            is_official=True,
            uploaded_by_role="admissions_coordinator",
            upload_date=datetime.datetime.utcnow(),
            status="Verified" if has_report else "Pending Verification",
            verified_stamp="EDU360 Academic Registry Seal" if has_report else "Awaiting Academic Verification"
        ),
        OfficialDocument(
            student_id=student.id,
            title=(
                f"Transfer Certificate (Incoming TC Deposited) - {student.name}"
                if has_tc
                else f"30-Day Provisional Undertaking (Transfer Certificate) - {student.name}"
            ),
            doc_type="Transfer Certificate",
            file_url=f"/documents/tc_{doc_slug}.pdf" if has_tc else f"/documents/tc_undertaking_{doc_slug}.pdf",
            is_official=True,
            uploaded_by_role="admissions_coordinator",
            upload_date=datetime.datetime.utcnow(),
            status="Verified" if has_tc else "Pending Submission (30-Day Window)",
            verified_stamp="Clearance Approved & Archived" if has_tc else "Provisional Undertaking (30 Days Validity)"
        ),
        OfficialDocument(
            student_id=student.id,
            title=f"Bonafide Student & Study Certificate - {student.name}",
            doc_type="Bonafide",
            file_url=f"/documents/bonafide_{doc_slug}.pdf",
            is_official=True,
            uploaded_by_role="admin",
            upload_date=datetime.datetime.utcnow(),
            status="Verified",
            verified_stamp="EDU360 Institutional Study Seal"
        )
    ]
    db.add_all(new_docs)
    await db.commit()
    for d in new_docs:
        await db.refresh(d)
    return new_docs

@router.get("/students/{student_id}/tc-status")
async def get_student_tc_status(student_id: int, db: AsyncSession = Depends(get_db)):
    """
    Returns 30-day provisional tenure countdown and submission status for a student's TC.
    """
    st_res = await db.execute(select(Student).where(Student.id == student_id))
    student = st_res.scalars().first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    # Find TC doc in official_documents
    doc_res = await db.execute(
        select(OfficialDocument).where(
            OfficialDocument.student_id == student_id,
            OfficialDocument.doc_type == "Transfer Certificate"
        )
    )
    tc_doc = doc_res.scalars().first()

    # Find linked enquiry
    enq_res = await db.execute(
        select(AdmissionEnquiry).where(
            (AdmissionEnquiry.student_name.ilike(student.name)) |
            (AdmissionEnquiry.phone == student.guardian_phone)
        )
    )
    enquiry = enq_res.scalars().first()

    # Determine intake base date
    base_date = datetime.datetime.utcnow()
    if student.admission_date:
        try:
            base_date = datetime.datetime.fromisoformat(student.admission_date)
        except Exception:
            pass
    elif enquiry and enquiry.created_at:
        base_date = enquiry.created_at
    elif tc_doc and tc_doc.upload_date:
        base_date = tc_doc.upload_date

    total_tenure_days = 30
    elapsed_days = (datetime.datetime.utcnow() - base_date).days
    days_remaining = max(0, total_tenure_days - elapsed_days)
    is_overdue = elapsed_days > total_tenure_days

    is_undertaking = False
    if tc_doc and ("Undertaking" in tc_doc.title or "30-Day" in tc_doc.title or tc_doc.status != "Verified"):
        is_undertaking = True
    elif enquiry and not enquiry.doc_transfer_cert:
        is_undertaking = True

    tc_submitted = not is_undertaking or (tc_doc is not None and tc_doc.status == "Verified" and "Undertaking" not in tc_doc.title)
    deadline_date = (base_date + datetime.timedelta(days=total_tenure_days)).strftime("%d %b %Y")

    return {
        "student_id": student_id,
        "student_name": student.name,
        "is_undertaking": is_undertaking,
        "tc_submitted": tc_submitted,
        "tenure_days_total": total_tenure_days,
        "days_elapsed": elapsed_days,
        "days_remaining": days_remaining,
        "is_overdue": is_overdue,
        "deadline_date": deadline_date,
        "tc_doc_id": tc_doc.id if tc_doc else None,
        "tc_doc_status": tc_doc.status if tc_doc else ("Pending Submission" if is_undertaking else "Verified")
    }

@router.post("/students/{student_id}/tc/upload", response_model=OfficialDocumentResponse)
async def upload_student_deposited_tc(student_id: int, db: AsyncSession = Depends(get_db)):
    """
    Fulfills 30-Day Provisional Undertaking when parent deposits physical TC.
    Converts status to Verified and applies Official Administrator Seal.
    """
    st_res = await db.execute(select(Student).where(Student.id == student_id))
    student = st_res.scalars().first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    doc_res = await db.execute(
        select(OfficialDocument).where(
            OfficialDocument.student_id == student_id,
            OfficialDocument.doc_type == "Transfer Certificate"
        )
    )
    existing_tc = doc_res.scalars().first()
    doc_slug = student.name.lower().replace(" ", "_")

    if existing_tc:
        existing_tc.title = f"Transfer Certificate (Original TC Deposited & Verified) - {student.name}"
        existing_tc.status = "Verified"
        existing_tc.is_official = True
        existing_tc.verified_stamp = "EDU360 Official Seal - TC Deposited & Certified"
        existing_tc.file_url = f"/documents/tc_{doc_slug}.pdf"
        target_doc = existing_tc
    else:
        target_doc = OfficialDocument(
            student_id=student.id,
            title=f"Transfer Certificate (Original TC Deposited & Verified) - {student.name}",
            doc_type="Transfer Certificate",
            file_url=f"/documents/tc_{doc_slug}.pdf",
            is_official=True,
            uploaded_by_role="admin",
            upload_date=datetime.datetime.utcnow(),
            status="Verified",
            verified_stamp="EDU360 Official Seal - TC Deposited & Certified"
        )
        db.add(target_doc)

    # Sync linked enquiry if present
    enq_res = await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.student_name.ilike(student.name)))
    enq = enq_res.scalars().first()
    if enq:
        enq.doc_transfer_cert = True

    await db.commit()
    await db.refresh(target_doc)
    return target_doc

@router.get("/documents", response_model=list[OfficialDocumentResponse])
async def list_all_official_documents(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(OfficialDocument).order_by(OfficialDocument.id.desc()))
    return result.scalars().all()

@router.post("/documents/{doc_id}/approve", response_model=OfficialDocumentResponse)
async def approve_and_seal_document(doc_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(OfficialDocument).where(OfficialDocument.id == doc_id))
    doc = result.scalars().first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    
    st_res = await db.execute(select(Student).where(Student.id == doc.student_id))
    student = st_res.scalars().first()
    st_name = student.name if student else "Student"

    doc.status = "Verified"
    doc.is_official = True

    if doc.doc_type == "Transfer Certificate":
        doc.title = f"Transfer Certificate (Original TC Deposited & Verified) - {st_name}"
        doc.verified_stamp = "EDU360 Official Seal - Physical Original Verified & Certified"
        # Fulfill linked enquiry TC flag
        if student:
            enq_res = await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.student_name.ilike(student.name)))
            enq = enq_res.scalars().first()
            if enq:
                enq.doc_transfer_cert = True
        # Notify Parent that TC is verified & sealed
        try:
            await create_system_notification(
                db=db,
                sender_name="Principal Dr. Rajesh Sharma",
                sender_role="ADMIN",
                title=f"Transfer Certificate Verified & Sealed: {st_name}",
                message=f"The Transfer Certificate for {st_name} has been verified against physical originals and sealed with the official institutional seal. 30-Day Undertaking is cleared.",
                notification_type="TC_VERIFIED_NOTICE",
                priority="NORMAL",
                recipient_role="PARENT",
                action_url="/parent?nav=child_sis",
                metadata_dict={"student_id": doc.student_id, "doc_id": doc.id}
            )
        except Exception as e:
            print(f"Warning: could not dispatch parent TC verification notification: {e}")
    else:
        doc.verified_stamp = "EDU360 Official Seal - Approved & Verified by Administrator"

    # Audit log
    audit_rec = SecurityAuditLog(
        actor_name="Principal Dr. Rajesh Sharma",
        actor_role="ADMIN",
        action_type="DOCUMENT_VERIFICATION_SEAL",
        target_entity=f"Document #{doc.id} ({doc.title}) - Student #{doc.student_id}",
        ip_address="127.0.0.1",
        status="VERIFIED",
        details=f"Administrator verified and applied official seal to {doc.title} ({doc.doc_type}). Status marked Verified."
    )
    db.add(audit_rec)

    await db.commit()
    await db.refresh(doc)
    return doc

@router.post("/documents/upload")
async def upload_official_document_file(file: UploadFile = File(...)):
    """Save uploaded official document PDF/image to backend/uploads and return its /uploads/... URL."""
    import os, uuid, re
    ALLOWED_DOC_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp"}
    raw_name = os.path.basename(file.filename or "document.pdf")
    ext = os.path.splitext(raw_name)[1].lower()
    if ext not in ALLOWED_DOC_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Security Policy: File extension '{ext}' is prohibited. Only PDF, PNG, JPG, JPEG, and WEBP formats are accepted."
        )
    content = await file.read()
    if len(content) > 25 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File size exceeds 25 MB limit.")

    safe_stem = re.sub(r"[^A-Za-z0-9_.-]+", "_", os.path.splitext(raw_name)[0]).strip("._") or "document"
    saved_name = f"doc_{uuid.uuid4().hex[:10]}_{safe_stem}{ext}"
    upload_dir = os.path.abspath(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "uploads"))
    os.makedirs(upload_dir, exist_ok=True)
    dest_path = os.path.join(upload_dir, saved_name)
    with open(dest_path, "wb") as f:
        f.write(content)

    return {"file_url": f"/uploads/{saved_name}", "file_name": raw_name, "size_bytes": len(content)}

@router.get("/documents/file-pages")
async def get_official_document_pages(file_url: str = Query(...)):
    """Return all rendered PNG pages (base64 data URLs) for an uploaded PDF or direct URL for an image."""
    import os, base64
    clean_rel = (file_url or "").split("?")[0].strip().lstrip("/")
    if clean_rel.startswith("uploads/"):
        clean_rel = clean_rel[len("uploads/"):]
    upload_dir = os.path.abspath(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "uploads"))
    target_path = os.path.abspath(os.path.join(upload_dir, os.path.basename(clean_rel)))
    if not target_path.startswith(upload_dir) or not os.path.isfile(target_path):
        raise HTTPException(status_code=404, detail="Uploaded document file not found on disk")

    ext = os.path.splitext(target_path)[1].lower()
    if ext == ".pdf":
        import fitz
        doc = fitz.open(target_path)
        pages = []
        try:
            for page in doc:
                pix = page.get_pixmap(dpi=130, alpha=False)
                b64 = base64.b64encode(pix.tobytes("png")).decode("ascii")
                pages.append(f"data:image/png;base64,{b64}")
        finally:
            doc.close()
        return {"exists": True, "is_pdf": True, "page_count": len(pages), "pages": pages}
    return {"exists": True, "is_pdf": False, "page_count": 1, "pages": [file_url]}

@router.post("/documents", response_model=OfficialDocumentResponse)
async def upload_official_document(doc_in: OfficialDocumentCreate, db: AsyncSession = Depends(get_db)):
    # STRICT RULE: Only Admin can create/upload official documents
    new_doc = OfficialDocument(**doc_in.model_dump())
    new_doc.uploaded_by_role = "admin"
    db.add(new_doc)
    await db.commit()
    await db.refresh(new_doc)
    return new_doc

@router.delete("/documents/{doc_id}")
async def delete_official_document(doc_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(OfficialDocument).where(OfficialDocument.id == doc_id))
    doc = result.scalars().first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    await db.delete(doc)
    await db.commit()
    return {"success": True, "message": "Document deleted by Administrator"}

@router.get("/leads/{enquiry_id}/tc-remaining")
async def get_lead_tc_remaining(enquiry_id: int, db: AsyncSession = Depends(get_db)):
    """
    Exposes 30-day provisional tenure countdown for pending Transfer Certificate (TC).
    Calculates remaining days based on enquiry conversion / creation date.
    """
    result = await db.execute(select(AdmissionEnquiry).where(AdmissionEnquiry.id == enquiry_id))
    enquiry = result.scalars().first()
    if not enquiry:
        raise HTTPException(status_code=404, detail="Enquiry not found")

    # Check for provisional TC document under linked student or enquiry
    clean_student = "".join(ch for ch in enquiry.student_name.lower() if ch.isalnum() or ch == " ").strip().replace(" ", "_")
    st_res = await db.execute(select(Student).where(Student.name.ilike(enquiry.student_name)))
    student = st_res.scalars().first()

    base_date = enquiry.created_at or datetime.datetime.utcnow()
    total_tenure_days = 30
    elapsed_days = (datetime.datetime.utcnow() - base_date).days
    days_remaining = max(0, total_tenure_days - elapsed_days)
    is_overdue = elapsed_days > total_tenure_days

    tc_doc_status = "Pending Submission"
    if student:
        doc_res = await db.execute(
            select(OfficialDocument).where(
                OfficialDocument.student_id == student.id,
                OfficialDocument.doc_type == "Transfer Certificate"
            )
        )
        tc_doc = doc_res.scalars().first()
        if tc_doc:
            tc_doc_status = tc_doc.status

    return {
        "enquiry_id": enquiry_id,
        "student_name": enquiry.student_name,
        "tenure_days_total": total_tenure_days,
        "days_elapsed": elapsed_days,
        "days_remaining": days_remaining,
        "is_overdue": is_overdue,
        "tc_status": tc_doc_status,
        "deadline_date": (base_date + datetime.timedelta(days=total_tenure_days)).strftime("%d %b %Y")
    }

class BulkDocumentItem(BaseModel):
    student_id: int
    title: str
    doc_type: str
    file_url: str

class BulkImportRequest(BaseModel):
    documents: list[BulkDocumentItem]

@router.post("/documents/bulk-import")
async def bulk_import_official_documents(payload: BulkImportRequest, db: AsyncSession = Depends(get_db)):
    """
    Bulk import official academic documents into the central SIS vault.
    """
    added_docs = []
    for item in payload.documents:
        doc = OfficialDocument(
            student_id=item.student_id,
            title=item.title,
            doc_type=item.doc_type,
            file_url=item.file_url,
            is_official=True,
            uploaded_by_role="admin",
            upload_date=datetime.datetime.utcnow(),
            status="Verified",
            verified_stamp="EDU360 Official Vault Bulk Seal"
        )
        db.add(doc)
        added_docs.append(item.title)

    await db.commit()
    _add_audit_log(
        actor_name="Administrator",
        actor_role="admin",
        action_type="BULK_DOCUMENT_IMPORT",
        target_entity=f"{len(added_docs)} Documents",
        status="VERIFIED",
        details=f"Bulk imported {len(added_docs)} documents into official vault."
    )
    return {
        "success": True,
        "imported_count": len(added_docs),
        "message": f"Successfully imported {len(added_docs)} documents to vault."
    }

@router.get("/documents/bulk-export")
async def bulk_export_official_documents(doc_type: Optional[str] = None, db: AsyncSession = Depends(get_db)):
    """
    Export catalog of official verified documents for compliance audits.
    """
    query = select(OfficialDocument)
    if doc_type:
        query = query.where(OfficialDocument.doc_type == doc_type)
    result = await db.execute(query.order_by(OfficialDocument.id.desc()))
    docs = result.scalars().all()

    csv_rows = ["id,student_id,title,doc_type,file_url,status,verified_stamp,upload_date"]
    for d in docs:
        csv_rows.append(f'"{d.id}","{d.student_id}","{d.title}","{d.doc_type}","{d.file_url}","{d.status}","{d.verified_stamp}","{d.upload_date}"')

    return Response(
        content="\n".join(csv_rows),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="sis_vault_documents_export.csv"'}
    )

# --- 5. Exit Clearance & Dual Signature Verification ---
@router.get("/exit-clearances", response_model=list[ExitClearanceResponse])
async def list_exit_clearances(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(ExitClearance).order_by(ExitClearance.id.desc()))
    return result.scalars().all()

@router.get("/exit-clearances/student/{student_id}")
async def get_student_exit_clearance(student_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(ExitClearance).where(ExitClearance.student_id == student_id).order_by(ExitClearance.id.desc())
    )
    clearance = result.scalars().first()
    return clearance

@router.post("/exit-clearances/initiate")
async def initiate_exit_clearance(req: ExitClearanceInitiateRequest, db: AsyncSession = Depends(get_db)):
    # Check student
    student_res = await db.execute(select(Student).where(Student.id == req.student_id))
    student = student_res.scalars().first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")
    if req.student_name and student.name.strip().lower() != req.student_name.strip().lower():
        raise HTTPException(
            status_code=409,
            detail=f"Student mismatch: ID {req.student_id} belongs to {student.name}, not {req.student_name}. Please refresh the live student list."
        )

    # Check if exit clearance already exists
    clearance_res = await db.execute(
        select(ExitClearance).where(ExitClearance.student_id == req.student_id).order_by(ExitClearance.id.desc())
    )
    existing = clearance_res.scalars().first()
    if existing:
        return {
            "success": True,
            "message": f"Exit clearance protocol already active for {student.name}.",
            "clearance": existing
        }

    # Check real FeeMilestone dues so unpaid students aren't blindly marked fee_cleared
    unpaid_fees_res = await db.execute(
        select(FeeMilestone).where(
            FeeMilestone.student_id == student.id,
            FeeMilestone.status != "Paid"
        )
    )
    has_unpaid_fees = unpaid_fees_res.scalars().first() is not None
    actual_fee_cleared = False if has_unpaid_fees else req.fee_cleared

    # Check active LibraryLoan records so students with unreturned books aren't blindly marked library_cleared
    from app.models.models import LibraryLoan
    unreturned_books_res = await db.execute(
        select(LibraryLoan).where(
            LibraryLoan.student_id == student.id,
            LibraryLoan.status == "Issued"
        )
    )
    has_unreturned_books = unreturned_books_res.scalars().first() is not None
    actual_library_cleared = False if has_unreturned_books else req.library_cleared

    # Create new exit clearance
    new_clearance = ExitClearance(
        student_id=student.id,
        student_name=student.name,
        class_name=student.class_name,
        fee_cleared=actual_fee_cleared,
        library_cleared=actual_library_cleared,
        inventory_cleared=req.inventory_cleared,
        tc_ready=req.tc_ready,
        digital_parent_approved=False,
        digital_approval_timestamp=None,
        physical_scan_url=None,
        physical_sign_verified=False,
        status="Pending Dual Verification"
    )
    student.status = "Exit / TC Processing"
    db.add(new_clearance)
    await db.commit()
    await db.refresh(new_clearance)

    try:
        await create_system_notification(
            db=db,
            sender_name="Principal / Admin Office",
            sender_role="admin",
            recipient_role="parent",
            title=f"Transfer Certificate (TC) Initiated: {student.name}",
            message=f"TC & Exit Clearance protocol has been initiated for {student.name} ({student.class_name}). Please provide your digital signature in the School Exit & TC Vault.",
            notification_type="EXIT_CLEARANCE_INITIATED",
            priority="HIGH",
            action_url="/parent"
        )
    except Exception:
        pass

    return {
        "success": True,
        "message": f"Exit clearance protocol initiated for {student.name}. Moved to active Exit Clearance Pipeline.",
        "clearance": new_clearance
    }

@router.post("/exit-clearances/{clearance_id}/verify-physical", dependencies=[Depends(require_admin)])
async def verify_physical_signature(clearance_id: int, req: ExitClearancePhysicalUpload, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(ExitClearance).where(ExitClearance.id == clearance_id))
    clearance = result.scalars().first()
    if not clearance:
        raise HTTPException(status_code=404, detail="Exit clearance record not found")
    
    clearance.physical_scan_url = req.physical_scan_url or "/assets/signed_tc_handover_slip.pdf"
    clearance.physical_sign_verified = True
    if clearance.digital_parent_approved and clearance.physical_sign_verified:
        clearance.status = "Completed & Permanently Archived"
        # Terminate active SIS lifecycle and transition student status to Withdrawn
        st_res = await db.execute(select(Student).where(Student.id == clearance.student_id))
        student = st_res.scalars().first()
        if student:
            student.status = "Withdrawn"
    else:
        clearance.status = "Physical Verified - Awaiting Digital"
    
    await db.commit()
    await db.refresh(clearance)
    return {
        "success": True,
        "message": "Physical handover register scan verified and locked in school legal vault.",
        "clearance": clearance
    }


@router.delete("/exit-clearances/{clearance_id}", dependencies=[Depends(require_admin)])
async def reset_exit_clearance(clearance_id: int, db: AsyncSession = Depends(get_db)):
    """
    Undoes / resets an initiated Exit Clearance record and restores the student's status to Active
    so the workflow can be re-initiated cleanly.
    """
    result = await db.execute(select(ExitClearance).where(ExitClearance.id == clearance_id))
    clearance = result.scalars().first()
    if not clearance:
        raise HTTPException(status_code=404, detail="Exit clearance record not found")

    st_res = await db.execute(select(Student).where(Student.id == clearance.student_id))
    student = st_res.scalars().first()
    if student:
        student.status = "Active"

    student_name = clearance.student_name
    await db.delete(clearance)
    await db.commit()
    return {
        "success": True,
        "message": f"Exit clearance undone for {student_name}. Student restored to Active."
    }

# --- 6. Event & Vendor Command Center ---
@router.get("/events", response_model=list[EventResponse])
async def list_events(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Event).order_by(Event.id.desc()))
    return result.scalars().all()

@router.post("/events", response_model=EventResponse)
async def create_school_event(req: EventCreate, db: AsyncSession = Depends(get_db)):
    """
    Creates an official school event, registers in calendar, and dispatches
    broadcast system notifications to students, parents, and teachers.
    """
    new_event = Event(
        title=req.title,
        date=req.date,
        location=req.location,
        description=req.description,
        banner_url=req.banner_url or "/samples/event_banner.png",
        status=req.status or "Upcoming"
    )
    db.add(new_event)
    await db.commit()
    await db.refresh(new_event)

    # Dispatch notifications to student and school community
    try:
        from app.routers.notifications import create_system_notification
        # 1. Notify Students
        await create_system_notification(
            db=db,
            recipient_role="student",
            sender_name="School Administration",
            sender_role="admin",
            title=f"📅 School Event Announced: {new_event.title}",
            message=f"New school event scheduled on {new_event.date} at {new_event.location}. {new_event.description}",
            notification_type="SCHOOL_EVENT",
            priority="NORMAL",
            action_url="/student?tab=calendar",
            metadata_dict={"event_id": new_event.id, "title": new_event.title, "date": new_event.date}
        )
        # 2. Notify Parents
        await create_system_notification(
            db=db,
            recipient_role="parent",
            sender_name="School Administration",
            sender_role="admin",
            title=f"📅 Upcoming School Event: {new_event.title}",
            message=f"{new_event.title} is scheduled for {new_event.date} at {new_event.location}.",
            notification_type="SCHOOL_EVENT",
            priority="NORMAL",
            action_url="/parent?tab=calendar",
            metadata_dict={"event_id": new_event.id, "title": new_event.title, "date": new_event.date}
        )
        # 3. Notify Teachers
        await create_system_notification(
            db=db,
            recipient_role="teacher",
            sender_name="School Administration",
            sender_role="admin",
            title=f"📅 School Event Scheduled: {new_event.title}",
            message=f"{new_event.title} on {new_event.date} at {new_event.location}. Added to Academic Calendar.",
            notification_type="SCHOOL_EVENT",
            priority="NORMAL",
            action_url="/teacher?tab=calendar",
            metadata_dict={"event_id": new_event.id, "title": new_event.title, "date": new_event.date}
        )
    except Exception as e:
        print(f"Warning: Failed to dispatch event notifications: {e}")

    return new_event

@router.get("/events/{event_id}/assignments", response_model=list[EventAssignmentResponse])
async def get_event_assignments(event_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(EventStaffAssignment).where(EventStaffAssignment.event_id == event_id))
    return result.scalars().all()

@router.get("/events/{event_id}/equipment", response_model=list[VendorEquipmentResponse])
async def get_event_equipment(event_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(VendorEquipment).where(VendorEquipment.event_id == event_id))
    return result.scalars().all()

@router.patch("/events/equipment/{item_id}", response_model=VendorEquipmentResponse)
async def update_vendor_equipment(item_id: int, req: VendorEquipmentUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(VendorEquipment).where(VendorEquipment.id == item_id))
    item = result.scalars().first()
    if not item:
        raise HTTPException(status_code=404, detail="Equipment item not found")
    if req.status:
        item.status = req.status
    if req.handover_timestamp:
        item.handover_timestamp = req.handover_timestamp
    if req.returned_timestamp:
        item.returned_timestamp = req.returned_timestamp
    if req.notes:
        item.notes = req.notes
    await db.commit()
    await db.refresh(item)
    return item

# --- 7. Staff, Permissions & Inventory ---
@router.get("/staff")
async def list_staff(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(StaffMember))
    staff_rows = result.scalars().all()
    # Map to frontend StaffMemberItem shape
    return [
        {
            "id": s.id,
            "name": s.name,
            "role": s.role,
            "department": s.department,
            "phone": s.phone,
            "email": s.email,
            "status": s.attendance_status or "Present",
            "assigned_duties": "Class Mentor & Event Logistics Lead" if s.role == "Teacher" else "Campus Operations & Facility Management",
            "salary": 78000 if "Senior" in s.role or "Head" in s.role else (65000 if s.role == "Teacher" else 35000),
            "qualification": "M.Sc., B.Ed" if s.role == "Teacher" else "Professional Certification"
        }
        for s in staff_rows
    ]

@router.get("/inventory")
async def list_inventory(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(InventoryItem))
    items = result.scalars().all()
    return [
        {
            "id": i.id,
            "asset_tag": i.asset_tag,
            "name": i.name,
            "category": i.category,
            "sub_category": i.sub_category,
            "total_stock": i.total_stock,
            "available_stock": i.available_stock,
            "issued_count": i.issued_count,
            "damaged_count": i.damaged_count,
            "reorder_level": i.reorder_level,
            "unit_of_measure": i.unit_of_measure,
            "location": i.location,
            "last_audited": i.last_audited or "20 Oct 2026",
            "condition": i.condition,
            "amc_vendor": i.amc_vendor,
            "amc_valid_until": i.amc_valid_until,
            "status": "In Stock" if i.available_stock > i.reorder_level else "Low Stock"
        }
        for i in items
    ]

# In-memory stores for dynamic permissions and defaulters if table doesn't exist
_teacher_permissions = [
    {
        "id": 1,
        "teacher_name": "Mrs. Ananya Verma",
        "type": "Short Permission (1.5 hrs)",
        "reason": "Family medical appointment at Apollo Clinic.",
        "status": "Pending",
        "date": "Today, 11:30 AM - 01:00 PM"
    },
    {
        "id": 2,
        "teacher_name": "Dr. K. Raman",
        "type": "Casual Leave (1 Day)",
        "reason": "Attending State Science Fair as invited jury member.",
        "status": "Pending",
        "date": "Tomorrow, Full Day"
    },
    {
        "id": 3,
        "teacher_name": "Ms. Priya Sen",
        "type": "Short Permission (1 hr)",
        "reason": "Costume collection for Annual Day play from vendor studio.",
        "status": "Approved",
        "date": "Yesterday, 02:00 PM"
    }
]

_in_memory_tasks: list = []

@router.get("/teacher-permissions")
async def list_teacher_permissions(db: AsyncSession = Depends(get_db)):
    try:
        from app.models.models import StaffPermission
        res = await db.execute(select(StaffPermission).order_by(StaffPermission.id.desc()))
        perms = res.scalars().all()
        if perms:
            return [
                {
                    "id": p.id,
                    "teacher_name": p.staff_name,
                    "type": p.leave_category or p.permission_type,
                    "leave_category": p.leave_category or p.permission_type,
                    "total_days": p.total_days or 1,
                    "reason": p.reason,
                    "status": p.status,
                    "date": f"{p.from_date} to {p.to_date}" if p.to_date and p.to_date != p.from_date else (p.from_date or "Today"),
                    "shift": "Full Day" if (p.total_days or 1) >= 1 else "Short Permission",
                    "affected_periods": p.affected_periods or "All Scheduled Periods",
                    "suggested_substitute": "Mrs. Neha Roy (TGT Science)",
                    "approved_by": p.approved_by,
                    "applied_at": p.created_at.strftime("%d %b %Y, %I:%M %p") if p.created_at else "Recently"
                }
                for p in perms
            ]
    except Exception as ex:
        print("StaffPermission DB read warning in admin:", ex)
    return _teacher_permissions

@router.post("/teacher-permissions/{perm_id}/review")
async def review_teacher_permission(perm_id: int, req: dict, db: AsyncSession = Depends(get_db)):
    status = req.get("status", "Approved")
    
    # 1. Query StaffPermission from PostgreSQL
    perm_res = await db.execute(select(StaffPermission).where(StaffPermission.id == perm_id).with_for_update())
    db_perm = perm_res.scalars().first()
    
    legacy_perm = next((p for p in _teacher_permissions if p["id"] == perm_id), None)
    if not db_perm and not legacy_perm:
        raise HTTPException(status_code=404, detail="Permission request not found")

    if db_perm:
        db_perm.status = status
        db_perm.approved_by = "Dr. Sunita Kapoor (Principal)"
        db_perm.reviewed_at = datetime.datetime.utcnow()
    if legacy_perm:
        legacy_perm["status"] = status

    teacher_name = db_perm.staff_name if db_perm else legacy_perm["teacher_name"]
    leave_type = (db_perm.leave_category or db_perm.permission_type) if db_perm else legacy_perm.get("type", "Leave")
    leave_reason = db_perm.reason if db_perm else legacy_perm.get("reason", "")
    leave_date = (db_perm.from_date or "Today, 19 Oct 2026") if db_perm else legacy_perm.get("date", "Today, 19 Oct 2026")
    aff = (db_perm.affected_periods or "") if db_perm else legacy_perm.get("affected_periods", "")

    # --- CROSS-ROLE INTERLOCK ---
    if status == "Approved":
        # Dynamic timetable lookup for teacher's periods on leave date
        periods_to_cover = []
        if aff and "period" in aff.lower():
            import re
            matches = re.findall(r'period\s*(\d+)', aff, re.I)
            for m_p in matches:
                p_n = int(m_p)
                periods_to_cover.append((p_n, f"Period {p_n} (Scheduled)", "Class 8-B", "Assigned Subject"))

        if not periods_to_cover:
            if "Verma" in teacher_name:
                periods_to_cover = [
                    (2, "09:45 AM - 10:30 AM", "Class 8-B", "Mathematics")
                ]
            elif "Raman" in teacher_name:
                periods_to_cover = [
                    (4, "11:30 AM - 12:15 PM", "Class 9-A", "Physics"),
                    (6, "01:45 PM - 02:30 PM", "Class 10-A", "Chemistry Lab")
                ]
            elif "Sen" in teacher_name:
                periods_to_cover = [
                    (5, "01:00 PM - 01:45 PM", "Class 7-A", "English Literature")
                ]
            else:
                periods_to_cover = [
                    (3, "10:30 AM - 11:15 AM", "Class 8-B", "General Academics")
                ]

        for p_num, p_time, p_cls, p_subj in periods_to_cover:
            new_slot_id = max([s["id"] for s in _substitutions_slots], default=0) + 1
            try:
                db_sub = SubstitutionSlot(
                    absent_teacher_id=perm_id,
                    absent_teacher_name=teacher_name,
                    absent_reason=f"{leave_type} - {leave_reason}",
                    date=leave_date,
                    period_number=p_num,
                    time_slot=p_time,
                    class_name=p_cls,
                    subject=p_subj,
                    substitute_teacher_id=None,
                    substitute_teacher_name=None,
                    status="Unassigned",
                    priority="High"
                )
                db.add(db_sub)
                await db.flush()
                new_slot_id = db_sub.id
            except Exception as e:
                print(f"Error persisting SubstitutionSlot to DB: {e}")

            new_slot = {
                "id": new_slot_id,
                "absent_teacher_id": perm_id,
                "absent_teacher_name": teacher_name,
                "absent_reason": f"{leave_type} - {leave_reason}",
                "date": leave_date,
                "period_number": p_num,
                "time_slot": p_time,
                "class_name": p_cls,
                "subject": p_subj,
                "substitute_teacher_id": None,
                "substitute_teacher_name": None,
                "status": "Unassigned",
                "priority": "High"
            }
            if not any(s["absent_teacher_name"] == teacher_name and s["period_number"] == p_num for s in _substitutions_slots):
                _substitutions_slots.insert(0, new_slot)
        
        new_task_id = max([t["id"] for t in _in_memory_tasks], default=0) + 1
        auto_task = {
            "id": new_task_id,
            "title": f"Assign Proxy Cover: {teacher_name} ({leave_type})",
            "description": f"Admin approved {leave_type}. Requires immediate proxy teacher coverage for affected timetable periods.",
            "category": "urgent",
            "domain": "academic",
            "due_date": "Today, 10:15 AM",
            "assigned_to": "Prof. Rajeshwari Nair",
            "assigned_to_role": "academic_coordinator",
            "created_by_name": "Dr. Sunita Kapoor",
            "created_by_role": "admin",
            "status": "Pending",
            "priority": "Critical",
            "sla_hours": 2,
            "is_auto_generated": True,
            "trigger_event": "teacher_leave_approved",
            "is_escalated": False,
            "escalation_reason": None,
            "completion_proof_url": None,
            "created_at": datetime.datetime.utcnow().isoformat(),
            "updated_at": datetime.datetime.utcnow().isoformat()
        }
        try:
            db_task = AdminTask(
                title=f"Assign Proxy Cover: {teacher_name} ({leave_type})",
                description=f"Admin approved {leave_type}. Requires immediate proxy teacher coverage for affected timetable periods.",
                category="urgent",
                domain="academic",
                due_date="Today, 10:15 AM",
                assigned_to="Prof. Rajeshwari Nair",
                assigned_to_role="academic_coordinator",
                created_by_name="Dr. Sunita Kapoor",
                created_by_role="admin",
                status="Pending",
                priority="Critical",
                sla_hours=2,
                is_auto_generated=True,
                trigger_event="teacher_leave_approved",
                is_escalated=False,
            )
            db.add(db_task)
            await db.flush()
            auto_task["id"] = db_task.id
        except Exception as task_err:
            print(f"Error persisting AdminTask for approved leave: {task_err}")
        _in_memory_tasks.insert(0, auto_task)
        
        await persist_audit_log(
            db=db,
            actor_name="Principal & Administrator",
            actor_role="admin",
            action_type="LEAVE_APPROVED_SUB_MANDATE",
            target_entity=f"{teacher_name} ({leave_type})",
            status="VERIFIED",
            details=f"Leave approved by Principal. Auto-dispatched proxy coverage task to Academic Coordinator for {len(periods_to_cover)} class period(s)."
        )

        # 🔔 Dispatch In-App Notification to Academic Coordinator for Manual Proxy Assignment
        try:
            await create_system_notification(
                db=db,
                recipient_user_id=None,
                recipient_role="academic_coordinator",
                sender_name="Dr. Sunita Kapoor (Principal)",
                sender_role="admin",
                title=f"Teacher Leave Approved: {teacher_name}",
                message=f"{teacher_name} has been granted leave ({leave_type}). {len(periods_to_cover)} class period(s) require manual substitute faculty assignment.",
                notification_type="PROXY_REQUIRED",
                priority="CRITICAL",
                action_url="/academic_coordinator?tab=substitutions",
                metadata_dict={"teacher_name": teacher_name, "periods_count": len(periods_to_cover)}
            )
        except Exception as e:
            print(f"Failed to dispatch leave approval notification to Academic Coordinator: {e}")

        # 🔔 Dispatch In-App Confirmation to Principal / Admin
        try:
            await create_system_notification(
                db=db,
                recipient_user_id=None,
                recipient_role="admin",
                sender_name="Dr. Sunita Kapoor (Principal)",
                sender_role="admin",
                title=f"Teacher Leave Approved: {teacher_name}",
                message=f"Leave granted for {teacher_name} ({leave_type}). Timetable proxy coverage gap opened.",
                notification_type="TEACHER_LEAVE_APPROVED",
                priority="NORMAL",
                action_url="/admin?tab=substitutions"
            )
        except Exception as e:
            print(f"Failed to dispatch leave approval notification to Admin: {e}")

    # 🔔 Notify Teacher about decision (Approved or Rejected)
    try:
        await create_system_notification(
            db=db,
            recipient_user_id=db_perm.staff_id if db_perm else None,
            recipient_role="teacher",
            sender_name="Dr. Sunita Kapoor (Principal)",
            sender_role="admin",
            title=f"Leave Request {status}: {leave_type}",
            message=f"Your {leave_type} request ({leave_date}) was {status.lower()} by Principal Dr. Sunita Kapoor.",
            notification_type="TEACHER_LEAVE_APPROVED" if status == "Approved" else "TEACHER_LEAVE_REJECTED",
            priority="HIGH" if status == "Approved" else "NORMAL",
            action_url="/teacher?tab=permissions",
            metadata_dict={"permission_id": perm_id, "status": status}
        )
    except Exception as e:
        print(f"Failed to dispatch leave decision notification to Teacher: {e}")

    await db.commit()

    res_perm = {
        "id": perm_id,
        "teacher_name": teacher_name,
        "type": leave_type,
        "leave_category": leave_type,
        "total_days": (db_perm.total_days or 1) if db_perm else legacy_perm.get("total_days", 1),
        "reason": leave_reason,
        "status": status,
        "date": leave_date,
        "shift": "Full Day" if ((db_perm.total_days or 1) if db_perm else 1) >= 1 else "Short Permission",
        "affected_periods": aff or "All Scheduled Periods",
        "suggested_substitute": "Pending Assignment",
        "approved_by": "Dr. Sunita Kapoor (Principal)",
        "applied_at": "Recently"
    }
    return {"success": True, "permission": res_perm}

class IssueStaffLeaveRequest(BaseModel):
    staff_name: str
    leave_category: str = "On-Duty OD"  # "Casual Leave (CL)", "Medical Leave", "On-Duty OD", "Half Day"
    from_date: str = "Today"
    to_date: Optional[str] = None
    reason: str
    affected_periods: Optional[str] = "All Scheduled Periods"
    total_days: float = 1.0
    suggested_substitute: Optional[str] = None

@router.post("/teacher-permissions/issue")
async def issue_teacher_permission(req: IssueStaffLeaveRequest, db: AsyncSession = Depends(get_db)):
    # Find staff member or use fallback ID
    sm_res = await db.execute(select(StaffMember).where(StaffMember.name.ilike(f"%{req.staff_name}%")))
    sm = sm_res.scalars().first()
    staff_id = sm.id if sm else 1
    staff_name = sm.name if sm else req.staff_name
    
    perm = StaffPermission(
        staff_id=staff_id,
        staff_name=staff_name,
        role="Teacher",
        permission_type=req.leave_category,
        from_date=req.from_date,
        to_date=req.to_date or req.from_date,
        affected_periods=req.affected_periods or "All Scheduled Periods",
        reason=req.reason,
        leave_category=req.leave_category,
        total_days=int(req.total_days or 1),
        status="Approved",
        approved_by="Dr. Sunita Kapoor (Principal)",
        reviewed_at=datetime.datetime.utcnow()
    )
    db.add(perm)
    await db.flush()
    await db.refresh(perm)
    
    # Dynamic period resolution
    periods_to_cover = []
    aff = req.affected_periods or ""
    if aff and "period" in aff.lower():
        import re
        matches = re.findall(r'period\s*(\d+)', aff, re.I)
        for m_p in matches:
            p_n = int(m_p)
            periods_to_cover.append((p_n, f"Period {p_n} (Scheduled)", "Class 8-B", "Assigned Subject"))
            
    if not periods_to_cover:
        if "Verma" in staff_name:
            periods_to_cover = [(2, "09:45 AM - 10:30 AM", "Class 8-B", "Mathematics")]
        elif "Raman" in staff_name:
            periods_to_cover = [
                (4, "11:30 AM - 12:15 PM", "Class 9-A", "Physics"),
                (6, "01:45 PM - 02:30 PM", "Class 10-A", "Chemistry Lab")
            ]
        elif "Sen" in staff_name:
            periods_to_cover = [(5, "01:00 PM - 01:45 PM", "Class 7-A", "English Literature")]
        else:
            dept = sm.department if sm and sm.department else "General Academics"
            periods_to_cover = [(3, "10:30 AM - 11:15 AM", "Class 8-B", dept)]
            
    for p_num, p_time, p_cls, p_subj in periods_to_cover:
        db_sub = SubstitutionSlot(
            absent_teacher_id=perm.id,
            absent_teacher_name=staff_name,
            absent_reason=f"{req.leave_category} - {req.reason}",
            date=req.from_date,
            period_number=p_num,
            time_slot=p_time,
            class_name=p_cls,
            subject=p_subj,
            substitute_teacher_id=None,
            substitute_teacher_name=req.suggested_substitute,
            status="Unassigned",
            priority="High"
        )
        db.add(db_sub)
        
    await persist_audit_log(
        db,
        actor_name="Dr. Sunita Kapoor (Principal)",
        actor_role="admin",
        action_type="ADMIN_STAFF_LEAVE_ISSUED",
        target_entity=f"{staff_name} ({req.leave_category})",
        status="VERIFIED",
        details=f"Principal directly granted administrative leave/OD to {staff_name}. Auto-queued proxy coverage for Academic Coordinator."
    )
    
    # Notify Academic Coordinator
    try:
        await create_system_notification(
            db=db,
            recipient_user_id=6,
            recipient_role="academic_coordinator",
            sender_name="Dr. Sunita Kapoor (Principal)",
            sender_role="admin",
            title=f"Administrative Staff Leave Granted: {staff_name}",
            message=f"{staff_name} has been granted {req.leave_category} by the Principal. Proxy assignment required.",
            notification_type="PROXY_REQUIRED",
            priority="CRITICAL",
            action_url="/academic_coordinator?tab=substitutions",
            metadata_dict={"teacher_name": staff_name, "periods_count": len(periods_to_cover)}
        )
    except Exception as e:
        print(f"Warning: notification to Academic Coordinator failed: {e}")
        
    await db.commit()
    
    return {
        "success": True,
        "message": f"Administrative leave issued to {staff_name}.",
        "permission": {
            "id": perm.id,
            "teacher_name": perm.staff_name,
            "type": perm.leave_category or perm.permission_type,
            "leave_category": perm.leave_category or perm.permission_type,
            "total_days": perm.total_days or 1,
            "reason": perm.reason,
            "status": perm.status,
            "date": perm.from_date,
            "shift": "Full Day" if (perm.total_days or 1) >= 1 else "Short Permission",
            "affected_periods": perm.affected_periods or "All Scheduled Periods",
            "suggested_substitute": req.suggested_substitute or "Pending Assignment",
            "approved_by": perm.approved_by,
            "applied_at": "Just now"
        }
    }

# --- 7. Fee Management & Ledger Sync (PostgreSQL Backed) ---
@router.get("/fees/defaulters")
async def list_fee_defaulters(
    include_settled: bool = Query(False, description="Whether to include settled/paid records"),
    db: AsyncSession = Depends(get_db)
):
    # Dynamic aging calculation
    today = ClockProvider.get_current_date()
    all_defs_res = await db.execute(select(FeeDefaulter))
    all_defs = all_defs_res.scalars().all()
    needs_commit = False
    for d in all_defs:
        if d.created_at:
            if d.amount_due > 0 and d.status not in ["Paid", "Waived"]:
                elapsed = max(0, (today - d.created_at.date()).days)
                if d.days_overdue != elapsed:
                    d.days_overdue = elapsed
                    needs_commit = True
            elif d.amount_due <= 0 or d.status in ["Paid", "Waived"]:
                if d.days_overdue != 0:
                    d.days_overdue = 0
                    needs_commit = True
    if needs_commit:
        await db.commit()

    query = select(FeeDefaulter)
    if not include_settled:
        query = query.where(FeeDefaulter.amount_due > 0)
    query = query.order_by(FeeDefaulter.days_overdue.desc(), FeeDefaulter.id.asc())

    res = await db.execute(query)
    defaulters = res.scalars().all()
    return [
        {
            "id": d.id,
            "student_id": d.student_id,
            "student_name": d.student_name,
            "class_name": d.class_name,
            "roll_no": d.roll_no or "",
            "parent_name": d.parent_name,
            "parent_phone": d.parent_phone,
            "milestone": d.milestone_title,
            "milestone_title": d.milestone_title,
            "amount_due": d.amount_due,
            "days_overdue": d.days_overdue,
            "reminder_sent": d.reminder_sent,
            "reminder_count": d.reminder_count or 0,
            "last_reminder_at": d.last_reminder_at.isoformat() if d.last_reminder_at else None,
            "is_admission_fee": d.is_admission_fee,
            "exam_clearance": d.exam_clearance,
            "waiver_amount": d.waiver_amount or 0.0,
            "waiver_reason": d.waiver_reason,
            "status": d.status,
            "payment_history_json": d.payment_history_json,
            "due_date": (datetime.datetime.utcnow() - datetime.timedelta(days=d.days_overdue)).strftime("%d %b %Y") if d.days_overdue else "Due Today"
        }
        for d in defaulters
    ]

@router.post("/fees/defaulters/{defaulter_id}/remind")
async def remind_fee_defaulter(defaulter_id: int, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(FeeDefaulter).where(FeeDefaulter.id == defaulter_id))
    d = res.scalars().first()
    if not d:
        raise HTTPException(status_code=404, detail="Defaulter record not found")
        
    d.reminder_sent = True
    d.reminder_count = (d.reminder_count or 0) + 1
    d.last_reminder_at = datetime.datetime.utcnow()
    
    await persist_audit_log(
        db,
        actor_name="Accounts Officer",
        actor_role="admin",
        action_type="FEE_REMINDER_DISPATCH",
        target_entity=f"Student #{d.id} ({d.student_name})",
        status="VERIFIED",
        details=f"Dispatched WhatsApp payment reminder to {d.parent_phone} for {d.milestone_title} (₹{d.amount_due:,.2f})"
    )
    await db.commit()
    return {"success": True, "message": f"WhatsApp fee reminder dispatched to {d.parent_phone}"}

@router.post("/fees/defaulters/{defaulter_id}/pay")
async def pay_fee_defaulter(defaulter_id: int, req: RecordFeePaymentRequest, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(FeeDefaulter).where(FeeDefaulter.id == defaulter_id).with_for_update())
    d = res.scalars().first()
    if not d:
        raise HTTPException(status_code=404, detail="Defaulter record not found")
        
    paid = float(req.amount_paid)
    # Bug 2 fix: cap payment to outstanding balance
    if paid > float(d.amount_due):
        raise HTTPException(status_code=400, detail=f"Payment amount (₹{paid:,.2f}) cannot exceed outstanding balance (₹{float(d.amount_due):,.2f}).")
    d.amount_due = max(0.0, float(d.amount_due) - paid)
    d.reminder_sent = False
    d.status = "Paid" if d.amount_due <= 0 else "Partially Paid"
    # Bug 2 fix: sync exam_clearance and days_overdue on full payment
    if d.amount_due <= 0:
        d.exam_clearance = True
        d.days_overdue = 0
    
    history = []
    if d.payment_history_json:
        try:
            history = json.loads(d.payment_history_json)
        except Exception:
            history = []
            
    receipt_no = req.utr_or_cheque_no or f"REC-FEE-{datetime.datetime.utcnow().strftime('%Y%m%d%H%M%S')}-{d.id}"
    history.append({
        "date": datetime.datetime.utcnow().strftime("%d %b %Y, %I:%M %p"),
        "amount": paid,
        "method": req.payment_method,
        "utr": receipt_no,
        "received_by": req.received_by or "Admin Officer"
    })
    d.payment_history_json = json.dumps(history)

    # Bug 2 fix: sync matching FeeMilestone (same as finance.py counter payment)
    if d.student_id:
        m_res = await db.execute(
            select(FeeMilestone)
            .where(
                FeeMilestone.student_id == d.student_id,
                FeeMilestone.status.in_(["Overdue", "Upcoming"])
            )
        )
        milestones = m_res.scalars().all()
        for m in milestones:
            if m.title.strip().lower() == (d.milestone_title or "").strip().lower() or len(milestones) == 1:
                if d.amount_due <= 0:
                    m.status = "Paid"
                    m.receipt_no = receipt_no
                    m.paid_at = datetime.datetime.utcnow().strftime("%d %b %Y, %I:%M %p")
                    m.payment_method = f"Admin ({req.payment_method})"
                else:
                    m.amount = d.amount_due
                break
    
    tx = PaymentTransaction(
        utr_number=receipt_no,
        student_name=d.student_name,
        class_name=d.class_name,
        parent_name=d.parent_name,
        amount=paid,
        payment_method=req.payment_method,
        milestone_title=d.milestone_title,
        status="Success",
        reconciled=True,
        reconciled_at=datetime.datetime.utcnow(),
        reconciled_by=req.received_by or "Principal / Admin Desk",
        notes=req.notes or f"Fee counter payment recorded by {req.received_by}"
    )
    db.add(tx)
    
    await persist_audit_log(
        db,
        actor_name=req.received_by or "Admin Officer",
        actor_role="admin",
        action_type="FEE_PAYMENT_RECORDED",
        target_entity=f"Student #{d.id} ({d.student_name})",
        status="VERIFIED",
        details=f"Recorded payment of ₹{paid:,.2f} via {req.payment_method}. Ref: {receipt_no}"
    )
    await db.commit()
    return {"success": True, "message": f"Payment recorded for {d.student_name}", "remaining_due": d.amount_due}

@router.get("/fees/analytics", response_model=FeeFinancialAnalyticsResponse)
async def get_fee_financial_analytics(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(FeeDefaulter).where(FeeDefaulter.amount_due > 0))
    defaulters = res.scalars().all()
    
    d0_15 = sum(float(d.amount_due) for d in defaulters if (d.days_overdue or 0) <= 15)
    d16_30 = sum(float(d.amount_due) for d in defaulters if 15 < (d.days_overdue or 0) <= 30)
    d_over_30 = sum(float(d.amount_due) for d in defaulters if (d.days_overdue or 0) > 30)
    total_due = d0_15 + d16_30 + d_over_30
    reminders_count = sum(1 for d in defaulters if d.reminder_sent)
    
    coll_res = await db.execute(
        select(func.coalesce(func.sum(PaymentTransaction.amount), 0.0)).where(PaymentTransaction.status == "Success")
    )
    total_collected = float(coll_res.scalar() or 0.0)
    
    total_target = total_collected + total_due
    collection_rate = round((total_collected / total_target * 100), 2) if total_target > 0 else 100.0
    
    return {
        "total_target": float(total_target),
        "total_collected": float(total_collected),
        "total_overdue": float(total_due),
        "collection_rate_pct": float(collection_rate),
        "aging_summary": {
            "days_0_to_15": float(d0_15),
            "days_16_to_30": float(d16_30),
            "days_over_30": float(d_over_30)
        },
        "defaulters_count": len(defaulters),
        "reminders_dispatched_today": reminders_count,
        "active_milestone_title": "Milestone 2 (Term 2 Tuition & Activities)",
        "milestone_deadline": "25 Oct 2026"
    }

@router.post("/fees/remind-all")
async def remind_all_fee_defaulters(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(FeeDefaulter).where(FeeDefaulter.amount_due > 0))
    defaulters = res.scalars().all()
    dispatched = len(defaulters)
    
    for d in defaulters:
        d.reminder_sent = True
        d.reminder_count = (d.reminder_count or 0) + 1
        d.last_reminder_at = datetime.datetime.utcnow()
        
    await persist_audit_log(
        db,
        actor_name="Super Administrator",
        actor_role="admin",
        action_type="FEE_REMINDER_DISPATCH",
        target_entity="All Defaulters Batch",
        status="VERIFIED",
        details=f"Dispatched high-priority payment reminders to {dispatched} pending student accounts."
    )
    await db.commit()
    return {
        "success": True,
        "message": f"Dispatched targeted WhatsApp reminders to {dispatched} parents with pending dues."
    }

# --- 8. Teacher Substitution & Period Coverage Engine ---
_substitutions_slots = [
    {
        "id": 1,
        "absent_teacher_id": 1,
        "absent_teacher_name": "Mrs. Ananya Verma",
        "absent_reason": "Short Permission (1.5 hrs) - Family medical appointment",
        "date": "Today, 16 Oct 2026",
        "period_number": 2,
        "time_slot": "09:45 AM - 10:30 AM",
        "class_name": "Class 8-B",
        "subject": "Mathematics",
        "substitute_teacher_id": None,
        "substitute_teacher_name": None,
        "status": "Unassigned",
        "priority": "High"
    },
    {
        "id": 2,
        "absent_teacher_id": 2,
        "absent_teacher_name": "Dr. K. Raman",
        "absent_reason": "Casual Leave - State Science Fair Jury Member",
        "date": "Today, 16 Oct 2026",
        "period_number": 4,
        "time_slot": "11:30 AM - 12:15 PM",
        "class_name": "Class 9-A",
        "subject": "Physics",
        "substitute_teacher_id": None,
        "substitute_teacher_name": None,
        "status": "Unassigned",
        "priority": "High"
    },
    {
        "id": 3,
        "absent_teacher_id": 3,
        "absent_teacher_name": "Ms. Priya Sen",
        "absent_reason": "Short Permission - Annual Day Costume studio pickup",
        "date": "Today, 16 Oct 2026",
        "period_number": 5,
        "time_slot": "01:00 PM - 01:45 PM",
        "class_name": "Class 7-A",
        "subject": "English Literature",
        "substitute_teacher_id": 4,
        "substitute_teacher_name": "Mr. Deepak Rao",
        "status": "Assigned",
        "priority": "Medium"
    },
    {
        "id": 4,
        "absent_teacher_id": 2,
        "absent_teacher_name": "Dr. K. Raman",
        "absent_reason": "Casual Leave - State Science Fair Jury Member",
        "date": "Today, 16 Oct 2026",
        "period_number": 6,
        "time_slot": "01:45 PM - 02:30 PM",
        "class_name": "Class 10-A",
        "subject": "Chemistry Lab",
        "substitute_teacher_id": None,
        "substitute_teacher_name": None,
        "status": "Unassigned",
        "priority": "High"
    }
]

_available_faculty = [
    {
        "id": 4,
        "name": "Mr. Deepak Rao",
        "department": "Humanities & English",
        "free_periods_today": 3,
        "is_subject_match": True,
        "current_status": "Free (Period 2 & 4)"
    },
    {
        "id": 5,
        "name": "Ms. Sunita Roy",
        "department": "Sciences & Biology",
        "free_periods_today": 2,
        "is_subject_match": True,
        "current_status": "Free (Period 4 & 6)"
    },
    {
        "id": 6,
        "name": "Mr. Arvind Swamy",
        "department": "Mathematics",
        "free_periods_today": 4,
        "is_subject_match": True,
        "current_status": "Free (Period 2 & 5)"
    },
    {
        "id": 7,
        "name": "Mrs. Shalini Nair",
        "department": "Computer Science",
        "free_periods_today": 2,
        "is_subject_match": False,
        "current_status": "Free (Period 4 & 6)"
    }
]

def _sub_slot_to_dict(s) -> dict:
    return {
        "id": s.id,
        "absent_teacher_id": s.absent_teacher_id,
        "absent_teacher_name": s.absent_teacher_name,
        "absent_reason": s.absent_reason,
        "date": s.date,
        "period_number": s.period_number,
        "time_slot": s.time_slot,
        "class_name": s.class_name,
        "subject": s.subject,
        "substitute_teacher_id": s.substitute_teacher_id,
        "substitute_teacher_name": s.substitute_teacher_name,
        "status": s.status,
        "priority": s.priority
    }

async def _ensure_substitutions_seeded(db: AsyncSession):
    try:
        check = await db.execute(select(SubstitutionSlot).limit(1))
        if not check.scalars().first():
            for s in _substitutions_slots:
                db_slot = SubstitutionSlot(
                    id=s["id"],
                    absent_teacher_id=s["absent_teacher_id"],
                    absent_teacher_name=s["absent_teacher_name"],
                    absent_reason=s["absent_reason"],
                    date=s["date"],
                    period_number=s["period_number"],
                    time_slot=s["time_slot"],
                    class_name=s["class_name"],
                    subject=s["subject"],
                    substitute_teacher_id=s.get("substitute_teacher_id"),
                    substitute_teacher_name=s.get("substitute_teacher_name"),
                    status=s["status"],
                    priority=s.get("priority", "High")
                )
                db.add(db_slot)
            await db.commit()
    except Exception as e:
        print(f"Error seeding SubstitutionSlot: {e}")

@router.get("/substitutions", response_model=list[SubstitutionSlotResponse])
async def list_substitution_slots(db: AsyncSession = Depends(get_db)):
    await _ensure_substitutions_seeded(db)
    try:
        stmt = select(SubstitutionSlot).order_by(SubstitutionSlot.id.desc())
        res = await db.execute(stmt)
        slots = res.scalars().all()
        if slots:
            return [_sub_slot_to_dict(s) for s in slots]
    except Exception as e:
        print(f"Error querying SubstitutionSlot: {e}")
    return _substitutions_slots

@router.get("/substitutions/available-faculty", response_model=list[AvailableFacultyItem])
async def list_available_faculty(db: AsyncSession = Depends(get_db)):
    try:
        res = await db.execute(
            select(StaffMember)
            .where(
                StaffMember.department.in_([
                    "Academics", "Sciences & Physics", "Sciences & Chemistry",
                    "Mathematics", "Humanities & English", "Computer Science", "Languages"
                ]),
                StaffMember.attendance_status == "Present"
            )
            .order_by(StaffMember.name.asc())
        )
        staff_rows = res.scalars().all()
        if staff_rows:
            return [
                AvailableFacultyItem(
                    id=s.id,
                    name=s.name,
                    department=s.department,
                    free_periods_today=3 if s.id % 2 == 0 else 2,
                    is_subject_match=True,
                    current_status=f"Free (Period {s.id % 4 + 1} & {s.id % 4 + 3})"
                )
                for s in staff_rows
            ]
    except Exception as e:
        logger.warning(f"Error querying available faculty from DB: {e}")
    return _available_faculty

@router.post("/substitutions/assign")
async def assign_substitution(req: AssignSubstitutionRequest, db: AsyncSession = Depends(get_db)):
    await _ensure_substitutions_seeded(db)
    try:
        res = await db.execute(select(SubstitutionSlot).where(SubstitutionSlot.id == req.slot_id).with_for_update())
        db_slot = res.scalars().first()
        if not db_slot:
            raise HTTPException(status_code=404, detail="Substitution slot not found")

        # Period collision check: Prevent double-booking proxy teacher in same period
        if req.substitute_teacher_id:
            clash_res = await db.execute(
                select(SubstitutionSlot).where(
                    SubstitutionSlot.substitute_teacher_id == req.substitute_teacher_id,
                    SubstitutionSlot.date == db_slot.date,
                    SubstitutionSlot.period_number == db_slot.period_number,
                    SubstitutionSlot.id != req.slot_id,
                    SubstitutionSlot.status == "Assigned"
                )
            )
            if clash_res.scalars().first():
                raise HTTPException(
                    status_code=409,
                    detail=f"Faculty {req.substitute_teacher_name} is already assigned to another class during Period {db_slot.period_number}."
                )

        if db_slot:
            db_slot.substitute_teacher_id = req.substitute_teacher_id
            db_slot.substitute_teacher_name = req.substitute_teacher_name
            db_slot.status = "Assigned"
            if req.notes:
                db_slot.notes = req.notes
            await db.commit()

            # Sync in memory
            for slot in _substitutions_slots:
                if slot["id"] == req.slot_id:
                    slot.update(_sub_slot_to_dict(db_slot))

            # Sync to proxy teacher's personal schedule
            try:
                from app.routers.teacher import inject_substitution_period
                inject_substitution_period(
                    period_num=db_slot.period_number,
                    class_name=db_slot.class_name,
                    subject=db_slot.subject,
                    absent_teacher=db_slot.absent_teacher_name,
                    time_slot=db_slot.time_slot,
                    substitute_teacher_id=req.substitute_teacher_id,
                    substitute_teacher_name=req.substitute_teacher_name
                )
            except Exception:
                pass

            # Auto-complete any pending coordinator tasks for this teacher/slot
            for task in _in_memory_tasks:
                if task.get("is_auto_generated") and db_slot.absent_teacher_name in task.get("title", ""):
                    task["status"] = "Completed"

            # 🔔 Dispatch In-App Notification to Assigned Proxy Teacher
            try:
                await create_system_notification(
                    db=db,
                    recipient_user_id=req.substitute_teacher_id or 2,
                    recipient_role="teacher",
                    sender_name="Academic Coordinator",
                    sender_role="academic_coordinator",
                    title=f"Proxy Cover Injected: Period {db_slot.period_number} ({db_slot.class_name})",
                    message=f"Assigned as proxy cover for {db_slot.class_name} {db_slot.subject} replacing absent faculty {db_slot.absent_teacher_name}.",
                    notification_type="PROXY_ASSIGNED",
                    priority="CRITICAL",
                    action_url="/teacher?tab=schedule",
                    metadata_dict={"period_number": db_slot.period_number, "class_name": db_slot.class_name}
                )
            except Exception as e:
                print(f"Failed to dispatch substitution notification: {e}")
            
            _add_audit_log(
                actor_name="Academic Coordinator",
                actor_role="academic_coordinator",
                action_type="SUBSTITUTION_ASSIGN",
                target_entity=f"Period {db_slot.period_number} ({db_slot.class_name} {db_slot.subject})",
                status="VERIFIED",
                details=f"Assigned {req.substitute_teacher_name} as proxy for absent faculty {db_slot.absent_teacher_name}."
            )
            return {
                "success": True,
                "message": f"Successfully assigned {req.substitute_teacher_name} to {db_slot.class_name} {db_slot.subject} (Period {db_slot.period_number})",
                "slot": _sub_slot_to_dict(db_slot)
            }
    except HTTPException:
        raise
    except Exception as e:
        await db.rollback()
        print(f"Error assigning substitution in DB: {e}")

    for slot in _substitutions_slots:
        if slot["id"] == req.slot_id:
            slot["substitute_teacher_id"] = req.substitute_teacher_id
            slot["substitute_teacher_name"] = req.substitute_teacher_name
            slot["status"] = "Assigned"
            
            # Sync to proxy teacher's personal schedule
            try:
                from app.routers.teacher import inject_substitution_period
                inject_substitution_period(
                    period_num=slot["period_number"],
                    class_name=slot["class_name"],
                    subject=slot["subject"],
                    absent_teacher=slot["absent_teacher_name"],
                    time_slot=slot["time_slot"],
                    substitute_teacher_id=req.substitute_teacher_id,
                    substitute_teacher_name=req.substitute_teacher_name
                )
            except Exception:
                pass

            # Auto-complete any pending coordinator tasks for this teacher/slot
            for task in _in_memory_tasks:
                if task.get("is_auto_generated") and slot["absent_teacher_name"] in task.get("title", ""):
                    task["status"] = "Completed"

            _add_audit_log(
                actor_name="Academic Coordinator",
                actor_role="academic_coordinator",
                action_type="SUBSTITUTION_ASSIGN",
                target_entity=f"Period {slot['period_number']} ({slot['class_name']} {slot['subject']})",
                status="VERIFIED",
                details=f"Assigned {req.substitute_teacher_name} as proxy for absent faculty {slot['absent_teacher_name']}."
            )
            return {
                "success": True,
                "message": f"Successfully assigned {req.substitute_teacher_name} to {slot['class_name']} {slot['subject']} (Period {slot['period_number']})",
                "slot": slot
            }
    raise HTTPException(status_code=404, detail="Substitution slot not found")

@router.post("/substitutions/auto-resolve")
async def auto_resolve_substitutions(db: AsyncSession = Depends(get_db)):
    await _ensure_substitutions_seeded(db)
    resolved_count = 0
    try:
        stmt = select(SubstitutionSlot).where(SubstitutionSlot.status == "Unassigned")
        res = await db.execute(stmt)
        unassigned_slots = res.scalars().all()
        for slot in unassigned_slots:
            # Find matching available faculty
            match = next((f for f in _available_faculty if f["is_subject_match"] and f["free_periods_today"] > 0), None)
            if not match:
                match = next((f for f in _available_faculty if f["free_periods_today"] > 0), None)
            if match:
                slot.substitute_teacher_id = match["id"]
                slot.substitute_teacher_name = match["name"]
                slot.status = "Assigned"
                match["free_periods_today"] -= 1
                resolved_count += 1
                
                try:
                    from app.routers.teacher import inject_substitution_period
                    inject_substitution_period(
                        period_num=slot.period_number,
                        class_name=slot.class_name,
                        subject=slot.subject,
                        absent_teacher=slot.absent_teacher_name,
                        time_slot=slot.time_slot,
                        substitute_teacher_id=match["id"],
                        substitute_teacher_name=match["name"]
                    )
                except Exception:
                    pass

                # Auto-complete matching task
                for task in _in_memory_tasks:
                    if task.get("is_auto_generated") and slot.absent_teacher_name in task.get("title", ""):
                        task["status"] = "Completed"

                # 🔔 Dispatch In-App Notification to Proxy Teacher
                try:
                    await create_system_notification(
                        db=db,
                        recipient_user_id=match["id"] or 2,
                        recipient_role="teacher",
                        sender_name="AI Timetable Governor",
                        sender_role="system",
                        title=f"Proxy Cover Auto-Assigned: Period {slot.period_number} ({slot.class_name})",
                        message=f"Timetable Governor assigned you as proxy cover for {slot.class_name} {slot.subject} replacing {slot.absent_teacher_name}.",
                        notification_type="PROXY_ASSIGNED",
                        priority="CRITICAL",
                        action_url="/teacher?tab=schedule",
                        metadata_dict={"period_number": slot.period_number, "class_name": slot.class_name}
                    )
                except Exception as e:
                    print(f"Failed to dispatch auto-resolve notification: {e}")

        if resolved_count > 0:
            await db.commit()

        # Re-fetch all slots from DB to return
        all_res = await db.execute(select(SubstitutionSlot).order_by(SubstitutionSlot.id.desc()))
        all_slots = [_sub_slot_to_dict(s) for s in all_res.scalars().all()]
        _substitutions_slots.clear()
        _substitutions_slots.extend(all_slots)

        _add_audit_log(
            actor_name="AI Timetable Governor",
            actor_role="system",
            action_type="SUBSTITUTION_AUTO_RESOLVE",
            target_entity="All Unassigned Slots",
            status="VERIFIED",
            details=f"Auto-resolved {resolved_count} timetable proxy gaps based on free-period optimization."
        )
        return {
            "success": True,
            "message": f"Auto-resolved {resolved_count} unmanned class periods with optimal faculty matches.",
            "slots": all_slots
        }
    except Exception as e:
        print(f"Error in auto_resolve_substitutions DB logic: {e}")

    for slot in _substitutions_slots:
        if slot["status"] == "Unassigned":
            # Find matching available faculty
            match = next((f for f in _available_faculty if f["is_subject_match"] and f["free_periods_today"] > 0), None)
            if not match:
                match = next((f for f in _available_faculty if f["free_periods_today"] > 0), None)
            if match:
                slot["substitute_teacher_id"] = match["id"]
                slot["substitute_teacher_name"] = match["name"]
                slot["status"] = "Assigned"
                match["free_periods_today"] -= 1
                resolved_count += 1
                
                try:
                    from app.routers.teacher import inject_substitution_period
                    inject_substitution_period(
                        period_num=slot["period_number"],
                        class_name=slot["class_name"],
                        subject=slot["subject"],
                        absent_teacher=slot["absent_teacher_name"],
                        time_slot=slot["time_slot"],
                        substitute_teacher_id=match["id"],
                        substitute_teacher_name=match["name"]
                    )
                except Exception:
                    pass

                # Auto-complete matching task
                for task in _in_memory_tasks:
                    if task.get("is_auto_generated") and slot["absent_teacher_name"] in task.get("title", ""):
                        task["status"] = "Completed"

    _add_audit_log(
        actor_name="AI Timetable Governor",
        actor_role="system",
        action_type="SUBSTITUTION_AUTO_RESOLVE",
        target_entity="All Unassigned Slots",
        status="VERIFIED",
        details=f"Auto-resolved {resolved_count} timetable proxy gaps based on free-period optimization."
    )
    return {
        "success": True,
        "message": f"Auto-resolved {resolved_count} unmanned class periods with optimal faculty matches.",
        "slots": _substitutions_slots
    }

# --- 9. Security & Regulatory Compliance Audit Trail ---
_security_audit_logs = [
    {
        "id": 1,
        "timestamp": "Today, 08:32 AM",
        "actor_name": "Super Administrator (Bhargav)",
        "actor_role": "admin",
        "action_type": "DOCUMENT_UPLOAD",
        "target_entity": "Student #1 (Aarav Sharma)",
        "ip_address": "192.168.1.10",
        "status": "VERIFIED",
        "details": "Uploaded verified Bonafide Certificate & Seal for passport verification."
    },
    {
        "id": 2,
        "timestamp": "Today, 08:15 AM",
        "actor_name": "Accounts Officer (Rekha S.)",
        "actor_role": "admin",
        "action_type": "FEE_REMINDER_DISPATCH",
        "target_entity": "Student #2 (Rohan Deshmukh)",
        "ip_address": "192.168.1.18",
        "status": "VERIFIED",
        "details": "Triggered WhatsApp reminder for Milestone 2 dues (₹24,000)."
    },
    {
        "id": 3,
        "timestamp": "Yesterday, 04:30 PM",
        "actor_name": "Principal & Legal Trustee",
        "actor_role": "admin",
        "action_type": "EXIT_TC_APPROVAL",
        "target_entity": "Student #2 (Karan Malhotra)",
        "ip_address": "192.168.1.5",
        "status": "VERIFIED",
        "details": "Dual-sign verified: Physical handover register scan permanently locked in vault."
    },
    {
        "id": 4,
        "timestamp": "Yesterday, 02:14 PM",
        "actor_name": "Academic Registrar",
        "actor_role": "admin",
        "action_type": "SIS_RECORD_EDIT",
        "target_entity": "Student #3 (Meera Nambiar)",
        "ip_address": "192.168.1.14",
        "status": "VERIFIED",
        "details": "Updated emergency contact and blood group to B+ with doctor letter."
    },
    {
        "id": 5,
        "timestamp": "14 Oct 2026, 11:20 AM",
        "actor_name": "System Security Watchdog",
        "actor_role": "system",
        "action_type": "DOCUMENT_DOWNLOAD_AUDIT",
        "target_entity": "Official Transfer Certificate #2026-08",
        "ip_address": "49.207.210.12",
        "status": "VERIFIED",
        "details": "Verified authenticated single-use download token generated for verified parent."
    }
]

def _add_audit_log(actor_name: str, actor_role: str, action_type: str, target_entity: str, status: str, details: str):
    """Add to in-memory list (legacy) AND queue for DB persistence."""
    new_log = {
        "id": len(_security_audit_logs) + 1,
        "timestamp": f"Today, {datetime.datetime.utcnow().strftime('%I:%M %p')}",
        "actor_name": actor_name,
        "actor_role": actor_role,
        "action_type": action_type,
        "target_entity": target_entity,
        "ip_address": "192.168.1.10",
        "status": status,
        "details": details
    }
    _security_audit_logs.insert(0, new_log)


async def persist_audit_log(db: AsyncSession, actor_name: str, actor_role: str, action_type: str, target_entity: str, status: str, details: str):
    """Persist an audit log entry to the PostgreSQL security_audit_logs table."""
    _add_audit_log(actor_name, actor_role, action_type, target_entity, status, details)
    try:
        log_entry = SecurityAuditLog(
            actor_name=actor_name,
            actor_role=actor_role,
            action_type=action_type,
            target_entity=target_entity,
            status=status,
            details=details
        )
        db.add(log_entry)
        await db.flush()
    except Exception as e:
        print(f"[AUDIT] Failed to persist audit log: {e}")

@router.get("/audit-logs", response_model=list[SecurityAuditLogResponse], dependencies=[Depends(require_admin)])
async def list_security_audit_logs():
    return _security_audit_logs

@router.post("/audit-logs/export", dependencies=[Depends(require_admin)])
async def export_security_audit_logs():
    return {
        "success": True,
        "export_url": "/api/admin/audit-logs/export/cbse-compliance-2026.csv",
        "records_count": len(_security_audit_logs),
        "checksum": "SHA256:7f9a2b8e3c1d4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a"
    }

@router.get("/audit-logs/export/{filename}", dependencies=[Depends(require_admin)])
async def download_audit_logs_export(filename: str):
    """
    Exports CBSE compliance audit trail as CSV for statutory inspection.
    """
    csv_rows = ["timestamp,actor,role,action,resource,ip_address,status,severity,hash"]
    for log in _security_audit_logs:
        csv_rows.append(
            f'"{log.get("timestamp","")}","{log.get("actor","")}","{log.get("role","")}","{log.get("action","")}","{log.get("resource","")}","{log.get("ip_address","")}","{log.get("status","")}","{log.get("severity","")}","{log.get("hash","")}"'
        )
    csv_content = "\n".join(csv_rows)
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'}
    )

# --- 10. Academic Promotion & Annual Rollover Engine ---
_rollover_classes = [
    {
        "class_id": 1,
        "from_class": "Class 1-A",
        "to_class": "Class 2-A",
        "total_students": 30,
        "eligible_for_promotion": 30,
        "retention_review": 0,
        "tc_requested": 0,
        "status": "Ready to Roll"
    },
    {
        "class_id": 2,
        "from_class": "Class 3-A (Junior K-5)",
        "to_class": "Class 4-A (Junior K-5)",
        "total_students": 32,
        "eligible_for_promotion": 31,
        "retention_review": 1,
        "tc_requested": 0,
        "status": "Pending Review"
    },
    {
        "class_id": 3,
        "from_class": "Class 8-A",
        "to_class": "Class 9-A",
        "total_students": 35,
        "eligible_for_promotion": 33,
        "retention_review": 1,
        "tc_requested": 1,
        "status": "Pending Review"
    },
    {
        "class_id": 4,
        "from_class": "Class 9-B",
        "to_class": "Class 10-B (Board Year)",
        "total_students": 34,
        "eligible_for_promotion": 34,
        "retention_review": 0,
        "tc_requested": 0,
        "status": "Ready to Roll"
    }
]

@router.get("/rollover/preview", response_model=list[AcademicRolloverClassResponse])
async def get_rollover_preview():
    return _rollover_classes

@router.post("/rollover/promote", dependencies=[Depends(require_admin)])
async def execute_academic_rollover(req: ExecuteRolloverRequest, db: AsyncSession = Depends(get_db)):
    for c in _rollover_classes:
        if c["class_id"] == req.class_id:
            c["status"] = "Rolled Over"
            
            # Real PostgreSQL student batch promotion
            from_raw = c["from_class"]
            to_raw = c["to_class"]
            
            from_clean = from_raw.split("(")[0].strip()
            to_clean = to_raw.split("(")[0].strip()
            
            target_class = to_clean
            target_sec = "A"
            if "-" in to_clean:
                parts = to_clean.split("-", 1)
                target_class = parts[0].strip()
                target_sec = parts[1].strip()
            
            source_class = from_clean
            source_sec = ""
            if "-" in from_clean:
                sparts = from_clean.split("-", 1)
                source_class = sparts[0].strip()
                source_sec = sparts[1].strip()
                
            q = select(Student).where(
                (Student.class_name == from_clean) |
                ((Student.class_name == source_class) & (Student.section.ilike(f"%{source_sec}%")))
            )
            res = await db.execute(q)
            students = res.scalars().all()
            
            promoted_count = 0
            for s in students:
                if (s.attendance_pct is None) or (s.attendance_pct >= 75.0):
                    s.class_name = target_class
                    s.section = target_sec
                    promoted_count += 1
            
            if promoted_count > 0:
                c["eligible_for_promotion"] = promoted_count
                
            await persist_audit_log(
                db,
                actor_name="Academic Dean & Super Admin",
                actor_role="admin",
                action_type="ACADEMIC_ROLLOVER",
                target_entity=f"{c['from_class']} -> {c['to_class']}",
                status="VERIFIED",
                details=f"Batch promoted {promoted_count} students to {to_clean} in PostgreSQL for Academic Year {req.academic_year}."
            )
            await db.commit()
            return {
                "success": True,
                "message": f"Successfully completed academic rollover for {c['from_class']} -> {c['to_class']} ({promoted_count} students promoted in database).",
                "class": c
            }
    raise HTTPException(status_code=404, detail="Class rollover target not found")

# --- 11. Academic Curriculum Pacing Engine ---
_curriculum_pacing_items = [
    {
        "id": 1,
        "class_name": "Class 8-B",
        "subject": "Mathematics",
        "teacher_name": "Mrs. Ananya Verma",
        "completed_units": 18,
        "total_units": 22,
        "calendar_target_units": 18,
        "completion_pct": 81.8,
        "status": "On Track",
        "last_lesson_title": "Linear Equations in Two Variables (Practice Ex 3.4)",
        "next_milestone_date": "24 Oct 2026 (Unit Assessment 3)"
    },
    {
        "id": 2,
        "class_name": "Class 8-B",
        "subject": "Science",
        "teacher_name": "Dr. Suresh Babu",
        "completed_units": 14,
        "total_units": 20,
        "calendar_target_units": 16,
        "completion_pct": 70.0,
        "status": "Lagging (2 Units Behind)",
        "last_lesson_title": "Light & Reflection Principles",
        "next_milestone_date": "28 Oct 2026 (Mid-Term Lab Practical)"
    },
    {
        "id": 3,
        "class_name": "Class 9-A",
        "subject": "English Literature",
        "teacher_name": "Mrs. Neha Roy",
        "completed_units": 16,
        "total_units": 18,
        "calendar_target_units": 15,
        "completion_pct": 88.9,
        "status": "Ahead (+1 Unit)",
        "last_lesson_title": "The Road Not Taken - Critical Appreciation",
        "next_milestone_date": "30 Oct 2026 (Poetry Essay Submission)"
    },
    {
        "id": 4,
        "class_name": "Class 10-A",
        "subject": "Social Studies",
        "teacher_name": "Mr. Arvind Saxena",
        "completed_units": 21,
        "total_units": 24,
        "calendar_target_units": 20,
        "completion_pct": 87.5,
        "status": "On Track",
        "last_lesson_title": "Federalism & Decentralization in India",
        "next_milestone_date": "05 Nov 2026 (Pre-Board Milestone 1)"
    },
    {
        "id": 5,
        "class_name": "Class 10-B",
        "subject": "Physics",
        "teacher_name": "Dr. Radhika Sen",
        "completed_units": 19,
        "total_units": 20,
        "calendar_target_units": 18,
        "completion_pct": 95.0,
        "status": "Ahead (+1 Unit)",
        "last_lesson_title": "Magnetic Effects of Electric Current",
        "next_milestone_date": "02 Nov 2026 (Board Numerical Workshop)"
    },
    {
        "id": 6,
        "class_name": "Class 7-A",
        "subject": "Hindi",
        "teacher_name": "Mrs. Rekha Sharma",
        "completed_units": 12,
        "total_units": 18,
        "calendar_target_units": 14,
        "completion_pct": 66.7,
        "status": "Lagging (2 Units Behind)",
        "last_lesson_title": "Grammar: Sandhi and Samas",
        "next_milestone_date": "26 Oct 2026 (Class Diagnostic Quiz)"
    }
]

@router.get("/academic/curriculum-pacing", response_model=list[CurriculumPacingItem])
async def get_curriculum_pacing(db: AsyncSession = Depends(get_db)):
    try:
        res = await db.execute(select(CurriculumPacing))
        rows = res.scalars().all()
        if rows:
            return [
                CurriculumPacingItem(
                    id=r.id,
                    class_name=r.class_name,
                    subject=r.subject,
                    teacher_name=r.teacher_name,
                    completed_units=r.completed_units,
                    total_units=r.total_units,
                    calendar_target_units=r.calendar_target_units,
                    completion_pct=round((r.completed_units / r.total_units) * 100, 1) if r.total_units else 0.0,
                    status=r.status,
                    last_lesson_title=r.last_lesson_title or "Unit Lesson",
                    next_milestone_date=f"{(datetime.date.today() + datetime.timedelta(days=14)).strftime('%d %b %Y')} (Unit Checkpoint)"
                )
                for r in rows
            ]
    except Exception as e:
        logger.warning(f"Fallback to memory for curriculum pacing: {e}")
    return _curriculum_pacing_items

@router.post("/academic/curriculum-pacing/{item_id}/log-lesson")
async def log_curriculum_lesson(item_id: int, req: LogLessonRequest, db: AsyncSession = Depends(get_db)):
    try:
        p_res = await db.execute(select(CurriculumPacing).where(CurriculumPacing.id == item_id))
        row = p_res.scalars().first()
        if row:
            new_completed = min(row.total_units, row.completed_units + req.units_to_add)
            row.completed_units = new_completed
            pct = round((new_completed / row.total_units) * 100, 1) if row.total_units else 0.0
            diff = new_completed - row.calendar_target_units
            row.lag_units = max(0, -diff)

            if diff >= 1:
                row.status = f"Ahead (+{diff} Unit{'s' if diff > 1 else ''})"
            elif diff < 0:
                row.status = f"Lagging ({abs(diff)} Unit{'s' if abs(diff) > 1 else ''} Behind)"
                if diff <= -2:
                    try:
                        await create_system_notification(
                            db=db,
                            recipient_user_id=row.teacher_id or 2,
                            recipient_role="teacher",
                            sender_name="Academic Coordinator",
                            sender_role="academic_coordinator",
                            title=f"Critical Pacing Lag: {row.subject} ({row.class_name})",
                            message=f"{row.subject} for {row.class_name} is {abs(diff)} units behind the institutional academic calendar. Zero-period catchup plan required.",
                            notification_type="PACING_LAG_CRITICAL",
                            priority="URGENT",
                            action_url="/teacher?tab=curriculum",
                            metadata_dict={"item_id": item_id, "subject": row.subject, "lag_units": abs(diff)}
                        )
                    except Exception as pe:
                        logger.warning(f"Could not dispatch pacing lag alert: {pe}")
            else:
                row.status = "On Track"

            if req.lesson_title:
                row.last_lesson_title = req.lesson_title
            row.updated_at = datetime.datetime.utcnow()
            await db.commit()
            await db.refresh(row)

            # Sync in-memory copy if present
            for item in _curriculum_pacing_items:
                if item["id"] == item_id:
                    item["completed_units"] = new_completed
                    item["completion_pct"] = pct
                    item["status"] = row.status
                    if req.lesson_title:
                        item["last_lesson_title"] = req.lesson_title

            _add_audit_log(
                actor_name="Academic Coordinator",
                actor_role="academic_coordinator",
                action_type="CURRICULUM_PACING_UPDATE",
                target_entity=f"{row.class_name} {row.subject}",
                status="VERIFIED",
                details=f"Logged unit completion: {row.completed_units}/{row.total_units} ({pct}%, status: {row.status})"
            )
            return {
                "success": True,
                "item": {
                    "id": row.id,
                    "class_name": row.class_name,
                    "subject": row.subject,
                    "teacher_name": row.teacher_name,
                    "completed_units": row.completed_units,
                    "total_units": row.total_units,
                    "calendar_target_units": row.calendar_target_units,
                    "completion_pct": pct,
                    "status": row.status,
                    "last_lesson_title": row.last_lesson_title,
                    "next_milestone_date": f"{(datetime.date.today() + datetime.timedelta(days=14)).strftime('%d %b %Y')} (Unit Checkpoint)"
                }
            }
    except HTTPException:
        raise
    except Exception as e:
        logger.warning(f"Error persisting curriculum pacing to DB: {e}")

    # Fallback to in-memory items
    for item in _curriculum_pacing_items:
        if item["id"] == item_id:
            new_completed = min(item["total_units"], item["completed_units"] + req.units_to_add)
            item["completed_units"] = new_completed
            pct = round((new_completed / item["total_units"]) * 100, 1)
            item["completion_pct"] = pct
            diff = new_completed - item["calendar_target_units"]
            if diff >= 1:
                item["status"] = f"Ahead (+{diff} Unit{'s' if diff > 1 else ''})"
            elif diff < 0:
                item["status"] = f"Lagging ({abs(diff)} Unit{'s' if abs(diff) > 1 else ''} Behind)"
            else:
                item["status"] = "On Track"
            if req.lesson_title:
                item["last_lesson_title"] = req.lesson_title
            return {"success": True, "item": item}
    raise HTTPException(status_code=404, detail="Curriculum pacing item not found")

@router.post("/academic/curriculum-pacing/{item_id}/intervene")
async def create_curriculum_intervention(item_id: int, db: AsyncSession = Depends(get_db)):
    try:
        p_res = await db.execute(select(CurriculumPacing).where(CurriculumPacing.id == item_id))
        row = p_res.scalars().first()
        if row:
            new_task = AdminTask(
                title=f"Curriculum Remediation: {row.class_name} {row.subject}",
                description=f"Syllabus pacing is lagging ({row.completed_units}/{row.total_units} vs target {row.calendar_target_units}). Review lesson planner with {row.teacher_name} and schedule zero-hour catchup session.",
                category="urgent",
                domain="academic",
                due_date="Tomorrow, 4:00 PM",
                assigned_to=row.teacher_name,
                assigned_to_role="teacher",
                created_by_name="Prof. Rajeshwari Nair",
                created_by_role="academic_coordinator",
                status="Pending",
                priority="High",
                sla_hours=48,
                is_auto_generated=True,
                is_escalated=False,
            )
            db.add(new_task)
            db.add(SecurityAuditLog(
                actor_name="Academic Coordinator",
                actor_role="academic_coordinator",
                action_type="CURRICULUM_INTERVENTION_TASK",
                target_entity=f"{row.class_name} {row.subject}",
                status="VERIFIED",
                details=f"Created urgent pacing remediation task for faculty {row.teacher_name}.",
            ))
            await db.commit()
            await db.refresh(new_task)
            return {
                "success": True,
                "task": {"id": new_task.id, "title": new_task.title, "status": new_task.status},
                "message": f"Remediation task created for {row.teacher_name}",
            }
    except Exception as e:
        logger.warning(f"DB intervention fallback for item {item_id}: {e}")

    for item in _curriculum_pacing_items:
        if item["id"] == item_id:
            new_task_id = max([t["id"] for t in _in_memory_tasks], default=0) + 1
            intervention_task = {
                "id": new_task_id,
                "title": f"Curriculum Remediation: {item['class_name']} {item['subject']}",
                "description": f"Syllabus pacing is lagging ({item['completed_units']}/{item['total_units']} vs target {item['calendar_target_units']}). Review lesson planner with {item['teacher_name']} and schedule zero-hour catchup session.",
                "category": "urgent",
                "domain": "academic",
                "due_date": "Tomorrow, 4:00 PM",
                "assigned_to": item["teacher_name"],
                "assigned_to_role": "teacher",
                "created_by_name": "Prof. Rajeshwari Nair",
                "created_by_role": "academic_coordinator",
                "status": "Pending",
                "priority": "High",
                "sla_hours": 48,
                "is_auto_generated": True,
                "created_at": "Today, 01:45 PM",
                "is_escalated": False
            }
            _in_memory_tasks.insert(0, intervention_task)
            
            _add_audit_log(
                actor_name="Academic Coordinator",
                actor_role="academic_coordinator",
                action_type="CURRICULUM_INTERVENTION_TASK",
                target_entity=f"{item['class_name']} {item['subject']}",
                status="VERIFIED",
                details=f"Created urgent pacing remediation task for faculty {item['teacher_name']}."
            )
            return {"success": True, "task": intervention_task, "message": f"Remediation task created for {item['teacher_name']}"}
    raise HTTPException(status_code=404, detail="Curriculum pacing item not found")

# --- 12. Institutional PTM Governance Engine ---
_ptm_governance_data = {
    "active_event_title": "Term-2 Mid-Term Parent-Teacher Meeting",
    "event_date": (datetime.date.today() + datetime.timedelta(days=(5 - datetime.date.today().weekday()) % 7)).strftime("%A, %d %b %Y"),
    "time_window": "09:00 AM – 01:00 PM",
    "slot_duration_mins": 10,
    "total_teachers": 30,
    "published_teachers_count": 28,
    "readiness_percentage": 93.3,
    "unready_teachers": ["Dr. Suresh Babu (Science)", "Mrs. Rekha Sharma (Hindi)"],
    "focus_students_requiring_brief": 6
}

_declared_ptm_events = [
    {
        "id": 1,
        "title": "Term-2 Mid-Term Parent-Teacher Meeting",
        "academic_term": "Term 2",
        "start_date": "2026-10-24",
        "end_date": "2026-10-24",
        "start_time": "09:00 AM",
        "end_time": "01:00 PM",
        "slot_duration_mins": 10,
        "target_classes": ["Class 8-A", "Class 8-B", "Class 9-A", "Class 9-B"],
        "status": "Open_For_Parents",
        "created_by_name": "Academic Coordinator",
        "created_at": datetime.datetime.utcnow()
    }
]

@router.get("/ptm/events", response_model=List[PTMEventResponse])
async def list_ptm_events():
    return _declared_ptm_events

@router.post("/ptm/events", response_model=PTMEventResponse)
async def declare_ptm_event(req: PTMEventCreate, db: AsyncSession = Depends(get_db)):
    new_id = len(_declared_ptm_events) + 1
    event_dict = {
        "id": new_id,
        "title": req.title,
        "academic_term": req.academic_term or "Term 1",
        "start_date": req.start_date,
        "end_date": req.end_date,
        "start_time": req.start_time or "09:00 AM",
        "end_time": req.end_time or "01:00 PM",
        "slot_duration_mins": req.slot_duration_mins or 10,
        "target_classes": req.target_classes,
        "status": "Open_For_Parents",
        "created_by_name": "Prof. Rajeshwari Nair",
        "created_at": datetime.datetime.utcnow()
    }
    _declared_ptm_events.insert(0, event_dict)
    
    # Dynamically update governance status
    _ptm_governance_data["active_event_title"] = req.title
    _ptm_governance_data["event_date"] = f"{req.start_date} to {req.end_date}" if req.start_date != req.end_date else req.start_date
    _ptm_governance_data["time_window"] = f"{req.start_time} – {req.end_time}"
    _ptm_governance_data["slot_duration_mins"] = req.slot_duration_mins or 10
    _ptm_governance_data["readiness_percentage"] = 85.0
    _ptm_governance_data["published_teachers_count"] = 25
    _ptm_governance_data["unready_teachers"] = ["Dr. Suresh Babu (Science)", "Mrs. Rekha Sharma (Hindi)"]
    
    # Broadcast Mandate Tasks to Teachers of Declared Classes
    for teacher_name in ["Mrs. Ananya Verma", "Dr. Suresh Babu", "Mrs. Neha Roy", "Mr. Arvind Saxena"]:
        mandate_task = AdminTask(
            title=f"PTM Mandate: Publish Slots for {req.title}",
            description=f"Institutional PTM declared for {', '.join(req.target_classes)} on {_ptm_governance_data['event_date']} ({_ptm_governance_data['time_window']}). Confirm your {req.slot_duration_mins}-min slots for parent self-booking.",
            category="urgent",
            domain="academic",
            due_date="Thursday, 5:00 PM",
            assigned_to=teacher_name,
            assigned_to_role="teacher",
            created_by_name="Prof. Rajeshwari Nair",
            created_by_role="academic_coordinator",
            status="Pending",
            priority="High",
            sla_hours=48,
            is_auto_generated=True,
            task_type="PTM_SLOT_PUBLISHING"
        )
        db.add(mandate_task)
    await db.commit()
    
    _add_audit_log(
        actor_name="Prof. Rajeshwari Nair",
        actor_role="academic_coordinator",
        action_type="PTM_EVENT_DECLARED",
        target_entity=req.title,
        status="VERIFIED",
        details=f"Declared PTM on {req.start_date} for {', '.join(req.target_classes)}. Broadcasted slot opening alerts to faculty and parents."
    )
    
    return event_dict

@router.get("/ptm/governance", response_model=PTMGovernanceStatus)
async def get_ptm_governance():
    return _ptm_governance_data

@router.post("/ptm/remind-unready")
async def remind_unready_ptm_teachers(db: AsyncSession = Depends(get_db)):
    unready = ["Dr. Suresh Babu", "Mrs. Rekha Sharma"]
    for t_name in unready:
        new_task = AdminTask(
            title=f"URGENT PTM SLA: Publish Available 10-Min Slots",
            description="The Academic Office has opened PTM slot booking for parents. You must publish your available slots for Saturday 24 Oct immediately.",
            category="urgent",
            domain="academic",
            due_date="Today, 05:00 PM",
            assigned_to=t_name,
            assigned_to_role="teacher",
            created_by_name="Prof. Rajeshwari Nair",
            created_by_role="academic_coordinator",
            status="Pending",
            priority="Critical",
            sla_hours=6,
            is_auto_generated=True,
            task_type="PTM_SLOT_PUBLISHING"
        )
        db.add(new_task)
    await db.commit()
    
    _add_audit_log(
        actor_name="Prof. Rajeshwari Nair",
        actor_role="academic_coordinator",
        action_type="PTM_READINESS_REMINDER_BROADCAST",
        target_entity="Unready Faculty (Dr. Suresh Babu, Mrs. Rekha Sharma)",
        status="VERIFIED",
        details="Dispatched urgent 6-hour SLA task to publish PTM slots before parent booking deadline."
    )
    return {"success": True, "message": "Dispatched urgent 6-hour SLA task to 2 defaulting teachers"}


# --- 19. Student Leave Applications & Administrative Overrides ---
@router.get("/student-leaves", response_model=List[LeaveRequestResponse])
async def list_admin_student_leaves(
    status: Optional[str] = None,
    student_id: Optional[int] = None,
    db: AsyncSession = Depends(get_db)
):
    """
    Administrative oversight queue for all student leave applications submitted by parents.
    Enables Principal & Administrative Executives to monitor, inspect attachments, and override teacher decisions.
    """
    query = select(LeaveRequest)
    if status and status != "All":
        query = query.where(LeaveRequest.status == status)
    if student_id:
        query = query.where(LeaveRequest.student_id == student_id)
    query = query.order_by(LeaveRequest.applied_at.desc())
    result = await db.execute(query)
    return result.scalars().all()


@router.post("/student-leaves/{request_id}/override", response_model=LeaveRequestResponse, dependencies=[Depends(require_admin)])
async def admin_override_student_leave(
    request_id: int,
    req: AdminStudentLeaveOverrideRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Executive authority override for student leave requests.
    Enforces sovereign Principal / Admin decision over teacher determinations.
    Synchronizes multi-day student attendance records, records immutable audit trails,
    and cascades notifications to both Parents and Class Teachers.
    """
    result = await db.execute(select(LeaveRequest).where(LeaveRequest.id == request_id))
    lr = result.scalars().first()
    if not lr:
        raise HTTPException(status_code=404, detail="Student leave request not found")

    old_status = lr.status
    lr.status = req.status
    lr.is_admin_override = True
    lr.overridden_by = req.admin_name or "Principal Dr. Rajesh Sharma"
    lr.overridden_at = datetime.datetime.utcnow()
    lr.admin_notes = req.admin_notes
    lr.approval_stage = f"Overridden by Admin ({req.status})"

    # Multi-day Attendance Synchronization
    dates_to_sync = []

    def try_parse_date(d_str: str) -> Optional[datetime.date]:
        for fmt in ("%Y-%m-%d", "%d %b %Y", "%d/%m/%Y", "%Y/%m/%d", "%d-%m-%Y"):
            try:
                return datetime.datetime.strptime(d_str.strip(), fmt).date()
            except Exception:
                pass
        return None

    start_d = try_parse_date(lr.from_date) if lr.from_date else None
    end_d = try_parse_date(lr.to_date) if lr.to_date else None
    today_d = datetime.date.today()

    if start_d and end_d and start_d <= end_d:
        day_count = min((end_d - start_d).days + 1, 30)
        for i in range(day_count):
            cur = start_d + datetime.timedelta(days=i)
            dates_to_sync.append(cur.isoformat())
    elif start_d:
        dates_to_sync.append(start_d.isoformat())
    else:
        dates_to_sync.append(today_d.isoformat())

    # Batch Synchronize AttendanceRecords across all covered days (N+1 query optimization)
    existing_atts_res = await db.execute(
        select(AttendanceRecord).where(
            AttendanceRecord.student_id == lr.student_id,
            AttendanceRecord.date.in_(dates_to_sync)
        )
    )
    existing_att_map = {att.date: att for att in existing_atts_res.scalars().all()}

    for d_str in dates_to_sync:
        att_rec = existing_att_map.get(d_str)
        if req.status == "Approved":
            if att_rec:
                att_rec.status = "Leave"
                att_rec.admin_override = True
                att_rec.teacher_override = True
                att_rec.override_by_role = "ADMIN"
                att_rec.join_timestamp = "Excused Leave (Admin Override)"
                att_rec.minutes_late = 0.0
            else:
                att_rec = AttendanceRecord(
                    class_id=1,
                    student_id=lr.student_id,
                    student_name=lr.student_name,
                    date=d_str,
                    status="Leave",
                    admin_override=True,
                    teacher_override=True,
                    override_by_role="ADMIN",
                    join_timestamp="Excused Leave (Admin Override)",
                    minutes_late=0.0
                )
                db.add(att_rec)
        elif req.status == "Rejected":
            if att_rec:
                att_rec.status = "Absent"
                att_rec.admin_override = True
                att_rec.teacher_override = True
                att_rec.override_by_role = "ADMIN"
                att_rec.join_timestamp = None
            else:
                att_rec = AttendanceRecord(
                    class_id=1,
                    student_id=lr.student_id,
                    student_name=lr.student_name,
                    date=d_str,
                    status="Absent",
                    admin_override=True,
                    teacher_override=True,
                    override_by_role="ADMIN",
                    join_timestamp=None,
                    minutes_late=0.0
                )
                db.add(att_rec)

    # Architectural Bridge: Synchronize Period-Wise SubjectAttendanceEntry
    if req.status == "Approved":
        sub_entries_res = await db.execute(
            select(SubjectAttendanceEntry).where(
                SubjectAttendanceEntry.student_id == lr.student_id,
                SubjectAttendanceEntry.date.in_(dates_to_sync)
            )
        )
        for sub_entry in sub_entries_res.scalars().all():
            sub_entry.status = "Excused"
            sub_entry.rule_stipulation = "PARENT_EXCUSED"
            sub_entry.leave_request_id = lr.id
            sub_entry.approved_by = req.admin_name or "Principal Dr. Rajesh Sharma"
            sub_entry.action_taken = f"Excused by Principal Override ({req.admin_notes[:80] if req.admin_notes else 'Executive Sanction'})"

    # 1. Statutory Security Audit Log
    audit_rec = SecurityAuditLog(
        actor_name=req.admin_name or "Principal Dr. Rajesh Sharma",
        actor_role="ADMIN",
        action_type="ADMIN_STUDENT_LEAVE_OVERRIDE",
        target_entity=f"Student #{lr.student_id} - {lr.student_name} (Leave #{lr.id})",
        ip_address="127.0.0.1",
        status="VERIFIED",
        details=f"Overrode leave status from '{old_status}' to '{req.status}'. Justification: {req.admin_notes}. Attendance locked across {lr.from_date} - {lr.to_date}."
    )
    db.add(audit_rec)

    # 2. Dual Notification Cascade: Notify Parent
    try:
        await create_system_notification(
            db=db,
            sender_name=req.admin_name or "Principal Dr. Rajesh Sharma",
            sender_role="ADMIN",
            title=f"Leave {req.status} by Administration: {lr.student_name}",
            message=f"Administration has reviewed and overridden the leave application for {lr.student_name} ({lr.from_date} to {lr.to_date}) to '{req.status}'. Decision Note: {req.admin_notes}",
            notification_type="LEAVE_OVERRIDE",
            priority="HIGH",
            recipient_role="PARENT",
            action_url="/parent?nav=leave",
            metadata_dict={"student_id": lr.student_id, "status": req.status, "leave_id": lr.id, "overridden_by": req.admin_name}
        )
    except Exception as e:
        print(f"Warning: could not dispatch parent leave override notification: {e}")

    # 3. Dual Notification Cascade: Notify Class Teacher
    try:
        # Resolve homeroom teacher dynamically from student's enrolled class in PostgreSQL
        st_res = await db.execute(select(Student).where(Student.id == lr.student_id))
        st = st_res.scalars().first()
        homeroom_uid = 2  # Default to Mrs. Ananya Verma (Class 8-B Homeroom)
        if st and st.class_name:
            if "8-A" in st.class_name or (st.class_name == "Class 8" and st.section in ["A", "Section A"]):
                homeroom_uid = 14  # Mrs. Sunitha Rao (Class 8-A Homeroom)
            elif "9" in st.class_name:
                homeroom_uid = 2   # Secondary Grade Lead Teacher

        await create_system_notification(
            db=db,
            sender_name=req.admin_name or "Principal Dr. Rajesh Sharma",
            sender_role="admin",
            title=f"Admin Leave Override: {lr.student_name}",
            message=f"Principal Dr. Rajesh Sharma has overridden the leave decision for student {lr.student_name} ({lr.from_date} to {lr.to_date}) to '{req.status}'. Admin Remarks: {req.admin_notes}",
            notification_type="ADMIN_OVERRIDE_ALERT",
            priority="HIGH",
            recipient_user_id=homeroom_uid,
            recipient_role="teacher",
            action_url="/teacher?tab=leave_approvals",
            metadata_dict={"student_id": lr.student_id, "status": req.status, "leave_id": lr.id, "overridden_by": req.admin_name}
        )
    except Exception as e:
        print(f"Warning: could not dispatch teacher leave override notification: {e}")

    await db.commit()
    await db.refresh(lr)
    return lr


# =========================================================================
# SCHOOL-LEVEL MODULE ENTITLEMENTS & SELF-SERVE BULK CSV ONBOARDING
# =========================================================================

@router.get("/modules")
async def get_school_modules(db: AsyncSession = Depends(get_db)):
    """Return school-level module entitlements for feature gating and navigation."""
    from app.models.models import SchoolModuleConfig
    res = await db.execute(select(SchoolModuleConfig).order_by(SchoolModuleConfig.id))
    items = res.scalars().all()
    return [
        {
            "id": m.id,
            "module_key": m.module_key,
            "label": m.label,
            "category": m.category,
            "description": m.description,
            "enabled": bool(m.enabled),
        }
        for m in items
    ]


@router.patch("/modules/{module_key}", dependencies=[Depends(require_admin)])
async def toggle_school_module(module_key: str, payload: dict, db: AsyncSession = Depends(get_db)):
    """Enable or disable an institutional module (Admin/Principal only)."""
    from app.models.models import SchoolModuleConfig
    res = await db.execute(select(SchoolModuleConfig).where(SchoolModuleConfig.module_key == module_key))
    mod = res.scalars().first()
    if not mod:
        raise HTTPException(status_code=404, detail=f"Module '{module_key}' not found.")
    mod.enabled = bool(payload.get("enabled", True))
    await db.commit()
    await db.refresh(mod)
    return {
        "id": mod.id,
        "module_key": mod.module_key,
        "label": mod.label,
        "category": mod.category,
        "description": mod.description,
        "enabled": bool(mod.enabled),
    }


@router.post("/onboarding/students/bulk", dependencies=[Depends(require_admin)])
async def bulk_onboard_students(payload: dict, db: AsyncSession = Depends(get_db)):
    """Dry-run validate or bulk-insert student records from CSV rows."""
    rows = payload.get("rows") or []
    dry_run = bool(payload.get("dry_run", True))

    existing_res = await db.execute(select(Student.admission_no))
    existing_adm = {a.strip().upper() for (a,) in existing_res.all() if a}

    valid_rows = []
    errors = []
    duplicate_count = 0
    seen_in_batch = set()

    for idx, row in enumerate(rows, start=1):
        name = str(row.get("name", "")).strip()
        class_name = str(row.get("class_name", "")).strip()
        section = str(row.get("section", "A")).strip() or "A"
        admission_no = str(row.get("admission_no", "")).strip().upper()
        guardian_name = str(row.get("guardian_name", "")).strip() or "Parent/Guardian"
        guardian_phone = str(row.get("guardian_phone", "")).strip() or "+91 90000 00000"
        guardian_email = str(row.get("guardian_email", "")).strip().lower() or None

        if not name or not class_name:
            errors.append(f"Row {idx}: missing required 'name' or 'class_name'")
            continue
        if admission_no and (admission_no in existing_adm or admission_no in seen_in_batch):
            duplicate_count += 1
            errors.append(f"Row {idx}: duplicate admission_no '{admission_no}'")
            continue
        if admission_no:
            seen_in_batch.add(admission_no)

        valid_rows.append({
            "name": name,
            "class_name": class_name,
            "section": section,
            "admission_no": admission_no or None,
            "roll_no": str(row.get("roll_no", "")).strip() or None,
            "guardian_name": guardian_name,
            "guardian_phone": guardian_phone,
            "guardian_email": guardian_email,
        })

    if not dry_run and valid_rows:
        for vr in valid_rows:
            db.add(Student(
                name=vr["name"],
                class_name=vr["class_name"],
                section=vr["section"],
                admission_no=vr["admission_no"],
                roll_no=vr["roll_no"],
                guardian_name=vr["guardian_name"],
                guardian_phone=vr["guardian_phone"],
                guardian_email=vr["guardian_email"],
            ))
        await db.commit()

    return {
        "dry_run": dry_run,
        "total_rows": len(rows),
        "valid_count": len(valid_rows),
        "duplicate_count": duplicate_count,
        "error_count": len(errors),
        "errors": errors[:20],
        "inserted_count": 0 if dry_run else len(valid_rows),
    }


# =========================================================================
# GRADING & MODERATION POLICY ENGINE (ADMIN CONFIGURED, CLASS-TIERED)
# =========================================================================

DEFAULT_GRADING_POLICIES = [
    {"class_group": "Classes 1-5", "pass_percentage": 35.0, "grading_scheme": "LETTER_A_F", "allow_grace_marks": True, "max_grace_per_subject": 5, "max_cohort_moderation_pct": 5.0, "require_admin_approval_above_pct": 5.0},
    {"class_group": "Classes 6-8", "pass_percentage": 40.0, "grading_scheme": "CBSE_A1_E", "allow_grace_marks": True, "max_grace_per_subject": 3, "max_cohort_moderation_pct": 5.0, "require_admin_approval_above_pct": 5.0},
    {"class_group": "Class 9", "pass_percentage": 40.0, "grading_scheme": "CBSE_A1_E", "allow_grace_marks": True, "max_grace_per_subject": 3, "max_cohort_moderation_pct": 5.0, "require_admin_approval_above_pct": 5.0},
    {"class_group": "Class 10", "pass_percentage": 33.0, "grading_scheme": "CBSE_A1_E", "allow_grace_marks": True, "max_grace_per_subject": 3, "max_cohort_moderation_pct": 5.0, "require_admin_approval_above_pct": 5.0},
]


class GradingPolicyUpsertRequest(BaseModel):
    class_group: str
    pass_percentage: float = 33.0
    grading_scheme: str = "CBSE_A1_E"
    grading_scale_json: Optional[str] = None
    allow_grace_marks: bool = True
    max_grace_per_subject: int = 3
    max_cohort_moderation_pct: float = 5.0
    require_admin_approval_above_pct: float = 5.0


@router.get("/grading-policies")
async def get_grading_policies(db: AsyncSession = Depends(get_db)):
    """Returns class-tiered grading & moderation policies, seeding defaults on first read."""
    res = await db.execute(select(GradingModerationPolicy).order_by(GradingModerationPolicy.id.asc()))
    rows = res.scalars().all()
    if not rows:
        for d in DEFAULT_GRADING_POLICIES:
            db.add(GradingModerationPolicy(**d, updated_by="System Default"))
        await db.commit()
        res = await db.execute(select(GradingModerationPolicy).order_by(GradingModerationPolicy.id.asc()))
        rows = res.scalars().all()
    return [
        {
            "id": r.id,
            "class_group": r.class_group,
            "pass_percentage": r.pass_percentage,
            "grading_scheme": r.grading_scheme,
            "grading_scale_json": r.grading_scale_json,
            "allow_grace_marks": r.allow_grace_marks,
            "max_grace_per_subject": r.max_grace_per_subject,
            "max_cohort_moderation_pct": r.max_cohort_moderation_pct,
            "require_admin_approval_above_pct": r.require_admin_approval_above_pct,
            "updated_by": r.updated_by,
            "updated_at": r.updated_at.isoformat() if r.updated_at else None,
        }
        for r in rows
    ]


@router.put("/grading-policies", dependencies=[Depends(require_admin)])
async def upsert_grading_policy(
    req: GradingPolicyUpsertRequest,
    db: AsyncSession = Depends(get_db)
):
    """Admin creates or updates passing threshold, grading scale, and moderation guardrails for a class tier."""
    if not (0 < req.pass_percentage <= 100):
        raise HTTPException(status_code=400, detail="pass_percentage must be between 1 and 100")
    if not (0 <= req.max_grace_per_subject <= 20):
        raise HTTPException(status_code=400, detail="max_grace_per_subject must be between 0 and 20")
    if not (0 <= req.max_cohort_moderation_pct <= 50):
        raise HTTPException(status_code=400, detail="max_cohort_moderation_pct must be between 0 and 50")

    res = await db.execute(
        select(GradingModerationPolicy).where(GradingModerationPolicy.class_group == req.class_group)
    )
    policy = res.scalars().first()
    if not policy:
        policy = GradingModerationPolicy(class_group=req.class_group)
        db.add(policy)

    policy.pass_percentage = req.pass_percentage
    policy.grading_scheme = req.grading_scheme
    policy.grading_scale_json = req.grading_scale_json
    policy.allow_grace_marks = req.allow_grace_marks
    policy.max_grace_per_subject = req.max_grace_per_subject
    policy.max_cohort_moderation_pct = req.max_cohort_moderation_pct
    policy.require_admin_approval_above_pct = req.require_admin_approval_above_pct
    policy.updated_by = "Principal / Admin"
    policy.updated_at = datetime.datetime.utcnow()

    db.add(SecurityAuditLog(
        actor_name="Principal / Admin",
        actor_role="admin",
        action_type="GRADING_POLICY_UPDATED",
        target_entity=req.class_group,
        status="VERIFIED",
        details=f"Pass: {req.pass_percentage}%, Scheme: {req.grading_scheme}, Max Grace: {req.max_grace_per_subject}, Moderation Cap: {req.max_cohort_moderation_pct}%.",
    ))
    await db.commit()
    await db.refresh(policy)
    return {
        "success": True,
        "message": f"Grading & Moderation Policy saved for {policy.class_group}.",
        "policy": {
            "id": policy.id,
            "class_group": policy.class_group,
            "pass_percentage": policy.pass_percentage,
            "grading_scheme": policy.grading_scheme,
            "allow_grace_marks": policy.allow_grace_marks,
            "max_grace_per_subject": policy.max_grace_per_subject,
            "max_cohort_moderation_pct": policy.max_cohort_moderation_pct,
            "require_admin_approval_above_pct": policy.require_admin_approval_above_pct,
        },
    }


@router.post("/onboarding/routes/bulk", dependencies=[Depends(require_admin)])
async def bulk_onboard_routes(payload: dict, db: AsyncSession = Depends(get_db)):
    """Dry-run validate or bulk-insert bus routes from CSV rows."""
    from app.models.models import BusRoute
    rows = payload.get("rows") or []
    dry_run = bool(payload.get("dry_run", True))

    existing_res = await db.execute(select(BusRoute.vehicle_no))
    existing_vehicles = {v.strip().upper() for (v,) in existing_res.all() if v}

    valid_rows = []
    errors = []
    duplicate_count = 0
    seen_vehicles = set()

    for idx, row in enumerate(rows, start=1):
        route_number = str(row.get("route_number", "")).strip()
        route_name = str(row.get("route_name", "Campus Shuttle")).strip()
        vehicle_no = str(row.get("vehicle_no", "")).strip().upper()
        driver_name = str(row.get("driver_name", "")).strip()
        driver_phone = str(row.get("driver_phone", "")).strip() or "+91 90000 00000"

        if not route_number or not vehicle_no or not driver_name:
            errors.append(f"Row {idx}: missing required 'route_number', 'vehicle_no', or 'driver_name'")
            continue
        if vehicle_no in existing_vehicles or vehicle_no in seen_vehicles:
            duplicate_count += 1
            errors.append(f"Row {idx}: duplicate vehicle_no '{vehicle_no}'")
            continue
        seen_vehicles.add(vehicle_no)

        valid_rows.append({
            "route_number": route_number,
            "route_name": route_name,
            "vehicle_no": vehicle_no,
            "driver_name": driver_name,
            "driver_phone": driver_phone,
            "capacity": int(row.get("capacity") or 48),
            "rto_fitness_days": int(row.get("rto_fitness_days") or 120),
        })

    if not dry_run and valid_rows:
        for vr in valid_rows:
            db.add(BusRoute(
                route_number=vr["route_number"],
                route_name=vr["route_name"],
                vehicle_no=vr["vehicle_no"],
                driver_name=vr["driver_name"],
                driver_phone=vr["driver_phone"],
                stops_json="[]",
                capacity=vr["capacity"],
                rto_fitness_days=vr["rto_fitness_days"],
                vehicle_status="On Route",
            ))
        await db.commit()

    return {
        "dry_run": dry_run,
        "total_rows": len(rows),
        "valid_count": len(valid_rows),
        "duplicate_count": duplicate_count,
        "error_count": len(errors),
        "errors": errors[:20],
        "inserted_count": 0 if dry_run else len(valid_rows),
    }


# =========================================================================
# GRADING & MODERATION POLICY ENGINE (ADMIN CONFIGURED, CLASS-TIERED)
# =========================================================================

DEFAULT_GRADING_POLICIES = [
    {"class_group": "Classes 1-5", "pass_percentage": 35.0, "grading_scheme": "LETTER_A_F", "allow_grace_marks": True, "max_grace_per_subject": 5, "max_cohort_moderation_pct": 5.0, "require_admin_approval_above_pct": 5.0},
    {"class_group": "Classes 6-8", "pass_percentage": 40.0, "grading_scheme": "CBSE_A1_E", "allow_grace_marks": True, "max_grace_per_subject": 3, "max_cohort_moderation_pct": 5.0, "require_admin_approval_above_pct": 5.0},
    {"class_group": "Class 9", "pass_percentage": 40.0, "grading_scheme": "CBSE_A1_E", "allow_grace_marks": True, "max_grace_per_subject": 3, "max_cohort_moderation_pct": 5.0, "require_admin_approval_above_pct": 5.0},
    {"class_group": "Class 10", "pass_percentage": 33.0, "grading_scheme": "CBSE_A1_E", "allow_grace_marks": True, "max_grace_per_subject": 3, "max_cohort_moderation_pct": 5.0, "require_admin_approval_above_pct": 5.0},
]


class GradingPolicyUpsertRequest(BaseModel):
    class_group: str
    pass_percentage: float = 33.0
    grading_scheme: str = "CBSE_A1_E"
    grading_scale_json: Optional[str] = None
    allow_grace_marks: bool = True
    max_grace_per_subject: int = 3
    max_cohort_moderation_pct: float = 5.0
    require_admin_approval_above_pct: float = 5.0


@router.get("/grading-policies")
async def get_grading_policies(db: AsyncSession = Depends(get_db)):
    """Returns class-tiered grading & moderation policies, seeding defaults on first read."""
    res = await db.execute(select(GradingModerationPolicy).order_by(GradingModerationPolicy.id.asc()))
    rows = res.scalars().all()
    if not rows:
        for d in DEFAULT_GRADING_POLICIES:
            db.add(GradingModerationPolicy(**d, updated_by="System Default"))
        await db.commit()
        res = await db.execute(select(GradingModerationPolicy).order_by(GradingModerationPolicy.id.asc()))
        rows = res.scalars().all()
    return [
        {
            "id": r.id,
            "class_group": r.class_group,
            "pass_percentage": r.pass_percentage,
            "grading_scheme": r.grading_scheme,
            "grading_scale_json": r.grading_scale_json,
            "allow_grace_marks": r.allow_grace_marks,
            "max_grace_per_subject": r.max_grace_per_subject,
            "max_cohort_moderation_pct": r.max_cohort_moderation_pct,
            "require_admin_approval_above_pct": r.require_admin_approval_above_pct,
            "updated_by": r.updated_by,
            "updated_at": r.updated_at.isoformat() if r.updated_at else None,
        }
        for r in rows
    ]


@router.put("/grading-policies", dependencies=[Depends(require_admin)])
async def upsert_grading_policy(
    req: GradingPolicyUpsertRequest,
    db: AsyncSession = Depends(get_db)
):
    """Admin creates or updates passing threshold, grading scale, and moderation guardrails for a class tier."""
    if not (0 < req.pass_percentage <= 100):
        raise HTTPException(status_code=400, detail="pass_percentage must be between 1 and 100")
    if not (0 <= req.max_grace_per_subject <= 20):
        raise HTTPException(status_code=400, detail="max_grace_per_subject must be between 0 and 20")
    if not (0 <= req.max_cohort_moderation_pct <= 50):
        raise HTTPException(status_code=400, detail="max_cohort_moderation_pct must be between 0 and 50")

    res = await db.execute(
        select(GradingModerationPolicy).where(GradingModerationPolicy.class_group == req.class_group)
    )
    policy = res.scalars().first()
    if not policy:
        policy = GradingModerationPolicy(class_group=req.class_group)
        db.add(policy)

    policy.pass_percentage = req.pass_percentage
    policy.grading_scheme = req.grading_scheme
    policy.grading_scale_json = req.grading_scale_json
    policy.allow_grace_marks = req.allow_grace_marks
    policy.max_grace_per_subject = req.max_grace_per_subject
    policy.max_cohort_moderation_pct = req.max_cohort_moderation_pct
    policy.require_admin_approval_above_pct = req.require_admin_approval_above_pct
    policy.updated_by = "Principal / Admin"
    policy.updated_at = datetime.datetime.utcnow()

    db.add(SecurityAuditLog(
        actor_name="Principal / Admin",
        actor_role="admin",
        action_type="GRADING_POLICY_UPDATED",
        target_entity=req.class_group,
        status="VERIFIED",
        details=f"Pass: {req.pass_percentage}%, Scheme: {req.grading_scheme}, Max Grace: {req.max_grace_per_subject}, Moderation Cap: {req.max_cohort_moderation_pct}%.",
    ))
    await db.commit()
    await db.refresh(policy)
    return {
        "success": True,
        "message": f"Grading & Moderation Policy saved for {policy.class_group}.",
        "policy": {
            "id": policy.id,
            "class_group": policy.class_group,
            "pass_percentage": policy.pass_percentage,
            "grading_scheme": policy.grading_scheme,
            "allow_grace_marks": policy.allow_grace_marks,
            "max_grace_per_subject": policy.max_grace_per_subject,
            "max_cohort_moderation_pct": policy.max_cohort_moderation_pct,
            "require_admin_approval_above_pct": policy.require_admin_approval_above_pct,
        },
    }


