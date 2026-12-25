import datetime

from sqlalchemy import Column, Integer, String, Boolean, DateTime, Float, Text, ForeignKey, Index, UniqueConstraint, CheckConstraint

from sqlalchemy.orm import relationship

from app.core.database import Base



class User(Base):

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)

    name = Column(String(100), nullable=False)

    username = Column(String(100), unique=True, index=True, nullable=True)

    email = Column(String(120), unique=True, index=True, nullable=False)

    role = Column(String(50), nullable=False)  # admin, coordinators, teacher, parent, student

    school_code = Column(String(50), default="EDU-GLOBAL-360")

    password = Column(String(120), default="Password123")

    avatar = Column(String(255), nullable=True)

    phone = Column(String(20), nullable=True)



class Student(Base):

    __tablename__ = "students"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    parent_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)

    name = Column(String(100), nullable=False)

    roll_no = Column(String(20), nullable=False)

    class_name = Column(String(20), nullable=False)  # e.g., "Class 8"

    section = Column(String(10), nullable=False)     # e.g., "B"

    admission_no = Column(String(30), unique=True, nullable=False)

    guardian_name = Column(String(100), nullable=False)

    guardian_phone = Column(String(20), nullable=False)

    guardian_email = Column(String(120), nullable=False)

    attendance_pct = Column(Float, default=92.5)

    bus_route_id = Column(Integer, nullable=True)

    academic_average_pct = Column(Float, default=78.4)

    status = Column(String(20), default="Active")

    admission_date = Column(String(30), default="2026-11-01", nullable=True)

    grade_tier = Column(String(20), default="secondary")  # 'k5' or 'secondary'

    age = Column(Integer, default=14, nullable=True)

    avatar_character_url = Column(String(255), nullable=True)

    backlog_count = Column(Integer, default=0)

    total_assigned = Column(Integer, default=0)

    on_time_count = Column(Integer, default=0)

    secondary_details = Column(Text, nullable=True)  # JSON object storing secondary emergency contact, hobbies, career, language, diet



def determine_grade_tier(class_name: str) -> str:

    """Helper to classify student grade tier into 'k5' or 'secondary'."""

    if not class_name:

        return "secondary"

    lower = class_name.lower().strip()

    k5_keywords = ["nursery", "lkg", "ukg", "kg", "prep", "kindergarten", "primary", "junior"]

    for kw in k5_keywords:

        if kw in lower:

            return "k5"

    import re

    match = re.search(r'\b(?:class|grade)?\s*([0-9]+)\b', lower)

    if match:

        val = int(match.group(1))

        if 1 <= val <= 5:

            return "k5"

        elif val > 5:

            return "secondary"

    return "secondary"



class OfficialDocument(Base):

    __tablename__ = "official_documents"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)

    title = Column(String(150), nullable=False)

    doc_type = Column(String(50), nullable=False)  # Bonafide, Transfer Certificate, Marks Card, Birth Certificate

    file_url = Column(String(255), nullable=False)

    is_official = Column(Boolean, default=True)

    uploaded_by_role = Column(String(50), default="admin")  # STRICT: only admin can modify

    upload_date = Column(DateTime, default=datetime.datetime.utcnow)

    status = Column(String(50), default="Verified")

    verified_stamp = Column(String(100), default="EDU360 Official Seal")



class TriageAlert(Base):

    __tablename__ = "triage_alerts"

    id = Column(Integer, primary_key=True, index=True)

    level = Column(String(10), nullable=False)  # red, orange, green

    category = Column(String(50), nullable=False)  # attendance, fees, academics, operations

    title = Column(String(200), nullable=False)

    description = Column(Text, nullable=False)

    count_affected = Column(Integer, default=0)

    action_label = Column(String(100), nullable=False)

    action_endpoint = Column(String(100), nullable=False)

    resolved = Column(Boolean, default=False)

    resolution_note = Column(Text, nullable=True)

    assigned_task_id = Column(Integer, nullable=True, index=True)

    assigned_to_role = Column(String(60), nullable=True)

    assigned_instruction = Column(Text, nullable=True)

    source_role = Column(String(60), nullable=True)

    escalation_type = Column(String(80), nullable=True)

    entity_ref = Column(String(120), nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    __table_args__ = (
        Index("ix_triage_alerts_resolved_level", "resolved", "level"),
    )



class AdminTask(Base):

    __tablename__ = "admin_tasks"

    id = Column(Integer, primary_key=True, index=True)

    title = Column(String(200), nullable=False)

    description = Column(Text, nullable=True)

    category = Column(String(20), default="urgent")  # urgent, upcoming

    domain = Column(String(50), default="academic", index=True)  # academic, exam, transport, inventory, admissions, finance, executive

    due_date = Column(String(50), nullable=False)

    assigned_to = Column(String(100), nullable=False)

    assigned_to_role = Column(String(50), nullable=True)

    created_by_name = Column(String(100), default="Administrator")

    created_by_role = Column(String(50), default="admin")

    status = Column(String(30), default="Pending", index=True)  # Pending, In Progress, Pending Review, Completed

    priority = Column(String(20), default="High", index=True)  # Low, Medium, High, Critical

    sla_hours = Column(Integer, default=48)

    is_auto_generated = Column(Boolean, default=False)

    trigger_event = Column(String(100), nullable=True)

    is_escalated = Column(Boolean, default=False)

    escalation_reason = Column(String(255), nullable=True)

    completion_proof_url = Column(String(255), nullable=True)

    submission_notes = Column(Text, nullable=True)

    submitted_at = Column(DateTime, nullable=True)

    approved_by = Column(String(100), nullable=True)

    approved_at = Column(DateTime, nullable=True)

    rejection_reason = Column(Text, nullable=True)

    is_admin_override = Column(Boolean, default=False)

    admin_override_reason = Column(String(255), nullable=True)

    relief_requested = Column(Boolean, default=False)

    relief_reason = Column(String(100), nullable=True)

    relief_justification = Column(Text, nullable=True)

    suggested_peer_teacher = Column(String(100), nullable=True)

    task_type = Column(String(50), nullable=True)

    escalated_at = Column(DateTime, nullable=True)

    resolved_at = Column(DateTime, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)



    __table_args__ = (

        Index("ix_admin_tasks_status_escalated", "status", "is_escalated"),

        Index("ix_admin_tasks_assignee_status", "assigned_to", "status"),

    )



class AdmissionEnquiry(Base):

    __tablename__ = "admission_enquiries"

    id = Column(Integer, primary_key=True, index=True)

    student_name = Column(String(100), nullable=False)

    parent_name = Column(String(100), nullable=False)

    email = Column(String(120), nullable=False)

    phone = Column(String(20), nullable=False)

    target_grade = Column(String(20), nullable=False)

    stage = Column(String(30), default="new")  # new, followup, visit, converted, dropped

    lead_temperature = Column(String(20), default="warm")  # hot, warm, cold

    source = Column(String(50), default="Website")  # Website, Social Media Ad, Parent Referral, Direct Call

    doc_report_card = Column(Boolean, default=False)

    doc_birth_cert = Column(Boolean, default=False)

    doc_transfer_cert = Column(Boolean, default=False)

    chat_transcript = Column(Text, nullable=True)  # JSON or text transcript

    notes = Column(Text, nullable=True)

    next_followup_date = Column(String(50), nullable=True)

    drop_reason = Column(String(100), nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class AdmissionFollowup(Base):

    __tablename__ = "admission_followups"

    id = Column(Integer, primary_key=True, index=True)
    enquiry_id = Column(Integer, ForeignKey("admission_enquiries.id", ondelete="CASCADE"), nullable=False, index=True)
    scheduled_date = Column(String(20), nullable=False)
    scheduled_time = Column(String(10), nullable=False, default="10:00")
    scheduled_at = Column(DateTime, nullable=False, index=True)
    reminder_note = Column(Text, nullable=True)
    status = Column(String(20), default="Scheduled", index=True)  # Scheduled, Pending, Completed
    outcome_status = Column(String(20), nullable=True)  # Active, Passive
    call_notes = Column(Text, nullable=True)
    completed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)



class Event(Base):

    __tablename__ = "events"

    id = Column(Integer, primary_key=True, index=True)

    title = Column(String(150), nullable=False)

    date = Column(String(50), nullable=False)

    location = Column(String(150), nullable=False)

    description = Column(Text, nullable=False)

    banner_url = Column(String(255), nullable=True)

    status = Column(String(30), default="Upcoming")



class EventStaffAssignment(Base):

    __tablename__ = "event_staff_assignments"

    id = Column(Integer, primary_key=True, index=True)

    event_id = Column(Integer, ForeignKey("events.id"), nullable=False)

    staff_id = Column(Integer, nullable=False)

    staff_name = Column(String(100), nullable=False)

    committee_role = Column(String(100), nullable=False)

    student_volunteers = Column(Text, nullable=True)  # JSON list of names



class VendorEquipment(Base):

    __tablename__ = "vendor_equipments"

    id = Column(Integer, primary_key=True, index=True)

    event_id = Column(Integer, ForeignKey("events.id"), nullable=False)

    equipment_name = Column(String(120), nullable=False)

    vendor_name = Column(String(100), nullable=False)

    vendor_phone = Column(String(30), nullable=False)

    status = Column(String(30), default="Delivered")  # Ordered, Delivered, Returned

    handover_timestamp = Column(String(60), nullable=True)

    returned_timestamp = Column(String(60), nullable=True)

    notes = Column(Text, nullable=True)



class ExitClearance(Base):

    __tablename__ = "exit_clearances"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)

    student_name = Column(String(100), nullable=False)

    class_name = Column(String(20), nullable=False)

    fee_cleared = Column(Boolean, default=True)

    library_cleared = Column(Boolean, default=True)

    inventory_cleared = Column(Boolean, default=True)

    tc_ready = Column(Boolean, default=True)

    digital_parent_approved = Column(Boolean, default=False)

    digital_approval_timestamp = Column(String(50), nullable=True)

    physical_scan_url = Column(String(255), nullable=True)

    physical_sign_verified = Column(Boolean, default=False)

    status = Column(String(100), default="Pending Signatures")



class LiveClass(Base):

    __tablename__ = "live_classes"

    id = Column(Integer, primary_key=True, index=True)

    title = Column(String(150), nullable=False)

    subject = Column(String(50), nullable=False)

    class_name = Column(String(30), nullable=False)

    teacher_id = Column(Integer, nullable=False)

    teacher_name = Column(String(100), nullable=False)

    scheduled_time = Column(String(50), nullable=False)

    duration_mins = Column(Integer, default=45)

    status = Column(String(20), default="live")  # upcoming, live, completed

    meet_url = Column(String(255), nullable=True)

    started_at = Column(DateTime, default=datetime.datetime.utcnow)



class AttendanceRecord(Base):

    __tablename__ = "attendance_records"

    __table_args__ = (

        Index("ix_attendance_student_date", "student_id", "date"),

    )

    id = Column(Integer, primary_key=True, index=True)

    class_id = Column(Integer, ForeignKey("live_classes.id"), nullable=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)

    student_name = Column(String(100), nullable=False)

    join_timestamp = Column(String(50), nullable=True)

    minutes_late = Column(Float, default=0.0)

    status = Column(String(20), default="Present")  # Present, Late, Absent, Leave

    teacher_override = Column(Boolean, default=False)

    admin_override = Column(Boolean, default=False)

    override_by_role = Column(String(20), default="NONE")  # NONE, TEACHER, ADMIN

    date = Column(String(30), nullable=False)



class Homework(Base):

    __tablename__ = "homeworks"

    id = Column(Integer, primary_key=True, index=True)

    title = Column(String(150), nullable=False)

    subject = Column(String(50), nullable=False)

    class_name = Column(String(30), nullable=False)

    description = Column(Text, nullable=False)

    task_type = Column(String(20), default="DAILY_HOMEWORK")  # DAILY_HOMEWORK, ASSIGNMENT

    due_date = Column(String(50), nullable=False)

    due_time = Column(String(50), default="17:00")

    status = Column(String(20), default="PENDING")  # PENDING, SUBMITTED, GRADED, BACKLOG

    assigned_date = Column(String(50), nullable=True)

    teacher_id = Column(Integer, nullable=False)

    teacher_name = Column(String(100), nullable=False)

    max_marks = Column(Integer, default=20)

    resource_url = Column(String(255), nullable=True)

    weightage = Column(String(50), nullable=True)

    progress_pct = Column(Float, default=0.0)



class HomeworkSubmission(Base):

    __tablename__ = "homework_submissions"

    id = Column(Integer, primary_key=True, index=True)

    homework_id = Column(Integer, ForeignKey("homeworks.id"), nullable=False, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)

    student_name = Column(String(100), nullable=False)

    original_file_url = Column(String(255), nullable=False)

    annotated_file_url = Column(String(255), nullable=True)

    annotations_json = Column(Text, nullable=True)  # Canvas drawings, ticks, texts

    marks_obtained = Column(Float, nullable=True)

    teacher_remarks = Column(Text, nullable=True)

    status = Column(String(20), default="submitted", index=True)  # submitted, graded, pending, backlog

    submitted_at = Column(DateTime, default=datetime.datetime.utcnow)

    graded_at = Column(DateTime, nullable=True)

    late_submission = Column(Boolean, default=False)

    is_backlog = Column(Boolean, default=False)



class FocusTable(Base):

    __tablename__ = "focus_tables"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)

    student_name = Column(String(100), nullable=False)

    subject = Column(String(50), nullable=False)

    weak_concept = Column(String(150), nullable=False)

    current_score_pct = Column(Float, nullable=False)

    target_score_pct = Column(Float, default=80.0)

    revision_plan_json = Column(Text, nullable=False)  # 4-day plan with steps

    teacher_action = Column(Text, nullable=False)

    parent_check_completed = Column(Boolean, default=False)

    status = Column(String(30), default="in_progress")  # in_progress, needs_parent_check, mastered

    backlog_count = Column(Integer, default=0)

    academic_compliance_json = Column(Text, nullable=True)

    updated_at = Column(DateTime, default=datetime.datetime.utcnow)



class BacklogEvent(Base):

    __tablename__ = "backlog_events"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)

    homework_id = Column(Integer, ForeignKey("homeworks.id"), nullable=False, index=True)

    focus_table_id = Column(Integer, ForeignKey("focus_tables.id"), nullable=True, index=True)

    evidence_code = Column(String(50), nullable=False)  # e.g., "#EVD-BKLOG-884"

    subject = Column(String(50), nullable=False)

    title = Column(String(150), nullable=False)

    task_type = Column(String(20), default="DAILY_HOMEWORK")  # DAILY_HOMEWORK or ASSIGNMENT

    due_date = Column(String(50), nullable=False)

    due_time = Column(String(50), nullable=False)

    status = Column(String(30), default="UNRESOLVED")  # UNRESOLVED, LATE_SUBMITTED, RESOLVED

    detected_at = Column(DateTime, default=datetime.datetime.utcnow)

    resolved_at = Column(DateTime, nullable=True)

    late_submission = Column(Boolean, default=False)

    teacher_name = Column(String(100), nullable=True)

    notes = Column(Text, nullable=True)



class LeaveRequest(Base):

    __tablename__ = "leave_requests"

    __table_args__ = (
        Index("ix_leave_status_applied", "status", "applied_at"),
        Index("ix_leave_student_status_applied", "student_id", "status", "applied_at"),
    )

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)

    student_name = Column(String(100), nullable=False)

    parent_name = Column(String(100), nullable=False)

    from_date = Column(String(30), nullable=False)

    to_date = Column(String(30), nullable=False)

    reason = Column(Text, nullable=False)

    status = Column(String(20), default="Pending", index=True)  # Pending, Approved, Rejected

    teacher_notes = Column(Text, nullable=True)

    admin_notes = Column(Text, nullable=True)

    is_admin_override = Column(Boolean, default=False)

    overridden_at = Column(DateTime, nullable=True)

    overridden_by = Column(String(100), nullable=True)

    is_medical = Column(Boolean, default=False)

    attachment_url = Column(Text, nullable=True)

    attachment_name = Column(String(255), nullable=True)

    approval_stage = Column(String(50), default="Submitted")

    applied_at = Column(DateTime, default=datetime.datetime.utcnow)



class FeeMilestone(Base):

    __tablename__ = "fee_milestones"

    __table_args__ = (

        Index("ix_fee_milestones_student_status", "student_id", "status"),

    )

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)

    title = Column(String(100), nullable=False)

    amount = Column(Float, nullable=False)

    due_date = Column(String(30), nullable=False)

    status = Column(String(20), default="Upcoming")  # Paid, Overdue, Upcoming

    receipt_no = Column(String(50), nullable=True)

    paid_at = Column(String(50), nullable=True)

    payment_method = Column(String(30), nullable=True)


class FeeStructure(Base):
    __tablename__ = "fee_structures"

    id = Column(Integer, primary_key=True, index=True)
    class_name = Column(String(50), nullable=False, unique=True, index=True)
    academic_year = Column(String(20), default="2026-2027")
    tuition_fee = Column(Float, default=70000.0)
    term1_amount = Column(Float, default=35000.0)
    term1_due_date = Column(String(30), default="15 Jul 2026")
    term2_amount = Column(Float, default=35000.0)
    term2_due_date = Column(String(30), default="25 Oct 2026")
    lms_digital_fee = Column(Float, default=14500.0)
    lab_library_fee = Column(Float, default=12000.0)
    activity_fee = Column(Float, default=5000.0)
    total_annual_fee = Column(Float, default=136500.0)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class BusRoute(Base):

    __tablename__ = "bus_routes"

    id = Column(Integer, primary_key=True, index=True)

    route_number = Column(String(20), nullable=False)

    driver_name = Column(String(100), nullable=False)

    driver_phone = Column(String(30), nullable=False)

    vehicle_no = Column(String(30), nullable=False)

    stops_json = Column(Text, nullable=False)  # list of stops with lat, lng, name, eta

    current_stop_idx = Column(Integer, default=2)

    live_status = Column(String(50), default="On Route - Moving smoothly")

    eta_mins = Column(Integer, default=8)

    route_name = Column(String(120), default="Campus Shuttle")

    capacity = Column(Integer, default=50)

    speed_kmh = Column(Integer, default=35)

    rto_fitness_days = Column(Integer, default=120)

    insurance_expiry = Column(String(30), nullable=True)

    vehicle_status = Column(String(30), default="On Route")

    monthly_fee = Column(Float, default=2500.0)



class StudentPortfolio(Base):

    __tablename__ = "student_portfolios"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)

    category = Column(String(30), nullable=False)  # participation, achievement

    title = Column(String(150), nullable=False)

    event_name = Column(String(150), nullable=False)

    date = Column(String(30), nullable=False)

    proof_url = Column(String(255), nullable=True)

    verified_by_school = Column(Boolean, default=True)

    description = Column(Text, nullable=True)



class ClassRecording(Base):

    __tablename__ = "class_recordings"

    id = Column(Integer, primary_key=True, index=True)

    title = Column(String(150), nullable=False)

    subject = Column(String(50), nullable=False)

    chapter = Column(String(100), nullable=False)

    teacher_name = Column(String(100), nullable=False)

    duration = Column(String(20), nullable=False)

    video_url = Column(String(255), nullable=False)

    thumbnail = Column(String(255), nullable=True)

    date = Column(String(30), nullable=False)





class StaffMember(Base):

    __tablename__ = "staff_members"

    id = Column(Integer, primary_key=True, index=True)

    name = Column(String(100), nullable=False)

    role = Column(String(50), nullable=False)  # Teacher, Admin, Lab Assistant, Transport

    department = Column(String(50), nullable=False)

    email = Column(String(120), nullable=False)

    phone = Column(String(30), nullable=False)

    attendance_status = Column(String(20), default="Present")

    salary_slip_ready = Column(Boolean, default=True)



class StudentGamification(Base):

    __tablename__ = "student_gamifications"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), unique=True, nullable=False)

    level = Column(Integer, default=1)  # e.g., Level 3

    level_title = Column(String(50), default="Junior Explorer")  # e.g., "Explorer", "Star Voyager"

    xp_points = Column(Integer, default=0)

    total_stars = Column(Integer, default=0)

    attendance_streak_days = Column(Integer, default=1)  # 7-Day fire streak

    sound_effects_enabled = Column(Boolean, default=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)



class DailyQuest(Base):

    __tablename__ = "daily_quests"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)

    title = Column(String(150), nullable=False)  # e.g. "Count & Color 10 Stars in Chapter 2 Workbook"

    subject = Column(String(50), nullable=False)  # Math, English, Art

    xp_reward = Column(Integer, default=25)

    stars_reward = Column(Integer, default=50)

    status = Column(String(30), default="active")  # active, submitted, completed

    teacher_reaction = Column(String(100), default="Super Star! ⭐ - Ms. Priya")

    proof_image_url = Column(String(255), nullable=True)

    due_date = Column(String(50), nullable=False)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)



class MagicBoosterChest(Base):

    __tablename__ = "magic_booster_chests"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)

    concept_title = Column(String(100), nullable=False)  # "Number Counting & Phonics"

    day_number = Column(Integer, nullable=False)  # 1, 2, 3, 4

    day_task_title = Column(String(150), nullable=False)

    status = Column(String(30), default="locked")  # completed_claimed, ready_to_open, locked

    chest_stars = Column(Integer, default=30)

    parent_signed = Column(Boolean, default=False)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)



class PTMEvent(Base):

    __tablename__ = "ptm_events"

    id = Column(Integer, primary_key=True, index=True)

    title = Column(String(150), nullable=False)

    academic_term = Column(String(50), default="Term 1")

    start_date = Column(String(30), nullable=False)

    end_date = Column(String(30), nullable=False)

    start_time = Column(String(20), default="09:00 AM")

    end_time = Column(String(20), default="01:00 PM")

    slot_duration_mins = Column(Integer, default=10)

    target_classes = Column(Text, nullable=False)  # JSON string list

    status = Column(String(30), default="Open_For_Parents")

    created_by_name = Column(String(100), default="Academic Coordinator")

    created_at = Column(DateTime, default=datetime.datetime.utcnow)



class PTMSlot(Base):

    __tablename__ = "ptm_slots"

    id = Column(String(50), primary_key=True, index=True)

    event_id = Column(String(50), default="ptm-conf-2026-term1", index=True)

    teacher_id = Column(String(50), default="ananya", index=True)

    start_time = Column(String(30), nullable=False)

    end_time = Column(String(30), nullable=False)

    status = Column(String(30), default="AVAILABLE", index=True)

    interaction_scope = Column(String(50), default="HOMEROOM_CLASS")

    booked_student_id = Column(Integer, nullable=True, index=True)

    booked_student_name = Column(String(100), nullable=True)

    booked_class = Column(String(30), nullable=True)

    booked_parent_id = Column(String(100), nullable=True)

    booked_parent_name = Column(String(100), nullable=True)

    subject_name = Column(String(50), nullable=True)

    is_sibling_combo = Column(Boolean, default=False)

    sibling_student_id = Column(Integer, nullable=True)

    sibling_student_name = Column(String(100), nullable=True)

    meeting_url = Column(String(255), nullable=True)

    focus_table_agenda = Column(Text, nullable=True)

    cancellation_reason = Column(Text, nullable=True)

    cancelled_by = Column(String(50), nullable=True)

    cancelled_at = Column(String(50), nullable=True)

    # Faculty Attendance & Completion Governance
    teacher_attended = Column(Boolean, default=False, index=True)

    parent_attended = Column(Boolean, default=False, index=True)

    attendance_status = Column(String(30), default="SCHEDULED", index=True)  # SCHEDULED, COMPLETED, TEACHER_ABSENT, PARENT_NO_SHOW

    meeting_notes = Column(Text, nullable=True)

    completed_at = Column(DateTime, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)



class ExamSyncRequest(Base):
    """
    Inter-Coordinator consultation & alignment request between
    Academic Coordinator (Prof. Rajeshwari Nair) and Exam Coordinator (Dr. Hemanth Sen).
    Used to align syllabus completion deadlines with scheduled exam dates.
    """
    __tablename__ = "exam_sync_requests"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(150), nullable=False)
    class_name = Column(String(32), nullable=False, index=True)  # e.g. "Class 9-A"
    subject = Column(String(64), nullable=False, index=True)     # e.g. "Physics"
    curriculum_lag_units = Column(Integer, default=2)
    current_completion_pct = Column(Float, default=40.0)
    proposed_resolution = Column(String(50), default="POSTPONE_EXAM")  # POSTPONE_EXAM, TRIM_SYLLABUS_CUTOFF, EXTRA_REMEDIAL
    notes = Column(Text, nullable=True)
    status = Column(String(30), default="PENDING_MEETING", index=True)  # PENDING_MEETING, SYNC_SCHEDULED, RESOLVED, REJECTED
    requested_by_name = Column(String(100), default="Prof. Rajeshwari Nair")
    requested_by_role = Column(String(50), default="academic_coordinator")
    meeting_date = Column(String(50), nullable=True)  # e.g. "Tomorrow, 03:00 PM"
    meeting_venue = Column(String(100), default="Exam Cell Conference / Virtual Room A")
    resolution_notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    resolved_at = Column(DateTime, nullable=True)



class ParentTeacherNote(Base):

    __tablename__ = "parent_teacher_notes"

    __table_args__ = (
        Index("idx_ptn_student_id", "student_id"),
        Index("idx_ptn_teacher_id", "teacher_id"),
        Index("idx_ptn_parent_id", "parent_id"),
        Index("idx_ptn_scope", "interaction_scope"),
    )

    id = Column(String(100), primary_key=True, index=True)

    interaction_scope = Column(String(50), nullable=False, default="HOMEROOM_CLASS")

    student_id = Column(Integer, nullable=False, index=True)

    student_name = Column(String(100), nullable=False)

    student_class = Column(String(30), nullable=False)

    parent_id = Column(String(100), nullable=False, index=True)

    parent_name = Column(String(100), nullable=False)

    parent_phone = Column(String(30), nullable=True)

    teacher_id = Column(String(50), nullable=False, index=True)

    teacher_name = Column(String(100), nullable=False)

    subject_id = Column(String(50), nullable=True)

    subject_name = Column(String(100), nullable=True)

    homeroom_teacher_id = Column(String(50), nullable=True, default="ananya")

    note_type = Column(String(50), nullable=False)

    content = Column(Text, nullable=False)

    created_at = Column(String(50), nullable=False)

    is_focus_table_evidence = Column(Boolean, default=False)

    focus_concept_tag = Column(String(255), nullable=True)

    recorded_at = Column(DateTime, default=datetime.datetime.utcnow)



class SubstitutionSlot(Base):

    __tablename__ = "substitution_slots"

    __table_args__ = (
        Index("idx_sub_slot_status", "status"),
        Index("idx_sub_slot_period", "date", "period_number"),
        Index("idx_sub_slot_teacher", "absent_teacher_id"),
        Index("idx_sub_slot_substitute", "substitute_teacher_id"),
    )

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)

    absent_teacher_id = Column(Integer, nullable=False, index=True)

    absent_teacher_name = Column(String(100), nullable=False)

    absent_reason = Column(String(255), nullable=False)

    date = Column(String(50), nullable=False)

    period_number = Column(Integer, nullable=False)

    time_slot = Column(String(50), nullable=False)

    class_name = Column(String(50), nullable=False)

    subject = Column(String(100), nullable=False)

    substitute_teacher_id = Column(Integer, nullable=True, index=True)

    substitute_teacher_name = Column(String(100), nullable=True)

    status = Column(String(30), default="Unassigned", index=True)

    priority = Column(String(20), default="High")

    notes = Column(Text, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)



class ProctorTelemetryLog(Base):

    __tablename__ = "proctor_telemetry_logs"

    __table_args__ = (
        Index("idx_proctor_telemetry_cand_time", "candidate_id", "created_at"),
    )

    id = Column(Integer, primary_key=True, index=True)

    candidate_id = Column(Integer, nullable=False, index=True)

    candidate_name = Column(String(100), nullable=False)

    roll_no = Column(String(30), nullable=True)

    room_id = Column(String(50), default="ROOM-A")

    anomaly_type = Column(String(100), nullable=False)

    confidence = Column(Float, default=0.90)

    strikes = Column(Integer, default=1)

    status = Column(String(30), default="warning")

    suspicion_score = Column(Float, default=25.0)

    invigilator_notes = Column(Text, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)



# =========================================================================

# EXAMS, DESCRIPTIVE PAPER SUBMISSIONS & REMEDIAL INTEGRATION

# =========================================================================



class Exam(Base):

    __tablename__ = "exams"

    id = Column(Integer, primary_key=True, index=True)

    title = Column(String(150), nullable=False)

    subject = Column(String(50), nullable=False, index=True)

    class_name = Column(String(20), nullable=False, index=True)

    section = Column(String(10), nullable=False)

    term = Column(String(50), default="Term 1")

    exam_type = Column(String(30), default="descriptive")  # descriptive, mcq, hybrid

    exam_mode = Column(String(30), default="MODE_CBT")  # MODE_CBT, MODE_HYBRID_SCAN

    duration_minutes = Column(Integer, default=60)

    question_paper_url = Column(String(500), nullable=True)

    strictness_profile = Column(String(30), default="STANDARD")  # LENIENT, STANDARD, STRICT

    total_marks = Column(Float, default=100.0)

    pass_marks = Column(Float, default=40.0)

    remedial_threshold_pct = Column(Float, default=70.0)

    exam_date = Column(String(30), nullable=False)

    is_published = Column(Boolean, default=False, index=True)

    published_at = Column(DateTime, nullable=True)

    is_moderated = Column(Boolean, default=False)

    moderated_at = Column(DateTime, nullable=True)

    is_locked = Column(Boolean, default=False)

    locked_at = Column(DateTime, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)



class ExamSubmission(Base):

    __tablename__ = "exam_submissions"

    __table_args__ = (

        UniqueConstraint("exam_id", "student_id", name="uq_exam_student_submission"),

    )

    id = Column(Integer, primary_key=True, index=True)

    exam_id = Column(Integer, ForeignKey("exams.id"), nullable=False, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)

    status = Column(String(30), default="pending")  # pending, submitted, graded

    paper_file_url = Column(Text, nullable=True)  # URL or data reference to handwritten paper

    paper_file_name = Column(String(255), nullable=True)

    submitted_at = Column(DateTime, nullable=True)

    marks_obtained = Column(Float, nullable=True)

    raw_marks = Column(Float, nullable=True)

    moderation_delta = Column(Float, default=0.0)

    grace_marks = Column(Float, default=0.0)

    moderation_reason = Column(Text, nullable=True)

    percentage = Column(Float, nullable=True, index=True)

    teacher_feedback = Column(Text, nullable=True)

    graded_at = Column(DateTime, nullable=True)

    graded_by_teacher_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class GradingModerationPolicy(Base):
    """Admin-configured class-tier grading scales, passing thresholds, and moderation guardrails."""

    __tablename__ = "grading_moderation_policies"

    id = Column(Integer, primary_key=True, index=True)
    class_group = Column(String(64), unique=True, nullable=False, index=True)
    pass_percentage = Column(Float, default=33.0, nullable=False)
    grading_scheme = Column(String(32), default="CBSE_A1_E", nullable=False)
    grading_scale_json = Column(Text, nullable=True)
    allow_grace_marks = Column(Boolean, default=True, nullable=False)
    max_grace_per_subject = Column(Integer, default=3, nullable=False)
    max_cohort_moderation_pct = Column(Float, default=5.0, nullable=False)
    require_admin_approval_above_pct = Column(Float, default=5.0, nullable=False)
    updated_by = Column(String(100), default="Administrator")
    updated_at = Column(DateTime, default=datetime.datetime.utcnow)



class RemedialSprint(Base):

    __tablename__ = "remedial_sprints"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)

    exam_id = Column(Integer, ForeignKey("exams.id"), nullable=True, index=True)

    subject = Column(String(50), nullable=False, index=True)

    exam_score_pct = Column(Float, nullable=False)

    current_day = Column(Integer, default=1)

    total_days = Column(Integer, default=7)

    status = Column(String(30), default="active", index=True)  # active, completed, needs_review, queued

    priority_rank = Column(Integer, default=1)  # 1 = highest deficit subject (lowest score)

    weak_concept = Column(String(150), nullable=False)

    diagnostic_summary = Column(Text, nullable=False)

    scanned_artifacts_json = Column(Text, nullable=True)  # JSON blob of exam + homework evidence

    plan_days_json = Column(Text, nullable=False)  # JSON array of the 7 days with problems, hints, rubrics

    submitted_file_json = Column(Text, nullable=True)

    ai_pre_verification_json = Column(Text, nullable=True)  # JSON: Gemini pre-evaluation of student rough work

    parent_name = Column(String(100), nullable=True)

    parent_phone = Column(String(30), nullable=True)

    parent_status = Column(String(50), default="Co-Tracking Active")

    teacher_verification_notes = Column(Text, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)



class WhatsAppDispatchLog(Base):

    __tablename__ = "whatsapp_dispatch_logs"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)

    parent_phone = Column(String(30), nullable=False)

    parent_name = Column(String(100), nullable=True)

    day_num = Column(Integer, default=1)

    message_body = Column(Text, nullable=False)

    delivery_status = Column(String(30), default="DELIVERED")  # QUEUED, SENT, DELIVERED, FAILED

    receipt_id = Column(String(60), unique=True, index=True)

    sent_at = Column(DateTime, default=datetime.datetime.utcnow)

    dispatch_channel = Column(String(50), default="WHATSAPP_CLOUD_GATEWAY")



# =========================================================================

# QUESTION PAPERS, EXAM SCHEDULES & CONSOLIDATED REPORT CARDS

# =========================================================================



class QuestionPaper(Base):

    __tablename__ = "question_papers"

    id = Column(Integer, primary_key=True, index=True)

    title = Column(String(150), nullable=False)

    subject = Column(String(50), nullable=False, index=True)

    class_name = Column(String(20), nullable=False, index=True)

    section = Column(String(10), default="All")

    term = Column(String(50), default="Term 1")

    blueprint_json = Column(Text, nullable=False)  # JSON: bloom_distribution, units_covered, total_marks

    draft_file_url = Column(Text, nullable=True)

    draft_file_name = Column(String(255), nullable=True)

    answer_key_url = Column(Text, nullable=True)

    status = Column(String(40), default="draft", index=True)  # draft, under_review, revision_requested, approved, sent_to_exam_cell, sealed_in_vault

    barcode_hash = Column(String(100), nullable=True)

    sealed_at = Column(DateTime, nullable=True)

    sealed_by = Column(String(100), nullable=True)

    revision_notes = Column(Text, nullable=True)

    due_date = Column(String(30), nullable=True)

    created_by_teacher_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)

    created_by_teacher_name = Column(String(100), nullable=True)

    reviewed_by_academic_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    handed_over_at = Column(DateTime, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)



class ExamSchedule(Base):

    __tablename__ = "exam_schedules"

    id = Column(Integer, primary_key=True, index=True)

    exam_id = Column(Integer, ForeignKey("exams.id"), nullable=True, index=True)

    title = Column(String(150), nullable=False)

    series_name = Column(String(150), nullable=True, index=True)

    batch_id = Column(String(100), nullable=True, index=True)

    schedule_type = Column(String(30), default="BATCH", index=True)

    subject = Column(String(50), nullable=False)

    class_name = Column(String(50), nullable=False)

    section = Column(String(20), default="B")

    exam_mode = Column(String(50), default="MODE_CBT")

    exam_date = Column(String(30), nullable=False, index=True)

    start_time = Column(String(20), default="09:00 AM")

    end_time = Column(String(20), default="12:00 PM")

    hall_name = Column(String(100), nullable=False)

    capacity = Column(Integer, default=80)

    chief_invigilator_name = Column(String(100), nullable=True)

    question_paper_id = Column(Integer, ForeignKey("question_papers.id"), nullable=True, index=True)

    question_paper_title = Column(String(150), nullable=True)

    status = Column(String(50), default="Scheduled")

    session_status = Column(String(30), default="SCHEDULED", index=True)  # SCHEDULED, LOBBY_OPEN, COMMENCED, CONCLUDED

    commenced_at = Column(DateTime, nullable=True)

    commenced_by = Column(String(100), nullable=True)

    concluded_at = Column(DateTime, nullable=True)

    academic_clearance = Column(Boolean, default=False, index=True)

    academic_clearance_notes = Column(Text, nullable=True)

    portion_locked = Column(Boolean, default=False)

    locked_portion_summary = Column(Text, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)



class ReportCard(Base):

    __tablename__ = "report_cards"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)

    student_name = Column(String(100), nullable=False)

    roll_no = Column(String(20), nullable=False)

    class_name = Column(String(20), nullable=False)

    section = Column(String(10), nullable=False)

    term = Column(String(50), default="Term 1")

    academic_year = Column(String(20), default="2025-2026")

    grades_grid_json = Column(Text, nullable=False)  # JSON map of subjects: score, max, grade, remarks

    total_marks_obtained = Column(Float, default=0.0)

    max_total_marks = Column(Float, default=500.0)

    overall_percentage = Column(Float, default=0.0)

    overall_grade = Column(String(10), default="B1")

    attendance_pct = Column(Float, default=90.0)

    ai_teacher_narrative = Column(Text, nullable=True)  # Gemini pedagogical growth feedback

    is_moderated = Column(Boolean, default=True)

    parent_signed_at = Column(DateTime, nullable=True)

    parent_signer_name = Column(String(100), nullable=True)

    parent_signature_hash = Column(String(64), nullable=True)

    parent_remarks = Column(Text, nullable=True)

    is_published = Column(Boolean, default=False, index=True)

    published_at = Column(DateTime, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)



class HallTicket(Base):

    __tablename__ = "hall_tickets"

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)

    ticket_number = Column(String(50), unique=True, index=True)

    series_name = Column(String(100), default="Term 1 Final 2026")

    is_released = Column(Boolean, default=True)

    released_at = Column(DateTime, default=datetime.datetime.utcnow)



class AbsenteeRecord(Base):
    __tablename__ = "absentee_records"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)
    schedule_id = Column(Integer, ForeignKey("exam_schedules.id"), nullable=True, index=True)
    subject = Column(String(50), nullable=False)
    reason = Column(String(150), default="Medical Leave")
    is_medically_excused = Column(Boolean, default=True)
    retest_scheduled = Column(Boolean, default=False)
    retest_date = Column(String(30), nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class ReExamRequest(Base):
    __tablename__ = "re_exam_requests"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id", ondelete="SET NULL"), nullable=True, index=True)
    student_name = Column(String(100), default="Aarav Sharma")
    class_name = Column(String(32), default="Class 8")
    section = Column(String(16), default="B")
    subject = Column(String(64), nullable=False)
    exam_name = Column(String(150), nullable=False)
    missed_date = Column(String(32), nullable=False)
    reason_category = Column(String(64), default="Medical Emergency")
    reason_details = Column(Text, nullable=False)
    document_name = Column(String(150), default="Medical_Certificate.pdf")
    document_url = Column(String(255), default="/samples/medical_certificate.pdf")
    parent_name = Column(String(100), default="Dr. Rajeev Sharma")
    parent_phone = Column(String(32), default="+91 98490 22114")
    status = Column(String(50), default="Pending Admin Review", index=True)  # Pending Admin Review, Approved by Admin, Rejected, Scheduled
    admin_remarks = Column(Text, nullable=True)
    requested_at = Column(String(50), nullable=True)
    resolved_at = Column(String(50), nullable=True)
    re_exam_date = Column(String(32), nullable=True)
    re_exam_time = Column(String(64), nullable=True)
    re_exam_venue = Column(String(100), nullable=True)
    coordinator_assigned = Column(String(100), nullable=True)
    schedule_id = Column(Integer, ForeignKey("exam_schedules.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)




class ExamCandidateAttempt(Base):

    __tablename__ = "exam_candidate_attempts"

    __table_args__ = (
        Index("idx_attempt_room_status", "livekit_room_id", "status"),
        Index("idx_attempt_exam_student", "exam_id", "student_id"),
    )

    id = Column(Integer, primary_key=True, index=True)

    exam_id = Column(Integer, ForeignKey("exams.id"), nullable=True, index=True)

    schedule_id = Column(Integer, ForeignKey("exam_schedules.id"), nullable=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)

    student_name = Column(String(100), nullable=False)

    roll_no = Column(String(30), nullable=False)

    class_name = Column(String(30), default="Class 8")

    section = Column(String(10), default="B")

    subject = Column(String(50), default="Mathematics")

    avatar = Column(String(255), nullable=True)

    status = Column(String(30), default="normal")  # normal, warning, critical, uploading, completed, paused, disqualified

    exam_mode = Column(String(30), default="MODE_CBT")  # MODE_CBT, MODE_HYBRID_SCAN

    suspicion_score = Column(Float, default=0.0)

    strikes = Column(Integer, default=0)

    tab_switches = Column(Integer, default=0)

    anomaly_type = Column(String(100), nullable=True)

    camera_active = Column(Boolean, default=False)

    is_paused = Column(Boolean, default=False)

    is_disqualified = Column(Boolean, default=False)

    is_nudged = Column(Boolean, default=False)

    nudge_message = Column(String(255), nullable=True)

    time_remaining_seconds = Column(Integer, default=3600)

    livekit_room_id = Column(String(100), default="VIRTUAL-EXAM-HALL-A")

    submission_content = Column(Text, nullable=True)

    script_pages_uploaded = Column(Integer, default=0)

    seal_verified = Column(Boolean, default=False)

    verification_seal_hash = Column(String(128), nullable=True)

    last_anomaly_time = Column(String(50), nullable=True)

    evaluated_marks = Column(Float, nullable=True)

    evaluator_remarks = Column(Text, nullable=True)

    submitted_at = Column(DateTime, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)



class ProctorAuditEvent(Base):

    __tablename__ = "proctor_audit_events"

    id = Column(Integer, primary_key=True, index=True)

    attempt_id = Column(Integer, nullable=True, index=True)

    candidate_id = Column(Integer, nullable=False, index=True)

    candidate_name = Column(String(100), nullable=False)

    roll_no = Column(String(30), nullable=True)

    room_id = Column(String(50), default="VIRTUAL-EXAM-HALL-A")

    event_type = Column(String(50), nullable=False)  # PHONE_DETECTED, MULTIPLE_FACES, ABSENCE, OFF_SCREEN_GAZE, AUDIO_ANOMALY, TAB_SWITCH, INTERCOM_CALL, PAUSE_EXAM, RESUME_EXAM, EVICT, NUDGE

    confidence = Column(Float, default=0.90)

    strike_assigned = Column(Boolean, default=False)

    suspicion_increment = Column(Float, default=0.0)

    invigilator_notes = Column(Text, nullable=True)

    logged_at = Column(DateTime, default=datetime.datetime.utcnow)



class Notification(Base):

    __tablename__ = "notifications"

    __table_args__ = (

        Index("ix_notifications_user_unread_sort", "recipient_user_id", "is_read", "id"),

        Index("ix_notifications_role_unread_sort", "recipient_role", "is_read", "id"),

        Index("ix_notifications_cleanup", "is_read", "created_at"),

    )

    id = Column(Integer, primary_key=True, index=True)

    recipient_user_id = Column(Integer, nullable=True, index=True)

    recipient_role = Column(String(50), nullable=True, index=True)

    sender_name = Column(String(100), nullable=False)

    sender_role = Column(String(50), nullable=False)

    title = Column(String(200), nullable=False)

    message = Column(Text, nullable=False)

    notification_type = Column(String(50), nullable=False)

    priority = Column(String(20), default="NORMAL")

    action_url = Column(String(255), nullable=True)

    metadata_json = Column(Text, nullable=True)

    is_read = Column(Boolean, default=False, index=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    read_at = Column(DateTime, nullable=True)





# =========================================================================

# FINANCE & ACCOUNTS COORDINATOR DOMAIN MODELS

# =========================================================================



class FeeDefaulter(Base):

    """Per-student overdue fee record with aging, reminder tracking, and waiver support."""

    __tablename__ = "fee_defaulters"

    __table_args__ = (

        Index("ix_fee_defaulter_admission_status", "is_admission_fee", "status"),

        Index("ix_fee_defaulter_aging_status", "days_overdue", "status"),

        CheckConstraint("amount_due >= 0", name="chk_fee_defaulter_amount_due_non_negative"),

        CheckConstraint("waiver_amount >= 0", name="chk_fee_defaulter_waiver_non_negative"),

    )

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=True, index=True)

    student_name = Column(String(100), nullable=False)

    class_name = Column(String(30), nullable=False)

    roll_no = Column(String(20), nullable=True)

    parent_name = Column(String(100), nullable=False)

    parent_phone = Column(String(20), nullable=False)

    milestone_title = Column(String(150), nullable=False)

    amount_due = Column(Float, nullable=False)

    days_overdue = Column(Integer, default=0, index=True)

    reminder_sent = Column(Boolean, default=False)

    reminder_count = Column(Integer, default=0)

    last_reminder_at = Column(DateTime, nullable=True)

    is_admission_fee = Column(Boolean, default=False, index=True)

    exam_clearance = Column(Boolean, default=False, index=True)

    # Waiver / concession

    waiver_amount = Column(Float, default=0.0)

    waiver_reason = Column(String(255), nullable=True)

    waiver_approved_by = Column(String(100), nullable=True)

    waiver_approved_at = Column(DateTime, nullable=True)

    # JSON list of partial payments: [{date, amount, method, utr}]

    payment_history_json = Column(Text, nullable=True)

    notes = Column(Text, nullable=True)

    status = Column(String(30), default="Overdue", index=True)  # Overdue, Partially Paid, Paid, Waived

    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)





class VendorInvoice(Base):

    """Institutional accounts-payable: vendor invoices awaiting authorization and wire transfer."""

    __tablename__ = "vendor_invoices"

    id = Column(Integer, primary_key=True, index=True)

    invoice_no = Column(String(50), unique=True, nullable=False)

    vendor_name = Column(String(150), nullable=False)

    vendor_category = Column(String(80), nullable=True)  # Fuel, Lab Supplies, Utilities, Catering, AV

    invoice_for = Column(String(255), nullable=False)

    amount = Column(Float, nullable=False)

    invoice_date = Column(String(50), nullable=False)

    due_date = Column(String(50), nullable=True)

    status = Column(String(50), default="Pending Approval", index=True)

    # Pending Approval | Audit Clearance Needed | Approved for Wire | Paid | Rejected

    authorized_by = Column(String(100), nullable=True)

    authorized_at = Column(DateTime, nullable=True)

    payment_utr = Column(String(100), nullable=True)

    paid_at = Column(DateTime, nullable=True)

    payment_mode = Column(String(50), nullable=True)  # NEFT, RTGS, Cheque, UPI

    notes = Column(Text, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)





class PaymentTransaction(Base):

    """Online payment gateway ledger: every UPI/NetBanking/Card inbound payment, with reconciliation state."""

    __tablename__ = "payment_transactions"

    id = Column(Integer, primary_key=True, index=True)

    utr_number = Column(String(100), unique=True, nullable=False)

    student_name = Column(String(100), nullable=False)

    class_name = Column(String(30), nullable=False)

    parent_name = Column(String(100), nullable=False)

    amount = Column(Float, nullable=False)

    payment_method = Column(String(50), nullable=False)  # UPI, NetBanking, Credit Card, Debit Card, NEFT, Cash

    bank_name = Column(String(100), nullable=True)

    milestone_title = Column(String(150), nullable=False)

    status = Column(String(30), default="Success", index=True)  # Success, Failed, Pending, Refunded

    transaction_date = Column(DateTime, default=datetime.datetime.utcnow, index=True)

    reconciled = Column(Boolean, default=False, index=True)

    reconciled_at = Column(DateTime, nullable=True)

    reconciled_by = Column(String(100), nullable=True)

    gateway_ref = Column(String(150), nullable=True)  # Razorpay/PayU order ref

    notes = Column(Text, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)





class FinanceDispatchLog(Base):

    """Audit trail for every WhatsApp / SMS bulk broadcast dispatched by the Accounts Coordinator."""

    __tablename__ = "finance_dispatch_logs"

    id = Column(Integer, primary_key=True, index=True)

    dispatch_type = Column(String(50), nullable=False)   # WhatsApp, SMS, Email

    dispatch_scope = Column(String(80), nullable=True)   # All Defaulters | 30+ Days | 16-30 Days | 0-15 Days

    target_count = Column(Integer, default=0)

    total_amount_targeted = Column(Float, default=0.0)

    dispatch_note = Column(Text, nullable=True)

    dispatched_by = Column(String(100), nullable=False, default="Mr. Arvind Krishnan")

    created_at = Column(DateTime, default=datetime.datetime.utcnow)





class PayrollBatch(Base):

    """Monthly institutional payroll run across all faculty and administrative staff."""

    __tablename__ = "payroll_batches"

    id = Column(Integer, primary_key=True, index=True)

    payroll_month = Column(String(50), nullable=False, unique=True)  # e.g. "October 2026"

    total_staff_count = Column(Integer, default=0)

    gross_total = Column(Float, default=0.0)

    total_deductions = Column(Float, default=0.0)  # PF, PT, TDS, LOP

    net_payable = Column(Float, default=0.0)

    status = Column(String(50), default="Draft", index=True)  # Draft | Audit Pending | Approved for Wire | Disbursed

    authorized_by = Column(String(100), nullable=True)

    authorized_at = Column(DateTime, nullable=True)

    disbursed_at = Column(DateTime, nullable=True)

    bank_batch_ref = Column(String(100), nullable=True)  # HDFC / SBI Corporate CMS batch ID

    notes = Column(Text, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)





class StaffPayslip(Base):

    """Individual monthly salary slip for faculty/staff with statutory deductions."""

    __tablename__ = "staff_payslips"

    id = Column(Integer, primary_key=True, index=True)

    batch_id = Column(Integer, nullable=False, index=True)

    staff_id = Column(Integer, nullable=False, index=True)

    staff_name = Column(String(100), nullable=False)

    role_designation = Column(String(80), nullable=False)

    department = Column(String(80), nullable=False)

    bank_account_no = Column(String(50), nullable=False, default="918204918201")

    bank_ifsc = Column(String(20), nullable=False, default="HDFC0001824")

    

    # Earnings

    basic_salary = Column(Float, nullable=False)

    hra_allowance = Column(Float, default=0.0)

    special_allowance = Column(Float, default=0.0)

    gross_earnings = Column(Float, nullable=False)

    

    # Deductions

    provident_fund = Column(Float, default=0.0)  # PF (12% of basic)

    professional_tax = Column(Float, default=200.0)  # PT

    income_tax_tds = Column(Float, default=0.0)

    loss_of_pay_days = Column(Integer, default=0)

    loss_of_pay_deduction = Column(Float, default=0.0)

    total_deductions = Column(Float, default=0.0)

    

    net_salary = Column(Float, nullable=False)

    disbursement_status = Column(String(30), default="Pending", index=True)  # Pending | Disbursed | On Hold

    payment_utr = Column(String(100), nullable=True)

    disbursed_at = Column(DateTime, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)





class StaffSalaryInquiry(Base):

    """Teacher/Staff salary queries and grievance tickets routed to Accounts Coordinator."""

    __tablename__ = "staff_salary_inquiries"

    id = Column(Integer, primary_key=True, index=True)

    teacher_id = Column(Integer, nullable=True, index=True)

    teacher_name = Column(String(100), nullable=False, index=True)

    department = Column(String(80), nullable=True, default="Academics")

    month = Column(String(50), nullable=False, default="Oct 2026")

    reason = Column(String(150), nullable=False)

    message = Column(Text, nullable=False)

    net_salary = Column(Float, nullable=True, default=0.0)

    utr = Column(String(100), nullable=True)

    status = Column(String(30), default="Pending", index=True)  # Pending | Under Review | Resolved | Rejected

    resolution_notes = Column(Text, nullable=True)

    resolved_by = Column(String(100), nullable=True)

    resolved_at = Column(DateTime, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)





class PurchaseOrder(Base):

    """Institutional procurement purchase order linking store requisitions to vendor billing."""

    __tablename__ = "purchase_orders"

    id = Column(Integer, primary_key=True, index=True)

    po_number = Column(String(50), unique=True, nullable=False)  # e.g. "PO-2026-OCT-012"

    department = Column(String(80), nullable=False)  # Science Lab, Sports, IT, Classroom

    vendor_name = Column(String(150), nullable=False)

    items_json = Column(Text, nullable=False)  # [{item_name, quantity, unit_price, total}]

    total_amount = Column(Float, nullable=False)

    expected_delivery_date = Column(String(50), nullable=True)

    status = Column(String(50), default="Issued", index=True)  # Issued | GRN Verified | Invoiced | Settled

    grn_number = Column(String(50), nullable=True)

    grn_verified_by = Column(String(100), nullable=True)

    grn_verified_at = Column(DateTime, nullable=True)

    linked_invoice_no = Column(String(50), nullable=True)

    notes = Column(Text, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)





class FleetExpenseRecord(Base):

    """Yellow bus fleet maintenance, fuel disbursements, and RTO statutory compliance contracts."""

    __tablename__ = "fleet_expenses"

    id = Column(Integer, primary_key=True, index=True)

    vehicle_no = Column(String(50), nullable=False)  # KA-01-AB-1201

    bus_route = Column(String(100), nullable=False)  # Route 1 - Indiranagar Express

    expense_type = Column(String(80), nullable=False)  # Fuel Refill | RTO Fitness & Tax | Speed Governor AMC | Tyre Replacement

    vendor_name = Column(String(150), nullable=False)

    amount = Column(Float, nullable=False)

    status = Column(String(50), default="Approved for Wire", index=True)  # Pending Clearance | Approved for Wire | Paid

    invoice_ref = Column(String(50), nullable=True)

    payment_utr = Column(String(100), nullable=True)

    logged_by = Column(String(100), nullable=False, default="Mr. Vikram Malhotra (Transport Lead)")

    due_date = Column(String(50), nullable=True)

    paid_at = Column(DateTime, nullable=True)

    notes = Column(Text, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)





class InventoryItem(Base):

    """Movable store items, consumables, laboratory chemicals, and smart hardware."""

    __tablename__ = "inventory_items"



    id = Column(Integer, primary_key=True, index=True)

    asset_tag = Column(String(64), unique=True, index=True, nullable=False)  # e.g. "AST-IT-092", "CON-CHEM-001"

    name = Column(String(255), nullable=False)

    category = Column(String(64), index=True, nullable=False)  # 'Lab Consumable', 'IT Hardware', 'Sports Gear', 'Books/Stationery'

    sub_category = Column(String(64), nullable=True)  # 'Chemistry Reagent', 'Smart Display', 'Coding Tablets'

    location = Column(String(128), index=True, nullable=False)  # 'Chemistry Lab 2 Cabinet A', 'Computer Lab 1 Cart'

    total_stock = Column(Integer, default=1, nullable=False)

    available_stock = Column(Integer, default=1, nullable=False)

    issued_count = Column(Integer, default=0, nullable=False)

    damaged_count = Column(Integer, default=0, nullable=False)

    reorder_level = Column(Integer, default=5, nullable=False)

    unit_of_measure = Column(String(32), default="Units")  # 'Litres', 'Units', 'Boxes', 'Sets', 'Kg'

    unit_cost = Column(Float, default=0.0)

    amc_vendor = Column(String(128), nullable=True)  # e.g. "Promethean India Support"

    amc_valid_until = Column(String(32), nullable=True)

    condition = Column(String(32), default="Optimal")  # 'Optimal', 'Low Buffer', 'Under Service', 'Condemned'

    buffer_set_by = Column(String(120), nullable=True, default="Store Lead")

    last_audited = Column(String(32), nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)



    custody_logs = relationship("AssetCustodyLog", back_populates="item", cascade="all, delete-orphan")

    movements = relationship("InventoryMovement", back_populates="item", cascade="all, delete-orphan")





class InventoryMovement(Base):

    """Audit ledger for every stock change (inward purchase, lab consumption, write-off)."""

    __tablename__ = "inventory_movements"



    id = Column(Integer, primary_key=True, index=True)

    item_id = Column(Integer, ForeignKey("inventory_items.id"), nullable=False)

    movement_type = Column(String(50), nullable=False)  # 'Inward GRN', 'Lab Consumption', 'Damage Write-off', 'Stock Audit Adjustment'

    quantity = Column(Integer, nullable=False)  # Positive or negative delta

    reference_no = Column(String(64), nullable=True)  # PO Number or Audit ID

    recorded_by = Column(String(128), nullable=False, default="Mrs. Shalini Rao")

    notes = Column(Text, nullable=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)



    item = relationship("InventoryItem", back_populates="movements")





class AssetCustodyLog(Base):

    """Daily check-in / check-out register and TC clearance asset quarantine."""

    __tablename__ = "asset_custody_logs"



    id = Column(Integer, primary_key=True, index=True)

    item_id = Column(Integer, ForeignKey("inventory_items.id"), nullable=False)

    borrower_name = Column(String(128), nullable=False)  # "Mrs. Ananya Verma" or "Kabir Mehta"

    borrower_role = Column(String(32), nullable=False)  # 'Teacher', 'Student', 'Staff'

    borrower_ref_id = Column(String(64), nullable=True)  # Roll No: "8B-15" or Teacher ID: "EMP-042"

    class_room = Column(String(64), nullable=True)  # "Class 8-B"

    quantity = Column(Integer, default=1, nullable=False)

    checkout_time = Column(DateTime, default=datetime.datetime.utcnow)

    expected_return_time = Column(DateTime, nullable=True)

    actual_return_time = Column(DateTime, nullable=True)

    condition_on_return = Column(String(32), default="Intact")  # 'Intact', 'Damaged', 'Lost'

    fine_assessed = Column(Float, default=0.0)

    status = Column(String(32), index=True, default="Active")  # 'Active', 'Returned', 'Overdue', 'Waived'



    item = relationship("InventoryItem", back_populates="custody_logs")





class StaffPermission(Base):

    """Teacher and staff leave requests and administrative access permissions."""

    __tablename__ = "staff_permissions"



    id = Column(Integer, primary_key=True, index=True)

    staff_id = Column(Integer, ForeignKey("staff_members.id"), nullable=False, index=True)

    staff_name = Column(String(128), nullable=False)

    role = Column(String(64), nullable=False, default="Teacher")

    permission_type = Column(String(64), nullable=False)  # "Medical Leave", "Casual Leave", "On-Duty OD", "Half Day"

    from_date = Column(String(32), nullable=False)

    to_date = Column(String(32), nullable=False)

    affected_periods = Column(String(128), nullable=True)  # "Period 2 (8-A), Period 3 (8-B)"

    reason = Column(Text, nullable=False)
    leave_category = Column(String(64), nullable=True, default="Casual Leave (CL)")
    total_days = Column(Integer, default=1)
    status = Column(String(32), default="Pending", index=True)  # "Pending", "Approved", "Rejected"
    approved_by = Column(String(128), nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class StaffAttendanceDaily(Base):
    """Daily check-in / check-out log for teachers and staff members."""
    __tablename__ = "staff_attendance_daily"

    id = Column(Integer, primary_key=True, index=True)
    staff_id = Column(Integer, ForeignKey("staff_members.id"), nullable=False, index=True)
    staff_name = Column(String(128), nullable=False)
    attendance_date = Column(String(32), nullable=False, index=True)  # YYYY-MM-DD
    check_in_time = Column(String(32), nullable=True)  # e.g. "08:45 AM"
    check_out_time = Column(String(32), nullable=True) # e.g. "04:15 PM"
    status = Column(String(32), default="Present")      # "Present", "Absent", "On Leave", "On Duty"
    notes = Column(String(256), nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)





class CurriculumPacing(Base):

    """Tracks syllabus pacing, unit deliveries, and lag sentinels across classes."""

    __tablename__ = "curriculum_pacing"



    id = Column(Integer, primary_key=True, index=True)

    class_name = Column(String(32), nullable=False, index=True)  # "Class 9-A"

    subject = Column(String(64), nullable=False, index=True)     # "Physics"

    teacher_id = Column(Integer, ForeignKey("staff_members.id"), nullable=False, index=True)

    teacher_name = Column(String(128), nullable=False)

    total_units = Column(Integer, default=10)

    calendar_target_units = Column(Integer, default=5)

    completed_units = Column(Integer, default=3)

    lag_units = Column(Integer, default=2)                       # target - completed

    consecutive_lag_weeks = Column(Integer, default=2)

    last_lesson_title = Column(String(128), nullable=True)

    status = Column(String(32), default="Lagging", index=True)   # "Ahead", "On Track", "Lagging", "Critical"

    deferred_units_json = Column(Text, nullable=True)

    last_alert_dispatched_at = Column(DateTime, nullable=True)

    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)



















# =========================================================================

# PARENT - TEACHER DIRECT MESSAGING & COMMUNICATIONS

# =========================================================================



class ParentTeacherMessage(Base):

    __tablename__ = "parent_teacher_messages"

    __table_args__ = (

        Index("ix_pt_msg_student_created", "student_id", "created_at"),

        Index("ix_pt_msg_unread", "receiver_role", "is_read"),

    )

    id = Column(Integer, primary_key=True, index=True)

    student_id = Column(Integer, ForeignKey("students.id"), nullable=False, index=True)

    student_name = Column(String(100), nullable=True)

    sender_role = Column(String(20), nullable=False)  # 'PARENT' or 'TEACHER'

    sender_name = Column(String(100), nullable=False)

    receiver_role = Column(String(20), nullable=False)  # 'PARENT' or 'TEACHER'

    receiver_name = Column(String(100), nullable=False)

    teacher_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    message_text = Column(Text, nullable=False)

    attachment_name = Column(String(255), nullable=True)

    attachment_url = Column(Text, nullable=True)

    is_read = Column(Boolean, default=False, index=True)

    created_at = Column(DateTime, default=datetime.datetime.utcnow)



class SecurityAuditLog(Base):

    __tablename__ = "security_audit_logs"

    id = Column(Integer, primary_key=True, index=True)

    timestamp = Column(DateTime, default=datetime.datetime.utcnow, nullable=False)

    actor_name = Column(String(150), nullable=False)

    actor_role = Column(String(50), nullable=False)

    action_type = Column(String(100), nullable=False, index=True)

    target_entity = Column(String(255), nullable=False)

    ip_address = Column(String(45), default="0.0.0.0")

    status = Column(String(50), default="VERIFIED")

    details = Column(Text, nullable=True)

    __table_args__ = (
        Index("ix_audit_logs_actor_role", "actor_role"),
        Index("ix_audit_logs_timestamp", "timestamp"),
    )


# --- Phase 1: Academic Subjects & Granular Subject-Wise Attendance Ledger Models ---

class AcademicSubject(Base):
    __tablename__ = "academic_subjects"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(30), unique=True, nullable=False, index=True)  # e.g., "MATH-801"
    name = Column(String(100), nullable=False)                         # e.g., "Mathematics"
    faculty_name = Column(String(100), nullable=False)                 # e.g., "Mrs. Ananya Verma"
    period_slot = Column(String(50), nullable=False)                   # e.g., "Period 1 (08:30 AM)"
    class_name = Column(String(30), nullable=False, default="Class 8") # e.g., "Class 8"
    section = Column(String(10), nullable=False, default="B")          # e.g., "B"
    planned_sessions = Column(Integer, default=26)
    room = Column(String(50), default="Room 204")


class SubjectAttendanceSession(Base):
    __tablename__ = "subject_attendance_sessions"

    id = Column(Integer, primary_key=True, index=True)
    subject_code = Column(String(30), ForeignKey("academic_subjects.code"), nullable=False, index=True)
    class_name = Column(String(30), nullable=False)
    section = Column(String(10), nullable=False)
    period_no = Column(Integer, default=1)
    session_date = Column(String(30), nullable=False, index=True)       # e.g., "2026-11-17"
    time_slot = Column(String(50), nullable=False)                      # e.g., "08:30 AM - 09:15 AM"
    faculty_name = Column(String(100), nullable=False)
    status = Column(String(20), default="COMPLETED")                   # COMPLETED, CANCELLED, ACTIVE
    topic_covered = Column(String(255), nullable=True)

    __table_args__ = (
        Index("ix_att_session_class_date", "class_name", "section", "session_date"),
    )


class SubjectAttendanceEntry(Base):
    __tablename__ = "subject_attendance_entries"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("subject_attendance_sessions.id", ondelete="CASCADE"), nullable=True)
    student_id = Column(Integer, ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True)
    subject_code = Column(String(30), nullable=False, index=True)
    date = Column(String(30), nullable=False, index=True)
    time_joined = Column(String(30), nullable=True)                     # e.g., "08:44 AM"
    elapsed_minutes = Column(Float, default=0.0)                        # minutes after period start
    status = Column(String(20), default="Present")                      # Present, Late, Absent, Excused
    rule_stipulation = Column(String(50), default="ON_TIME")            # ON_TIME, LATE_GT_10M, LOCKED_GT_20M, PARENT_EXCUSED
    note = Column(String(255), nullable=True)
    action_taken = Column(String(255), nullable=True)                   # e.g., "Pending Faculty Review", "Approved by Mrs. Verma"
    approved_by = Column(String(100), nullable=True)
    leave_request_id = Column(Integer, ForeignKey("leave_requests.id"), nullable=True)

    __table_args__ = (
        Index("ix_sub_att_student_code", "student_id", "subject_code"),
        Index("ix_sub_att_student_date", "student_id", "date"),
    )


class SchoolModuleConfig(Base):
    __tablename__ = "school_module_configs"

    id = Column(Integer, primary_key=True, index=True)
    module_key = Column(String(60), unique=True, nullable=False, index=True)
    label = Column(String(120), nullable=False, default="Module")
    category = Column(String(60), default="Core")
    description = Column(String(255), nullable=True)
    enabled = Column(Boolean, default=True)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)


class PostDatedCheque(Base):
    __tablename__ = "post_dated_cheques"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id", ondelete="SET NULL"), nullable=True, index=True)
    student_name = Column(String(120), nullable=False)
    class_name = Column(String(40), default="Class 8-A")
    cheque_no = Column(String(60), nullable=False, index=True)
    bank_name = Column(String(120), nullable=False)
    cheque_date = Column(String(30), nullable=False)
    amount = Column(Float, nullable=False)
    status = Column(String(30), default="Pending", index=True)  # Pending, Cleared, Bounced
    bounce_reason = Column(String(255), nullable=True)
    bounce_fine = Column(Float, default=0.0)
    receipt_no = Column(String(80), nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)


class LibraryBook(Base):
    __tablename__ = "campus_library_books"

    id = Column(Integer, primary_key=True, index=True)
    isbn = Column(String(40), unique=True, nullable=False, index=True)
    title = Column(String(200), nullable=False)
    author = Column(String(120), nullable=False)
    category = Column(String(80), default="General")
    shelf_location = Column(String(60), default="Rack A-1")
    total_copies = Column(Integer, default=5)
    available_copies = Column(Integer, default=5)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class LibraryLoan(Base):
    __tablename__ = "campus_library_loans"

    id = Column(Integer, primary_key=True, index=True)
    book_id = Column(Integer, ForeignKey("campus_library_books.id", ondelete="CASCADE"), nullable=False, index=True)
    book_title = Column(String(200), nullable=False)
    borrower_name = Column(String(120), nullable=False)
    borrower_role = Column(String(30), default="Student")
    student_id = Column(Integer, ForeignKey("students.id", ondelete="SET NULL"), nullable=True)
    issued_at = Column(DateTime, default=datetime.datetime.utcnow)
    due_date = Column(String(30), nullable=False)
    returned_at = Column(DateTime, nullable=True)
    status = Column(String(30), default="Issued", index=True)  # Issued, Returned, Overdue
    fine_amount = Column(Float, default=0.0)


class VisitorGatePass(Base):
    __tablename__ = "campus_visitor_passes"

    id = Column(Integer, primary_key=True, index=True)
    visitor_name = Column(String(120), nullable=False)
    visitor_phone = Column(String(30), nullable=False)
    purpose = Column(String(200), nullable=False)
    host_name = Column(String(120), default="Front Office")
    pass_type = Column(String(40), default="Visitor")  # Visitor, Early Pickup
    student_id = Column(Integer, ForeignKey("students.id", ondelete="SET NULL"), nullable=True)
    badge_no = Column(String(40), nullable=False)
    status = Column(String(30), default="Checked In", index=True)  # Checked In, Checked Out
    checked_in_at = Column(DateTime, default=datetime.datetime.utcnow)
    checked_out_at = Column(DateTime, nullable=True)


class CurriculumGradeSchema(Base):
    __tablename__ = "campus_curriculum_schemas"

    id = Column(Integer, primary_key=True, index=True)
    board_code = Column(String(30), unique=True, nullable=False, index=True)  # CBSE, ICSE, STATE, IB
    board_name = Column(String(120), nullable=False)
    grading_rules_json = Column(Text, nullable=False)
    is_active = Column(Boolean, default=False)


class StudyMaterial(Base):
    __tablename__ = "study_materials"

    id = Column(Integer, primary_key=True, index=True)
    board_code = Column(String(30), default="CBSE")
    class_name = Column(String(40), nullable=False, index=True)
    section = Column(String(20), default="ALL")  # ALL or A/B/C
    subject = Column(String(80), nullable=False, index=True)
    unit_number = Column(Integer, default=1)
    chapter_title = Column(String(200), nullable=False)
    title = Column(String(200), nullable=False)
    material_type = Column(String(40), default="CLASS_NOTES")  # CLASS_NOTES, TEXTBOOK_REF, SLIDES, WORKSHEET, VIDEO_LINK
    file_url = Column(String(500), nullable=False)
    description = Column(Text, nullable=True)
    uploaded_by_name = Column(String(120), nullable=False)
    uploaded_by_role = Column(String(40), default="teacher")
    is_verified_by_academic = Column(Boolean, default=False, index=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class TimetableSlot(Base):
    __tablename__ = "timetable_slots"

    id = Column(Integer, primary_key=True, index=True)
    class_name = Column(String(40), nullable=False, index=True)
    weekday = Column(String(20), nullable=False, index=True)  # Monday..Saturday
    period_number = Column(Integer, nullable=False)
    period_label = Column(String(10), nullable=False)  # P1..P6
    time_range = Column(String(40), nullable=False)
    subject = Column(String(100), nullable=False)
    teacher_name = Column(String(120), nullable=False, index=True)
    room = Column(String(60), nullable=False, index=True)
    status = Column(String(20), default="Published", index=True)  # Draft | Published
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)


class TransportDriver(Base):
    __tablename__ = "transport_drivers"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    phone = Column(String(30), nullable=False)
    hmv_license_no = Column(String(60), nullable=False)
    license_expiry = Column(String(30), nullable=False)
    psv_badge_no = Column(String(60), nullable=True)
    police_verified = Column(Boolean, default=False)
    pcc_ref_no = Column(String(80), nullable=True)
    pcc_expiry = Column(String(30), nullable=True)
    medical_fitness_expiry = Column(String(30), nullable=True)
    id_proof_type = Column(String(40), nullable=True)
    id_proof_no = Column(String(60), nullable=True)
    license_doc_url = Column(Text, nullable=True)
    pcc_doc_url = Column(Text, nullable=True)
    medical_doc_url = Column(Text, nullable=True)
    id_proof_doc_url = Column(Text, nullable=True)
    attendant_name = Column(String(120), nullable=True)
    attendant_phone = Column(String(30), nullable=True)
    attendant_verified = Column(Boolean, default=False)
    assigned_route_id = Column(Integer, ForeignKey("bus_routes.id", ondelete="SET NULL"), nullable=True, index=True)
    status = Column(String(30), default="Active", index=True)  # Active | Suspended | Terminated
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class TransportChangeRequest(Base):
    __tablename__ = "transport_change_requests"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True)
    student_name = Column(String(120), nullable=False)
    current_route_id = Column(Integer, nullable=True)
    requested_route_id = Column(Integer, ForeignKey("bus_routes.id", ondelete="SET NULL"), nullable=True)
    boarding_address = Column(String(255), nullable=False)
    reason = Column(Text, nullable=True)
    status = Column(String(40), default="Pending Admin Approval", index=True)  # Pending Admin Approval | Approved | Rejected
    admin_remarks = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class StudentKitIssue(Base):
    __tablename__ = "student_kit_issues"

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True)
    student_name = Column(String(120), nullable=False)
    class_name = Column(String(40), nullable=False)
    item_id = Column(Integer, ForeignKey("inventory_items.id", ondelete="CASCADE"), nullable=False, index=True)
    item_name = Column(String(200), nullable=False)
    category = Column(String(60), default="Uniform")  # Uniform | Book Kit | Stationery
    size_or_variant = Column(String(60), default="Standard")  # S / M / L / Class 8 Set
    quantity = Column(Integer, default=1)
    unit_price = Column(Float, default=0.0)
    total_amount = Column(Float, default=0.0)
    billing_mode = Column(String(60), default="Add to Student Fee Ledger")  # Included in Fee | Add to Student Fee Ledger | Paid at Counter
    issued_by = Column(String(120), default="Mrs. Shalini Rao (Store Lead)")
    issued_at = Column(DateTime, default=datetime.datetime.utcnow)


class StoreExpenditure(Base):
    __tablename__ = "store_expenditures"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    category = Column(String(80), nullable=False)  # Uniforms | Books & Printing | Lab Consumables | Stationery & Sports
    vendor_name = Column(String(150), nullable=False)
    invoice_ref = Column(String(80), nullable=True)
    amount = Column(Float, nullable=False)
    notes = Column(Text, nullable=True)
    status = Column(String(40), default="Pending Admin Approval", index=True)  # Pending Admin Approval | Approved for Settlement | Settled | Rejected
    requested_by = Column(String(120), default="Mrs. Shalini Rao (Store Lead)")
    approved_by = Column(String(120), nullable=True)
    settlement_ref = Column(String(80), nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class StoreVendor(Base):
    __tablename__ = "store_vendors"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=False)
    category = Column(String(80), nullable=False, index=True)  # Uniforms | Books & Stationery | Lab Consumables | IT & AV | Sports
    contact_person = Column(String(120), nullable=True)
    phone = Column(String(40), nullable=True)
    gstin = Column(String(40), nullable=True)
    payment_terms = Column(String(60), default="Net 15 Days")
    status = Column(String(30), default="Active")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class TeacherEquipmentRequest(Base):
    __tablename__ = "teacher_equipment_requests"

    id = Column(Integer, primary_key=True, index=True)
    teacher_name = Column(String(120), nullable=False)
    department = Column(String(80), default="Science / Classroom")
    item_id = Column(Integer, ForeignKey("inventory_items.id", ondelete="SET NULL"), nullable=True)
    item_name = Column(String(200), nullable=False)
    quantity = Column(Integer, default=1)
    urgency = Column(String(30), default="Normal")  # Normal | Urgent
    needed_by = Column(String(40), nullable=True)
    purpose = Column(Text, nullable=True)
    status = Column(String(40), default="Pending Store Review", index=True)  # Pending Store Review | Issued to Teacher | Escalated to Admin | Approved by Admin | Rejected
    coordinator_notes = Column(String(255), nullable=True)
    admin_notes = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class TeacherClassAssignment(Base):
    """Maps each teacher to their assigned classes/subjects and whether they are the Class Teacher (Homeroom) for that section."""
    __tablename__ = "teacher_class_assignments"

    id = Column(Integer, primary_key=True, index=True)
    teacher_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    teacher_username = Column(String(100), nullable=False, index=True)
    teacher_name = Column(String(120), nullable=False)
    class_name = Column(String(40), nullable=False)   # e.g. "Class 8"
    section = Column(String(20), nullable=False)      # e.g. "B"
    subject_name = Column(String(80), nullable=False) # e.g. "Mathematics", "Physics"
    is_class_teacher = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


