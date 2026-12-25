import datetime
import json
from typing import Optional
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_
from app.core.database import get_db
from app.models.models import (
    LiveClass, ClassRecording, Homework, HomeworkSubmission,
    StudentPortfolio, OfficialDocument, Student, BusRoute,
    StudentGamification, DailyQuest, MagicBoosterChest,
    BacklogEvent, FocusTable, SecurityAuditLog,
    AcademicSubject, SubjectAttendanceSession, SubjectAttendanceEntry, LeaveRequest,
    Exam, ExamSubmission, Event
)
from app.routers.notifications import create_system_notification
from app.schemas.schemas import (
    LiveClassResponse, ClassRecordingResponse,
    HomeworkResponse, HomeworkSubmissionResponse, HomeworkCreate,
    StudentPortfolioResponse, StudentPortfolioCreate,
    OfficialDocumentResponse,
    GamificationProfileResponse, DailyQuestResponse,
    DailyQuestCompleteRequest, DailyQuestCompleteResponse,
    MagicBoosterChestResponse, ChestUnlockRequest, ChestUnlockResponse,
    CelebrationPayload, SoundToggleRequest, AdventureTimetableItem,
    JuniorBusRadarResponse, BusCoords, JuniorDashboardOverviewResponse,
    BacklogEventResponse, AcademicComplianceResponse,
    SubjectAttendanceLedgerResponse, SubjectAttendanceLedgerItem, AttendanceIncidentLogItem,
    SecondaryProfileUpdateRequest, EventResponse, StudentResponse
)
from app.services.backlog_engine import BacklogEngine, parse_deadline_datetime
from app.core.rbac import require_role, get_current_user_role

router = APIRouter(prefix="/api/student", tags=["student"], dependencies=[Depends(require_role(["student", "admin", "principal", "super_admin", "teacher", "parent"]))])

# --- 1. Live Classroom & Recordings Library ---
@router.get("/classes", response_model=list[LiveClassResponse])
async def get_student_live_classes(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(LiveClass).order_by(LiveClass.scheduled_time.asc()))
    return result.scalars().all()

@router.get("/recordings", response_model=list[ClassRecordingResponse])
async def list_recordings(subject: str = None, chapter: str = None, db: AsyncSession = Depends(get_db)):
    query = select(ClassRecording)
    if subject and subject != "All":
        query = query.where(ClassRecording.subject == subject)
    if chapter and chapter != "All":
        query = query.where(ClassRecording.chapter == chapter)
    result = await db.execute(query.order_by(ClassRecording.id.desc()))
    return result.scalars().all()

# --- 2. Homework & Annotations ---
@router.get("/homework", response_model=list[HomeworkResponse])
async def list_student_homework(
    task_type: Optional[str] = None,
    status: Optional[str] = None,
    date: Optional[str] = None,
    student_id: Optional[int] = None,
    class_name: Optional[str] = None,
    db: AsyncSession = Depends(get_db)
):
    if student_id:
        st_res = await db.execute(select(Student).where(Student.id == student_id))
        st = st_res.scalars().first()
        if not st:
            return []

        # Refactored: Single query with SQLAlchemy OUTER JOIN to project submission status directly in SQL
        # Eliminates in-memory aggregation, avoids N+1 queries, and leaves session ORM entities un-mutated.
        eff_status = func.upper(func.coalesce(HomeworkSubmission.status, "PENDING"))
        stmt = (
            select(
                Homework,
                eff_status.label("effective_status")
            )
            .outerjoin(
                HomeworkSubmission,
                and_(
                    HomeworkSubmission.homework_id == Homework.id,
                    HomeworkSubmission.student_id == student_id
                )
            )
        )
        if task_type:
            stmt = stmt.where(Homework.task_type == task_type)
        if date:
            stmt = stmt.where(Homework.due_date == date)
        if class_name:
            stmt = stmt.where(Homework.class_name.ilike(f"%{class_name}%"))
        elif st.class_name:
            class_digits = "".join(filter(str.isdigit, st.class_name))
            if class_digits:
                stmt = stmt.where(Homework.class_name.ilike(f"%{class_digits}%"))

        if status:
            stmt = stmt.where(eff_status == status.upper())

        stmt = stmt.order_by(Homework.id.desc())
        result = await db.execute(stmt)
        rows = result.all()

        from app.services.backlog_engine import is_homework_for_student
        output = []
        for hw, effective_status in rows:
            if is_homework_for_student(hw.class_name, st.class_name, st.section):
                output.append({
                    "id": hw.id,
                    "title": hw.title,
                    "subject": hw.subject,
                    "class_name": hw.class_name,
                    "description": hw.description,
                    "task_type": hw.task_type,
                    "due_date": hw.due_date,
                    "due_time": hw.due_time,
                    "status": effective_status,
                    "assigned_date": hw.assigned_date,
                    "teacher_id": hw.teacher_id,
                    "teacher_name": hw.teacher_name,
                    "max_marks": hw.max_marks,
                    "resource_url": hw.resource_url,
                    "weightage": hw.weightage,
                    "progress_pct": hw.progress_pct or 0.0
                })
        return output

    stmt = select(Homework)
    if task_type:
        stmt = stmt.where(Homework.task_type == task_type)
    if status:
        stmt = stmt.where(Homework.status == status)
    if date:
        stmt = stmt.where(Homework.due_date == date)
    if class_name:
        stmt = stmt.where(Homework.class_name.ilike(f"%{class_name}%"))
    stmt = stmt.order_by(Homework.id.desc())
    result = await db.execute(stmt)
    return result.scalars().all()

@router.post("/homework", response_model=HomeworkResponse, dependencies=[Depends(require_role(["teacher", "admin", "principal", "super_admin", "academic_coordinator"]))])
async def create_student_homework(req: HomeworkCreate, db: AsyncSession = Depends(get_db)):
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
    return new_hw

@router.get("/submissions/{student_id}", response_model=list[HomeworkSubmissionResponse])
async def get_student_submissions(student_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(HomeworkSubmission).where(HomeworkSubmission.student_id == student_id))
    return result.scalars().all()

class HomeworkSubmitPayload(BaseModel):
    student_id: Optional[int] = None
    original_file_url: Optional[str] = None
    file_url: Optional[str] = None
    comments: Optional[str] = None

@router.post("/homework/upload")
async def upload_homework_file(file: UploadFile = File(...)):
    """Save uploaded student homework PDF/image to backend/uploads and return its /uploads/... URL."""
    import os, uuid, re
    ALLOWED_HW_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp"}
    raw_name = os.path.basename(file.filename or "submission.pdf")
    ext = os.path.splitext(raw_name)[1].lower()
    if ext not in ALLOWED_HW_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Security Policy: File extension '{ext}' is prohibited. Only PDF, PNG, JPG, JPEG, and WEBP formats are accepted."
        )
    content = await file.read()
    if len(content) > 25 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File size exceeds 25 MB limit.")

    safe_stem = re.sub(r"[^A-Za-z0-9_.-]+", "_", os.path.splitext(raw_name)[0]).strip("._") or "homework"
    saved_name = f"hw_{uuid.uuid4().hex[:10]}_{safe_stem}{ext}"
    upload_dir = os.path.abspath(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "uploads"))
    os.makedirs(upload_dir, exist_ok=True)
    dest_path = os.path.join(upload_dir, saved_name)
    with open(dest_path, "wb") as f:
        f.write(content)

    return {"file_url": f"/uploads/{saved_name}", "file_name": raw_name, "size_bytes": len(content)}

@router.post("/homework/{homework_id}/submit", response_model=HomeworkSubmissionResponse)
async def submit_homework(
    homework_id: int,
    student_id: Optional[int] = Query(None),
    original_file_url: Optional[str] = Query(None),
    payload: Optional[HomeworkSubmitPayload] = None,
    db: AsyncSession = Depends(get_db)
):
    eff_student_id = student_id or (payload.student_id if payload else None) or 1
    eff_file_url = original_file_url or (payload.original_file_url or payload.file_url if payload else None) or "/samples/math_worksheet.png"

    # Strict file extension validation (CWE-434 mitigation)
    ALLOWED_HW_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp"}
    if eff_file_url:
        clean_target = eff_file_url.split("?")[0].strip()
        import os
        ext = os.path.splitext(clean_target)[1].lower()
        if ext and ext not in ALLOWED_HW_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Security Policy: File extension '{ext}' is prohibited. Only PDF, PNG, JPG, JPEG, and WEBP formats are accepted."
            )

    student_id = eff_student_id
    original_file_url = eff_file_url

    hw_res = await db.execute(select(Homework).where(Homework.id == homework_id))
    hw = hw_res.scalars().first()

    from app.core.clock import ClockProvider
    current_time = ClockProvider.get_current_time()
    is_late = False
    if hw:
        deadline = parse_deadline_datetime(hw.due_date, hw.due_time)
        if deadline and current_time > deadline:
            is_late = True

    result = await db.execute(select(HomeworkSubmission).where(
        HomeworkSubmission.homework_id == homework_id,
        HomeworkSubmission.student_id == student_id
    ).with_for_update())
    existing = result.scalars().first()
    if existing:
        existing.original_file_url = original_file_url
        existing.status = "submitted"
        existing.submitted_at = current_time
        existing.late_submission = is_late
        existing.is_backlog = False
        target_sub = existing
        student_name = existing.student_name or "Student"
    else:
        st_res = await db.execute(select(Student).where(Student.id == student_id))
        st = st_res.scalars().first()
        student_name = st.name if st else "Student"

        new_sub = HomeworkSubmission(
            homework_id=homework_id,
            student_id=student_id,
            student_name=student_name,
            original_file_url=original_file_url,
            status="submitted",
            submitted_at=current_time,
            late_submission=is_late,
            is_backlog=False
        )
        db.add(new_sub)
        target_sub = new_sub

    # If this task was in BacklogEvent, update status to LATE_SUBMITTED (retaining audit history)
    ev_res = await db.execute(select(BacklogEvent).where(
        BacklogEvent.homework_id == homework_id,
        BacklogEvent.student_id == student_id
    ))
    ev = ev_res.scalars().first()
    if ev:
        ev.status = "LATE_SUBMITTED"
        ev.resolved_at = current_time
        ev.late_submission = True
        ev.notes = f"Late submission uploaded on {current_time.strftime('%d %b %Y, %I:%M %p')}. Retained in backlog history for parent/teacher review."

    # Statutory Security & Compliance Audit Log
    sub_audit = SecurityAuditLog(
        actor_name=student_name,
        actor_role="STUDENT",
        action_type="HOMEWORK_SUBMISSION",
        target_entity=f"Homework #{homework_id} - Student #{student_id} ({student_name})",
        ip_address="127.0.0.1",
        status="VERIFIED",
        details=f"Worksheet submitted. Late: {is_late}. Cutoff check: {hw.due_date if hw else ''} {hw.due_time if hw else ''}."
    )
    db.add(sub_audit)

    # Dispatch notification to Teacher SpeedGrader
    try:
        status_label = "Late Submission" if is_late else "New Submission"
        hw_title = hw.title if hw else "Homework Worksheet"
        teacher_uid = 2
        if hw and getattr(hw, "teacher_id", None):
            try:
                teacher_uid = int(hw.teacher_id)
            except Exception:
                teacher_uid = 2

        await create_system_notification(
            db=db,
            recipient_user_id=teacher_uid,
            recipient_role="teacher",
            sender_name=student_name,
            sender_role="student",
            title=f"{status_label}: {hw_title}",
            message=f"{student_name} submitted worksheet for {hw_title}. Ready for grading.",
            notification_type="HOMEWORK_SUBMISSION",
            priority="HIGH" if is_late else "NORMAL",
            action_url="/teacher?tab=homework",
            metadata_dict={"student_id": student_id, "homework_id": homework_id, "is_late": is_late}
        )
    except Exception as ne:
        print(f"Warning: could not create teacher notification for homework submission: {ne}")

    await db.commit()
    await db.refresh(target_sub)

    try:
        await BacklogEngine.evaluate_backlogs(db)
    except Exception as e:
        print(f"Compliance refresh info: {e}")

    return target_sub

@router.get("/compliance/{student_id}", response_model=AcademicComplianceResponse)
async def get_student_academic_compliance(student_id: int, db: AsyncSession = Depends(get_db)):
    return await BacklogEngine.get_compliance_dossier(db, student_id)

@router.get("/backlog-events/{student_id}", response_model=list[BacklogEventResponse])
async def get_student_backlog_events(student_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(BacklogEvent).where(BacklogEvent.student_id == student_id).order_by(BacklogEvent.id.desc()))
    return result.scalars().all()

@router.post("/check-backlogs")
async def run_manual_backlog_check(db: AsyncSession = Depends(get_db)):
    return await BacklogEngine.evaluate_backlogs(db)

# --- AI Socratic Doubt Tutor (Gemini 1.5 + Chapter Fallback Bank) ---
class StudentAITutorRequest(BaseModel):
    student_id: int
    question_text: str
    day_num: Optional[int] = 3
    student_attempt: Optional[str] = None
    attempt_count: Optional[int] = 1
    chapter: Optional[str] = "Linear Equations in One Variable"

@router.post("/ai-tutor")
async def student_ai_socratic_tutor(req: StudentAITutorRequest):
    """
    CBSE Secondary AI Socratic Doubt Tutor (Google Gemini + Chapter Hint Bank Fallback):
    Guides secondary students step-by-step through mathematical problems without giving
    direct solutions, promoting cognitive discovery and critical thinking.
    """
    from app.services.remedial_service import RemedialService
    return await RemedialService.get_socratic_hint(
        student_id=req.student_id,
        day_num=req.day_num or 3,
        question_text=req.question_text,
        student_attempt=req.student_attempt,
        attempt_count=req.attempt_count or 1
    )

# --- 3. Side-by-Side Portfolio ---
@router.get("/portfolio/{student_id}", response_model=list[StudentPortfolioResponse])
async def get_student_portfolio(student_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(StudentPortfolio).where(StudentPortfolio.student_id == student_id).order_by(StudentPortfolio.id.desc()))
    return result.scalars().all()

@router.post("/portfolio", response_model=StudentPortfolioResponse)
async def upload_student_achievement(req: StudentPortfolioCreate, db: AsyncSession = Depends(get_db)):
    new_entry = StudentPortfolio(
        student_id=req.student_id,
        category=req.category,
        title=req.title,
        event_name=req.event_name,
        date=req.date,
        proof_url=req.proof_url or "/samples/certificate_preview.png",
        verified_by_school=False,  # Needs school verification
        description=req.description
    )
    db.add(new_entry)
    await db.commit()
    await db.refresh(new_entry)

    # Dispatch notification to Academic Coordinator & Teacher for verification
    try:
        st_res = await db.execute(select(Student).where(Student.id == req.student_id))
        st = st_res.scalars().first()
        student_name = st.name if st else "Student"

        await create_system_notification(
            db=db,
            recipient_role="academic_coordinator",
            sender_name=student_name,
            sender_role="student",
            title=f"📜 New Portfolio Verification Request: {req.title}",
            message=f"{student_name} uploaded '{req.title}' ({req.event_name}) for school portfolio verification.",
            notification_type="PORTFOLIO_VERIFICATION_REQUEST",
            priority="NORMAL",
            action_url="/academic-coordinator?tab=portfolio",
            metadata_dict={"student_id": req.student_id, "portfolio_id": new_entry.id}
        )
    except Exception as e:
        print(f"Warning: Failed to dispatch portfolio upload notification: {e}")

    return new_entry

@router.post("/portfolio/{item_id}/verify", dependencies=[Depends(require_role(["teacher", "admin", "principal", "super_admin", "academic_coordinator"]))])
async def verify_student_portfolio(item_id: int, db: AsyncSession = Depends(get_db)):
    """
    Academic Coordinator verifies and seals a student portfolio achievement.
    """
    res = await db.execute(select(StudentPortfolio).where(StudentPortfolio.id == item_id))
    item = res.scalars().first()
    if not item:
        raise HTTPException(status_code=404, detail="Portfolio record not found")
    
    item.verified_by_school = True
    await db.commit()
    await db.refresh(item)

    try:
        await create_system_notification(
            db=db,
            recipient_role="student",
            sender_name="Academic Coordinator",
            sender_role="academic_coordinator",
            title=f"🎉 Portfolio Achievement Verified: {item.title}",
            message=f"Your achievement '{item.title}' has been officially verified by the Academic Coordinator.",
            notification_type="PORTFOLIO_VERIFIED",
            priority="HIGH",
            action_url="/student?tab=portfolio",
            metadata_dict={"portfolio_id": item.id}
        )
    except Exception as e:
        print(f"Warning: Failed to dispatch portfolio verification notification: {e}")

    return {"success": True, "message": f"Portfolio achievement '{item.title}' officially verified.", "item": item}

# --- Student Profile & SIS Secondary Edit ---
@router.get("/profile/{student_id}")
async def get_student_profile(student_id: int, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(Student).where(Student.id == student_id))
    st = res.scalars().first()
    if not st:
        raise HTTPException(status_code=404, detail="Student not found")

    sec_details = {}
    if st.secondary_details:
        try:
            sec_details = json.loads(st.secondary_details)
        except Exception:
            sec_details = {}

    return {
        "id": st.id,
        "name": st.name,
        "roll_no": st.roll_no,
        "class_name": st.class_name,
        "section": st.section,
        "admission_no": st.admission_no,
        "guardian_name": st.guardian_name,
        "guardian_phone": st.guardian_phone,
        "guardian_email": st.guardian_email,
        "attendance_pct": st.attendance_pct,
        "academic_average_pct": st.academic_average_pct,
        "grade_tier": st.grade_tier,
        "age": st.age,
        "avatar_character_url": st.avatar_character_url,
        "secondary_details": sec_details
    }

@router.patch("/{student_id}/secondary-profile")
async def update_student_secondary_profile(
    student_id: int,
    req: SecondaryProfileUpdateRequest,
    db: AsyncSession = Depends(get_db),
    identity: dict = Depends(get_current_user_role)
):
    if (identity.get("role") or "").lower() != "student":
        raise HTTPException(
            status_code=403,
            detail="Only the student may edit secondary profile and 2nd guardian details."
        )
    res = await db.execute(select(Student).where(Student.id == student_id))
    st = res.scalars().first()
    if not st:
        raise HTTPException(status_code=404, detail="Student not found")

    current_data = {}
    if st.secondary_details:
        try:
            current_data = json.loads(st.secondary_details)
        except Exception:
            current_data = {}

    update_dict = req.dict(exclude_unset=True)
    for k, v in update_dict.items():
        if v is not None:
            current_data[k] = v

    st.secondary_details = json.dumps(current_data)

    # Add audit log
    audit = SecurityAuditLog(
        actor_name=st.name,
        actor_role="student",
        action_type="UPDATE_SECONDARY_PROFILE",
        target_entity=f"Student #{st.id}",
        details=f"Updated secondary preferences: {list(update_dict.keys())}"
    )
    db.add(audit)
    await db.commit()
    await db.refresh(st)

    return {
        "success": True,
        "message": "Secondary profile information updated successfully.",
        "student_id": st.id,
        "secondary_details": current_data
    }

# --- Calendar & School Events Sync (Indian National Holidays + Admin Events Only) ---
INDIAN_NATIONAL_HOLIDAYS = {
    # 2026 Indian Gazetted National Holidays (No state-wise regional holidays)
    "2026-01-26": "Republic Day",
    "2026-03-04": "Holi",
    "2026-03-21": "Id-ul-Fitr (Eid)",
    "2026-03-27": "Ram Navami",
    "2026-03-31": "Mahavir Jayanti",
    "2026-04-03": "Good Friday",
    "2026-05-01": "Buddha Purnima",
    "2026-05-27": "Id-ul-Zuha (Bakrid)",
    "2026-06-26": "Muharram",
    "2026-08-15": "Independence Day",
    "2026-09-04": "Janmashtami",
    "2026-08-26": "Milad-un-Nabi",
    "2026-10-02": "Mahatma Gandhi Jayanti",
    "2026-10-20": "Dussehra (Vijayadashami)",
    "2026-11-08": "Diwali (Deepavali)",
    "2026-11-24": "Guru Nanak Jayanti",
    "2026-12-25": "Christmas Day",
    # 2027 Indian Gazetted National Holidays
    "2027-01-26": "Republic Day",
    "2027-03-10": "Id-ul-Fitr (Eid)",
    "2027-03-22": "Holi",
    "2027-03-26": "Good Friday",
    "2027-04-15": "Ram Navami",
    "2027-04-19": "Mahavir Jayanti",
    "2027-05-17": "Id-ul-Zuha (Bakrid)",
    "2027-05-20": "Buddha Purnima",
    "2027-06-15": "Muharram",
    "2027-08-15": "Independence Day",
    "2027-08-25": "Janmashtami",
    "2027-10-02": "Mahatma Gandhi Jayanti",
    "2027-10-10": "Dussehra (Vijayadashami)",
    "2027-10-29": "Diwali (Deepavali)",
    "2027-11-14": "Guru Nanak Jayanti",
    "2027-12-25": "Christmas Day",
}

_CLASS_TIMETABLE_BY_WEEKDAY = {
    "Monday": [
        {"period": "P1", "time": "08:30 – 09:15", "subject": "English", "teacher": "Ms. Sunitha Rao", "room": "Room 204"},
        {"period": "P2", "time": "09:20 – 10:05", "subject": "Physics", "teacher": "Dr. K. Raman", "room": "Lab 1"},
        {"period": "P3", "time": "10:25 – 11:10", "subject": "Mathematics", "teacher": "Mrs. Ananya Verma", "room": "Room 204"},
        {"period": "P4", "time": "11:15 – 12:00", "subject": "Chemistry", "teacher": "Mrs. S. Sen", "room": "Chem Lab"},
        {"period": "P5", "time": "12:45 – 01:30", "subject": "History & Civics", "teacher": "Mrs. Kalyani Murthy", "room": "Room 204"},
        {"period": "P6", "time": "01:35 – 02:20", "subject": "Physical Education", "teacher": "Coach Anil", "room": "Sports Ground"},
    ],
    "Tuesday": [
        {"period": "P1", "time": "08:30 – 09:15", "subject": "Mathematics", "teacher": "Mrs. Ananya Verma", "room": "Room 204"},
        {"period": "P2", "time": "09:20 – 10:05", "subject": "Biology", "teacher": "Dr. Shalini Gupta", "room": "Bio Lab"},
        {"period": "P3", "time": "10:25 – 11:10", "subject": "English Literature", "teacher": "Ms. Sunitha Rao", "room": "Room 204"},
        {"period": "P4", "time": "11:15 – 12:00", "subject": "Geography", "teacher": "Mrs. Kalyani Murthy", "room": "Room 204"},
        {"period": "P5", "time": "12:45 – 01:30", "subject": "Art & Craft", "teacher": "Mr. Das", "room": "Studio 2"},
        {"period": "P6", "time": "01:35 – 02:20", "subject": "Hindi", "teacher": "Mrs. Trivedi", "room": "Room 204"},
    ],
    "Wednesday": [
        {"period": "P1", "time": "08:30 – 09:15", "subject": "Physics", "teacher": "Dr. K. Raman", "room": "Room 204"},
        {"period": "P2", "time": "09:20 – 10:05", "subject": "Chemistry", "teacher": "Mrs. S. Sen", "room": "Room 204"},
        {"period": "P3", "time": "10:25 – 11:10", "subject": "Mathematics", "teacher": "Mrs. Ananya Verma", "room": "Room 204"},
        {"period": "P4", "time": "11:15 – 12:00", "subject": "Computer Science", "teacher": "Mr. Nair", "room": "CS Lab 1"},
        {"period": "P5", "time": "12:45 – 01:30", "subject": "Social Science", "teacher": "Mrs. Kalyani Murthy", "room": "Room 204"},
        {"period": "P6", "time": "01:35 – 02:20", "subject": "Music / Choir", "teacher": "Ms. Roy", "room": "AV Room"},
    ],
    "Thursday": [
        {"period": "P1", "time": "08:30 – 09:15", "subject": "Mathematics", "teacher": "Mrs. Ananya Verma", "room": "Room 204"},
        {"period": "P2", "time": "09:20 – 10:05", "subject": "English", "teacher": "Ms. Sunitha Rao", "room": "Room 204"},
        {"period": "P3", "time": "10:25 – 11:10", "subject": "Biology Lab", "teacher": "Dr. Shalini Gupta", "room": "Bio Lab"},
        {"period": "P4", "time": "11:15 – 12:00", "subject": "Physics Lab", "teacher": "Dr. K. Raman", "room": "Physics Lab"},
        {"period": "P5", "time": "12:45 – 01:30", "subject": "Library Reading", "teacher": "Librarian", "room": "Central Library"},
        {"period": "P6", "time": "01:35 – 02:20", "subject": "Sports & Games", "teacher": "Coach Anil", "room": "Sports Complex"},
    ],
    "Friday": [
        {"period": "P1", "time": "08:30 – 09:15", "subject": "Chemistry Lab", "teacher": "Mrs. S. Sen", "room": "Chem Lab"},
        {"period": "P2", "time": "09:20 – 10:05", "subject": "Mathematics", "teacher": "Mrs. Ananya Verma", "room": "Room 204"},
        {"period": "P3", "time": "10:25 – 11:10", "subject": "Robotics & STEM Lab", "teacher": "Mr. Nair", "room": "STEM Lab"},
        {"period": "P4", "time": "11:15 – 12:00", "subject": "History & Civics", "teacher": "Mrs. Kalyani Murthy", "room": "Room 204"},
        {"period": "P5", "time": "12:45 – 01:30", "subject": "English Grammar", "teacher": "Ms. Sunitha Rao", "room": "Room 204"},
        {"period": "P6", "time": "01:35 – 02:20", "subject": "Club Activities", "teacher": "Faculty Mentor", "room": "Activity Hall"},
    ],
    "Saturday": [
        {"period": "P1", "time": "08:30 – 09:15", "subject": "Mathematics Problem Solving", "teacher": "Mrs. Ananya Verma", "room": "Room 204"},
        {"period": "P2", "time": "09:20 – 10:05", "subject": "Science Olympiad Prep", "teacher": "Dr. K. Raman", "room": "Room 204"},
        {"period": "P3", "time": "10:25 – 11:10", "subject": "Coding & AI Club", "teacher": "Mr. Nair", "room": "CS Lab 1"},
        {"period": "P4", "time": "11:15 – 12:00", "subject": "Co-Curricular Assembly", "teacher": "House Mentor", "room": "Auditorium"},
    ],
}

_TEACHER_TIMETABLE_BY_WEEKDAY = {
    "Monday": [
        {"period": "P1", "time": "08:30 – 09:15", "subject": "Mathematics", "class_name": "Class 8-A", "room": "Room 201"},
        {"period": "P2", "time": "09:20 – 10:05", "subject": "Prep & Grading Hour", "class_name": "Staff Room", "room": "Faculty Lounge"},
        {"period": "P3", "time": "10:25 – 11:10", "subject": "Mathematics", "class_name": "Class 8-B", "room": "Room 204"},
        {"period": "P4", "time": "11:15 – 12:00", "subject": "Mathematics", "class_name": "Class 9-A", "room": "Room 301"},
        {"period": "P5", "time": "12:45 – 01:30", "subject": "Remedial Math Clinic", "class_name": "Class 8-B", "room": "Room 204"},
    ],
    "Tuesday": [
        {"period": "P1", "time": "08:30 – 09:15", "subject": "Mathematics", "class_name": "Class 8-B", "room": "Room 204"},
        {"period": "P2", "time": "09:20 – 10:05", "subject": "Mathematics", "class_name": "Class 9-B", "room": "Room 302"},
        {"period": "P3", "time": "10:25 – 11:10", "subject": "Prep & Lesson Planning", "class_name": "Staff Room", "room": "Faculty Lounge"},
        {"period": "P4", "time": "11:15 – 12:00", "subject": "Mathematics", "class_name": "Class 8-A", "room": "Room 201"},
        {"period": "P5", "time": "12:45 – 01:30", "subject": "STEM Math Lab", "class_name": "Class 9-A", "room": "STEM Lab"},
    ],
    "Wednesday": [
        {"period": "P1", "time": "08:30 – 09:15", "subject": "Mathematics", "class_name": "Class 9-A", "room": "Room 301"},
        {"period": "P2", "time": "09:20 – 10:05", "subject": "Mathematics", "class_name": "Class 8-A", "room": "Room 201"},
        {"period": "P3", "time": "10:25 – 11:10", "subject": "Mathematics", "class_name": "Class 8-B", "room": "Room 204"},
        {"period": "P4", "time": "11:15 – 12:00", "subject": "Prep & Paper Review", "class_name": "Staff Room", "room": "Faculty Lounge"},
        {"period": "P5", "time": "12:45 – 01:30", "subject": "Mathematics", "class_name": "Class 9-B", "room": "Room 302"},
    ],
    "Thursday": [
        {"period": "P1", "time": "08:30 – 09:15", "subject": "Mathematics", "class_name": "Class 8-B", "room": "Room 204"},
        {"period": "P2", "time": "09:20 – 10:05", "subject": "Mathematics", "class_name": "Class 9-A", "room": "Room 301"},
        {"period": "P3", "time": "10:25 – 11:10", "subject": "Mathematics", "class_name": "Class 8-A", "room": "Room 201"},
        {"period": "P4", "time": "11:15 – 12:00", "subject": "Mathematics", "class_name": "Class 9-B", "room": "Room 302"},
        {"period": "P5", "time": "12:45 – 01:30", "subject": "Department Sync", "class_name": "Math Dept", "room": "Conference B"},
    ],
    "Friday": [
        {"period": "P1", "time": "08:30 – 09:15", "subject": "Mathematics", "class_name": "Class 9-B", "room": "Room 302"},
        {"period": "P2", "time": "09:20 – 10:05", "subject": "Mathematics", "class_name": "Class 8-B", "room": "Room 204"},
        {"period": "P3", "time": "10:25 – 11:10", "subject": "Prep & Homework Audit", "class_name": "Staff Room", "room": "Faculty Lounge"},
        {"period": "P4", "time": "11:15 – 12:00", "subject": "Mathematics", "class_name": "Class 8-A", "room": "Room 201"},
        {"period": "P5", "time": "12:45 – 01:30", "subject": "Mathematics", "class_name": "Class 9-A", "room": "Room 301"},
    ],
    "Saturday": [
        {"period": "P1", "time": "08:30 – 09:15", "subject": "Mathematics Problem Solving", "class_name": "Class 8-B", "room": "Room 204"},
        {"period": "P2", "time": "09:20 – 10:05", "subject": "Olympiad Coaching", "class_name": "Class 9-A", "room": "Room 301"},
        {"period": "P3", "time": "10:25 – 11:10", "subject": "Weekly Pacing Review", "class_name": "Academic Wing", "room": "Faculty Lounge"},
    ],
}


@router.get("/calendar-events")
async def get_student_calendar_events(db: AsyncSession = Depends(get_db)):
    """
    Authoritative calendar: Returns ONLY Admin-registered School Events and
    Indian Gazetted National Holidays (Sundays are handled as weekly holidays).
    No state-wise holidays, substitution gaps, or teacher leave clutter.
    """
    res = await db.execute(select(Event).order_by(Event.id.desc()))
    events = res.scalars().all()

    output = []
    for hol_date, hol_name in sorted(INDIAN_NATIONAL_HOLIDAYS.items()):
        output.append({
            "id": f"nat-{hol_date}",
            "title": hol_name,
            "date": hol_date,
            "location": "Pan-India Gazetted Holiday",
            "description": "Indian National Holiday — School Closed",
            "status": "National Holiday",
            "type": "holiday",
            "is_national": True,
        })

    for ev in events:
        output.append({
            "id": ev.id,
            "title": ev.title,
            "date": ev.date,
            "location": ev.location,
            "description": ev.description,
            "banner_url": ev.banner_url,
            "status": ev.status or "Scheduled",
            "type": "event",
            "is_national": False,
        })

    return output


@router.get("/day-timetable")
async def get_day_timetable(
    date: str,
    role: str = "student",
    class_name: Optional[str] = None,
    teacher_name: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    """Return role-specific timetable for a calendar date, respecting Sundays & National Holidays."""
    try:
        dt = datetime.date.fromisoformat(date[:10])
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Expected YYYY-MM-DD.")

    weekday = dt.strftime("%A")
    nat_holiday = INDIAN_NATIONAL_HOLIDAYS.get(dt.isoformat())
    if dt.weekday() == 6 or nat_holiday:
        return {
            "date": dt.isoformat(),
            "weekday": weekday,
            "is_holiday": True,
            "holiday_name": nat_holiday or "Sunday (Weekly Holiday)",
            "role": role.lower(),
            "periods": [],
        }

    clean_role = role.lower().strip()
    target_class = (class_name or "Class 8-B").strip()
    target_teacher = (teacher_name or "Mrs. Ananya Verma").strip()

    from app.models.models import TimetableSlot
    from app.routers.academic import ensure_default_timetable_slots
    await ensure_default_timetable_slots(db)

    if clean_role == "teacher":
        res = await db.execute(
            select(TimetableSlot)
            .where(
                TimetableSlot.weekday == weekday,
                TimetableSlot.status == "Published",
                func.lower(TimetableSlot.teacher_name) == target_teacher.lower(),
            )
            .order_by(TimetableSlot.period_number.asc())
        )
        rows = res.scalars().all()
        periods = [
            {
                "period": r.period_label,
                "time": r.time_range,
                "subject": r.subject,
                "class_name": r.class_name,
                "room": r.room,
            }
            for r in rows
        ] or _TEACHER_TIMETABLE_BY_WEEKDAY.get(weekday, [])
    else:
        res = await db.execute(
            select(TimetableSlot)
            .where(
                TimetableSlot.weekday == weekday,
                TimetableSlot.status == "Published",
                TimetableSlot.class_name == target_class,
            )
            .order_by(TimetableSlot.period_number.asc())
        )
        rows = res.scalars().all()
        periods = [
            {
                "period": r.period_label,
                "time": r.time_range,
                "subject": r.subject,
                "teacher": r.teacher_name,
                "room": r.room,
            }
            for r in rows
        ] or _CLASS_TIMETABLE_BY_WEEKDAY.get(weekday, [])

    return {
        "date": dt.isoformat(),
        "weekday": weekday,
        "is_holiday": False,
        "holiday_name": None,
        "role": clean_role,
        "class_name": class_name or "Class 8-B",
        "teacher_name": teacher_name or "Mrs. Ananya Verma",
        "periods": periods,
    }

# --- 4. Official Document Vault (View-Only for Student) ---
@router.get("/documents/{student_id}", response_model=list[OfficialDocumentResponse])
async def get_student_vault_documents(student_id: int, db: AsyncSession = Depends(get_db)):
    from app.routers.admin import get_student_documents
    return await get_student_documents(student_id, db)


@router.get("/tc-status/{student_id}")
async def get_student_tc_status_for_portal(student_id: int, db: AsyncSession = Depends(get_db)):
    from app.routers.admin import get_student_tc_status
    return await get_student_tc_status(student_id, db)


@router.get("/substitutions")
async def get_student_substitutions(db: AsyncSession = Depends(get_db)):
    from app.routers.admin import list_substitution_slots
    return await list_substitution_slots(db)


@router.get("/materials")
async def get_student_study_materials(
    class_name: Optional[str] = Query(None),
    subject: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
):
    from app.routers.academic import list_study_materials
    return await list_study_materials(db, class_name=class_name, subject=subject, verified_only=False)


# --- 5. K-5 Junior Gamification Engine Endpoints ---

LEVEL_TITLES = {
    1: "Junior Explorer",
    2: "Curious Adventurer",
    3: "Star Voyager",
    4: "Galaxy Champion",
    5: "Legendary Explorer"
}

@router.get("/{student_id}/gamification/overview", response_model=JuniorDashboardOverviewResponse)
async def get_student_gamification_overview(student_id: int, db: AsyncSession = Depends(get_db)):
    """Fetch full Junior Explorer dashboard state: Profile, Streak, Quests, Magic Chests."""
    # 1. Fetch Student
    s_res = await db.execute(select(Student).where(Student.id == student_id))
    student = s_res.scalars().first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    # 2. Fetch or create Gamification record
    g_res = await db.execute(select(StudentGamification).where(StudentGamification.student_id == student_id))
    gamification = g_res.scalars().first()
    if not gamification:
        gamification = StudentGamification(
            student_id=student.id,
            level=1,
            level_title="Junior Explorer",
            xp_points=50,
            total_stars=20,
            attendance_streak_days=1,
            sound_effects_enabled=True
        )
        db.add(gamification)
        await db.commit()
        await db.refresh(gamification)

    # 3. Fetch Daily Quests
    q_res = await db.execute(
        select(DailyQuest).where(DailyQuest.student_id == student_id).order_by(DailyQuest.id.asc())
    )
    quests = q_res.scalars().all()

    # 4. Fetch Magic Booster Chests
    c_res = await db.execute(
        select(MagicBoosterChest).where(MagicBoosterChest.student_id == student_id).order_by(MagicBoosterChest.day_number.asc())
    )
    chests = c_res.scalars().all()

    return JuniorDashboardOverviewResponse(
        student_id=student.id,
        student_name=student.name,
        class_name=student.class_name,
        grade_tier=student.grade_tier or "k5",
        avatar_character_url=student.avatar_character_url or "https://api.dicebear.com/7.x/bottts/svg?seed=JuniorAarav",
        profile=gamification,
        active_quests=quests,
        magic_booster_chests=chests,
        attendance_streak_days=gamification.attendance_streak_days,
        attendance_pct=student.attendance_pct,
        bus_route_id=student.bus_route_id
    )


@router.post("/{student_id}/gamification/chests/{chest_id}/unlock", response_model=ChestUnlockResponse)
async def unlock_magic_booster_chest(student_id: int, chest_id: int, req: ChestUnlockRequest = None, db: AsyncSession = Depends(get_db)):
    """Unlock and claim rewards for a Magic Booster 4-Day Focus Table chest."""
    c_res = await db.execute(
        select(MagicBoosterChest).where(
            MagicBoosterChest.id == chest_id,
            MagicBoosterChest.student_id == student_id
        )
    )
    chest = c_res.scalars().first()
    if not chest:
        raise HTTPException(status_code=404, detail="Magic chest not found for this student")

    if chest.status == "completed_claimed":
        raise HTTPException(status_code=400, detail="This chest has already been claimed! Check back on your next quest.")

    if chest.status == "locked":
        raise HTTPException(status_code=400, detail="This chest is currently locked. Complete earlier days to unlock!")

    # Transition chest to completed_claimed
    chest.status = "completed_claimed"
    awarded_stars = chest.chest_stars or 30
    awarded_xp = 50

    # Update Student Gamification
    g_res = await db.execute(select(StudentGamification).where(StudentGamification.student_id == student_id))
    gamification = g_res.scalars().first()
    if not gamification:
        gamification = StudentGamification(
            student_id=student_id,
            level=1,
            level_title="Junior Explorer",
            xp_points=0,
            total_stars=0,
            attendance_streak_days=1,
            sound_effects_enabled=True
        )
        db.add(gamification)

    gamification.total_stars += awarded_stars
    gamification.xp_points += awarded_xp

    # Check for level up progression (every 150 XP increases level)
    level_up = False
    new_level = max(1, (gamification.xp_points // 150) + 1)
    if new_level > gamification.level:
        gamification.level = new_level
        gamification.level_title = LEVEL_TITLES.get(new_level, f"Star Voyager Level {new_level}")
        level_up = True

    # Automatically unlock the next day's chest if present and currently locked
    next_day = chest.day_number + 1
    next_chest_res = await db.execute(
        select(MagicBoosterChest).where(
            MagicBoosterChest.student_id == student_id,
            MagicBoosterChest.day_number == next_day
        )
    )
    next_chest = next_chest_res.scalars().first()
    if next_chest and next_chest.status == "locked":
        next_chest.status = "ready_to_open"

    await db.commit()
    await db.refresh(chest)
    await db.refresh(gamification)

    return ChestUnlockResponse(
        success=True,
        message=f"Hooray! Day {chest.day_number} chest opened! You collected {awarded_stars} Stars and {awarded_xp} XP! ⭐",
        chest_id=chest.id,
        status=chest.status,
        awarded_stars=awarded_stars,
        awarded_xp=awarded_xp,
        total_stars=gamification.total_stars,
        xp_points=gamification.xp_points,
        level=gamification.level,
        level_title=gamification.level_title,
        level_up=level_up,
        celebration=CelebrationPayload(
            trigger="sparkles_and_confetti",
            badge=f"Day {chest.day_number} Focus Champion 🏆",
            sound_effect="treasure_fanfare.mp3",
            animation="golden_glow_burst",
            dialog_title="Chest Unlocked! 🎉",
            dialog_message=f"Outstanding work! +{awarded_stars} Stars and +{awarded_xp} XP added to your treasure bag!"
        )
    )


@router.post("/{student_id}/gamification/sound-toggle", response_model=GamificationProfileResponse)
async def toggle_sound_effects(student_id: int, req: SoundToggleRequest, db: AsyncSession = Depends(get_db)):
    """Toggle audio preferences / sound effects for the Junior Explorer experience."""
    g_res = await db.execute(select(StudentGamification).where(StudentGamification.student_id == student_id))
    gamification = g_res.scalars().first()
    if not gamification:
        gamification = StudentGamification(
            student_id=student_id,
            level=1,
            level_title="Junior Explorer",
            xp_points=0,
            total_stars=0,
            attendance_streak_days=1,
            sound_effects_enabled=req.sound_effects_enabled
        )
        db.add(gamification)
    else:
        gamification.sound_effects_enabled = req.sound_effects_enabled

    await db.commit()
    await db.refresh(gamification)
    return gamification


@router.get("/{student_id}/adventure-timetable", response_model=list[AdventureTimetableItem])
async def get_adventure_timetable(student_id: int, db: AsyncSession = Depends(get_db)):
    """Get visual island adventure roadmap nodes for the child's daily schedule."""
    # Return structured cartoon nodes mapped to theme islands
    schedule = [
        AdventureTimetableItem(
            id=1,
            time="08:30 AM - 09:15 AM",
            title="Alphabet Safari & Phonics Fun",
            subject="English Phonics",
            island_theme="Phonics Island",
            mascot_at_node=False,
            icon="🦁",
            duration_mins=45,
            teacher_name="Ms. Priya Rao",
            room="Safari Treehouse A",
            completed=True
        ),
        AdventureTimetableItem(
            id=2,
            time="09:30 AM - 10:15 AM",
            title="Magical Numbers & Star Shape Castle",
            subject="Mathematics",
            island_theme="Number Castle",
            mascot_at_node=True,  # Mascot is currently at this live node
            icon="🏰",
            duration_mins=45,
            teacher_name="Mrs. Ananya Verma",
            room="Number Tower 2",
            completed=False
        ),
        AdventureTimetableItem(
            id=3,
            time="10:30 AM - 11:00 AM",
            title="Fruit Feast & Jungle Juice Break",
            subject="Snack & Nutrition",
            island_theme="Snack Oasis",
            mascot_at_node=False,
            icon="🍉",
            duration_mins=30,
            teacher_name="Coach Ramesh",
            room="Oasis Garden Lawn",
            completed=False
        ),
        AdventureTimetableItem(
            id=4,
            time="11:15 AM - 12:00 PM",
            title="Rainbow Finger Painting & Clay Animals",
            subject="Creative Arts",
            island_theme="Art Treehouse",
            mascot_at_node=False,
            icon="🎨",
            duration_mins=45,
            teacher_name="Ms. Neha Kapoor",
            room="Studio Color Splash",
            completed=False
        )
    ]
    return schedule


@router.get("/{student_id}/bus-radar", response_model=JuniorBusRadarResponse)
async def get_junior_bus_radar(student_id: int, db: AsyncSession = Depends(get_db)):
    """Live cartoon bus tracking state, stops away, ETA, and Uncle Ramesh's contact."""
    # Look up student's assigned bus route if available
    s_res = await db.execute(select(Student).where(Student.id == student_id))
    student = s_res.scalars().first()

    driver_name = "Uncle Ramesh"
    driver_phone = "+91 98450 12345"
    route_no = "Route #4"
    vehicle_no = "KA-01-EB-4412"
    eta_mins = 3
    stops_away = 2

    if student and student.bus_route_id:
        b_res = await db.execute(select(BusRoute).where(BusRoute.id == student.bus_route_id))
        bus = b_res.scalars().first()
        if bus:
            route_no = bus.route_number if "#" in bus.route_number else f"Route #{bus.route_number.replace('Route', '').strip()}"
            driver_name = bus.driver_name if "Uncle" in bus.driver_name else f"Uncle {bus.driver_name.split()[0]}"
            driver_phone = bus.driver_phone
            vehicle_no = bus.vehicle_no
            eta_mins = min(bus.eta_mins, 5) if bus.eta_mins else 3

    return JuniorBusRadarResponse(
        route_no=route_no,
        driver_name=driver_name,
        driver_phone=driver_phone,
        eta_mins=eta_mins,
        stops_away=stops_away,
        current_coords=BusCoords(lat=12.9352, lng=77.6944),
        is_moving=True,
        vehicle_no=vehicle_no,
        current_stop_name="Bellandur EcoSpace Gate 2",
        next_stop_name="Sector 15 Crossroad (Child's Stop)",
        bus_mascot_icon="🚌✨",
        status_badge="On Safe Track"
    )


@router.post("/{student_id}/gamification/quests/{quest_id}/complete", response_model=DailyQuestCompleteResponse)
async def complete_daily_quest(student_id: int, quest_id: int, req: DailyQuestCompleteRequest = None, db: AsyncSession = Depends(get_db)):
    """Complete a daily homework quest and credit stars and XP to the student."""
    q_res = await db.execute(select(DailyQuest).where(DailyQuest.id == quest_id, DailyQuest.student_id == student_id))
    quest = q_res.scalars().first()
    if not quest:
        raise HTTPException(status_code=404, detail="Daily quest not found")

    if quest.status == "completed":
        raise HTTPException(status_code=400, detail="Quest already completed!")

    quest.status = "completed"
    if req and req.proof_image_url:
        quest.proof_image_url = req.proof_image_url

    g_res = await db.execute(select(StudentGamification).where(StudentGamification.student_id == student_id))
    gamification = g_res.scalars().first()
    if not gamification:
        gamification = StudentGamification(
            student_id=student_id,
            level=1,
            level_title="Junior Explorer",
            xp_points=0,
            total_stars=0,
            attendance_streak_days=1,
            sound_effects_enabled=True
        )
        db.add(gamification)

    gamification.total_stars += quest.stars_reward
    gamification.xp_points += quest.xp_reward

    new_level = max(1, (gamification.xp_points // 150) + 1)
    if new_level > gamification.level:
        gamification.level = new_level
        gamification.level_title = LEVEL_TITLES.get(new_level, f"Star Voyager Level {new_level}")

    await db.commit()
    await db.refresh(quest)
    await db.refresh(gamification)

    return DailyQuestCompleteResponse(
        success=True,
        message=f"Well done! You completed '{quest.title}' and earned {quest.stars_reward} Stars & {quest.xp_reward} XP! ⭐",
        quest_id=quest.id,
        status=quest.status,
        awarded_stars=quest.stars_reward,
        awarded_xp=quest.xp_reward,
        total_stars=gamification.total_stars,
        xp_points=gamification.xp_points,
        level=gamification.level
    )


# --- 7. Granular Subject-Wise Punctuality Ledger Endpoint ---
@router.get("/punctuality-ledger/{student_id}", response_model=SubjectAttendanceLedgerResponse)
@router.get("/{student_id}/punctuality-ledger", response_model=SubjectAttendanceLedgerResponse)
async def get_student_punctuality_ledger(
    student_id: int,
    db: AsyncSession = Depends(get_db)
):
    """
    Returns live subject-wise punctuality breakdown, 10-minute late stipulation logs,
    and excused absence records for any enrolled student.
    """
    st_res = await db.execute(select(Student).where(Student.id == student_id))
    student = st_res.scalars().first()
    if not student:
        raise HTTPException(status_code=404, detail="Student record not found in SIS database")

    cls_name = student.class_name or "Class 8"
    sec_name = student.section or "B"
    sub_res = await db.execute(
        select(AcademicSubject).where(
            and_(AcademicSubject.class_name == cls_name, AcademicSubject.section == sec_name)
        ).order_by(AcademicSubject.id.asc())
    )
    subjects = sub_res.scalars().all()
    if not subjects:
        all_sub_res = await db.execute(select(AcademicSubject).order_by(AcademicSubject.id.asc()))
        subjects = all_sub_res.scalars().all()

    att_res = await db.execute(
        select(SubjectAttendanceEntry).where(SubjectAttendanceEntry.student_id == student_id).order_by(SubjectAttendanceEntry.id.desc())
    )
    all_entries = att_res.scalars().all()
    entries_by_sub = {}
    for entry in all_entries:
        entries_by_sub.setdefault(entry.subject_code, []).append(entry)

    leaves_res = await db.execute(
        select(LeaveRequest).where(and_(LeaveRequest.student_id == student_id, LeaveRequest.status == "Approved"))
    )
    approved_leaves = leaves_res.scalars().all()
    leave_count = len(approved_leaves)

    use_demo_fallback = (student_id == 1 and len(all_entries) == 0)
    items: list[SubjectAttendanceLedgerItem] = []

    for sub in subjects:
        sub_entries = entries_by_sub.get(sub.code, [])
        incidents: list[AttendanceIncidentLogItem] = []
        for e in sub_entries:
            incidents.append(AttendanceIncidentLogItem(
                id=e.id,
                date=e.date,
                time=e.time_joined or "—",
                elapsed=e.elapsed_minutes,
                status=e.status,
                note=e.note or "",
                action=e.action_taken or "Recorded",
                approved_by=e.approved_by
            ))

        if use_demo_fallback:
            if sub.code == "MATH-801":
                total, on_time, late_count, critical_count, avg_late, excused, unexcused = 26, 18, 4, 1, 14.2, 2, 1
            elif sub.code == "PHYS-802":
                total, on_time, late_count, critical_count, avg_late, excused, unexcused = 24, 21, 2, 0, 12.5, 1, 0
            elif sub.code == "CHEM-803":
                total, on_time, late_count, critical_count, avg_late, excused, unexcused = 22, 20, 1, 0, 12.0, 1, 0
            elif sub.code == "ENG-804":
                total, on_time, late_count, critical_count, avg_late, excused, unexcused = 24, 22, 1, 0, 12.0, 1, 0
            elif sub.code == "CS-805":
                total, on_time, late_count, critical_count, avg_late, excused, unexcused = 18, 18, 0, 0, 0.0, 0, 0
            else:
                total, on_time, late_count, critical_count, avg_late, excused, unexcused = 20, 20, 0, 0, 0.0, 0, 0

            health_pct = round(((on_time + late_count + critical_count + excused) / total) * 100.0, 1) if total > 0 else 100.0
            status_tier = "perfect" if health_pct >= 95 else "healthy" if health_pct >= 85 else "warning" if health_pct >= 75 else "critical"

            items.append(SubjectAttendanceLedgerItem(
                subject=sub.name,
                code=sub.code,
                faculty=sub.faculty_name,
                period=sub.period_slot,
                total=total,
                onTime=on_time,
                lateCount=late_count,
                criticalCount=critical_count,
                avgLateMins=avg_late,
                excused=excused,
                unexcused=unexcused,
                healthPct=health_pct,
                statusTier=status_tier,
                incidents=incidents
            ))
        else:
            total_held = len(sub_entries)
            on_time = sum(1 for e in sub_entries if e.status == "Present")
            critical_count = sum(1 for e in sub_entries if e.status == "Critical" or e.rule_stipulation == "CRITICAL_TOO_LATE")
            late_count = sum(1 for e in sub_entries if e.status == "Late" and e.rule_stipulation != "CRITICAL_TOO_LATE")
            excused = sum(1 for e in sub_entries if e.status == "Excused")
            unexcused = sum(1 for e in sub_entries if e.status == "Absent")
            late_mins_list = [e.elapsed_minutes for e in sub_entries if e.elapsed_minutes > 10.0]
            avg_late = round(sum(late_mins_list) / len(late_mins_list), 1) if late_mins_list else 0.0

            if total_held == 0:
                health_pct = 100.0
                status_tier = "perfect"
            else:
                health_pct = round(((on_time + late_count + critical_count + excused) / total_held) * 100.0, 1)
                status_tier = "perfect" if health_pct >= 95 else "healthy" if health_pct >= 85 else "warning" if health_pct >= 75 else "critical"

            items.append(SubjectAttendanceLedgerItem(
                subject=sub.name,
                code=sub.code,
                faculty=sub.faculty_name,
                period=sub.period_slot,
                total=total_held,
                onTime=on_time,
                lateCount=late_count,
                criticalCount=critical_count,
                avgLateMins=avg_late,
                excused=excused,
                unexcused=unexcused,
                healthPct=health_pct,
                statusTier=status_tier,
                incidents=incidents
            ))

    total_classes = sum(i.total for i in items)
    late_marks = sum(i.lateCount for i in items)
    excused_leaves = sum(i.excused for i in items) + (leave_count if not use_demo_fallback else 0)
    unexcused_bunks = sum(i.unexcused for i in items)

    if total_classes > 0:
        punctuality_compliance_pct = min(100.0, round(((sum(i.onTime for i in items) + sum(i.excused for i in items)) / total_classes) * 100.0, 1))
    else:
        punctuality_compliance_pct = 100.0

    return SubjectAttendanceLedgerResponse(
        student_id=student.id,
        student_name=student.name,
        class_name=student.class_name,
        section=student.section,
        admission_no=student.admission_no,
        admission_date=getattr(student, "admission_date", "2026-11-01"),
        total_classes=total_classes if not use_demo_fallback else 114,
        late_marks=late_marks if not use_demo_fallback else 8,
        excused_leaves=excused_leaves if not use_demo_fallback else 3,
        unexcused_bunks=unexcused_bunks if not use_demo_fallback else 1,
        punctuality_compliance_pct=punctuality_compliance_pct if not use_demo_fallback else 94.2,
        subjects=items
    )


# --- 7. Academic Standing & Multi-Exam Breakdown ---

class ExamHistoryDetail(BaseModel):
    id: int
    exam_title: str
    term: str
    exam_date: str
    marks_obtained: float
    total_marks: float
    percentage: float
    grade: str
    status: str
    teacher_remarks: Optional[str] = None

class SubjectAcademicBreakdown(BaseModel):
    subject: str
    average_marks: float
    max_marks: float
    latest_marks: float
    latest_exam_title: str
    grade: str
    teacher: str
    exams_count: int
    exam_history: list[ExamHistoryDetail]

class StudentAcademicBreakdownResponse(BaseModel):
    student_id: int
    student_name: str
    class_name: str
    section: str
    academic_year: str
    overall_percentage: float
    overall_grade: str
    performance_badge: str
    subjects: list[SubjectAcademicBreakdown]

SUBJECT_TEACHER_MAP = {
    "Mathematics": "Mrs. Ananya Verma",
    "Science (PCB)": "Dr. K. Raman",
    "General Science": "Dr. K. Raman",
    "English Communicative": "Ms. Shweta Iyer",
    "English Literature": "Ms. Shweta Iyer",
    "Social Science": "Mr. P. Roy",
    "Hindi Course-B": "Mrs. M. Sharma",
    "Hindi / Second Language": "Mrs. M. Sharma",
    "Information Technology": "Mr. Rajesh K",
    "English Reading & Phonics": "Ms. Priya Nair",
    "Junior Mathematics": "Mrs. Kavitha Reddy",
    "Environmental Studies (EVS)": "Ms. Priya Nair",
    "Creative Arts & Expression": "Mrs. Shalini Sen",
    "Hindi Course": "Mrs. Meenakshi Sundaram",
    "General Knowledge & Values": "Ms. Priya Nair"
}

def calculate_cbse_grade(pct: float) -> str:
    if pct >= 91.0:
        return "A1"
    elif pct >= 81.0:
        return "A2"
    elif pct >= 71.0:
        return "B1"
    elif pct >= 61.0:
        return "B2"
    elif pct >= 51.0:
        return "C1"
    elif pct >= 41.0:
        return "C2"
    elif pct >= 33.0:
        return "D"
    else:
        return "E"

async def _build_academic_breakdown(student_id: int, db: AsyncSession) -> StudentAcademicBreakdownResponse:
    st_res = await db.execute(select(Student).where(Student.id == student_id))
    student = st_res.scalars().first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    is_junior_tier = student.id == 7 or "3" in (student.class_name or "") or "primary" in (student.class_name or "").lower()

    stmt = (
        select(ExamSubmission, Exam)
        .join(Exam, ExamSubmission.exam_id == Exam.id)
        .where(ExamSubmission.student_id == student_id)
        .order_by(Exam.id.asc())
    )
    res = await db.execute(stmt)
    rows = res.all()

    # Group by subject
    grouped: dict[str, list[tuple[ExamSubmission, Exam]]] = {}
    for sub, exam in rows:
        grouped.setdefault(exam.subject, []).append((sub, exam))

    subject_breakdowns: list[SubjectAcademicBreakdown] = []

    for subj_name, items in grouped.items():
        history: list[ExamHistoryDetail] = []
        for sub, exam in items:
            tot = exam.total_marks or 100.0
            obt = sub.marks_obtained if sub.marks_obtained is not None else 0.0
            pct = sub.percentage if sub.percentage is not None else round((obt / tot) * 100.0, 1) if tot > 0 else 0.0
            grade = calculate_cbse_grade(pct)
            date_str = getattr(exam, "exam_date", None)
            if not date_str and sub.submitted_at:
                date_str = sub.submitted_at.strftime("%Y-%m-%d")
            if not date_str:
                date_str = "2026-09-20"

            history.append(ExamHistoryDetail(
                id=sub.id,
                exam_title=exam.title,
                term=exam.term or "Term 1",
                exam_date=str(date_str),
                marks_obtained=obt,
                total_marks=tot,
                percentage=pct,
                grade=grade,
                status=sub.status.capitalize() if sub.status else "Graded",
                teacher_remarks=sub.teacher_feedback or "Demonstrates solid mastery of subject matter."
            ))

        if history:
            avg_pct = round(sum(h.percentage for h in history) / len(history), 1)
            avg_marks = round((avg_pct / 100.0) * 100.0, 1)
            overall_subj_grade = calculate_cbse_grade(avg_pct)
            latest = history[-1]
            teacher = SUBJECT_TEACHER_MAP.get(subj_name, "Senior Faculty")

            subject_breakdowns.append(SubjectAcademicBreakdown(
                subject=subj_name,
                average_marks=avg_marks,
                max_marks=100.0,
                latest_marks=latest.marks_obtained,
                latest_exam_title=latest.exam_title,
                grade=overall_subj_grade,
                teacher=teacher,
                exams_count=len(history),
                exam_history=history
            ))

    # Fallback if no submissions found in DB
    if not subject_breakdowns:
        default_subjects = [
            ("English Reading & Phonics", "Ms. Priya Nair", 96.0),
            ("Junior Mathematics", "Mrs. Kavitha Reddy", 94.0),
            ("Environmental Studies (EVS)", "Ms. Priya Nair", 92.0),
            ("Creative Arts & Expression", "Mrs. Shalini Sen", 98.0),
            ("Hindi Course", "Mrs. Meenakshi Sundaram", 88.0),
            ("General Knowledge & Values", "Ms. Priya Nair", 95.0)
        ] if is_junior_tier else [
            ("Mathematics", "Mrs. Ananya Verma", 86.5),
            ("Science (PCB)", "Dr. K. Raman", 89.0),
            ("English Communicative", "Ms. Shweta Iyer", 84.5),
            ("Social Science", "Mr. P. Roy", 85.0),
            ("Hindi Course-B", "Mrs. M. Sharma", 88.0),
            ("Information Technology", "Mr. Rajesh K", 92.0)
        ]

        for s_name, teacher, base_val in default_subjects:
            ut1 = round(base_val - 4.0, 1)
            mid = round(base_val, 1)
            ut2 = round(base_val + 3.0, 1)
            history = [
                ExamHistoryDetail(
                    id=101,
                    exam_title=f"{s_name} - Unit Test 1 (Periodic Assessment I)",
                    term="Term 1",
                    exam_date="2026-07-20",
                    marks_obtained=round((ut1 / 100.0) * 50.0, 1),
                    total_marks=50.0,
                    percentage=ut1,
                    grade=calculate_cbse_grade(ut1),
                    status="Graded",
                    teacher_remarks="Good foundational conceptual understanding."
                ),
                ExamHistoryDetail(
                    id=102,
                    exam_title=f"{s_name} - Mid-Term Examination (Half Yearly)",
                    term="Term 1",
                    exam_date="2026-09-22",
                    marks_obtained=mid,
                    total_marks=100.0,
                    percentage=mid,
                    grade=calculate_cbse_grade(mid),
                    status="Graded",
                    teacher_remarks="Well organized answers and clean presentation."
                ),
                ExamHistoryDetail(
                    id=103,
                    exam_title=f"{s_name} - Unit Test 2 (Periodic Assessment II)",
                    term="Term 2",
                    exam_date="2026-11-15",
                    marks_obtained=round((ut2 / 100.0) * 50.0, 1),
                    total_marks=50.0,
                    percentage=ut2,
                    grade=calculate_cbse_grade(ut2),
                    status="Graded",
                    teacher_remarks="High retention of key concepts and strong application."
                )
            ]
            avg_pct = round((ut1 + mid + ut2) / 3.0, 1)
            subject_breakdowns.append(SubjectAcademicBreakdown(
                subject=s_name,
                average_marks=avg_pct,
                max_marks=100.0,
                latest_marks=history[-1].marks_obtained,
                latest_exam_title=history[-1].exam_title,
                grade=calculate_cbse_grade(avg_pct),
                teacher=teacher,
                exams_count=3,
                exam_history=history
            ))

    total_subs = len(subject_breakdowns)
    overall_percentage = round(sum(s.average_marks for s in subject_breakdowns) / total_subs, 1) if total_subs > 0 else 0.0
    overall_grade = calculate_cbse_grade(overall_percentage)

    if overall_percentage >= 90.0:
        badge = f"Star Performer ({overall_percentage}%) • Grade {overall_grade}"
    elif overall_percentage >= 80.0:
        badge = f"Academic Distinction ({overall_percentage}%) • Grade {overall_grade}"
    elif overall_percentage >= 70.0:
        badge = f"First Class Standing ({overall_percentage}%) • Grade {overall_grade}"
    else:
        badge = f"Standard Progress ({overall_percentage}%) • Grade {overall_grade}"

    return StudentAcademicBreakdownResponse(
        student_id=student.id,
        student_name=student.name,
        class_name=student.class_name,
        section=student.section,
        academic_year="2025-2026",
        overall_percentage=overall_percentage,
        overall_grade=overall_grade,
        performance_badge=badge,
        subjects=subject_breakdowns
    )

@router.get("/{student_id}/academic-breakdown", response_model=StudentAcademicBreakdownResponse)
async def get_student_academic_breakdown_slug(student_id: int, db: AsyncSession = Depends(get_db)):
    return await _build_academic_breakdown(student_id, db)

@router.get("/academic-breakdown/{student_id}", response_model=StudentAcademicBreakdownResponse)
async def get_student_academic_breakdown(student_id: int, db: AsyncSession = Depends(get_db)):
    return await _build_academic_breakdown(student_id, db)


