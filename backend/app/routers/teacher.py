import datetime
import json
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update, or_
from app.core.database import get_db
from app.models.models import (
    LiveClass, AttendanceRecord, Student, Homework, HomeworkSubmission,
    FocusTable, LeaveRequest, ParentTeacherMessage, RemedialSprint, SecurityAuditLog,
    PTMSlot, ParentTeacherNote, StaffPermission, SubstitutionSlot,
    AcademicSubject, SubjectAttendanceSession, SubjectAttendanceEntry,
    TeacherClassAssignment, User
)
from app.schemas.schemas import (
    LiveClassResponse, AttendanceRecordResponse, AttendanceJoinSimulate, AttendanceOverride,
    HomeworkResponse, HomeworkSubmissionResponse, HomeworkSubmissionGrade, HomeworkCreate,
    FocusTableResponse, FocusTableUpdate, BacklogEventResponse,
    LeaveRequestResponse, LeaveRequestReview,
    TeacherPersonalScheduleResponse, FacultyDutyTaskResponse, 
    UpdateDutyPaperCountRequest, ToggleDutyChecklistRequest,
    ParentTeacherNoteCreate, ParentTeacherNoteResponse,
    PTMEventConfigResponse, PTMSlotResponse, PTMSlotBookRequest,
    PTMSlotCancelRequest, PTMSlotRestoreRequest,
    ParentTeacherChatMessageCreate, ParentTeacherChatMessageResponse,
    AcademicSubjectResponse, MarkPeriodAttendancePayload
)
from app.services.ai_analytics import evaluate_attendance_rule
from app.routers.notifications import create_system_notification
from app.core.rbac import require_role, resolve_caller_identity

router = APIRouter(prefix="/api/teacher", tags=["teacher"], dependencies=[Depends(require_role(["teacher", "admin", "principal", "super_admin", "academic_coordinator", "student", "parent"]))])


async def _resolve_teacher_scope(db: AsyncSession, caller: dict) -> dict:
    """Resolve whether caller is a Class Teacher (Homeroom) or Subject Teacher and which class/subject scopes they hold."""
    role = (caller.get("role") or "").lower()
    if role in ("admin", "principal", "super_admin", "academic_coordinator"):
        return {
            "role": role,
            "is_homeroom_teacher": True,
            "homeroom_classes": ["*"],
            "primary_subject": "All Subjects",
            "assignments": [],
        }

    uid_str = str(caller.get("user_id") or "").strip()
    uid = int(uid_str) if uid_str.isdigit() and int(uid_str) > 0 else None
    rows = []
    if uid:
        res = await db.execute(select(TeacherClassAssignment).where(TeacherClassAssignment.teacher_user_id == uid))
        rows = res.scalars().all()
        if not rows:
            u_res = await db.execute(select(User).where(User.id == uid))
            u_obj = u_res.scalars().first()
            if u_obj and u_obj.username:
                res = await db.execute(select(TeacherClassAssignment).where(TeacherClassAssignment.teacher_username == u_obj.username))
                rows = res.scalars().all()

    if not rows:
        # Fallback if DB not yet seeded or anonymous test header
        if uid in (None, 2):
            return {
                "role": role or "teacher",
                "is_homeroom_teacher": True,
                "homeroom_classes": ["Class 8-B"],
                "primary_subject": "Mathematics",
                "assignments": [
                    {"class_name": "Class 8", "section": "B", "subject_name": "Mathematics", "is_class_teacher": True},
                    {"class_name": "Class 9", "section": "A", "subject_name": "Mathematics", "is_class_teacher": False},
                ],
            }
        return {
            "role": role or "teacher",
            "is_homeroom_teacher": False,
            "homeroom_classes": [],
            "primary_subject": "Subject Faculty",
            "assignments": [],
        }

    homeroom_classes = [f"{r.class_name}-{r.section}" for r in rows if r.is_class_teacher]
    return {
        "role": role or "teacher",
        "is_homeroom_teacher": len(homeroom_classes) > 0,
        "homeroom_classes": homeroom_classes,
        "primary_subject": rows[0].subject_name,
        "assignments": [
            {
                "class_name": r.class_name,
                "section": r.section,
                "subject_name": r.subject_name,
                "is_class_teacher": bool(r.is_class_teacher),
            }
            for r in rows
        ],
    }


@router.get("/me/scope")
async def get_my_teacher_scope(
    caller: dict = Depends(resolve_caller_identity),
    db: AsyncSession = Depends(get_db),
):
    return await _resolve_teacher_scope(db, caller)

# --- 1. Live Class & 10-Minute Auto-Attendance Rule ---
@router.get("/live-classes", response_model=list[LiveClassResponse])
async def get_teacher_classes(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(LiveClass).order_by(LiveClass.id.desc()))
    return result.scalars().all()

_TEACHER_ONLY_DEPS = [Depends(require_role(["teacher", "admin", "principal", "super_admin", "academic_coordinator"]))]

@router.post("/live-classes/{class_id}/start", response_model=LiveClassResponse, dependencies=_TEACHER_ONLY_DEPS)
async def start_live_class(class_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(LiveClass).where(LiveClass.id == class_id))
    cls = result.scalars().first()
    if not cls:
        raise HTTPException(status_code=404, detail="Live class not found")
    cls.status = "live"
    cls.started_at = datetime.datetime.utcnow()
    await db.commit()
    await db.refresh(cls)
    return cls

@router.get("/live-classes/{class_id}/attendance", response_model=list[AttendanceRecordResponse])
async def get_class_attendance(class_id: int, db: AsyncSession = Depends(get_db)):
    # Bug 5 fix: exclude Withdrawn students and deduplicate by student_id (latest record wins)
    result = await db.execute(
        select(AttendanceRecord)
        .where(AttendanceRecord.class_id == class_id)
        .where(
            ~AttendanceRecord.student_id.in_(
                select(Student.id).where(Student.status == "Withdrawn")
            )
        )
        .order_by(AttendanceRecord.id.desc())
    )
    seen_students: set[int] = set()
    deduped: list[AttendanceRecord] = []
    for rec in result.scalars().all():
        if rec.student_id not in seen_students:
            seen_students.add(rec.student_id)
            deduped.append(rec)
    return list(reversed(deduped))


async def _sync_live_record_to_sis(
    db: AsyncSession,
    rec: AttendanceRecord,
    subject_code: str = "MATH-801",
    class_name: str = "Class 8",
    section: str = "B",
    period_no: int = 1,
    time_slot: str = "08:30 AM - 09:15 AM",
):
    sub_code = (subject_code or "MATH-801").strip()
    sess_date = datetime.date.today().isoformat()
    subj_res = await db.execute(select(AcademicSubject).where(AcademicSubject.code == sub_code))
    if not subj_res.scalars().first():
        db.add(AcademicSubject(
            code=sub_code,
            name=sub_code,
            faculty_name="Mrs. Ananya Verma",
            period_slot=time_slot,
            class_name=class_name,
            section=section,
        ))
        await db.flush()

    sess_res = await db.execute(
        select(SubjectAttendanceSession).where(
            SubjectAttendanceSession.subject_code == sub_code,
            SubjectAttendanceSession.class_name == class_name,
            SubjectAttendanceSession.section == section,
            SubjectAttendanceSession.session_date == sess_date,
            SubjectAttendanceSession.period_no == period_no,
        )
    )
    sess = sess_res.scalars().first()
    if not sess:
        sess = SubjectAttendanceSession(
            subject_code=sub_code,
            class_name=class_name,
            section=section,
            period_no=period_no,
            session_date=sess_date,
            time_slot=time_slot,
            faculty_name="Mrs. Ananya Verma",
            status="COMPLETED",
            topic_covered=f"Live Class Session ({sub_code})",
        )
        db.add(sess)
        await db.flush()

    raw_status = (rec.status or "").strip()
    if raw_status in ("Leave", "Excused Leave", "Excused"):
        final_status, rule, action = "Excused", "PARENT_EXCUSED", "Parent/Medical Leave Excused"
    elif raw_status == "Critical":
        final_status, rule, action = "Critical", "CRITICAL_TOO_LATE", f"Teacher Allowed Too Late (+{rec.minutes_late:.1f}m)"
    elif raw_status == "Late":
        final_status, rule, action = "Late", "LATE_10_15M", f"Flagged Late (+{rec.minutes_late:.1f}m)"
    elif raw_status == "Present":
        final_status, rule, action = "Present", "ON_TIME", "Present on Time"
    else:
        final_status, rule, action = "Absent", "LOCKED_GT_20M", "Marked Absent"

    entry_res = await db.execute(
        select(SubjectAttendanceEntry).where(
            SubjectAttendanceEntry.session_id == sess.id,
            SubjectAttendanceEntry.student_id == rec.student_id,
        )
    )
    entry = entry_res.scalars().first()
    if entry:
        entry.status = final_status
        entry.elapsed_minutes = float(rec.minutes_late or 0.0)
        entry.rule_stipulation = rule
        entry.action_taken = action
        entry.time_joined = rec.join_timestamp or entry.time_joined
    else:
        db.add(SubjectAttendanceEntry(
            session_id=sess.id,
            student_id=rec.student_id,
            subject_code=sub_code,
            date=sess_date,
            time_joined=rec.join_timestamp or ("—" if final_status == "Absent" else "On Time"),
            elapsed_minutes=float(rec.minutes_late or 0.0),
            status=final_status,
            rule_stipulation=rule,
            note=f"Live Class Period {period_no} ({sub_code}) synced to SIS.",
            action_taken=action,
        ))
    await db.flush()

    all_e_res = await db.execute(
        select(SubjectAttendanceEntry).where(SubjectAttendanceEntry.student_id == rec.student_id)
    )
    all_e = all_e_res.scalars().all()
    if all_e:
        valid_present = sum(1 for e in all_e if e.status in ["Present", "Excused", "Late", "Critical"])
        calc_pct = round((valid_present / len(all_e)) * 100.0, 1)
        st_u_res = await db.execute(select(Student).where(Student.id == rec.student_id))
        st_u = st_u_res.scalars().first()
        if st_u:
            st_u.attendance_pct = calc_pct


@router.post("/live-classes/{class_id}/simulate-join", dependencies=_TEACHER_ONLY_DEPS)
async def simulate_student_join(class_id: int, req: AttendanceJoinSimulate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(AttendanceRecord)
        .where(
            AttendanceRecord.class_id == class_id,
            AttendanceRecord.student_id == req.student_id
        )
        .order_by(AttendanceRecord.id.desc())
    )
    record = result.scalars().first()
    s_res = await db.execute(select(Student).where(Student.id == req.student_id))
    st = s_res.scalars().first()
    # Bug 5 fix: reject Withdrawn students from attendance recording
    if st and st.status == "Withdrawn":
        raise HTTPException(status_code=400, detail=f"Student {st.name} is Withdrawn and cannot join live classes.")
    student_name = st.name if st else f"Student #{req.student_id}"

    if not record:
        record = AttendanceRecord(
            class_id=class_id,
            student_id=req.student_id,
            student_name=student_name,
            date=datetime.date.today().isoformat()
        )
        db.add(record)
    elif st:
        record.student_name = st.name
    
    status, rationale = evaluate_attendance_rule(req.minutes_elapsed)
    record.minutes_late = req.minutes_elapsed
    record.status = status
    record.join_timestamp = f"+{req.minutes_elapsed:.1f}m ({datetime.datetime.utcnow().strftime('%H:%M:%S')})"
    record.teacher_override = False
    await db.flush()

    if status != "Pending Gatekeeper":
        await _sync_live_record_to_sis(
            db,
            record,
            subject_code=req.subject_code or "MATH-801",
            class_name=req.class_name or (st.class_name if st else "Class 8"),
            section=req.section or (st.section if st else "B"),
            period_no=req.period_no or 1,
        )

    await db.commit()
    await db.refresh(record)

    # 🔔 Dispatch In-App Notification for Late / Gatekeeper / Absent
    if status in ["Late", "Pending Gatekeeper"]:
        try:
            await create_system_notification(
                db=db,
                recipient_user_id=2,  # Teacher
                recipient_role="teacher",
                sender_name="Live Attendance Engine",
                sender_role="system",
                title=f"Live Class {status}: {record.student_name}",
                message=f"{record.student_name} joined +{req.minutes_elapsed:.1f}m into session ({rationale}).",
                notification_type="LATE_JOIN_APPROVAL",
                priority="URGENT" if status == "Pending Gatekeeper" else "NORMAL",
                action_url=f"/teacher/live-class/{class_id}?tab=attendance",
                metadata_dict={"student_id": req.student_id, "minutes_late": req.minutes_elapsed, "status": status}
            )
        except Exception as e:
            print(f"Failed to dispatch attendance notification: {e}")
    elif status == "Absent":
        try:
            target_parent_uid = st.parent_user_id if st and st.parent_user_id else None
            await create_system_notification(
                db=db,
                recipient_user_id=target_parent_uid,
                recipient_role="parent",
                sender_name="Live Attendance Engine",
                sender_role="system",
                title=f"Student Absence Notice: Live Class #{class_id}",
                message=f"{record.student_name} exceeded the 20-minute entry cutoff (+{req.minutes_elapsed:.1f}m) and was marked ABSENT.",
                notification_type="STUDENT_ABSENT",
                priority="CRITICAL",
                action_url="/parent?tab=leave",
                metadata_dict={"student_id": req.student_id, "minutes_late": req.minutes_elapsed, "status": "Absent"}
            )
        except Exception as e:
            print(f"Failed to dispatch parent absence notification: {e}")

    return {
        "success": True,
        "record": record,
        "rationale": rationale,
        "rule_triggered": "10-Minute Auto-Attendance Engine"
    }

@router.post("/live-classes/{class_id}/attendance/{record_id}/override", response_model=AttendanceRecordResponse, dependencies=[Depends(require_role(["teacher", "admin", "principal", "super_admin", "academic_coordinator"]))])
async def override_attendance_record(class_id: int, record_id: int, req: AttendanceOverride, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(AttendanceRecord).where(AttendanceRecord.id == record_id))
    record = result.scalars().first()
    if not record:
        raise HTTPException(status_code=404, detail="Attendance record not found")
    record.status = req.status
    record.teacher_override = True

    # Statutory Audit Log for Attendance Override
    audit_entry = SecurityAuditLog(
        actor_name="Mrs. Ananya Verma",
        actor_role="teacher",
        action_type="LIVE_ATTENDANCE_OVERRIDDEN",
        target_entity=f"Attendance #{record.id}: {record.student_name} (Class #{class_id})",
        status="OVERRIDDEN",
        details=f"Attendance manually updated to '{req.status}' by class teacher override."
    )
    db.add(audit_entry)

    # Automated Absence Notice to Parent on Morning / Roll Call Absence
    if req.status == "Absent":
        try:
            st_res = await db.execute(select(Student).where(Student.id == record.student_id))
            st_row = st_res.scalars().first()
            target_parent_uid = st_row.parent_user_id if st_row and st_row.parent_user_id else None
            await create_system_notification(
                db=db,
                sender_name="Mrs. Ananya Verma",
                sender_role="TEACHER",
                title="Student Absence Notice: Morning Roll Call",
                message=f"Student {record.student_name} was marked ABSENT during morning homeroom attendance by Class Teacher. Please check in with school or submit an excused leave request.",
                notification_type="STUDENT_ABSENT",
                priority="CRITICAL",
                recipient_user_id=target_parent_uid,
                recipient_role="parent",
                action_url="/parent?tab=leave",
                metadata_dict={"student_id": record.student_id, "status": "Absent", "class_id": class_id}
            )
        except Exception as notif_err:
            print(f"Warning: could not dispatch morning absence alert to parent: {notif_err}")

    await _sync_live_record_to_sis(
        db,
        record,
        subject_code=req.subject_code or "MATH-801",
        class_name=req.class_name or "Class 8",
        section=req.section or "B",
        period_no=req.period_no or 1,
    )

    await db.commit()
    await db.refresh(record)
    return record


class AutoLockAttendanceRequest(BaseModel):
    subject_code: str = "MATH-801"
    class_name: str = "Class 8"
    section: str = "B"
    period_no: int = 1
    session_date: Optional[str] = None
    time_slot: str = "08:30 AM - 09:15 AM"
    topic_covered: Optional[str] = "Live Class Auto-Locked Register (T0 + 20m)"


@router.post("/live-classes/{class_id}/auto-lock", dependencies=_TEACHER_ONLY_DEPS)
async def auto_lock_live_class_attendance(
    class_id: int,
    req: Optional[AutoLockAttendanceRequest] = None,
    db: AsyncSession = Depends(get_db)
):
    """
    Auto-locks Live Class attendance at T0 + 20m and syncs directly into SIS SubjectAttendanceSession/Entry
    so Teachers do not need to run a separate manual roll call.
    """
    cfg = req or AutoLockAttendanceRequest()
    sub_code = (cfg.subject_code or "MATH-801").strip()
    sess_date = cfg.session_date or datetime.date.today().isoformat()

    # Ensure AcademicSubject exists
    subj_res = await db.execute(select(AcademicSubject).where(AcademicSubject.code == sub_code))
    if not subj_res.scalars().first():
        db.add(AcademicSubject(
            code=sub_code,
            name=sub_code,
            faculty_name="Mrs. Ananya Verma",
            period_slot=cfg.time_slot,
            class_name=cfg.class_name,
            section=cfg.section,
        ))
        await db.flush()

    # Fetch active attendance records for this live class (exclude Withdrawn)
    rec_res = await db.execute(
        select(AttendanceRecord)
        .where(AttendanceRecord.class_id == class_id)
        .where(~AttendanceRecord.student_id.in_(select(Student.id).where(Student.status == "Withdrawn")))
    )
    records = rec_res.scalars().all()

    # Idempotent session lookup for (subject_code, class_name, section, session_date, period_no)
    existing_sess_res = await db.execute(
        select(SubjectAttendanceSession).where(
            SubjectAttendanceSession.subject_code == sub_code,
            SubjectAttendanceSession.class_name == cfg.class_name,
            SubjectAttendanceSession.section == cfg.section,
            SubjectAttendanceSession.session_date == sess_date,
            SubjectAttendanceSession.period_no == cfg.period_no,
        )
    )
    sess = existing_sess_res.scalars().first()
    if not sess:
        sess = SubjectAttendanceSession(
            subject_code=sub_code,
            class_name=cfg.class_name,
            section=cfg.section,
            period_no=cfg.period_no,
            session_date=sess_date,
            time_slot=cfg.time_slot,
            faculty_name="Mrs. Ananya Verma",
            status="COMPLETED",
            topic_covered=cfg.topic_covered,
        )
        db.add(sess)
        await db.flush()

    locked_absent_count = 0
    synced_count = 0

    for rec in records:
        raw_status = (rec.status or "").strip()
        if raw_status in ("Leave", "Excused Leave", "Excused"):
            final_status = "Excused"
            rule = "PARENT_EXCUSED"
            action = "Parent/Medical Leave Excused"
        elif raw_status == "Critical":
            final_status = "Critical"
            rule = "CRITICAL_TOO_LATE"
            action = f"Teacher Allowed Too Late (+{rec.minutes_late:.1f}m)"
        elif raw_status == "Late":
            final_status = "Late"
            rule = "LATE_10_15M"
            action = f"Flagged Late (+{rec.minutes_late:.1f}m)"
        elif raw_status == "Present":
            final_status = "Present"
            rule = "ON_TIME"
            action = "Present on Time"
        else:
            # Pending Gatekeeper / Waiting / Absent at T0+20m -> Auto-mark Absent
            final_status = "Absent"
            rule = "LOCKED_GT_20M"
            action = "Auto-Locked Absent at 20m Cutoff"
            rec.status = "Absent"
            locked_absent_count += 1

        # Upsert SubjectAttendanceEntry for this session + student
        entry_res = await db.execute(
            select(SubjectAttendanceEntry).where(
                SubjectAttendanceEntry.session_id == sess.id,
                SubjectAttendanceEntry.student_id == rec.student_id,
            )
        )
        entry = entry_res.scalars().first()
        if entry:
            entry.status = final_status
            entry.elapsed_minutes = float(rec.minutes_late or 0.0)
            entry.rule_stipulation = rule
            entry.action_taken = action
        else:
            db.add(SubjectAttendanceEntry(
                session_id=sess.id,
                student_id=rec.student_id,
                subject_code=sub_code,
                date=sess_date,
                time_joined=rec.join_timestamp or ("—" if final_status == "Absent" else "On Time"),
                elapsed_minutes=float(rec.minutes_late or 0.0),
                status=final_status,
                rule_stipulation=rule,
                note=f"Auto-locked Period {cfg.period_no} ({sub_code}) at T0+20m.",
                action_taken=action,
            ))
        synced_count += 1

        if final_status == "Absent":
            try:
                st_res = await db.execute(select(Student).where(Student.id == rec.student_id))
                st_obj = st_res.scalars().first()
                await create_system_notification(
                    db=db,
                    recipient_user_id=st_obj.parent_user_id if st_obj and st_obj.parent_user_id else None,
                    recipient_role="parent",
                    sender_name="Live Attendance Engine",
                    sender_role="system",
                    title=f"Student Absence Notice: {sub_code} (Period {cfg.period_no})",
                    message=f"{rec.student_name} was auto-marked ABSENT after the 20-minute entry cutoff for {sub_code}.",
                    notification_type="STUDENT_ABSENT",
                    priority="CRITICAL",
                    action_url="/parent?tab=leave",
                    metadata_dict={"student_id": rec.student_id, "subject_code": sub_code, "period_no": cfg.period_no, "date": sess_date},
                )
            except Exception as notif_err:
                print(f"Warning: auto-lock parent alert failed: {notif_err}")

    # Recalculate attendance_pct for all affected students
    for rec in records:
        all_e_res = await db.execute(
            select(SubjectAttendanceEntry).where(SubjectAttendanceEntry.student_id == rec.student_id)
        )
        all_e = all_e_res.scalars().all()
        if all_e:
            valid_present = sum(1 for e in all_e if e.status in ["Present", "Excused", "Late", "Critical"])
            calc_pct = round((valid_present / len(all_e)) * 100.0, 1)
            st_u_res = await db.execute(select(Student).where(Student.id == rec.student_id))
            st_u = st_u_res.scalars().first()
            if st_u:
                st_u.attendance_pct = calc_pct

    await db.commit()
    return {
        "success": True,
        "session_id": sess.id,
        "synced_count": synced_count,
        "locked_absent_count": locked_absent_count,
        "message": f"Session auto-locked & synced {synced_count} student records to SIS ({sub_code}).",
    }

# --- 2. Inline Homework Grading Canvas ---
@router.get("/homework", response_model=list[HomeworkResponse])
async def list_teacher_homework(task_type: str = None, db: AsyncSession = Depends(get_db)):
    stmt = select(Homework)
    if task_type:
        stmt = stmt.where(Homework.task_type == task_type)
    result = await db.execute(stmt.order_by(Homework.id.desc()))
    return result.scalars().all()

@router.post("/homework", response_model=HomeworkResponse, dependencies=[Depends(require_role(["teacher", "admin", "principal", "super_admin", "academic_coordinator"]))])
async def create_teacher_homework(req: HomeworkCreate, db: AsyncSession = Depends(get_db)):
    new_hw = Homework(
        title=req.title,
        subject=req.subject,
        class_name=req.class_name,
        description=req.description,
        task_type=req.task_type,
        due_date=req.due_date,
        due_time=req.due_time,
        status="PENDING",
        assigned_date=datetime.date.today().isoformat(),
        teacher_id=req.teacher_id,
        teacher_name=req.teacher_name,
        max_marks=req.max_marks,
        resource_url=req.resource_url,
        weightage=req.weightage,
        progress_pct=req.progress_pct or 0.0
    )
    db.add(new_hw)
    await db.commit()
    await db.refresh(new_hw)

    try:
        from app.routers.notifications import create_system_notification
        from app.services.backlog_engine import is_homework_for_student

        # 1. Notify only Students in the matching class/section
        all_students_res = await db.execute(select(Student))
        all_students = all_students_res.scalars().all()
        matching_user_ids = [
            st.user_id
            for st in all_students
            if st.user_id and is_homework_for_student(req.class_name, st.class_name, st.section)
        ]

        if matching_user_ids:
            for uid in set(matching_user_ids):
                await create_system_notification(
                    db=db,
                    recipient_user_id=uid,
                    recipient_role="student",
                    sender_name=req.teacher_name or "Subject Teacher",
                    sender_role="teacher",
                    title=f"New Homework Assigned: {req.subject}",
                    message=f"{req.title} for {req.class_name} is due on {req.due_date} ({req.due_time or '17:00'}). Max scale: {req.max_marks} marks.",
                    notification_type="HOMEWORK_ASSIGNED",
                    priority="NORMAL",
                    action_url="/student?tab=homework",
                    metadata_dict={"homework_id": new_hw.id, "subject": req.subject, "class_name": req.class_name}
                )
        elif not all_students:
            await create_system_notification(
                db=db,
                recipient_user_id=None,
                recipient_role="student",
                sender_name=req.teacher_name or "Subject Teacher",
                sender_role="teacher",
                title=f"New Homework Assigned: {req.subject}",
                message=f"{req.title} for {req.class_name} is due on {req.due_date} ({req.due_time or '17:00'}). Max scale: {req.max_marks} marks.",
                notification_type="HOMEWORK_ASSIGNED",
                priority="NORMAL",
                action_url="/student?tab=homework",
                metadata_dict={"homework_id": new_hw.id, "subject": req.subject, "class_name": req.class_name}
            )
        # 2. Notify Parents
        await create_system_notification(
            db=db,
            recipient_user_id=None,
            recipient_role="parent",
            sender_name=req.teacher_name or "Subject Teacher",
            sender_role="teacher",
            title=f"Tonight's Homework: {req.subject}",
            message=f"{req.teacher_name or 'Teacher'} assigned '{req.title}' for {req.class_name}. Please inspect child's practice work.",
            notification_type="HOMEWORK_ASSIGNED",
            priority="NORMAL",
            action_url="/parent",
            metadata_dict={"homework_id": new_hw.id, "subject": req.subject, "class_name": req.class_name}
        )
    except Exception as e:
        print(f"Warning: could not dispatch homework notifications: {e}")

    return new_hw


class HomeworkReminderRequest(BaseModel):
    student_name: str
    student_id: Optional[int] = None
    homework_id: Optional[int] = None
    homework_title: str = "Homework Assignment"
    subject: str = "Mathematics"
    teacher_name: str = "Subject Teacher"


@router.post("/homework/remind-missing", dependencies=_TEACHER_ONLY_DEPS)
async def remind_missing_homework(req: HomeworkReminderRequest, db: AsyncSession = Depends(get_db)):
    st = None
    if req.student_id:
        res = await db.execute(select(Student).where(Student.id == req.student_id))
        st = res.scalars().first()
    if not st and req.student_name:
        res = await db.execute(select(Student).where(Student.name.ilike(f"%{req.student_name.strip()}%")))
        st = res.scalars().first()

    # Notify Parent
    await create_system_notification(
        db=db,
        recipient_user_id=st.parent_user_id if st and st.parent_user_id else None,
        recipient_role="parent",
        sender_name=req.teacher_name,
        sender_role="teacher",
        title=f"Missing Homework Alert: {req.subject}",
        message=f"{req.student_name} has not submitted '{req.homework_title}' ({req.subject}). Please help ensure timely completion.",
        notification_type="HOMEWORK_REMINDER",
        priority="HIGH",
        action_url="/parent",
        metadata_dict={
            "student_id": st.id if st else req.student_id,
            "student_name": req.student_name,
            "homework_id": req.homework_id,
            "homework_title": req.homework_title,
            "subject": req.subject,
        },
    )
    # Notify Student
    await create_system_notification(
        db=db,
        recipient_user_id=st.user_id if st and st.user_id else None,
        recipient_role="student",
        sender_name=req.teacher_name,
        sender_role="teacher",
        title=f"Pending Homework Reminder: {req.subject}",
        message=f"Your submission for '{req.homework_title}' is currently Missing. Please upload your work.",
        notification_type="HOMEWORK_REMINDER",
        priority="HIGH",
        action_url="/student?tab=homework",
        metadata_dict={
            "student_id": st.id if st else req.student_id,
            "homework_id": req.homework_id,
            "subject": req.subject,
        },
    )
    await db.commit()
    return {
        "success": True,
        "message": f"Homework reminder sent to {req.student_name}'s Parent & Student Portal ✓",
    }

@router.get("/homework/{homework_id}/submissions", response_model=list[HomeworkSubmissionResponse])
async def get_homework_submissions(homework_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(HomeworkSubmission).where(HomeworkSubmission.homework_id == homework_id))
    return result.scalars().all()

@router.get("/homework-submissions", dependencies=_TEACHER_ONLY_DEPS)
async def list_all_teacher_homework_submissions(limit: int = 50, db: AsyncSession = Depends(get_db)):
    """Return real student homework submissions joined with Homework and Student metadata."""
    stmt = (
        select(HomeworkSubmission, Homework, Student)
        .outerjoin(Homework, HomeworkSubmission.homework_id == Homework.id)
        .outerjoin(Student, HomeworkSubmission.student_id == Student.id)
        .order_by(HomeworkSubmission.id.desc())
        .limit(limit)
    )
    rows = (await db.execute(stmt)).all()
    items = []
    for sub, hw, st in rows:
        items.append({
            "id": sub.id,
            "homework_id": sub.homework_id,
            "homework_title": hw.title if hw else f"Homework #{sub.homework_id}",
            "subject": hw.subject if hw else "Mathematics",
            "class_name": hw.class_name if hw else (f"{st.class_name}-{st.section}" if st else "Class 8-B"),
            "max_marks": hw.max_marks if hw and hw.max_marks else 20,
            "student_id": sub.student_id,
            "student_name": sub.student_name or (st.name if st else f"Student #{sub.student_id}"),
            "roll_no": st.roll_no if st else str(sub.student_id).zfill(2),
            "admission_no": st.admission_no if st else f"ADM-2026-{sub.student_id:04d}",
            "original_file_url": sub.original_file_url or "",
            "annotated_file_url": sub.annotated_file_url or "",
            "annotations_json": sub.annotations_json or "",
            "marks_obtained": sub.marks_obtained,
            "teacher_remarks": sub.teacher_remarks or "",
            "status": sub.status or "submitted",
            "submitted_at": sub.submitted_at.isoformat() if sub.submitted_at else None,
        })
    return items

def _resolve_safe_upload_path(file_url: str) -> str:
    import os
    clean_rel = (file_url or "").split("?")[0].strip().lstrip("/")
    if clean_rel.startswith("uploads/"):
        clean_rel = clean_rel[len("uploads/"):]
    upload_dir = os.path.abspath(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "uploads"))
    target_path = os.path.abspath(os.path.join(upload_dir, os.path.basename(clean_rel)))
    if not target_path.startswith(upload_dir) or not os.path.isfile(target_path):
        raise HTTPException(status_code=404, detail="Uploaded homework file not found on disk")
    return target_path

@router.get("/homework-file-pages")
async def get_homework_file_pages(file_url: str = Query(...)):
    """Return page count and base64 PNG data URLs for all pages of an uploaded PDF (or direct URL for images)."""
    import os, base64
    target_path = _resolve_safe_upload_path(file_url)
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
        return {
            "exists": True,
            "is_pdf": True,
            "page_count": len(pages),
            "pages": pages,
        }
    return {
        "exists": True,
        "is_pdf": False,
        "page_count": 1,
        "pages": [file_url],
    }

@router.get("/homework-file-page")
async def render_homework_file_page(file_url: str = Query(...), page: int = Query(0, ge=0)):
    """Render a single PDF page as PNG for SpeedGrader full-page annotation."""
    import os, fitz
    target_path = _resolve_safe_upload_path(file_url)
    if os.path.splitext(target_path)[1].lower() != ".pdf":
        raise HTTPException(status_code=400, detail="Not a PDF file")
    doc = fitz.open(target_path)
    if page >= len(doc):
        doc.close()
        raise HTTPException(status_code=404, detail="Page index out of range")
    pix = doc[page].get_pixmap(dpi=150, alpha=False)
    png_bytes = pix.tobytes("png")
    doc.close()
    return Response(content=png_bytes, media_type="image/png")

@router.get("/submissions/{submission_id}", response_model=HomeworkSubmissionResponse)
async def get_single_submission(submission_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(HomeworkSubmission).where(HomeworkSubmission.id == submission_id))
    sub = result.scalars().first()
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found")
    return sub

@router.post("/submissions/{submission_id}/grade", response_model=HomeworkSubmissionResponse, dependencies=_TEACHER_ONLY_DEPS)
async def grade_homework_inline(submission_id: int, req: HomeworkSubmissionGrade, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(HomeworkSubmission).where(HomeworkSubmission.id == submission_id))
    sub = result.scalars().first()
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found")
    
    sub.marks_obtained = req.marks_obtained
    sub.teacher_remarks = req.teacher_remarks
    sub.annotations_json = req.annotations_json
    sub.annotated_file_url = req.annotated_file_url or sub.original_file_url
    sub.status = "graded"
    sub.graded_at = datetime.datetime.utcnow()
    
    await db.commit()
    await db.refresh(sub)
    return sub

# --- 3. Per-Student "Focus Table" ---
@router.get("/focus-table", response_model=list[FocusTableResponse])
async def get_focus_tables(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(FocusTable).order_by(FocusTable.updated_at.desc()))
    return result.scalars().all()

@router.get("/focus-table/{student_id}", response_model=FocusTableResponse)
async def get_student_focus_table(student_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(FocusTable).where(FocusTable.student_id == student_id))
    ft = result.scalars().first()
    if not ft:
        raise HTTPException(status_code=404, detail="No Focus Table found for student")
    return ft

@router.patch("/focus-table/{table_id}", response_model=FocusTableResponse, dependencies=_TEACHER_ONLY_DEPS)
async def update_focus_table(table_id: int, req: FocusTableUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(FocusTable).where(FocusTable.id == table_id))
    ft = result.scalars().first()
    if not ft:
        raise HTTPException(status_code=404, detail="Focus Table not found")
    if req.status:
        ft.status = req.status
    if req.teacher_action:
        ft.teacher_action = req.teacher_action
    if req.parent_check_completed is not None:
        ft.parent_check_completed = req.parent_check_completed
    ft.updated_at = datetime.datetime.utcnow()
    await db.commit()
    await db.refresh(ft)
    return ft

# --- 4. Parent Connection Hub & Leave Approvals ---
@router.get("/leave-requests", response_model=list[LeaveRequestResponse])
async def list_leave_requests(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(LeaveRequest).order_by(LeaveRequest.applied_at.desc()))
    return result.scalars().all()

@router.post("/leave-requests/{request_id}/review", response_model=LeaveRequestResponse, dependencies=_TEACHER_ONLY_DEPS)
async def review_leave_request(request_id: int, req: LeaveRequestReview, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(LeaveRequest).where(LeaveRequest.id == request_id))
    lr = result.scalars().first()
    if not lr:
        raise HTTPException(status_code=404, detail="Leave request not found")

    if lr.is_admin_override:
        raise HTTPException(
            status_code=403,
            detail=f"This leave application was officially overridden by School Administration ({lr.overridden_by}). Class teachers cannot overwrite administrative decisions. Please contact the Principal's office."
        )

    lr.status = req.status
    if req.teacher_notes:
        lr.teacher_notes = req.teacher_notes
    
    today_iso = datetime.date.today().isoformat()

    # Resolve student's enrolled class ID dynamically
    st_lookup = await db.execute(select(Student).where(Student.id == lr.student_id))
    st_obj = st_lookup.scalars().first()
    target_class_id = getattr(st_obj, "class_id", None) or 1

    if req.status == "Approved":
        lr.approval_stage = "Attendance Adjusted"

        # 1. Update or create AttendanceRecord dynamically for student
        att_res = await db.execute(
            select(AttendanceRecord).where(
                AttendanceRecord.student_id == lr.student_id,
                or_(
                    AttendanceRecord.date == today_iso,
                    AttendanceRecord.class_id == target_class_id
                )
            ).order_by(AttendanceRecord.id.desc())
        )
        att_rec = att_res.scalars().first()
        if att_rec:
            att_rec.status = "Leave"
            att_rec.teacher_override = True
            att_rec.join_timestamp = "Excused Leave (Approved)"
            att_rec.minutes_late = 0.0
        else:
            att_rec = AttendanceRecord(
                class_id=target_class_id,
                student_id=lr.student_id,
                student_name=lr.student_name,
                date=today_iso,
                status="Leave",
                teacher_override=True,
                join_timestamp="Excused Leave (Approved)",
                minutes_late=0.0
            )
            db.add(att_rec)

        # Synchronize Period-Wise SubjectAttendanceEntry across approved leave date range
        target_dates = {today_iso}
        try:
            if lr.from_date:
                d_start = datetime.date.fromisoformat(str(lr.from_date).strip()[:10])
                d_end = datetime.date.fromisoformat(str(lr.to_date or lr.from_date).strip()[:10])
                cur_d = d_start
                while cur_d <= d_end and len(target_dates) < 31:
                    target_dates.add(cur_d.isoformat())
                    cur_d += datetime.timedelta(days=1)
        except Exception:
            pass
        sub_entries_res = await db.execute(
            select(SubjectAttendanceEntry).where(
                SubjectAttendanceEntry.student_id == lr.student_id,
                SubjectAttendanceEntry.date.in_(list(target_dates))
            )
        )
        for sub_entry in sub_entries_res.scalars().all():
            sub_entry.status = "Excused"
            sub_entry.rule_stipulation = "PARENT_EXCUSED"
            sub_entry.leave_request_id = lr.id
            sub_entry.approved_by = "Mrs. Ananya Verma"
            sub_entry.action_taken = "Excused by Class Teacher Approval"

        # 2. Dispatch persistent notification to Parent
        try:
            st_res = await db.execute(select(Student).where(Student.id == lr.student_id))
            st_row = st_res.scalars().first()
            target_parent_uid = st_row.parent_user_id if st_row and st_row.parent_user_id else None
            await create_system_notification(
                db=db,
                sender_name="Mrs. Ananya Verma",
                sender_role="TEACHER",
                title=f"Leave Approved: {lr.student_name}",
                message=f"Class Teacher Mrs. Ananya Verma approved the leave application for {lr.student_name} ({lr.from_date} to {lr.to_date}). Attendance adjusted to 'Excused Leave' in school records.",
                notification_type="LEAVE_APPROVAL",
                priority="NORMAL",
                recipient_user_id=target_parent_uid,
                recipient_role="PARENT",
                action_url="/parent?nav=leave",
                metadata_dict={"student_id": lr.student_id, "status": "Approved", "leave_id": lr.id}
            )
        except Exception as e:
            print(f"Warning: could not dispatch parent leave approval notification: {e}")

    elif req.status == "Rejected":
        lr.approval_stage = "Rejected by Teacher"

        att_res = await db.execute(
            select(AttendanceRecord).where(
                AttendanceRecord.student_id == lr.student_id,
                or_(
                    AttendanceRecord.date == today_iso,
                    AttendanceRecord.class_id == target_class_id
                )
            ).order_by(AttendanceRecord.id.desc())
        )
        att_rec = att_res.scalars().first()
        if att_rec and att_rec.status == "Leave":
            att_rec.status = "Absent"
            att_rec.teacher_override = True
            att_rec.join_timestamp = None

        try:
            await create_system_notification(
                db=db,
                sender_name="Mrs. Ananya Verma",
                sender_role="TEACHER",
                title=f"Leave Request Rejected: {lr.student_name}",
                message=f"Class Teacher Mrs. Ananya Verma did not approve the leave application for {lr.student_name}. Note: {req.teacher_notes or 'Please consult class teacher directly.'}",
                notification_type="LEAVE_REJECTION",
                priority="HIGH",
                recipient_role="PARENT",
                action_url="/parent?nav=leave",
                metadata_dict={"student_id": lr.student_id, "status": "Rejected", "leave_id": lr.id}
            )
        except Exception as e:
            print(f"Warning: could not dispatch parent leave rejection notification: {e}")

    # Statutory Audit Log for Leave Application Review
    audit_entry = SecurityAuditLog(
        actor_name="Mrs. Ananya Verma",
        actor_role="teacher",
        action_type="STUDENT_LEAVE_REVIEWED",
        target_entity=f"Leave #{lr.id}: {lr.student_name} ({lr.from_date} to {lr.to_date})",
        status=req.status.upper(),
        details=f"Leave request marked '{req.status}'. Reason: {lr.reason}. Teacher Notes: {req.teacher_notes or 'None'}. Attendance adjusted: {req.status == 'Approved'}."
    )
    db.add(audit_entry)

    await db.commit()
    await db.refresh(lr)
    return lr

@router.get("/parent-context/{student_id}", dependencies=_TEACHER_ONLY_DEPS)
async def get_parent_chat_context(
    student_id: int,
    caller: dict = Depends(resolve_caller_identity),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(select(Student).where(Student.id == student_id))
    st = result.scalars().first()
    if not st:
        raise HTTPException(status_code=404, detail="Student not found")

    scope = await _resolve_teacher_scope(db, caller)
    st_section_key = f"{st.class_name}-{st.section}"
    has_homeroom_access = (
        "*" in scope["homeroom_classes"] or st_section_key in scope["homeroom_classes"]
    )

    all_grades = [
        {"subject": "Mathematics", "score": "52%", "alert": "In Focus Table"},
        {"subject": "Physics", "score": "78%", "alert": "Normal"},
        {"subject": "English Literature", "score": "88%", "alert": "Excellent"},
    ]

    if not has_homeroom_access:
        subj = scope["primary_subject"]
        return {
            "scope_mode": "SUBJECT_ONLY",
            "sis_restricted": True,
            "subject_name": subj,
            "student_name": st.name,
            "class_name": st_section_key,
            "attendance_pct": None,
            "academic_average_pct": None,
            "parent_name": st.guardian_name,
            "parent_phone": None,
            "parent_email": None,
            "fee_status": "Restricted to Class Teacher",
            "recent_grades": [g for g in all_grades if g["subject"].lower() == subj.lower()],
        }

    return {
        "scope_mode": "HOMEROOM_CLASS",
        "sis_restricted": False,
        "student_name": st.name,
        "class_name": st_section_key,
        "attendance_pct": st.attendance_pct,
        "academic_average_pct": st.academic_average_pct,
        "parent_name": st.guardian_name,
        "parent_phone": st.guardian_phone,
        "parent_email": st.guardian_email,
        "fee_status": "Up to Date (Milestone 2 Pending)",
        "recent_grades": all_grades,
    }

# --- 5. Student Roster (Class 8B & 9A) ---
@router.get("/students", dependencies=_TEACHER_ONLY_DEPS)
async def list_teacher_students(
    include_withdrawn: bool = False,
    caller: dict = Depends(resolve_caller_identity),
    db: AsyncSession = Depends(get_db),
):
    scope = await _resolve_teacher_scope(db, caller)
    homeroom_set = set(scope.get("homeroom_classes") or [])
    has_wildcard = "*" in homeroom_set

    stmt = select(Student)
    if not include_withdrawn:
        stmt = stmt.where(or_(Student.status != "Withdrawn", Student.status.is_(None)))
    result = await db.execute(stmt.order_by(Student.roll_no))
    students = result.scalars().all()
    
    # Map remedial sprints for focus table indicators
    focus_res = await db.execute(select(RemedialSprint))
    sprints = focus_res.scalars().all()
    sprint_map = {s.student_id: s for s in sprints}

    # Query Leave Requests to sync leave status
    leaves_res = await db.execute(
        select(LeaveRequest).where(LeaveRequest.status.in_(["Approved", "Pending"])).order_by(LeaveRequest.applied_at.desc())
    )
    all_leaves = leaves_res.scalars().all()
    leave_map = {}
    for lr in all_leaves:
        if lr.student_id not in leave_map:
            leave_map[lr.student_id] = lr

    # Query Attendance Records for today across all enrolled students
    today_iso = datetime.date.today().isoformat()
    att_res = await db.execute(
        select(AttendanceRecord).where(
            or_(
                AttendanceRecord.date == today_iso,
                AttendanceRecord.class_id.isnot(None)
            )
        ).order_by(AttendanceRecord.id.desc())
    )
    att_map = {}
    for a in att_res.scalars().all():
        if a.student_id not in att_map:
            att_map[a.student_id] = a

    output = []
    for s in students:
        lr = leave_map.get(s.id)
        att = att_map.get(s.id)

        is_on_leave = (lr is not None and lr.status == "Approved") or (att is not None and att.status == "Leave")
        is_leave_pending = (lr is not None and lr.status == "Pending")

        if is_on_leave:
            leave_status_str = "Approved Leave"
            today_att_status = "Excused Leave"
            att_flag = "EXCUSED_LEAVE"
            last_active_str = "On Approved Leave (Excused)"
        elif is_leave_pending:
            leave_status_str = "Pending Approval"
            today_att_status = "Leave Pending"
            att_flag = "PENDING_LEAVE"
            last_active_str = "Leave Pending Review"
        elif att and att.status == "Absent":
            leave_status_str = "None"
            today_att_status = "Absent"
            att_flag = "ABSENT"
            last_active_str = "Absent Today"
        elif att and att.status == "Late":
            leave_status_str = "None"
            today_att_status = "Late"
            att_flag = "LATE"
            last_active_str = f"Late Join ({att.join_timestamp or 'Flagged'})"
        else:
            leave_status_str = "None"
            today_att_status = "Present"
            att_flag = "PRESENT"
            last_active_str = "Today, 10:15 AM"

        section_key = f"{s.class_name}-{s.section}"
        is_homeroom = has_wildcard or section_key in homeroom_set
        output.append({
            "id": s.id,
            "name": s.name,
            "roll_no": s.roll_no,
            "status": s.status or "Active",
            "class_name": section_key,
            "raw_class": s.class_name,
            "section": s.section,
            "sis_restricted": not is_homeroom,
            "attendance_pct": s.attendance_pct if is_homeroom else None,
            "missed_classes_count": max(0, int(round((100 - (s.attendance_pct or 90.0)) * 0.3))) if is_homeroom else None,
            "academic_average_pct": s.academic_average_pct if is_homeroom else None,
            "guardian_name": s.guardian_name if is_homeroom else None,
            "guardian_phone": s.guardian_phone if is_homeroom else None,
            "has_focus_table": s.id in sprint_map or s.id in [1, 2, 4, 10],
            "focus_concept": sprint_map[s.id].weak_concept if s.id in sprint_map else ("Quadratic Factorization & Negative Signs" if s.id == 1 else ("Polynomial Division & Remainder Theorem" if s.id == 10 else None)),
            "homework_status": "Submitted" if s.id != 3 else "Pending",
            "last_active": last_active_str,
            "is_on_leave": is_on_leave,
            "is_leave_pending": is_leave_pending,
            "leave_status": leave_status_str,
            "leave_reason": lr.reason if (lr and is_homeroom) else None,
            "is_medical_leave": lr.is_medical if (lr and is_homeroom) else False,
            "leave_from_date": lr.from_date if lr else None,
            "leave_to_date": lr.to_date if lr else None,
            "today_attendance_status": today_att_status,
            "attendance_flag": att_flag
        })
    return output

# --- 6. Weekly Class Timetable & Schedule ---
_teacher_schedule = [
    {"period": 1, "time": "08:30 - 09:15", "subject": "Mathematics", "class_name": "Class 8-B", "room": "Room 204", "status": "Completed"},
    {"period": 2, "time": "09:20 - 10:05", "subject": "Quadratic Equations (Live)", "class_name": "Class 8-B", "room": "Virtual Studio A", "status": "Live Now", "is_live": True},
    {"period": 3, "time": "10:15 - 11:00", "subject": "Math Remedial / Focus", "class_name": "Zero Period (8-B)", "room": "Math Lab", "status": "Upcoming"},
    {"period": 4, "time": "11:15 - 12:00", "subject": "Coordinate Geometry", "class_name": "Class 9-A", "room": "Room 302", "status": "Upcoming"},
    {"period": 5, "time": "12:45 - 01:30", "subject": "Calculus Foundations", "class_name": "Class 10-C", "room": "Room 401", "status": "Upcoming"},
    {"period": 6, "time": "01:35 - 02:20", "subject": "Annual Day Rehearsal", "class_name": "Auditorium", "room": "Stage Area", "status": "Upcoming"}
]

@router.get("/schedule")
async def get_teacher_schedule():
    return _teacher_schedule

# --- 7. Institutional Duties & Annual Day ---
_teacher_duties = [
    {
        "id": 1,
        "event_title": "Annual Cultural Day 2026 (Navarasa)",
        "role": "Stage & Lighting Committee Lead",
        "date": "14 Nov 2026",
        "venue": "Main School Auditorium",
        "student_volunteers": ["Meera Nambiar (7C)", "Rohan Deshmukh (9B)"],
        "assigned_by": "Dr. Sunita Kapoor (Principal)",
        "progress_pct": 75,
        "key_deliverables": "Coordinate with Horizon AV Tech for P3.9 LED Backdrop and sound checks by 10 Nov."
    },
    {
        "id": 2,
        "event_title": "Inter-School Mathematics Olympiad",
        "role": "Evaluation Jury & Question Moderator",
        "date": "28 Nov 2026",
        "venue": "Academic Block A",
        "student_volunteers": ["Aarav Sharma (8B)"],
        "assigned_by": "Vice Principal Academics",
        "progress_pct": 40,
        "key_deliverables": "Finalize 25 Rapid Mental Math & Geometry Problem Sets."
    }
]

@router.get("/duties")
async def get_teacher_duties():
    return _teacher_duties

# --- 8. Teacher Leave & Short-Permission Self Service ---
_my_permissions = [
    {
        "id": 1,
        "teacher_name": "Mrs. Ananya Verma",
        "type": "Short Permission (1.5 hrs)",
        "reason": "Family medical appointment at Apollo Clinic.",
        "status": "Pending",
        "date": "Today, 11:30 AM - 01:00 PM",
        "applied_at": "Today, 08:15 AM"
    },
    {
        "id": 4,
        "teacher_name": "Mrs. Ananya Verma",
        "type": "Casual Leave (1 Day)",
        "reason": "Personal family celebration out of station.",
        "status": "Approved",
        "date": "02 Oct 2026",
        "applied_at": "28 Sep 2026"
    }
]

_teacher_attendance_today = {
    "checked_in": False,
    "check_in_time": None,
    "check_out_time": None,
    "status": "Not Checked In",
    "date": datetime.date.today().strftime("%Y-%m-%d")
}

@router.get("/attendance/today")
async def get_teacher_attendance_today(db: AsyncSession = Depends(get_db)):
    """Returns today's teacher check-in status."""
    today_str = datetime.date.today().strftime("%Y-%m-%d")
    try:
        from app.models.models import StaffAttendanceDaily
        res = await db.execute(
            select(StaffAttendanceDaily).where(
                StaffAttendanceDaily.staff_id == 1,
                StaffAttendanceDaily.attendance_date == today_str
            )
        )
        rec = res.scalars().first()
        if rec:
            return {
                "checked_in": True,
                "check_in_time": rec.check_in_time,
                "check_out_time": rec.check_out_time,
                "status": rec.status,
                "date": today_str
            }
    except Exception:
        pass
    return _teacher_attendance_today

@router.post("/attendance/check-in")
async def teacher_check_in(req: dict = None, db: AsyncSession = Depends(get_db)):
    """1-Click daily teacher morning check-in."""
    now_time = datetime.datetime.now().strftime("%I:%M %p")
    today_str = datetime.date.today().strftime("%Y-%m-%d")
    _teacher_attendance_today["checked_in"] = True
    _teacher_attendance_today["check_in_time"] = now_time
    _teacher_attendance_today["status"] = "Present"
    _teacher_attendance_today["date"] = today_str

    try:
        from app.models.models import StaffAttendanceDaily, StaffMember
        res = await db.execute(
            select(StaffAttendanceDaily).where(
                StaffAttendanceDaily.staff_id == 1,
                StaffAttendanceDaily.attendance_date == today_str
            )
        )
        rec = res.scalars().first()
        if not rec:
            rec = StaffAttendanceDaily(
                staff_id=1,
                staff_name="Mrs. Ananya Verma",
                attendance_date=today_str,
                check_in_time=now_time,
                status="Present"
            )
            db.add(rec)
        else:
            rec.check_in_time = now_time
            rec.status = "Present"
        
        await db.execute(
            update(StaffMember)
            .where(StaffMember.id == 1)
            .values(attendance_status="Present")
        )
        await db.commit()
    except Exception as ex:
        print("Attendance check-in persist warning:", ex)

    return {"success": True, "message": f"Checked in successfully at {now_time}", "data": _teacher_attendance_today}

@router.post("/attendance/check-out")
async def teacher_check_out(req: dict = None, db: AsyncSession = Depends(get_db)):
    """1-Click daily teacher evening check-out."""
    now_time = datetime.datetime.now().strftime("%I:%M %p")
    today_str = datetime.date.today().strftime("%Y-%m-%d")
    _teacher_attendance_today["check_out_time"] = now_time

    try:
        from app.models.models import StaffAttendanceDaily
        res = await db.execute(
            select(StaffAttendanceDaily).where(
                StaffAttendanceDaily.staff_id == 1,
                StaffAttendanceDaily.attendance_date == today_str
            )
        )
        rec = res.scalars().first()
        if rec:
            rec.check_out_time = now_time
            await db.commit()
    except Exception as ex:
        print("Attendance check-out persist warning:", ex)

    return {"success": True, "message": f"Checked out successfully at {now_time}", "data": _teacher_attendance_today}

@router.get("/my-permissions")
async def get_my_permissions(db: AsyncSession = Depends(get_db), identity: dict = Depends(resolve_caller_identity)):
    """
    Query all staff permissions for the logged-in teacher from PostgreSQL staff_permissions table.
    """
    try:
        caller_id = int(identity.get("user_id", 0) or 0)
        caller_name = (identity.get("name") or "").strip()
        conds = [StaffPermission.staff_id == 2, StaffPermission.staff_name.ilike("%Verma%")]
        if caller_id:
            conds.append(StaffPermission.staff_id == caller_id)
        if caller_name:
            conds.append(StaffPermission.staff_name.ilike(f"%{caller_name}%"))
        res = await db.execute(
            select(StaffPermission)
            .where(or_(*conds))
            .order_by(StaffPermission.id.desc())
        )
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
        print("StaffPermission DB read warning:", ex)
    return _my_permissions

@router.post("/apply-permission")
async def apply_teacher_permission(req: dict, db: AsyncSession = Depends(get_db), identity: dict = Depends(resolve_caller_identity)):
    leave_cat = req.get("leave_category") or req.get("type") or "Casual Leave (CL)"
    tot_days = int(req.get("total_days", 1) or 1)
    teacher_name = req.get("teacher_name", "Mrs. Ananya Verma")
    reason = req.get("reason", "Personal errand")
    from_date = req.get("date") or datetime.date.today().isoformat()
    to_date = req.get("to_date") or from_date
    affected = req.get("affected_periods") or "Period 2 (Class 8-B Math), Period 5 (Class 9-A Math)"
    # Bug 3 fix: use real user_id from token, not hardcoded 2
    caller_id = int(identity.get("user_id", 0) or 0) or req.get("staff_id") or 2

    perm_record = StaffPermission(
        staff_id=caller_id,
        staff_name=teacher_name,
        role="Teacher",
        permission_type=leave_cat,
        leave_category=leave_cat,
        total_days=tot_days,
        from_date=from_date,
        to_date=to_date,
        affected_periods=affected,
        reason=reason,
        status="Pending",
        created_at=datetime.datetime.utcnow()
    )
    db.add(perm_record)
    await db.commit()
    await db.refresh(perm_record)

    new_perm = {
        "id": perm_record.id,
        "teacher_name": teacher_name,
        "type": leave_cat,
        "leave_category": leave_cat,
        "total_days": tot_days,
        "reason": reason,
        "status": "Pending",
        "date": from_date,
        "shift": "Full Day" if tot_days >= 1 else "Short Permission",
        "affected_periods": affected,
        "suggested_substitute": req.get("suggested_substitute", "Mrs. Neha Roy (TGT Science)"),
        "applied_at": perm_record.created_at.strftime("%d %b %Y, %I:%M %p")
    }

    # Cross-Role Interlock: also maintain in-memory stores for instant fallback
    try:
        from app.routers.admin import _teacher_permissions
        _teacher_permissions.insert(0, dict(new_perm))
        _my_permissions.insert(0, dict(new_perm))
    except Exception:
        pass

    # Dispatch notification to Admin / Principal and Academic Coordinator
    try:
        await create_system_notification(
            db=db,
            recipient_user_id=None,
            recipient_role="admin",
            sender_name=teacher_name,
            sender_role="teacher",
            title=f"Staff Leave Request: {leave_cat}",
            message=f"{teacher_name} requested {leave_cat} ({tot_days} day(s)) for {from_date}{f' to {to_date}' if to_date and to_date != from_date else ''}. Reason: {reason}. Review pending.",
            notification_type="STAFF_PERMISSION_REQUEST",
            priority="HIGH",
            action_url="/admin?tab=staff_leaves",
            metadata_dict={"permission_id": perm_record.id, "leave_category": leave_cat}
        )
        await create_system_notification(
            db=db,
            recipient_user_id=None,
            recipient_role="academic_coordinator",
            sender_name=teacher_name,
            sender_role="teacher",
            title=f"Faculty Leave Request: {teacher_name}",
            message=f"{teacher_name} applied for {leave_cat} ({tot_days} day(s), {from_date}{f' to {to_date}' if to_date and to_date != from_date else ''}). Pending Principal approval.",
            notification_type="STAFF_PERMISSION_REQUEST",
            priority="NORMAL",
            action_url="/academic_coordinator?tab=substitutions",
            metadata_dict={"permission_id": perm_record.id, "leave_category": leave_cat}
        )
        await db.commit()
    except Exception as notif_err:
        print("Leave request notification error:", notif_err)

    return {"success": True, "permission": new_perm}

# --- 9. Teacher-Centric Chronological Personal Schedule ---
_personal_schedule = [
    {
        "id": "sched-1",
        "period_number": 1,
        "start_time": "08:30 AM",
        "end_time": "09:15 AM",
        "day_of_week": "Friday",
        "activity_type": "TEACHING_SESSION",
        "class_grade": "Grade 8",
        "section": "B",
        "subject_name": "Mathematics",
        "room_number": "Room 204",
        "is_current_active_period": False,
        "notes": "Chapter 4 Quadratic Equations test review & homework check"
    },
    {
        "id": "sched-2",
        "period_number": 2,
        "start_time": "09:20 AM",
        "end_time": "10:05 AM",
        "day_of_week": "Friday",
        "activity_type": "TEACHING_SESSION",
        "class_grade": "Grade 8",
        "section": "B",
        "subject_name": "Mathematics (Live Studio)",
        "room_number": "Virtual Studio A",
        "is_current_active_period": True,
        "notes": "Live streamed quadratic formula derivation with interactive chat"
    },
    {
        "id": "sched-3",
        "period_number": 3,
        "start_time": "10:15 AM",
        "end_time": "11:00 AM",
        "day_of_week": "Friday",
        "activity_type": "FREE_PREP_PERIOD",
        "class_grade": None,
        "section": None,
        "subject_name": None,
        "room_number": "Math Dept Staffroom",
        "is_current_active_period": False,
        "notes": "Grade 8 Unit Test 2 Focus Table remediation plans & answer script prep"
    },
    {
        "id": "sched-4",
        "period_number": 4,
        "start_time": "11:15 AM",
        "end_time": "12:00 PM",
        "day_of_week": "Friday",
        "activity_type": "SUBSTITUTION_COVER",
        "class_grade": "Grade 7",
        "section": "C",
        "subject_name": "General Science (Proxy)",
        "room_number": "Room 108",
        "is_current_active_period": False,
        "notes": "Covering for Mr. Rajesh Sharma (Medical Leave). Exercise 4.2 revision."
    },
    {
        "id": "sched-5",
        "period_number": 5,
        "start_time": "12:45 PM",
        "end_time": "01:30 PM",
        "day_of_week": "Friday",
        "activity_type": "LAB_SESSION",
        "class_grade": "Grade 9",
        "section": "A",
        "subject_name": "Coordinate Geometry Lab",
        "room_number": "Computing Lab 2",
        "is_current_active_period": False,
        "notes": "GeoGebra distance formula & collinearity hands-on practicals"
    },
    {
        "id": "sched-6",
        "period_number": 6,
        "start_time": "01:35 PM",
        "end_time": "02:20 PM",
        "day_of_week": "Friday",
        "activity_type": "EXAM_INVIGILATION",
        "class_grade": "Grade 10",
        "section": "All",
        "subject_name": "Board Mock Invigilation",
        "room_number": "Examination Hall B (Seats 45-90)",
        "is_current_active_period": False,
        "notes": "CBSE mock test supervisor duty. Collect all OMR sheets at 02:20 PM."
    },
    {
        "id": "sched-7",
        "period_number": 7,
        "start_time": "02:25 PM",
        "end_time": "03:10 PM",
        "day_of_week": "Friday",
        "activity_type": "TEACHING_SESSION",
        "class_grade": "Grade 10",
        "section": "C",
        "subject_name": "Calculus Foundations",
        "room_number": "Room 401",
        "is_current_active_period": False,
        "notes": "Introduction to Limits and Differential Rate of Change"
    }
]

# Map of teacher ID (or identifier) to their personal schedule list
_teacher_personal_schedules: Dict[int, List[dict]] = {
    1: _personal_schedule,
    2: _personal_schedule,
}

def get_or_create_teacher_schedule(teacher_id: int, teacher_name: Optional[str] = None) -> List[dict]:
    if teacher_id in _teacher_personal_schedules:
        return _teacher_personal_schedules[teacher_id]

    if teacher_name and ("ananya" in teacher_name.lower() or "verma" in teacher_name.lower()):
        return _personal_schedule

    dept_subject = "General Instruction"
    if teacher_name:
        tn_lower = teacher_name.lower()
        if "deepak" in tn_lower or "rao" in tn_lower:
            dept_subject = "English Literature"
        elif "sunita" in tn_lower or "roy" in tn_lower:
            dept_subject = "Biology"
        elif "arvind" in tn_lower or "swamy" in tn_lower:
            dept_subject = "Advanced Mathematics"
        elif "shalini" in tn_lower or "nair" in tn_lower:
            dept_subject = "Computer Science"

    new_schedule = [
        {
            "id": f"sched-t{teacher_id}-1",
            "period_number": 1,
            "start_time": "08:30 AM",
            "end_time": "09:15 AM",
            "day_of_week": "Friday",
            "activity_type": "TEACHING_SESSION",
            "class_grade": "Grade 9",
            "section": "A",
            "subject_name": dept_subject,
            "room_number": "Room 102",
            "is_current_active_period": False,
            "notes": "Regular syllabus delivery"
        },
        {
            "id": f"sched-t{teacher_id}-2",
            "period_number": 2,
            "start_time": "09:20 AM",
            "end_time": "10:05 AM",
            "day_of_week": "Friday",
            "activity_type": "FREE_PREP_PERIOD",
            "class_grade": None,
            "section": None,
            "subject_name": None,
            "room_number": "Staff Room",
            "is_current_active_period": False,
            "notes": "Lesson planning and assignment evaluation"
        },
        {
            "id": f"sched-t{teacher_id}-3",
            "period_number": 3,
            "start_time": "10:15 AM",
            "end_time": "11:00 AM",
            "day_of_week": "Friday",
            "activity_type": "TEACHING_SESSION",
            "class_grade": "Grade 10",
            "section": "B",
            "subject_name": dept_subject,
            "room_number": "Room 305",
            "is_current_active_period": False,
            "notes": "Practical exercises and chapter revision"
        },
        {
            "id": f"sched-t{teacher_id}-4",
            "period_number": 4,
            "start_time": "11:15 AM",
            "end_time": "12:00 PM",
            "day_of_week": "Friday",
            "activity_type": "FREE_PREP_PERIOD",
            "class_grade": None,
            "section": None,
            "subject_name": None,
            "room_number": "Staff Room",
            "is_current_active_period": False,
            "notes": "Remedial preparation"
        },
        {
            "id": f"sched-t{teacher_id}-5",
            "period_number": 5,
            "start_time": "12:45 PM",
            "end_time": "01:30 PM",
            "day_of_week": "Friday",
            "activity_type": "TEACHING_SESSION",
            "class_grade": "Grade 8",
            "section": "A",
            "subject_name": dept_subject,
            "room_number": "Room 201",
            "is_current_active_period": False,
            "notes": "Interactive class discussion"
        },
        {
            "id": f"sched-t{teacher_id}-6",
            "period_number": 6,
            "start_time": "01:35 PM",
            "end_time": "02:20 PM",
            "day_of_week": "Friday",
            "activity_type": "FREE_PREP_PERIOD",
            "class_grade": None,
            "section": None,
            "subject_name": None,
            "room_number": "Staff Room",
            "is_current_active_period": False,
            "notes": "Co-curricular coordination"
        },
        {
            "id": f"sched-t{teacher_id}-7",
            "period_number": 7,
            "start_time": "02:25 PM",
            "end_time": "03:10 PM",
            "day_of_week": "Friday",
            "activity_type": "TEACHING_SESSION",
            "class_grade": "Grade 7",
            "section": "B",
            "subject_name": dept_subject,
            "room_number": "Room 105",
            "is_current_active_period": False,
            "notes": "Unit quiz & review"
        }
    ]
    _teacher_personal_schedules[teacher_id] = new_schedule
    return new_schedule

@router.get("/personal-schedule", response_model=list[TeacherPersonalScheduleResponse])
async def get_teacher_personal_schedule(
    day_of_week: Optional[str] = "Friday",
    teacher_id: Optional[int] = None,
    teacher_name: Optional[str] = None
):
    target_sched = _personal_schedule
    if teacher_id is not None:
        if teacher_id in (1, 2):
            target_sched = _personal_schedule
        else:
            target_sched = get_or_create_teacher_schedule(teacher_id, teacher_name)
    elif teacher_name is not None:
        if "ananya" in teacher_name.lower() or "verma" in teacher_name.lower():
            target_sched = _personal_schedule
        else:
            sub_id = (
                4 if "deepak" in teacher_name.lower() else
                5 if "sunita" in teacher_name.lower() else
                6 if "arvind" in teacher_name.lower() else
                7 if "shalini" in teacher_name.lower() else
                99
            )
            target_sched = get_or_create_teacher_schedule(sub_id, teacher_name)

    dow = day_of_week.lower() if day_of_week else "friday"
    filtered = [s for s in target_sched if s.get("day_of_week", "").lower() in (dow, "today")]
    return filtered or target_sched

# --- 10. Consolidated Faculty Duties & Task Center ---
_faculty_duty_tasks = [
    {
        "id": "duty-1",
        "teacher_id": "ananya",
        "category": "EXAM_INVIGILATION",
        "title": "Term 1 Class 10 Board Mock Invigilation",
        "sub_category": "Main Examination Hall Duty",
        "event_or_exam_name": "Midterm Exams 2026",
        "scheduled_date": "16 Oct 2026",
        "time_window": "09:30 AM - 12:30 PM",
        "location_or_venue": "Examination Hall B (Seats 45-90)",
        "status": "IN_PROGRESS",
        "priority": "CRITICAL",
        "papers_assigned": None,
        "papers_completed": None,
        "submission_deadline": None,
        "assigned_by": "Vice Principal Academics",
        "is_weekly": False,
        "day_of_week": "Friday",
        "frequency": "ONE_TIME",
        "action_checklist": [
            {"item": "Collect sealed question packets from Strong Room by 09:10 AM", "completed": True},
            {"item": "Verify student admit cards and photo ID barcodes", "completed": True},
            {"item": "Distribute OMR supplementary answer booklets", "completed": False},
            {"item": "Hand over signed attendance register to Chief Examiner", "completed": False}
        ]
    },
    {
        "id": "duty-3",
        "teacher_id": "ananya",
        "category": "EVENT_COMMITTEE",
        "title": "Annual Cultural Day 2026 (Navarasa) - Stage & AV Tech Lead",
        "sub_category": "Cultural Committee",
        "event_or_exam_name": "Annual Day 2026",
        "scheduled_date": "24 Oct 2026",
        "time_window": "03:00 PM - 06:00 PM",
        "location_or_venue": "Main School Auditorium",
        "status": "IN_PROGRESS",
        "priority": "NORMAL",
        "papers_assigned": None,
        "papers_completed": None,
        "submission_deadline": None,
        "assigned_by": "Dr. Sunita Kapoor (Principal)",
        "is_weekly": False,
        "day_of_week": "Saturday",
        "frequency": "ONE_TIME",
        "action_checklist": [
            {"item": "Coordinate with Horizon AV Tech for P3.9 LED Backdrop and sound checks", "completed": True},
            {"item": "Review stage lighting transitions for Classical Dance sequence", "completed": True},
            {"item": "Assign student green room escorts (Meera Nambiar & Rohan)", "completed": False},
            {"item": "Final technical run-through with Chief Guest protocol team", "completed": False}
        ]
    },
    {
        "id": "duty-4",
        "teacher_id": "ananya",
        "category": "CAMPUS_SUBSTITUTION",
        "title": "Period 4 Emergency Proxy Coverage (Class 7-C Science)",
        "sub_category": "Peer Substitution",
        "event_or_exam_name": "Daily Operations",
        "scheduled_date": "Today, 16 Oct 2026",
        "time_window": "11:15 AM - 12:00 PM",
        "location_or_venue": "Room 108",
        "status": "PENDING",
        "priority": "NORMAL",
        "papers_assigned": None,
        "papers_completed": None,
        "submission_deadline": None,
        "assigned_by": "Admin Office (Timetable Proxy Matrix)",
        "is_weekly": False,
        "day_of_week": "Friday",
        "frequency": "DAILY",
        "action_checklist": [
            {"item": "Report to classroom promptly at 11:15 bell", "completed": False},
            {"item": "Supervise Exercise 4.2 revision questions from textbook page 78", "completed": False}
        ]
    },
    {
        "id": "duty-5",
        "teacher_id": "ananya",
        "category": "WEEKLY_ROUTINE",
        "title": "Weekly Focus Table Remedial Audit & Parent Sign-Off",
        "sub_category": "Weekly Academic Intervention Loop",
        "event_or_exam_name": "Weekly Focus Table Review Cycle",
        "scheduled_date": "Every Friday (Weekly Cadence)",
        "time_window": "03:15 PM - 04:00 PM",
        "location_or_venue": "Faculty Desk 12 / Student Focus Hub",
        "status": "IN_PROGRESS",
        "priority": "CRITICAL",
        "papers_assigned": None,
        "papers_completed": None,
        "submission_deadline": None,
        "assigned_by": "Academic Dean & Homeroom Lead",
        "is_weekly": True,
        "day_of_week": "Friday",
        "frequency": "WEEKLY",
        "action_checklist": [
            {"item": "Audit weekly mastery score delta for 4 assigned Focus Table students", "completed": True},
            {"item": "Dispatch targeted parent advisory notes with concept tag [Algebraic Fractions]", "completed": True},
            {"item": "Log zero-period remedial attendance in SIS Backlog Engine", "completed": False},
            {"item": "Submit weekly intervention sign-off to Academic Dean by 04:30 PM", "completed": False}
        ]
    },
    {
        "id": "duty-6",
        "teacher_id": "ananya",
        "category": "WEEKLY_ROUTINE",
        "title": "Weekly Unit Lesson Plan & Question Bank Submission",
        "sub_category": "Curriculum & Academic QA",
        "event_or_exam_name": "Weekly Lesson Plan Governance",
        "scheduled_date": "Every Monday (Weekly Routine)",
        "time_window": "By 09:00 AM (Weekly)",
        "location_or_venue": "Academic ERP Curriculum Portal",
        "status": "PENDING",
        "priority": "NORMAL",
        "papers_assigned": None,
        "papers_completed": None,
        "submission_deadline": None,
        "assigned_by": "HOD Mathematics",
        "is_weekly": True,
        "day_of_week": "Monday",
        "frequency": "WEEKLY",
        "action_checklist": [
            {"item": "Upload Class 10 Calculus Chapter 5 lecture slides & activity worksheets", "completed": False},
            {"item": "Contribute 15 Higher Order Thinking (HOTS) questions to Central Bank", "completed": False},
            {"item": "Obtain digital HOD approval sign-off for next week's labs", "completed": False}
        ]
    },
    {
        "id": "duty-7",
        "teacher_id": "ananya",
        "category": "WEEKLY_ROUTINE",
        "title": "Weekly Science & Mathematics Department Sync",
        "sub_category": "Inter-Departmental Curriculum Sync",
        "event_or_exam_name": "Weekly Academic Alignment",
        "scheduled_date": "Every Wednesday (Weekly Routine)",
        "time_window": "03:30 PM - 04:15 PM",
        "location_or_venue": "Staff Conference Room 2",
        "status": "COMPLETED",
        "priority": "NORMAL",
        "papers_assigned": None,
        "papers_completed": None,
        "submission_deadline": None,
        "assigned_by": "Principal Dr. Sunita Kapoor",
        "is_weekly": True,
        "day_of_week": "Wednesday",
        "frequency": "WEEKLY",
        "action_checklist": [
            {"item": "Review cross-disciplinary STEM physics-calculus integration milestones", "completed": True},
            {"item": "Align midterm assessment windows to prevent multiple exams on single days", "completed": True},
            {"item": "Sign off department meeting minutes in faculty portal", "completed": True}
        ]
    }
]

@router.get("/duty-tasks", response_model=list[FacultyDutyTaskResponse])
async def get_faculty_duty_tasks(category: str = None):
    if category and category != "ALL":
        return [d for d in _faculty_duty_tasks if d["category"] == category]
    return _faculty_duty_tasks

@router.post("/duty-tasks/{task_id}/update-papers")
async def update_duty_papers(task_id: str, req: UpdateDutyPaperCountRequest):
    for task in _faculty_duty_tasks:
        if task["id"] == task_id:
            task["papers_completed"] = req.papers_completed
            if task["papers_assigned"] and task["papers_completed"] >= task["papers_assigned"]:
                task["status"] = "COMPLETED"
            return {"success": True, "task": task}
    raise HTTPException(status_code=404, detail="Duty task not found")

@router.post("/duty-tasks/{task_id}/toggle-checklist")
async def toggle_duty_checklist(task_id: str, req: ToggleDutyChecklistRequest):
    for task in _faculty_duty_tasks:
        if task["id"] == task_id and task.get("action_checklist"):
            if 0 <= req.item_index < len(task["action_checklist"]):
                task["action_checklist"][req.item_index]["completed"] = req.completed
                all_done = all(item["completed"] for item in task["action_checklist"])
                if all_done:
                    task["status"] = "COMPLETED"
                return {"success": True, "task": task}
    raise HTTPException(status_code=404, detail="Duty checklist item not found")

# --- 11. Dual-Mode Parental Connection Notes & Focus Table Sync ---
_parent_teacher_notes = [
    {
        "id": "note-1",
        "interaction_scope": "HOMEROOM_CLASS",
        "student_id": 1,
        "student_name": "Aarav Sharma",
        "student_class": "8-B",
        "parent_id": "rajesh_sharma",
        "parent_name": "Mr. Rajesh Sharma",
        "parent_phone": "+91 98450 12345",
        "teacher_id": "ananya",
        "teacher_name": "Mrs. Ananya Verma",
        "subject_id": None,
        "subject_name": None,
        "homeroom_teacher_id": "ananya",
        "note_type": "BEHAVIORAL",
        "content": "Aarav demonstrated exemplary sportsmanship during inter-house athletics trials. Please ensure hydration during morning practice.",
        "created_at": "14 Oct 2026, 04:30 PM",
        "is_focus_table_evidence": False,
        "focus_concept_tag": None
    },
    {
        "id": "note-2",
        "interaction_scope": "SUBJECT_SPECIFIC",
        "student_id": 1,
        "student_name": "Aarav Sharma",
        "student_class": "8-B",
        "parent_id": "rajesh_sharma",
        "parent_name": "Mr. Rajesh Sharma",
        "parent_phone": "+91 98450 12345",
        "teacher_id": "ananya",
        "teacher_name": "Mrs. Ananya Verma",
        "subject_id": "math_8",
        "subject_name": "Mathematics",
        "homeroom_teacher_id": "ananya",
        "note_type": "ACADEMIC_CONCERN",
        "content": "Aarav made sign errors expanding negative roots in Worksheet #4 (Q4). Remedial review scheduled for Thursday zero period.",
        "created_at": "12 Oct 2026, 05:15 PM",
        "is_focus_table_evidence": True,
        "focus_concept_tag": "Quadratic Equations - Sign Rules"
    },
    {
        "id": "note-3",
        "interaction_scope": "SUBJECT_SPECIFIC",
        "student_id": 2,
        "student_name": "Tanvi Deshmukh",
        "student_class": "8-B",
        "parent_id": "priya_deshmukh",
        "parent_name": "Mrs. Priya Deshmukh",
        "parent_phone": "+91 98450 67890",
        "teacher_id": "ananya",
        "teacher_name": "Mrs. Ananya Verma",
        "subject_id": "math_8",
        "subject_name": "Mathematics",
        "homeroom_teacher_id": "ananya",
        "note_type": "APPRECIATION",
        "content": "Tanvi scored 19/20 on quadratic factorization with outstanding algebraic proof clarity.",
        "created_at": "15 Oct 2026, 02:40 PM",
        "is_focus_table_evidence": False,
        "focus_concept_tag": None
    }
]

def _ptn_to_dict(n) -> dict:
    return {
        "id": n.id,
        "interaction_scope": n.interaction_scope,
        "student_id": n.student_id,
        "student_name": n.student_name,
        "student_class": n.student_class,
        "parent_id": n.parent_id,
        "parent_name": n.parent_name,
        "parent_phone": n.parent_phone or "",
        "teacher_id": n.teacher_id,
        "teacher_name": n.teacher_name,
        "subject_id": n.subject_id,
        "subject_name": n.subject_name,
        "homeroom_teacher_id": n.homeroom_teacher_id or "ananya",
        "note_type": n.note_type,
        "content": n.content,
        "created_at": n.created_at,
        "is_focus_table_evidence": bool(n.is_focus_table_evidence),
        "focus_concept_tag": n.focus_concept_tag
    }

async def _ensure_parent_notes_seeded(db: AsyncSession):
    try:
        check = await db.execute(select(ParentTeacherNote).limit(1))
        if not check.scalars().first():
            for n in _parent_teacher_notes:
                db_n = ParentTeacherNote(
                    id=n["id"],
                    interaction_scope=n["interaction_scope"],
                    student_id=n["student_id"],
                    student_name=n["student_name"],
                    student_class=n["student_class"],
                    parent_id=n["parent_id"],
                    parent_name=n["parent_name"],
                    parent_phone=n.get("parent_phone"),
                    teacher_id=n["teacher_id"],
                    teacher_name=n["teacher_name"],
                    subject_id=n.get("subject_id"),
                    subject_name=n.get("subject_name"),
                    homeroom_teacher_id=n.get("homeroom_teacher_id", "ananya"),
                    note_type=n["note_type"],
                    content=n["content"],
                    created_at=n["created_at"],
                    is_focus_table_evidence=n.get("is_focus_table_evidence", False),
                    focus_concept_tag=n.get("focus_concept_tag")
                )
                db.add(db_n)
            await db.commit()
    except Exception as e:
        print(f"Error seeding ParentTeacherNote: {e}")

@router.get("/parent-notes", response_model=list[ParentTeacherNoteResponse])
async def get_parent_teacher_notes(
    scope: str = None,
    caller: dict = Depends(resolve_caller_identity),
    db: AsyncSession = Depends(get_db),
):
    await _ensure_parent_notes_seeded(db)
    t_scope = await _resolve_teacher_scope(db, caller)
    is_subject_only = t_scope["role"] == "teacher" and not t_scope["is_homeroom_teacher"]
    primary_subj = (t_scope["primary_subject"] or "").lower()

    try:
        stmt = select(ParentTeacherNote)
        if scope and scope != "ALL":
            stmt = stmt.where(ParentTeacherNote.interaction_scope == scope)
        elif is_subject_only:
            stmt = stmt.where(ParentTeacherNote.interaction_scope == "SUBJECT_SPECIFIC")
        stmt = stmt.order_by(ParentTeacherNote.recorded_at.desc())
        res = await db.execute(stmt)
        notes = res.scalars().all()
        if notes:
            out = [_ptn_to_dict(n) for n in notes]
            if is_subject_only and primary_subj:
                out = [
                    n for n in out
                    if n.get("interaction_scope") == "SUBJECT_SPECIFIC"
                    and (not n.get("subject_name") or n.get("subject_name", "").lower() == primary_subj)
                ]
            return out
    except Exception as e:
        print(f"Error querying ParentTeacherNote in teacher: {e}")
    fallback = _parent_teacher_notes
    if scope and scope != "ALL":
        fallback = [n for n in fallback if n["interaction_scope"] == scope]
    if is_subject_only and primary_subj:
        fallback = [
            n for n in fallback
            if n.get("interaction_scope") == "SUBJECT_SPECIFIC"
            and (not n.get("subject_name") or n.get("subject_name", "").lower() == primary_subj)
        ]
    return fallback

@router.post("/parent-notes", response_model=ParentTeacherNoteResponse)
async def create_parent_teacher_note(
    req: ParentTeacherNoteCreate,
    caller: dict = Depends(resolve_caller_identity),
    db: AsyncSession = Depends(get_db),
):
    t_scope = await _resolve_teacher_scope(db, caller)
    enforced_scope = req.interaction_scope
    enforced_subject = req.subject_name
    if t_scope["role"] == "teacher" and not t_scope["is_homeroom_teacher"]:
        enforced_scope = "SUBJECT_SPECIFIC"
        enforced_subject = req.subject_name or t_scope["primary_subject"]

    note_id = f"note-{int(datetime.datetime.utcnow().timestamp())}"
    created_at_str = datetime.datetime.utcnow().strftime("%d %b %Y, %I:%M %p")
    new_note = {
        "id": note_id,
        "interaction_scope": enforced_scope,
        "student_id": req.student_id,
        "student_name": req.student_name,
        "student_class": req.student_class,
        "parent_id": req.parent_id,
        "parent_name": req.parent_name,
        "parent_phone": "" if enforced_scope == "SUBJECT_SPECIFIC" and not t_scope["is_homeroom_teacher"] else req.parent_phone,
        "teacher_id": req.teacher_id,
        "teacher_name": req.teacher_name,
        "subject_id": req.subject_id,
        "subject_name": enforced_subject,
        "homeroom_teacher_id": req.homeroom_teacher_id,
        "note_type": req.note_type,
        "content": req.content,
        "created_at": created_at_str,
        "is_focus_table_evidence": req.is_focus_table_evidence,
        "focus_concept_tag": req.focus_concept_tag
    }

    try:
        db_n = ParentTeacherNote(
            id=note_id,
            interaction_scope=enforced_scope,
            student_id=req.student_id,
            student_name=req.student_name,
            student_class=req.student_class,
            parent_id=req.parent_id,
            parent_name=req.parent_name,
            parent_phone=new_note["parent_phone"],
            teacher_id=req.teacher_id,
            teacher_name=req.teacher_name,
            subject_id=req.subject_id,
            subject_name=enforced_subject,
            homeroom_teacher_id=req.homeroom_teacher_id,
            note_type=req.note_type,
            content=req.content,
            created_at=created_at_str,
            is_focus_table_evidence=req.is_focus_table_evidence,
            focus_concept_tag=req.focus_concept_tag
        )
        db.add(db_n)
        await db.commit()
    except Exception as e:
        print(f"Error persisting ParentTeacherNote: {e}")

    _parent_teacher_notes.insert(0, new_note)

    # Closed-loop sync: If marked as Focus Table evidence, sync to Focus Table DB!
    if req.is_focus_table_evidence:
        ft_res = await db.execute(select(FocusTable).where(FocusTable.student_id == req.student_id))
        ft = ft_res.scalars().first()
        if ft:
            ft.teacher_action = f"[Telemetry Evidence {created_at_str}]: {req.content}"
            ft.updated_at = datetime.datetime.utcnow()
            await db.commit()

    return new_note

# --- 12. Strict 10-Minute Sliding PTM Scheduler Engine ---
_ptm_event_config = {
    "id": "ptm-conf-2026-term1",
    "title": "Post-Midterm Parent-Teacher Conference (AY 2026–27)",
    "event_date": (datetime.date.today() + datetime.timedelta(days=(5 - datetime.date.today().weekday()) % 7)).strftime("%A, %d %b %Y"),
    "school_start_time": "09:00",
    "school_end_time": "15:30",
    "slot_duration_mins": 10,
    "buffer_mins": 2,
    "blackout_windows": [
        {"start": "11:00", "end": "11:15", "title": "Faculty Morning Tea Break"},
        {"start": "13:00", "end": "13:45", "title": "Faculty Lunch Break"}
    ]
}

_ptm_slots = [
    {
        "id": "slot-01",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "ananya",
        "start_time": "09:00 AM",
        "end_time": "09:10 AM",
        "status": "BOOKED",
        "interaction_scope": "HOMEROOM_CLASS",
        "booked_student_id": 1,
        "booked_student_name": "Aarav Sharma",
        "booked_class": "8-B",
        "booked_parent_id": "rajesh_sharma",
        "booked_parent_name": "Mr. Rajesh Sharma",
        "subject_name": "Mathematics & Class 8-B Homeroom",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-aarav-8b",
        "focus_table_agenda": [
            "Review Mid-Term Exam (52%) Q7 & Q9 Sign Errors",
            "Worksheet #4 Backlog Evidence (#EVD-BKLOG-884)",
            "Day 3 Rough Notebook Parent Sign-off Inspection"
        ]
    },
    {
        "id": "slot-02",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "raman",
        "start_time": "09:12 AM",
        "end_time": "09:22 AM",
        "status": "BOOKED",
        "interaction_scope": "SUBJECT_SPECIFIC",
        "booked_student_id": 1,
        "booked_student_name": "Aarav Sharma",
        "booked_class": "8-B",
        "booked_parent_id": "rajesh_sharma",
        "booked_parent_name": "Mr. Rajesh Sharma",
        "subject_name": "Physics (Dr. K. Raman)",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-aarav-physics",
        "focus_table_agenda": [
            "Optics Ray Tracing Lab Backlog (#EVD-BKLOG-902)",
            "Mid-Term Q3 Concave Mirror Focal Point Reflection Error"
        ]
    },
    {
        "id": "slot-03",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "ananya",
        "start_time": "09:24 AM",
        "end_time": "09:34 AM",
        "status": "BOOKED",
        "interaction_scope": "HOMEROOM_CLASS",
        "booked_student_id": 2,
        "booked_student_name": "Kabir Mehta",
        "booked_class": "8-B",
        "booked_parent_id": "rekha_mehta",
        "booked_parent_name": "Mrs. Rekha Mehta",
        "subject_name": "Mathematics",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-kabir-math",
        "focus_table_agenda": [
            "Review Exam Score 48% (Flagged Q3, Q5, Q8)",
            "Linear Inequalities Backlog (#EVD-BKLOG-715)",
            "Negative Division Sign Inversion Rule"
        ]
    },
    {
        "id": "slot-04",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "ananya",
        "start_time": "09:36 AM",
        "end_time": "09:56 AM",
        "status": "BOOKED",
        "interaction_scope": "HOMEROOM_CLASS",
        "booked_student_id": 1,
        "booked_student_name": "Aarav Sharma",
        "booked_class": "8-B",
        "booked_parent_id": "rajesh_sharma",
        "booked_parent_name": "Mr. Rajesh Sharma",
        "subject_name": "Class 8-B Homeroom & Junior Sibling Consultation",
        "is_sibling_combo": True,
        "sibling_student_id": 8,
        "sibling_student_name": "Aarav Kumar (Class 3-A Junior)",
        "meeting_url": "https://meet.google.com/edu-sharma-sibling-ptm",
        "focus_table_agenda": [
            "Aarav's 1-Week Remedial Pacing & Zero-period Support",
            "Aarav Junior's Phonics Reading Booster & Magic Chest Stars"
        ]
    },
    {
        "id": "slot-05",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "sen",
        "start_time": "10:00 AM",
        "end_time": "10:10 AM",
        "status": "BOOKED",
        "interaction_scope": "SUBJECT_SPECIFIC",
        "booked_student_id": 2,
        "booked_student_name": "Kabir Mehta",
        "booked_class": "8-B",
        "booked_parent_id": "rekha_mehta",
        "booked_parent_name": "Mrs. Rekha Mehta",
        "subject_name": "Chemistry (Mrs. S. Sen)",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-kabir-chem",
        "focus_table_agenda": [
            "Redox Equations Balancing Practice Backlog (#EVD-BKLOG-716)",
            "Stoichiometric Balancing Deficit"
        ]
    },
    {
        "id": "slot-05b",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "sunitha",
        "start_time": "10:12 AM",
        "end_time": "10:22 AM",
        "status": "BOOKED",
        "interaction_scope": "SUBJECT_SPECIFIC",
        "booked_student_id": 4,
        "booked_student_name": "Siddharth Verma",
        "booked_class": "8-A",
        "booked_parent_id": "alok_verma",
        "booked_parent_name": "Mr. Alok Verma",
        "subject_name": "English Literature (Mrs. Sunitha Rao)",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-siddharth-english",
        "focus_table_agenda": [
            "The Merchant of Venice Essay Backlog (#EVD-BKLOG-821)",
            "Act IV Scene 1 Textual Citations"
        ]
    },
    {
        "id": "slot-05c",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "ananya",
        "start_time": "10:24 AM",
        "end_time": "10:34 AM",
        "status": "AVAILABLE",
        "interaction_scope": "HOMEROOM_CLASS",
        "booked_student_id": None,
        "booked_student_name": None,
        "booked_class": None,
        "booked_parent_id": None,
        "booked_parent_name": None,
        "subject_name": "Mathematics & Class 8-B Homeroom",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-slot-05c",
        "focus_table_agenda": []
    },
    {
        "id": "slot-05d",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "raman",
        "start_time": "10:36 AM",
        "end_time": "10:46 AM",
        "status": "AVAILABLE",
        "interaction_scope": "SUBJECT_SPECIFIC",
        "booked_student_id": None,
        "booked_student_name": None,
        "booked_class": None,
        "booked_parent_id": None,
        "booked_parent_name": None,
        "subject_name": "Science & Physics (Dr. K. Raman)",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-slot-05d",
        "focus_table_agenda": []
    },
    {
        "id": "slot-05e",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "sunitha",
        "start_time": "10:48 AM",
        "end_time": "10:58 AM",
        "status": "AVAILABLE",
        "interaction_scope": "SUBJECT_SPECIFIC",
        "booked_student_id": None,
        "booked_student_name": None,
        "booked_class": None,
        "booked_parent_id": None,
        "booked_parent_name": None,
        "subject_name": "Mathematics (Mrs. Sunitha Rao)",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-slot-05e",
        "focus_table_agenda": []
    },
    {
        "id": "slot-break-tea",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "ananya",
        "start_time": "11:00 AM",
        "end_time": "11:15 AM",
        "status": "BREAK",
        "interaction_scope": "HOMEROOM_CLASS",
        "booked_student_id": None,
        "booked_student_name": None,
        "booked_class": None,
        "booked_parent_id": None,
        "booked_parent_name": None,
        "subject_name": "Faculty Morning Tea Break",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": None,
        "focus_table_agenda": []
    },
    {
        "id": "slot-06",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "ananya",
        "start_time": "11:20 AM",
        "end_time": "11:30 AM",
        "status": "AVAILABLE",
        "interaction_scope": "HOMEROOM_CLASS",
        "booked_student_id": None,
        "booked_student_name": None,
        "booked_class": None,
        "booked_parent_id": None,
        "booked_parent_name": None,
        "subject_name": "Mathematics & Class 8-B Homeroom",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-slot-06",
        "focus_table_agenda": []
    },
    {
        "id": "slot-06b",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "sen",
        "start_time": "11:32 AM",
        "end_time": "11:42 AM",
        "status": "AVAILABLE",
        "interaction_scope": "SUBJECT_SPECIFIC",
        "booked_student_id": None,
        "booked_student_name": None,
        "booked_class": None,
        "booked_parent_id": None,
        "booked_parent_name": None,
        "subject_name": "Chemistry (Mrs. S. Sen)",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-slot-06b",
        "focus_table_agenda": []
    },
    {
        "id": "slot-06c",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "ananya",
        "start_time": "11:44 AM",
        "end_time": "11:54 AM",
        "status": "AVAILABLE",
        "interaction_scope": "HOMEROOM_CLASS",
        "booked_student_id": None,
        "booked_student_name": None,
        "booked_class": None,
        "booked_parent_id": None,
        "booked_parent_name": None,
        "subject_name": "Mathematics & Class 8-B Homeroom",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-slot-06c",
        "focus_table_agenda": []
    },
    {
        "id": "slot-06d",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "raman",
        "start_time": "12:00 PM",
        "end_time": "12:10 PM",
        "status": "AVAILABLE",
        "interaction_scope": "SUBJECT_SPECIFIC",
        "booked_student_id": None,
        "booked_student_name": None,
        "booked_class": None,
        "booked_parent_id": None,
        "booked_parent_name": None,
        "subject_name": "Science & Physics (Dr. K. Raman)",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-slot-06d",
        "focus_table_agenda": []
    },
    {
        "id": "slot-06e",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "rajesh_nair",
        "start_time": "12:12 PM",
        "end_time": "12:22 PM",
        "status": "AVAILABLE",
        "interaction_scope": "SUBJECT_SPECIFIC",
        "booked_student_id": None,
        "booked_student_name": None,
        "booked_class": None,
        "booked_parent_id": None,
        "booked_parent_name": None,
        "subject_name": "Social Studies & History (Mr. Rajesh Nair)",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-slot-06e",
        "focus_table_agenda": []
    },
    {
        "id": "slot-06f",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "ananya",
        "start_time": "12:24 PM",
        "end_time": "12:34 PM",
        "status": "BOOKED",
        "interaction_scope": "HOMEROOM_CLASS",
        "booked_student_id": 5,
        "booked_student_name": "Diya Patel",
        "booked_class": "8-B",
        "booked_parent_id": "suresh_patel",
        "booked_parent_name": "Mr. Suresh Patel",
        "subject_name": "Mathematics",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-diya-math",
        "focus_table_agenda": [
            "Quadratic Equations Factorization Deficit",
            "Speed-Distance Word Problem Modeling"
        ]
    },
    {
        "id": "slot-break-lunch",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "ananya",
        "start_time": "01:00 PM",
        "end_time": "01:45 PM",
        "status": "BREAK",
        "interaction_scope": "HOMEROOM_CLASS",
        "booked_student_id": None,
        "booked_student_name": None,
        "booked_class": None,
        "booked_parent_id": None,
        "booked_parent_name": None,
        "subject_name": "Faculty Lunch Break",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": None,
        "focus_table_agenda": []
    },
    {
        "id": "slot-07",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "ananya",
        "start_time": "02:00 PM",
        "end_time": "02:10 PM",
        "status": "AVAILABLE",
        "interaction_scope": "HOMEROOM_CLASS",
        "booked_student_id": None,
        "booked_student_name": None,
        "booked_class": None,
        "booked_parent_id": None,
        "booked_parent_name": None,
        "subject_name": "Mathematics",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-slot-07",
        "focus_table_agenda": []
    },
    {
        "id": "slot-07b",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "raman",
        "start_time": "02:12 PM",
        "end_time": "02:22 PM",
        "status": "AVAILABLE",
        "interaction_scope": "SUBJECT_SPECIFIC",
        "booked_student_id": None,
        "booked_student_name": None,
        "booked_class": None,
        "booked_parent_id": None,
        "booked_parent_name": None,
        "subject_name": "Science & Physics (Dr. K. Raman)",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-slot-07b",
        "focus_table_agenda": []
    },
    {
        "id": "slot-07c",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "sen",
        "start_time": "02:24 PM",
        "end_time": "02:34 PM",
        "status": "AVAILABLE",
        "interaction_scope": "SUBJECT_SPECIFIC",
        "booked_student_id": None,
        "booked_student_name": None,
        "booked_class": None,
        "booked_parent_id": None,
        "booked_parent_name": None,
        "subject_name": "Chemistry (Mrs. S. Sen)",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-slot-07c",
        "focus_table_agenda": []
    },
    {
        "id": "slot-07d",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "sunitha",
        "start_time": "02:36 PM",
        "end_time": "02:46 PM",
        "status": "AVAILABLE",
        "interaction_scope": "SUBJECT_SPECIFIC",
        "booked_student_id": None,
        "booked_student_name": None,
        "booked_class": None,
        "booked_parent_id": None,
        "booked_parent_name": None,
        "subject_name": "Senior Mathematics (Mrs. Sunitha Rao)",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-slot-07d",
        "focus_table_agenda": []
    },
    {
        "id": "slot-08",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "ananya",
        "start_time": "02:48 PM",
        "end_time": "02:58 PM",
        "status": "AVAILABLE",
        "interaction_scope": "HOMEROOM_CLASS",
        "booked_student_id": None,
        "booked_student_name": None,
        "booked_class": None,
        "booked_parent_id": None,
        "booked_parent_name": None,
        "subject_name": "Mathematics & Class 8-B Homeroom",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-slot-08",
        "focus_table_agenda": []
    },
    {
        "id": "slot-09",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "ananya",
        "start_time": "03:00 PM",
        "end_time": "03:10 PM",
        "status": "AVAILABLE",
        "interaction_scope": "SUBJECT_SPECIFIC",
        "booked_student_id": None,
        "booked_student_name": None,
        "booked_class": None,
        "booked_parent_id": None,
        "booked_parent_name": None,
        "subject_name": "Mathematics",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-slot-09",
        "focus_table_agenda": []
    },
    {
        "id": "slot-10",
        "event_id": "ptm-conf-2026-term1",
        "teacher_id": "deepa",
        "start_time": "03:12 PM",
        "end_time": "03:22 PM",
        "status": "AVAILABLE",
        "interaction_scope": "SUBJECT_SPECIFIC",
        "booked_student_id": None,
        "booked_student_name": None,
        "booked_class": None,
        "booked_parent_id": None,
        "booked_parent_name": None,
        "subject_name": "English Literature (Ms. Deepa Menon)",
        "is_sibling_combo": False,
        "sibling_student_id": None,
        "sibling_student_name": None,
        "meeting_url": "https://meet.google.com/edu-ptm-slot-10",
        "focus_table_agenda": []
    }
]

@router.get("/ptm/event-config", response_model=PTMEventConfigResponse)
@router.get("/ptm/config", response_model=PTMEventConfigResponse)
async def get_ptm_event_config(db: AsyncSession = Depends(get_db)):
    from app.models.models import PTMEvent
    res = await db.execute(select(PTMEvent).order_by(PTMEvent.id.desc()))
    latest = res.scalars().first()
    if latest:
        date_str = f"{latest.start_date} – {latest.end_date}" if latest.end_date and latest.end_date != latest.start_date else latest.start_date
        return {
            **_ptm_event_config,
            "id": str(latest.id),
            "title": latest.title,
            "event_date": date_str,
            "school_start_time": latest.start_time,
            "school_end_time": latest.end_time,
            "slot_duration_mins": latest.slot_duration_mins or 10,
        }
    return _ptm_event_config

def _parse_time_sort_key(t_str: str) -> int:
    try:
        if not t_str:
            return 0
        parts = t_str.strip().split()
        time_part = parts[0]
        ampm = parts[1].upper() if len(parts) > 1 else "AM"
        hh, mm = map(int, time_part.split(":"))
        if ampm == "PM" and hh != 12:
            hh += 12
        elif ampm == "AM" and hh == 12:
            hh = 0
        return hh * 60 + mm
    except Exception:
        return 0

def _slot_to_dict(s) -> dict:
    import json
    agenda = []
    if s.focus_table_agenda:
        try:
            agenda = json.loads(s.focus_table_agenda) if isinstance(s.focus_table_agenda, str) else s.focus_table_agenda
        except Exception:
            agenda = [s.focus_table_agenda]
    return {
        "id": s.id,
        "event_id": s.event_id,
        "teacher_id": s.teacher_id,
        "start_time": s.start_time,
        "end_time": s.end_time,
        "status": s.status,
        "interaction_scope": s.interaction_scope,
        "booked_student_id": s.booked_student_id,
        "booked_student_name": s.booked_student_name,
        "booked_class": s.booked_class,
        "booked_parent_id": s.booked_parent_id,
        "booked_parent_name": s.booked_parent_name,
        "subject_name": s.subject_name,
        "is_sibling_combo": bool(s.is_sibling_combo),
        "sibling_student_id": s.sibling_student_id,
        "sibling_student_name": s.sibling_student_name,
        "meeting_url": s.meeting_url,
        "focus_table_agenda": agenda,
        "cancellation_reason": getattr(s, "cancellation_reason", None),
        "cancelled_by": getattr(s, "cancelled_by", None),
        "cancelled_at": getattr(s, "cancelled_at", None),
    }

async def _ensure_ptm_slots_seeded(db: AsyncSession):
    try:
        from sqlalchemy import func
        count_res = await db.execute(select(func.count(PTMSlot.id)))
        count = count_res.scalar() or 0
        if count < len(_ptm_slots):
            import json
            existing_ids_res = await db.execute(select(PTMSlot.id))
            existing_ids = set(existing_ids_res.scalars().all())
            for s in _ptm_slots:
                if s["id"] not in existing_ids:
                    db_slot = PTMSlot(
                        id=s["id"],
                        event_id=s["event_id"],
                        teacher_id=s["teacher_id"],
                        start_time=s["start_time"],
                        end_time=s["end_time"],
                        status=s["status"],
                        interaction_scope=s["interaction_scope"],
                        booked_student_id=s.get("booked_student_id"),
                        booked_student_name=s.get("booked_student_name"),
                        booked_class=s.get("booked_class"),
                        booked_parent_id=s.get("booked_parent_id"),
                        booked_parent_name=s.get("booked_parent_name"),
                        subject_name=s.get("subject_name"),
                        is_sibling_combo=s.get("is_sibling_combo", False),
                        sibling_student_id=s.get("sibling_student_id"),
                        sibling_student_name=s.get("sibling_student_name"),
                        meeting_url=s.get("meeting_url"),
                        focus_table_agenda=json.dumps(s.get("focus_table_agenda", []))
                    )
                    db.add(db_slot)
            await db.commit()
    except Exception as e:
        print(f"Error seeding PTMSlot: {e}")

@router.get("/ptm/slots", response_model=list[PTMSlotResponse])
async def get_ptm_slots(scope: str = None, db: AsyncSession = Depends(get_db)):
    await _ensure_ptm_slots_seeded(db)
    try:
        from sqlalchemy import or_
        stmt = select(PTMSlot)
        if scope and scope != "ALL":
            stmt = stmt.where(or_(PTMSlot.interaction_scope == scope, PTMSlot.status == "BREAK"))
        res = await db.execute(stmt)
        slots = res.scalars().all()
        if slots:
            slot_dicts = [_slot_to_dict(s) for s in slots]
            slot_dicts.sort(key=lambda s: _parse_time_sort_key(s.get("start_time", "")))
            return slot_dicts
    except Exception as e:
        print(f"Error querying PTMSlot: {e}")
    res_list = [s for s in _ptm_slots if scope != "ALL" and scope and (s["interaction_scope"] == scope or s["status"] == "BREAK")] if (scope and scope != "ALL") else list(_ptm_slots)
    res_list.sort(key=lambda s: _parse_time_sort_key(s.get("start_time", "")))
    return res_list

@router.post("/ptm/slots/{slot_id}/hold")
async def hold_ptm_slot(slot_id: str, db: AsyncSession = Depends(get_db)):
    await _ensure_ptm_slots_seeded(db)
    try:
        res = await db.execute(select(PTMSlot).where(PTMSlot.id == slot_id))
        slot = res.scalars().first()
        if slot:
            if slot.status != "AVAILABLE":
                raise HTTPException(status_code=400, detail="Slot is not available")
            slot.status = "HELD"
            await db.commit()
            for s in _ptm_slots:
                if s["id"] == slot_id:
                    s["status"] = "HELD"
            return {"success": True, "message": "Slot held for 5 minutes", "slot": _slot_to_dict(slot)}
    except HTTPException:
        raise
    except Exception as e:
        print(f"Error holding PTMSlot in DB: {e}")
    for slot in _ptm_slots:
        if slot["id"] == slot_id:
            if slot["status"] != "AVAILABLE":
                raise HTTPException(status_code=400, detail="Slot is not available")
            slot["status"] = "HELD"
            return {"success": True, "message": "Slot held for 5 minutes", "slot": slot}
    raise HTTPException(status_code=404, detail="PTM slot not found")

@router.post("/ptm/slots/book", response_model=PTMSlotResponse)
async def book_ptm_slot(req: PTMSlotBookRequest, db: AsyncSession = Depends(get_db)):
    await _ensure_ptm_slots_seeded(db)
    meeting_url = f"livekit://edu360-ptm-{req.slot_id}"
    try:
        res = await db.execute(select(PTMSlot).where(PTMSlot.id == req.slot_id).with_for_update())
        db_slot = res.scalars().first()
        if not db_slot:
            raise HTTPException(status_code=404, detail="PTM slot not found")
        if db_slot.status == "BOOKED":
            raise HTTPException(status_code=409, detail="This PTM slot has already been booked.")
        if db_slot:
            db_slot.status = "BOOKED"
            db_slot.booked_student_id = req.booked_student_id
            db_slot.booked_student_name = req.booked_student_name
            db_slot.booked_class = req.booked_class
            db_slot.booked_parent_id = req.booked_parent_id
            db_slot.booked_parent_name = req.booked_parent_name
            db_slot.interaction_scope = req.interaction_scope
            db_slot.subject_name = req.subject_name
            db_slot.is_sibling_combo = req.is_sibling_combo
            db_slot.sibling_student_id = req.sibling_student_id
            db_slot.sibling_student_name = req.sibling_student_name
            db_slot.meeting_url = meeting_url
            db_slot.focus_table_agenda = json.dumps(req.focus_table_agenda or [])
            await db.commit()

            # Closed-loop sync: If focus table agenda provided, log to Focus Table!
            if req.focus_table_agenda and req.booked_student_id:
                ft_res = await db.execute(select(FocusTable).where(FocusTable.student_id == req.booked_student_id))
                ft = ft_res.scalars().first()
                if ft:
                    agenda_str = ", ".join(req.focus_table_agenda)
                    ft.teacher_action = f"[PTM Agenda Booked for 24 Oct]: {agenda_str}"
                    ft.updated_at = datetime.datetime.utcnow()
                    await db.commit()

            # DISPATCH IN-APP NOTIFICATION TO TEACHER & PARENT
            try:
                time_range = f"{db_slot.start_time} - {db_slot.end_time}"
                agenda_items = req.focus_table_agenda or []
                agenda_desc = f"Agenda: {', '.join(agenda_items)}" if agenda_items else "General Academic Review & Progress"
                scope_label = "Homeroom" if req.interaction_scope == "HOMEROOM_CLASS" else (req.subject_name or "Subject-Specific")
                teacher_uid = 2
                tid_lower = str(db_slot.teacher_id or "").lower().strip()
                KNOWN_TEACHERS = {"ananya": 2, "raman": 12, "sen": 13, "sunitha": 14, "kalyani": 15, "shalini": 16}
                if tid_lower in KNOWN_TEACHERS:
                    teacher_uid = KNOWN_TEACHERS[tid_lower]
                elif tid_lower.isdigit():
                    teacher_uid = int(tid_lower)

                await create_system_notification(
                    db=db,
                    sender_name=req.booked_parent_name or "Parent",
                    sender_role="parent",
                    recipient_user_id=teacher_uid,
                    recipient_role="teacher",
                    title=f"PTM Slot Booked: {req.booked_student_name} ({req.booked_class})",
                    message=f"{req.booked_parent_name} has scheduled a 10-minute PTM conference on 24 Oct ({time_range}) for {req.booked_student_name} ({req.booked_class}). Scope: {scope_label}. {agenda_desc}.",
                    notification_type="PTM_SLOT_BOOKED",
                    priority="URGENT",
                    action_url="/teacher?tab=parent_hub",
                    metadata_dict={
                        "slot_id": req.slot_id,
                        "student_id": req.booked_student_id,
                        "student_name": req.booked_student_name,
                        "class": req.booked_class,
                        "parent_name": req.booked_parent_name,
                        "start_time": db_slot.start_time,
                        "end_time": db_slot.end_time,
                        "interaction_scope": req.interaction_scope,
                        "subject_name": req.subject_name,
                        "meeting_url": meeting_url,
                        "agenda": agenda_items
                    }
                )
            except Exception as notif_err:
                print(f"Error dispatching PTM booking notification in teacher router: {notif_err}")

            # sync in memory
            for slot in _ptm_slots:
                if slot["id"] == req.slot_id:
                    slot.update(_slot_to_dict(db_slot))
            return _slot_to_dict(db_slot)
    except HTTPException:
        raise
    except Exception as e:
        await db.rollback()
        print(f"Error booking PTMSlot in DB: {e}")

    for slot in _ptm_slots:
        if slot["id"] == req.slot_id:
            slot["status"] = "BOOKED"
            slot["booked_student_id"] = req.booked_student_id
            slot["booked_student_name"] = req.booked_student_name
            slot["booked_class"] = req.booked_class
            slot["booked_parent_id"] = req.booked_parent_id
            slot["booked_parent_name"] = req.booked_parent_name
            slot["interaction_scope"] = req.interaction_scope
            slot["subject_name"] = req.subject_name
            slot["is_sibling_combo"] = req.is_sibling_combo
            slot["sibling_student_id"] = req.sibling_student_id
            slot["sibling_student_name"] = req.sibling_student_name
            slot["focus_table_agenda"] = req.focus_table_agenda or []
            slot["meeting_url"] = meeting_url
            return slot
    raise HTTPException(status_code=404, detail="PTM slot not found")

@router.post("/ptm/slots/{slot_id}/cancel")
async def cancel_ptm_slot(slot_id: str, req: PTMSlotCancelRequest, db: AsyncSession = Depends(get_db)):
    """
    Cancel a booked PTM conference slot.
    Saves snapshot for undo.
    Optionally re-opens slot as AVAILABLE for other parents or blocks as BREAK.
    Notifies parent with the reason.
    """
    await _ensure_ptm_slots_seeded(db)
    try:
        res = await db.execute(select(PTMSlot).where(PTMSlot.id == slot_id).with_for_update())
        db_slot = res.scalars().first()
        if db_slot:
            prev_snapshot = _slot_to_dict(db_slot)
            student_name = db_slot.booked_student_name or "Student"
            slot_time = f"{db_slot.start_time} - {db_slot.end_time}"
            db_slot.cancellation_reason = req.cancellation_reason
            db_slot.cancelled_by = req.cancelled_by
            db_slot.cancelled_at = datetime.datetime.utcnow().isoformat() + "Z"

            if req.reopen_as_free:
                db_slot.status = "AVAILABLE"
                db_slot.booked_student_id = None
                db_slot.booked_student_name = None
                db_slot.booked_class = None
                db_slot.booked_parent_id = None
                db_slot.booked_parent_name = None
                db_slot.meeting_url = None
                db_slot.focus_table_agenda = "[]"
                db_slot.is_sibling_combo = False
                db_slot.sibling_student_id = None
                db_slot.sibling_student_name = None
            else:
                db_slot.status = "BREAK"

            await db.commit()

            if req.notify_parent:
                try:
                    await create_system_notification(
                        db=db,
                        sender_name=req.cancelled_by or "Faculty",
                        sender_role="teacher",
                        recipient_role="parent",
                        recipient_user_id=3,
                        title=f"PTM Conference Update: {slot_time}",
                        message=f"Your PTM conference for {student_name} was cancelled by {req.cancelled_by.lower()}. Reason: {req.cancellation_reason}. You may re-book an available slot.",
                        notification_type="PTM_SLOT_CANCELLED",
                        priority="HIGH",
                        action_url="/parent?tab=ptm_connect",
                        metadata_dict={"slot_id": slot_id, "student_name": student_name, "reason": req.cancellation_reason}
                    )
                except Exception as ne:
                    print(f"Error notifying parent of teacher cancellation: {ne}")

            if req.cancelled_by and "parent" in str(req.cancelled_by).lower():
                try:
                    teacher_uid = 2
                    tid_lower = str(db_slot.teacher_id or "").lower().strip()
                    KNOWN_TEACHERS = {"ananya": 2, "raman": 12, "sen": 13, "sunitha": 14, "kalyani": 15, "shalini": 16}
                    if tid_lower in KNOWN_TEACHERS:
                        teacher_uid = KNOWN_TEACHERS[tid_lower]
                    elif tid_lower.isdigit():
                        teacher_uid = int(tid_lower)
                    await create_system_notification(
                        db=db,
                        sender_name=req.cancelled_by or "Parent",
                        sender_role="parent",
                        recipient_role="teacher",
                        recipient_user_id=teacher_uid,
                        title=f"PTM Slot Cancelled: {student_name}",
                        message=f"PTM conference for {student_name} on 24 Oct ({slot_time}) was cancelled by {req.cancelled_by}. Reason: {req.cancellation_reason}.",
                        notification_type="PTM_SLOT_CANCELLED",
                        priority="HIGH",
                        action_url="/teacher?tab=parent_hub",
                        metadata_dict={"slot_id": slot_id, "student_name": student_name, "reason": req.cancellation_reason}
                    )
                except Exception as ne:
                    print(f"Error notifying teacher of parent cancellation: {ne}")

            for s in _ptm_slots:
                if s["id"] == slot_id:
                    s.update(_slot_to_dict(db_slot))

            return {
                "success": True,
                "message": f"PTM Slot {slot_id} cancelled successfully.",
                "slot": _slot_to_dict(db_slot),
                "previous_state": prev_snapshot
            }
    except HTTPException:
        raise
    except Exception as e:
        await db.rollback()
        print(f"Error cancelling PTMSlot in DB: {e}")

    for slot in _ptm_slots:
        if slot["id"] == slot_id:
            prev_snapshot = dict(slot)
            slot["cancellation_reason"] = req.cancellation_reason
            slot["cancelled_by"] = req.cancelled_by
            slot["cancelled_at"] = datetime.datetime.utcnow().isoformat() + "Z"

            student_name = slot.get("booked_student_name") or "Student"
            slot_time = f"{slot.get('start_time')} - {slot.get('end_time')}"

            if req.reopen_as_free:
                slot["status"] = "AVAILABLE"
                slot["booked_student_id"] = None
                slot["booked_student_name"] = None
                slot["booked_class"] = None
                slot["booked_parent_id"] = None
                slot["booked_parent_name"] = None
                slot["meeting_url"] = None
                slot["focus_table_agenda"] = []
                slot["is_sibling_combo"] = False
                slot["sibling_student_id"] = None
                slot["sibling_student_name"] = None
            else:
                slot["status"] = "BREAK"

            return {
                "success": True,
                "message": f"PTM Slot {slot_id} cancelled successfully.",
                "slot": slot,
                "previous_state": prev_snapshot
            }
    raise HTTPException(status_code=404, detail="PTM slot not found")

@router.post("/ptm/slots/{slot_id}/restore")
async def restore_ptm_slot(slot_id: str, req: PTMSlotRestoreRequest, db: AsyncSession = Depends(get_db)):
    """
    Restores a cancelled PTM slot to its previous booked state (Undo action).
    """
    await _ensure_ptm_slots_seeded(db)
    try:
        res = await db.execute(select(PTMSlot).where(PTMSlot.id == slot_id).with_for_update())
        db_slot = res.scalars().first()
        if db_slot:
            prev = req.previous_state or {}
            db_slot.status = prev.get("status", "BOOKED")
            db_slot.booked_student_id = prev.get("booked_student_id")
            db_slot.booked_student_name = prev.get("booked_student_name")
            db_slot.booked_class = prev.get("booked_class")
            db_slot.booked_parent_id = prev.get("booked_parent_id")
            db_slot.booked_parent_name = prev.get("booked_parent_name")
            db_slot.interaction_scope = prev.get("interaction_scope", "HOMEROOM_CLASS")
            db_slot.subject_name = prev.get("subject_name")
            db_slot.is_sibling_combo = prev.get("is_sibling_combo", False)
            db_slot.sibling_student_id = prev.get("sibling_student_id")
            db_slot.sibling_student_name = prev.get("sibling_student_name")
            db_slot.meeting_url = prev.get("meeting_url")
            agenda_val = prev.get("focus_table_agenda", [])
            db_slot.focus_table_agenda = json.dumps(agenda_val) if isinstance(agenda_val, list) else str(agenda_val)
            db_slot.cancellation_reason = None
            db_slot.cancelled_by = None
            db_slot.cancelled_at = None
            await db.commit()

            for idx, slot in enumerate(_ptm_slots):
                if slot["id"] == slot_id:
                    _ptm_slots[idx] = _slot_to_dict(db_slot)
            return {
                "success": True,
                "message": f"PTM Slot {slot_id} booking restored.",
                "slot": _slot_to_dict(db_slot)
            }
    except HTTPException:
        raise
    except Exception as e:
        await db.rollback()
        print(f"Error restoring PTMSlot in DB: {e}")

    for idx, slot in enumerate(_ptm_slots):
        if slot["id"] == slot_id:
            restored = dict(req.previous_state)
            restored["cancellation_reason"] = None
            restored["cancelled_by"] = None
            restored["cancelled_at"] = None
            _ptm_slots[idx] = restored
            return {
                "success": True,
                "message": f"PTM Slot {slot_id} booking restored.",
                "slot": restored
            }
    raise HTTPException(status_code=404, detail="PTM slot not found")

class PtmMarkAttendanceRequest(BaseModel):
    teacher_attended: Optional[bool] = True
    parent_attended: Optional[bool] = True
    attendance_status: Optional[str] = "COMPLETED"
    meeting_notes: Optional[str] = None

@router.post("/ptm/slots/{slot_id}/mark-attendance")
async def teacher_mark_ptm_slot_attendance(
    slot_id: str,
    req: Optional[PtmMarkAttendanceRequest] = None,
    teacher_attended: Optional[bool] = Query(None),
    parent_attended: Optional[bool] = Query(None),
    attendance_status: Optional[str] = Query(None),
    meeting_notes: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db)
):
    """
    Teacher records completion of PTM conference and logs qualitative parent consultation notes to PostgreSQL.
    """
    t_att = teacher_attended if teacher_attended is not None else (req.teacher_attended if req and req.teacher_attended is not None else True)
    p_att = parent_attended if parent_attended is not None else (req.parent_attended if req and req.parent_attended is not None else True)
    att_stat = attendance_status or (req.attendance_status if req and req.attendance_status else "COMPLETED")
    notes = meeting_notes if meeting_notes is not None else (req.meeting_notes if req and req.meeting_notes is not None else None)

    await _ensure_ptm_slots_seeded(db)
    res = await db.execute(select(PTMSlot).where(PTMSlot.id == slot_id))
    slot = res.scalars().first()
    if not slot:
        raise HTTPException(status_code=404, detail="PTM slot not found")

    slot.teacher_attended = t_att
    slot.parent_attended = p_att
    slot.attendance_status = att_stat
    if notes:
        slot.meeting_notes = notes
    if att_stat == "COMPLETED":
        slot.completed_at = datetime.datetime.utcnow()
        slot.status = "COMPLETED"

    # Also sync in-memory copy
    for s in _ptm_slots:
        if s["id"] == slot_id:
            s["teacher_attended"] = t_att
            s["parent_attended"] = p_att
            s["attendance_status"] = att_stat
            if notes:
                s["meeting_notes"] = notes
            s["status"] = "COMPLETED"

    # Notify parent if completed
    if slot.booked_parent_id and att_stat == "COMPLETED":
        try:
            await create_system_notification(
                db=db,
                recipient_user_id=None,
                recipient_role="parent",
                sender_name="Mrs. Ananya Verma",
                sender_role="teacher",
                title="PTM Conference Completed",
                message=f"Parent-Teacher Conference for {slot.booked_student_name or 'Student'} has concluded. Teacher summary notes recorded.",
                notification_type="PTM_COMPLETED",
                priority="NORMAL",
                action_url="/parent?tab=ptm_connect",
                metadata_dict={"slot_id": slot_id, "notes": notes}
            )
        except Exception:
            pass

    await db.commit()
    await db.refresh(slot)
    return {
        "success": True,
        "message": f"PTM slot {slot_id} marked as {att_stat}.",
        "slot": _slot_to_dict(slot)
    }

# --- 14. Teacher Curriculum Delivery & Timetable Proxy Sync ---
def inject_substitution_period(
    period_num: int,
    class_name: str,
    subject: str,
    absent_teacher: str,
    time_slot: str,
    substitute_teacher_id: Optional[int] = None,
    substitute_teacher_name: Optional[str] = None
):
    # Determine target teacher: strictly route to the chosen substitute teacher
    is_ananya = False
    if substitute_teacher_id in (1, 2):
        is_ananya = True
    elif substitute_teacher_name and ("ananya" in substitute_teacher_name.lower() or "verma" in substitute_teacher_name.lower()):
        is_ananya = True

    if is_ananya:
        target_sched = _personal_schedule
    else:
        # Route to the selected substitute teacher, preserving Mrs. Ananya Verma's personal schedule
        sub_id = substitute_teacher_id or (
            4 if (substitute_teacher_name and "deepak" in substitute_teacher_name.lower()) else
            5 if (substitute_teacher_name and "sunita" in substitute_teacher_name.lower()) else
            6 if (substitute_teacher_name and "arvind" in substitute_teacher_name.lower()) else
            7 if (substitute_teacher_name and "shalini" in substitute_teacher_name.lower()) else
            99
        )
        target_sched = get_or_create_teacher_schedule(sub_id, substitute_teacher_name)

    for p in target_sched:
        if p["period_number"] == period_num:
            p["activity_type"] = "SUBSTITUTION_COVER"
            p["class_grade"] = class_name
            p["subject_name"] = f"{subject} (Proxy Cover)"
            p["notes"] = f"Covering for absent faculty {absent_teacher} (Leave Approved)"
            return

    target_sched.append({
        "id": f"sub-cover-{substitute_teacher_id or 'proxy'}-{period_num}",
        "period_number": period_num,
        "start_time": time_slot.split("-")[0].strip() if "-" in time_slot else "10:30 AM",
        "end_time": time_slot.split("-")[1].strip() if "-" in time_slot else "11:15 AM",
        "day_of_week": "Today",
        "activity_type": "SUBSTITUTION_COVER",
        "class_grade": class_name,
        "section": class_name.split("-")[1].strip() if "-" in class_name else "B",
        "subject_name": f"{subject} (Proxy Cover)",
        "room_number": "Room 204",
        "is_current_active_period": False,
        "notes": f"Covering for absent faculty {absent_teacher} (Leave Approved)"
    })

@router.post("/curriculum/log-unit")
async def teacher_log_curriculum_unit(req: dict, db: AsyncSession = Depends(get_db)):
    from app.routers.admin import _curriculum_pacing_items, _add_audit_log
    class_name = req.get("class_name", "Class 8-B")
    subject = req.get("subject", "Mathematics")
    units_to_add = req.get("units_to_add", 1)
    lesson_title = req.get("lesson_title")

    try:
        from app.models.models import CurriculumPacing
        p_res = await db.execute(
            select(CurriculumPacing).where(
                CurriculumPacing.class_name.ilike(class_name.strip()),
                CurriculumPacing.subject.ilike(subject.strip())
            )
        )
        row = p_res.scalars().first()
        if row:
            new_completed = min(row.total_units, row.completed_units + units_to_add)
            row.completed_units = new_completed
            pct = round((new_completed / row.total_units) * 100, 1) if row.total_units else 0.0
            diff = new_completed - row.calendar_target_units
            row.lag_units = max(0, -diff)

            if diff >= 1:
                row.status = f"Ahead (+{diff} Unit{'s' if diff > 1 else ''})"
            elif diff < 0:
                row.status = f"Lagging ({abs(diff)} Unit{'s' if abs(diff) > 1 else ''} Behind)"
            else:
                row.status = "On Track"
            if lesson_title:
                row.last_lesson_title = lesson_title
            row.updated_at = datetime.datetime.utcnow()
            await db.commit()
            await db.refresh(row)

            # Sync in-memory copy
            for item in _curriculum_pacing_items:
                if item["class_name"].lower() == class_name.lower() and item["subject"].lower() == subject.lower():
                    item["completed_units"] = new_completed
                    item["completion_pct"] = pct
                    item["status"] = row.status
                    if lesson_title:
                        item["last_lesson_title"] = lesson_title

            _add_audit_log(
                actor_name=row.teacher_name,
                actor_role="teacher",
                action_type="LESSON_DELIVERY_CHECKOFF",
                target_entity=f"{row.class_name} {row.subject}",
                status="VERIFIED",
                details=f"Faculty checked off unit delivery: {row.completed_units}/{row.total_units} ({pct}%)."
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
    except Exception as e:
        logger.warning(f"Error persisting teacher curriculum unit: {e}")

    for item in _curriculum_pacing_items:
        if item["class_name"].lower() == class_name.lower() and item["subject"].lower() == subject.lower():
            item["completed_units"] = min(item["total_units"], item["completed_units"] + units_to_add)
            item["completion_pct"] = round((item["completed_units"] / item["total_units"]) * 100, 1)
            diff = item["completed_units"] - item["calendar_target_units"]
            if diff >= 1:
                item["status"] = f"Ahead (+{diff} Unit{'s' if diff > 1 else ''})"
            elif diff < 0:
                item["status"] = f"Lagging ({abs(diff)} Unit{'s' if abs(diff) > 1 else ''} Behind)"
            else:
                item["status"] = "On Track"
            if lesson_title:
                item["last_lesson_title"] = lesson_title
            
            _add_audit_log(
                actor_name=item["teacher_name"],
                actor_role="teacher",
                action_type="LESSON_DELIVERY_CHECKOFF",
                target_entity=f"{item['class_name']} {item['subject']}",
                status="VERIFIED",
                details=f"Faculty checked off unit delivery: {item['completed_units']}/{item['total_units']} ({item['completion_pct']}%)."
            )
            return {"success": True, "item": item}
    raise HTTPException(status_code=404, detail="Course not found in curriculum tracker")




# =========================================================================
# TEACHER - PARENT DIRECT CHAT ENDPOINTS (SHARED PERSISTENCE)
# =========================================================================

@router.get("/chat/{student_id}", response_model=list[ParentTeacherChatMessageResponse])
async def get_teacher_chat_history(student_id: int, db: AsyncSession = Depends(get_db)):
    target_ids = [1, 6] if student_id in [1, 6] else [student_id]
    result = await db.execute(
        select(ParentTeacherMessage)
        .where(ParentTeacherMessage.student_id.in_(target_ids))
        .order_by(ParentTeacherMessage.created_at.asc())
    )
    return result.scalars().all()

@router.post("/chat/send", response_model=ParentTeacherChatMessageResponse)
async def send_teacher_chat_message(req: ParentTeacherChatMessageCreate, db: AsyncSession = Depends(get_db)):
    st_res = await db.execute(select(Student).where(Student.id == req.student_id))
    st = st_res.scalars().first()
    student_name = st.name if st else "Student"

    msg = ParentTeacherMessage(
        student_id=req.student_id,
        student_name=student_name,
        sender_role="TEACHER",
        sender_name=req.sender_name or "Mrs. Ananya Verma",
        receiver_role="PARENT",
        receiver_name=req.receiver_name or "Parent",
        message_text=req.message_text,
        attachment_name=req.attachment_name,
        attachment_url=req.attachment_url,
        is_read=False,
        created_at=datetime.datetime.utcnow()
    )
    db.add(msg)
    await db.commit()
    await db.refresh(msg)

    try:
        await create_system_notification(
            db=db,
            recipient_role="PARENT",
            sender_name=req.sender_name or "Mrs. Ananya Verma",
            sender_role="TEACHER",
            title=f"New Message from {req.sender_name or 'Teacher'}",
            message=f"Regarding {student_name}: {req.message_text[:80]}...",
            notification_type="TEACHER_CHAT",
            priority="NORMAL",
            action_url="/parent?nav=chat"
        )
    except Exception:
        pass

    return msg

@router.post("/chat/mark-read/{student_id}")
async def mark_teacher_chat_read(student_id: int, db: AsyncSession = Depends(get_db)):
    await db.execute(
        update(ParentTeacherMessage)
        .where(
            ParentTeacherMessage.student_id == student_id,
            ParentTeacherMessage.receiver_role == "TEACHER",
            ParentTeacherMessage.is_read == False
        )
        .values(is_read=True)
    )
    await db.commit()
    return {"success": True, "message": "Messages marked as read by teacher"}


# --- Phase 2: Teacher Period Attendance Register Endpoints ---

@router.get("/subjects", response_model=list[AcademicSubjectResponse])
async def list_academic_subjects(
    class_name: str = "Class 8",
    section: str = "B",
    db: AsyncSession = Depends(get_db)
):
    """List academic subjects for class and section with assigned faculty."""
    result = await db.execute(
        select(AcademicSubject).where(
            AcademicSubject.class_name == class_name,
            AcademicSubject.section == section
        ).order_by(AcademicSubject.id.asc())
    )
    subjects = result.scalars().all()
    if not subjects:
        result = await db.execute(select(AcademicSubject).order_by(AcademicSubject.id.asc()))
        subjects = result.scalars().all()
    return subjects


@router.post("/attendance/mark-period")
async def mark_period_attendance(
    payload: MarkPeriodAttendancePayload,
    db: AsyncSession = Depends(get_db)
):
    """
    Teacher records period attendance for the class roster.
    Inserts master session and student punctuality logs with automated 10m/20m stipulation rules.
    """
    # 1. Ensure subject master row exists (prevents FK IntegrityError 500 if UI sends default/unseeded code)
    sub_code = (payload.subject_code or "").strip()
    if not sub_code:
        raise HTTPException(status_code=400, detail="Subject code is required for period attendance.")
    subj_res = await db.execute(select(AcademicSubject).where(AcademicSubject.code == sub_code))
    if not subj_res.scalars().first():
        default_subject_names = {
            "MATH-801": "Mathematics",
            "PHYS-802": "Physics",
            "CHEM-803": "Chemistry",
            "ENG-804": "English Literature",
            "CS-805": "Computer Science",
        }
        db.add(AcademicSubject(
            code=sub_code,
            name=default_subject_names.get(sub_code, sub_code),
            faculty_name="Mrs. Ananya Verma",
            period_slot=payload.time_slot or f"Period {payload.period_no}",
            class_name=payload.class_name,
            section=payload.section,
        ))
        await db.flush()

    # 2. Create or register master period session
    sess = SubjectAttendanceSession(
        subject_code=sub_code,
        class_name=payload.class_name,
        section=payload.section,
        period_no=payload.period_no,
        session_date=payload.session_date,
        time_slot=payload.time_slot,
        faculty_name="Class Teacher",
        status="COMPLETED",
        topic_covered=payload.topic_covered or "Curriculum Period Delivery"
    )
    db.add(sess)
    await db.flush()

    # 2. Iterate and record each student's punctuality status
    for rec in payload.records:
        # Bug 5 fix: skip Withdrawn students in period attendance
        st_check = await db.execute(select(Student).where(Student.id == rec.student_id))
        st_obj = st_check.scalars().first()
        if st_obj and st_obj.status == "Withdrawn":
            continue

        rule = "ON_TIME"
        action = "Present on Time"
        status_val = rec.status

        if rec.status == "Critical":
            status_val = "Critical"
            rule = "CRITICAL_TOO_LATE"
            action = f"Teacher Allowed Too Late (+{rec.elapsed_minutes:.1f}m)"
        elif rec.status == "Late" or rec.elapsed_minutes > 10.0:
            if rec.elapsed_minutes > 20.0:
                status_val = "Absent"
                rule = "LOCKED_GT_20M"
                action = "Session Locked (Unexcused >20m)"
            elif rec.elapsed_minutes > 15.0:
                status_val = "Critical"
                rule = "CRITICAL_TOO_LATE"
                action = f"Critical Too Late (+{rec.elapsed_minutes:.1f}m)"
            else:
                status_val = "Late"
                rule = "LATE_10_15M"
                action = f"Flagged Late (+{rec.elapsed_minutes:.1f}m)"
        elif rec.status == "Absent" or status_val == "Absent":
            rule = "UNEXCUSED_BUNK"
            action = "Marked Absent"
            # Dispatch automated absence alert to parent
            try:
                st_lookup = await db.execute(select(Student).where(Student.id == rec.student_id))
                st_rec = st_lookup.scalars().first()
                st_name = st_rec.name if st_rec else f"Student #{rec.student_id}"
                await create_system_notification(
                    db=db,
                    sender_name="Mrs. Ananya Verma",
                    sender_role="TEACHER",
                    title=f"Student Absence Notice: Period {payload.period_no} ({payload.subject_code})",
                    message=f"Student {st_name} was marked ABSENT during Period {payload.period_no} ({payload.subject_code}) attendance by faculty. Please review or submit an excused leave request.",
                    notification_type="STUDENT_ABSENT",
                    priority="CRITICAL",
                    recipient_role="parent",
                    action_url="/parent?tab=leave",
                    metadata_dict={"student_id": rec.student_id, "period_no": payload.period_no, "subject_code": payload.subject_code, "date": payload.session_date}
                )
            except Exception as notif_err:
                print(f"Warning: failed to dispatch period absence alert: {notif_err}")
        elif rec.status == "Excused":
            rule = "PARENT_EXCUSED"
            action = "Parent/Medical Leave Excused"

        entry = SubjectAttendanceEntry(
            session_id=sess.id,
            student_id=rec.student_id,
            subject_code=payload.subject_code,
            date=payload.session_date,
            time_joined="08:35 AM" if status_val != "Absent" else "—",
            elapsed_minutes=rec.elapsed_minutes,
            status=status_val,
            rule_stipulation=rule,
            note=rec.note or f"Period {payload.period_no} attendance logged by faculty.",
            action_taken=action
        )
        db.add(entry)

    # 3. Recalculate each student's overall attendance_pct
    student_ids = list(set(r.student_id for r in payload.records))
    for s_id in student_ids:
        all_entries_res = await db.execute(
            select(SubjectAttendanceEntry).where(SubjectAttendanceEntry.student_id == s_id)
        )
        all_e = all_entries_res.scalars().all()
        if all_e:
            valid_present = sum(1 for e in all_e if e.status in ["Present", "Excused", "Late", "Critical"])
            calc_pct = round((valid_present / len(all_e)) * 100.0, 1)
            st_update_res = await db.execute(select(Student).where(Student.id == s_id))
            st_obj = st_update_res.scalars().first()
            if st_obj:
                st_obj.attendance_pct = calc_pct

    await db.commit()
    return {
        "success": True,
        "message": f"Period {payload.period_no} attendance recorded for {len(payload.records)} students.",
        "session_id": sess.id
    }

