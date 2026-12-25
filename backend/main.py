import os
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.core.config import settings
from app.core.database import engine, Base
from app.routers import auth, admin, teacher, parent, student, remedial, exams, notifications, finance, inventory, livekit_router, academic, campus, transport
from app.seed import seed_data, ensure_subject_teachers_and_live_classes

import asyncio
from app.services.backlog_engine import backlog_scheduler_task, BacklogEngine
from app.core.database import AsyncSessionLocal

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure database schema is initialized
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    from sqlalchemy import text
    for ddl in [
        "ALTER TABLE exam_schedules ADD COLUMN IF NOT EXISTS portion_locked BOOLEAN DEFAULT FALSE",
        "ALTER TABLE exam_schedules ADD COLUMN IF NOT EXISTS locked_portion_summary TEXT",
        "ALTER TABLE bus_routes ADD COLUMN route_name VARCHAR(120) DEFAULT 'Campus Shuttle'",
        "ALTER TABLE bus_routes ADD COLUMN capacity INTEGER DEFAULT 50",
        "ALTER TABLE bus_routes ADD COLUMN speed_kmh INTEGER DEFAULT 35",
        "ALTER TABLE bus_routes ADD COLUMN rto_fitness_days INTEGER DEFAULT 120",
        "ALTER TABLE bus_routes ADD COLUMN insurance_expiry VARCHAR(30)",
        "ALTER TABLE bus_routes ADD COLUMN vehicle_status VARCHAR(30) DEFAULT 'On Route'",
        "ALTER TABLE bus_routes ADD COLUMN monthly_fee FLOAT DEFAULT 2500.0",
        "ALTER TABLE transport_drivers ADD COLUMN psv_badge_no VARCHAR(60)",
        "ALTER TABLE transport_drivers ADD COLUMN pcc_ref_no VARCHAR(80)",
        "ALTER TABLE transport_drivers ADD COLUMN pcc_expiry VARCHAR(30)",
        "ALTER TABLE transport_drivers ADD COLUMN medical_fitness_expiry VARCHAR(30)",
        "ALTER TABLE transport_drivers ADD COLUMN id_proof_type VARCHAR(40)",
        "ALTER TABLE transport_drivers ADD COLUMN id_proof_no VARCHAR(60)",
        "ALTER TABLE transport_drivers ADD COLUMN license_doc_url TEXT",
        "ALTER TABLE transport_drivers ADD COLUMN pcc_doc_url TEXT",
        "ALTER TABLE transport_drivers ADD COLUMN medical_doc_url TEXT",
        "ALTER TABLE transport_drivers ADD COLUMN id_proof_doc_url TEXT",
        "ALTER TABLE transport_drivers ADD COLUMN attendant_phone VARCHAR(30)",
        "ALTER TABLE transport_drivers ADD COLUMN attendant_verified BOOLEAN DEFAULT FALSE",
        "ALTER TABLE inventory_items ADD COLUMN buffer_set_by VARCHAR(120) DEFAULT 'Store Lead'",
        "ALTER TABLE triage_alerts ADD COLUMN assigned_task_id INTEGER",
        "ALTER TABLE triage_alerts ADD COLUMN assigned_to_role VARCHAR(60)",
        "ALTER TABLE triage_alerts ADD COLUMN assigned_instruction TEXT",
        "ALTER TABLE triage_alerts ADD COLUMN source_role VARCHAR(60)",
        "ALTER TABLE triage_alerts ADD COLUMN escalation_type VARCHAR(80)",
        "ALTER TABLE triage_alerts ADD COLUMN entity_ref VARCHAR(120)",
    ]:
        try:
            async with engine.begin() as conn:
                await conn.execute(text(ddl))
        except Exception:
            pass
    # Seed initial data only if database is completely empty
    try:
        from app.models.models import User
        from sqlalchemy import select
        async with AsyncSessionLocal() as session:
            result = await session.execute(select(User).limit(1))
            if not result.scalars().first():
                await seed_data()
        await ensure_subject_teachers_and_live_classes()
        # Backfill newer coordinator accounts if DB was already seeded before they were added
        async with AsyncSessionLocal() as session:
            missing_coords = [
                User(name="Mr. Vikram Malhotra", username="transport_coord", email="transport.lead@edu360.internal", password="Password123", role="transport_coordinator", avatar="https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150", phone="+91 98111 00007"),
                User(name="Mrs. Shalini Rao", username="inventory_coord", email="inventory.store@edu360.internal", password="Password123", role="inventory_coordinator", avatar="https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150", phone="+91 98111 00009"),
                User(name="Mr. Karthik Rao", username="operation_coord", email="ops.lead@edu360.internal", password="Password123", role="operation_coordinator", avatar="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150", phone="+91 98111 00012"),
            ]
            added_any = False
            for coord in missing_coords:
                exists_res = await session.execute(select(User).where(User.username == coord.username))
                if not exists_res.scalars().first():
                    session.add(coord)
                    added_any = True
            if added_any:
                await session.commit()
    except Exception as e:
        print(f"Seed info: {e}")

    try:
        from app.models.models import BusRoute
        from sqlalchemy import func, select
        async with AsyncSessionLocal() as session:
            cnt_res = await session.execute(select(func.count(BusRoute.id)))
            if (cnt_res.scalar() or 0) <= 1:
                import json as _json
                default_stops = _json.dumps([
                    {"name": "Campus Main Gate", "lat": 12.9716, "lng": 77.5946, "eta": "07:30 AM"},
                    {"name": "Central Junction", "lat": 12.9784, "lng": 77.6408, "eta": "07:50 AM"},
                ])
                session.add_all([
                    BusRoute(route_number="Route 1", route_name="Indiranagar Express", driver_name="Ramesh Kumar", driver_phone="+91 98765 00011", vehicle_no="KA-01-AB-1201", stops_json=default_stops, current_stop_idx=1, live_status="On Route - Moving smoothly", eta_mins=8, capacity=48, speed_kmh=38, rto_fitness_days=140, insurance_expiry="15 Oct 2027", vehicle_status="On Route"),
                    BusRoute(route_number="Route 2", route_name="Koramangala Ring", driver_name="Suresh Gowda", driver_phone="+91 98765 00012", vehicle_no="KA-01-AB-1202", stops_json=default_stops, current_stop_idx=2, live_status="On Route - Moving smoothly", eta_mins=6, capacity=45, speed_kmh=42, rto_fitness_days=95, insurance_expiry="22 Aug 2027", vehicle_status="On Route"),
                    BusRoute(route_number="Route 3", route_name="Whitefield IT Corridor", driver_name="Manjunath N", driver_phone="+91 98765 00013", vehicle_no="KA-01-AB-1203", stops_json=default_stops, current_stop_idx=1, live_status="On Route - Moving smoothly", eta_mins=12, capacity=50, speed_kmh=35, rto_fitness_days=180, insurance_expiry="10 Jan 2028", vehicle_status="On Route"),
                    BusRoute(route_number="Route 4", route_name="HSR Layout Loop", driver_name="Praveen Yadav", driver_phone="+91 98765 00014", vehicle_no="KA-01-AB-1204", stops_json=default_stops, current_stop_idx=0, live_status="Scheduled RTO Inspection", eta_mins=0, capacity=45, speed_kmh=0, rto_fitness_days=15, insurance_expiry="29 Dec 2026", vehicle_status="In Inspection"),
                ])
                await session.commit()
    except Exception as e:
        print(f"Transport seed info: {e}")

    try:
        from app.models.models import SchoolModuleConfig
        from sqlalchemy import func, select
        async with AsyncSessionLocal() as session:
            m_cnt = await session.execute(select(func.count(SchoolModuleConfig.id)))
            if (m_cnt.scalar() or 0) == 0:
                session.add_all([
                    SchoolModuleConfig(module_key="admissions_crm", label="Admissions CRM", category="Growth", description="Lead capture, follow-ups, campus visits & enrollment conversion", enabled=True),
                    SchoolModuleConfig(module_key="finance", label="Finance & Payroll", category="Core", description="Fee plans, defaulters, receipts, vendor invoices & staff payroll", enabled=True),
                    SchoolModuleConfig(module_key="exams", label="Examcell & Proctoring", category="Academics", description="Question paper vault, exam schedules, grading & report cards", enabled=True),
                    SchoolModuleConfig(module_key="lms", label="LMS & Homework", category="Academics", description="Live classes, homework submissions, PTM & parent connect", enabled=True),
                    SchoolModuleConfig(module_key="transport", label="Transport & Fleet", category="Operations", description="Bus routes, vehicle RTO compliance, drivers & student allocation", enabled=True),
                    SchoolModuleConfig(module_key="inventory", label="Inventory & Asset Custody", category="Operations", description="Lab consumables, hardware assets, PO/GRN & exit clearance", enabled=True),
                    SchoolModuleConfig(module_key="campus_ops", label="Campus Operations Wing (Optional)", category="Operations", description="Library desk, visitor gate-pass & front-office ops (held by default)", enabled=False),
                ])
                await session.commit()
    except Exception as e:
        print(f"Module config seed info: {e}")

    try:
        from app.models.models import LibraryBook, CurriculumGradeSchema
        from sqlalchemy import func, select
        import json as _json
        async with AsyncSessionLocal() as session:
            b_cnt = await session.execute(select(func.count(LibraryBook.id)))
            if (b_cnt.scalar() or 0) == 0:
                session.add_all([
                    LibraryBook(isbn="978-81-7450-123-1", title="NCERT Mathematics Class 10", author="NCERT Editorial", category="Academic", shelf_location="Rack A-1", total_copies=12, available_copies=12),
                    LibraryBook(isbn="978-81-7450-124-8", title="Concepts of Physics Vol 1", author="H.C. Verma", category="Science", shelf_location="Rack B-2", total_copies=8, available_copies=8),
                    LibraryBook(isbn="978-0-14-345123-5", title="Wings of Fire", author="A.P.J. Abdul Kalam", category="Biography", shelf_location="Rack C-4", total_copies=6, available_copies=6),
                    LibraryBook(isbn="978-0-19-807123-9", title="Oxford School Atlas", author="Oxford Press", category="Reference", shelf_location="Rack D-1", total_copies=10, available_copies=10),
                ])
            c_cnt = await session.execute(select(func.count(CurriculumGradeSchema.id)))
            if (c_cnt.scalar() or 0) == 0:
                session.add_all([
                    CurriculumGradeSchema(board_code="CBSE", board_name="CBSE (9-Point Grading Scale)", is_active=True, grading_rules_json=_json.dumps([{"grade": "A1", "range": "91-100", "gp": 10}, {"grade": "A2", "range": "81-90", "gp": 9}, {"grade": "B1", "range": "71-80", "gp": 8}, {"grade": "B2", "range": "61-70", "gp": 7}])),
                    CurriculumGradeSchema(board_code="ICSE", board_name="ICSE / ISC (Percentage + Group Weightage)", is_active=False, grading_rules_json=_json.dumps([{"grade": "1", "range": "90-100", "remark": "Very Good"}, {"grade": "2", "range": "80-89", "remark": "Good"}, {"grade": "3", "range": "70-79", "remark": "Credit"}])),
                    CurriculumGradeSchema(board_code="STATE", board_name="State Board SSC (GPA 10-Point)", is_active=False, grading_rules_json=_json.dumps([{"grade": "A+", "range": "92-100", "gp": 10}, {"grade": "A", "range": "83-91", "gp": 9}, {"grade": "B+", "range": "75-82", "gp": 8}])),
                    CurriculumGradeSchema(board_code="IB", board_name="IB MYP / DP (1–7 Criterion Scale)", is_active=False, grading_rules_json=_json.dumps([{"grade": "7", "range": "90-100", "descriptor": "Consistent & Thorough"}, {"grade": "6", "range": "80-89", "descriptor": "High Quality"}, {"grade": "5", "range": "70-79", "descriptor": "Substantial"}])),
                ])
            await session.commit()
    except Exception as e:
        print(f"Campus ops seed info: {e}")

    try:
        from app.models.models import Student, BusRoute, AdminTask, LibraryBook, LibraryLoan, VisitorGatePass
        from sqlalchemy import func, select
        import datetime as _dt
        async with AsyncSessionLocal() as session:
            # 1. Ensure sample students have bus_route_id assigned so ridership is populated
            assigned_cnt = await session.execute(select(func.count(Student.id)).where(Student.bus_route_id.isnot(None)))
            if (assigned_cnt.scalar() or 0) == 0:
                routes_list = (await session.execute(select(BusRoute).order_by(BusRoute.id))).scalars().all()
                studs_list = (await session.execute(select(Student).order_by(Student.id).limit(6))).scalars().all()
                if routes_list and studs_list:
                    for idx, st in enumerate(studs_list):
                        st.bus_route_id = routes_list[idx % len(routes_list)].id

            # 2. Ensure sample Transport & Inventory AdminTasks exist
            t_task_cnt = await session.execute(select(func.count(AdminTask.id)).where(AdminTask.domain == "transport"))
            if (t_task_cnt.scalar() or 0) == 0:
                session.add(AdminTask(
                    title="Bus #4 RTO Fitness & Speed Governor Renewal",
                    description="Complete annual RTO fitness inspection and seal verification for KA-01-AB-1204.",
                    domain="transport",
                    due_date=(_dt.date.today() + _dt.timedelta(days=2)).isoformat(),
                    priority="High",
                    status="Pending",
                    assigned_to="Mr. Vikram Malhotra",
                    assigned_to_role="transport_coordinator",
                    sla_hours=24,
                ))
            i_task_cnt = await session.execute(select(func.count(AdminTask.id)).where(AdminTask.domain == "inventory"))
            if (i_task_cnt.scalar() or 0) == 0:
                session.add(AdminTask(
                    title="Chemistry Lab HCl 35% Buffer Replenishment",
                    description="Stock below minimum buffer (2L remaining vs 5L threshold). Raise PO with Apex Scientific.",
                    domain="inventory",
                    due_date=(_dt.date.today() + _dt.timedelta(days=2)).isoformat(),
                    priority="High",
                    status="Pending",
                    assigned_to="Mrs. Shalini Rao",
                    assigned_to_role="inventory_coordinator",
                    sla_hours=48,
                ))

            # 3. Ensure sample active LibraryLoans & VisitorGatePasses exist
            l_cnt = await session.execute(select(func.count(LibraryLoan.id)))
            if (l_cnt.scalar() or 0) == 0:
                first_book = (await session.execute(select(LibraryBook).order_by(LibraryBook.id))).scalars().first()
                first_stu = (await session.execute(select(Student).order_by(Student.id))).scalars().first()
                if first_book and first_stu:
                    first_book.available_copies = max(0, first_book.available_copies - 1)
                    session.add(LibraryLoan(
                        book_id=first_book.id,
                        book_title=first_book.title,
                        borrower_name=first_stu.name,
                        borrower_role="Student",
                        student_id=first_stu.id,
                        due_date=(_dt.date.today() + _dt.timedelta(days=10)).isoformat(),
                        status="Issued",
                    ))
            v_cnt = await session.execute(select(func.count(VisitorGatePass.id)))
            if (v_cnt.scalar() or 0) == 0:
                session.add_all([
                    VisitorGatePass(visitor_name="Mrs. Kavita Nair", visitor_phone="+91 98450 11223", purpose="Admissions Counseling Visit", host_name="Admissions Desk", pass_type="Visitor", badge_no="GP-1041", status="Checked In"),
                    VisitorGatePass(visitor_name="Mr. Rajesh Kulkarni", visitor_phone="+91 98450 44556", purpose="Lab Equipment Vendor Delivery", host_name="Mrs. Shalini Rao", pass_type="Visitor", badge_no="GP-1042", status="Checked Out"),
                ])
            await session.commit()
    except Exception as e:
        print(f"Hybrid operational seed info: {e}")

    # Seed TeacherClassAssignment (Class Teacher vs Subject Teacher scoping)
    try:
        from app.models.models import TeacherClassAssignment, User
        from sqlalchemy import func, select
        async with AsyncSessionLocal() as session:
            tca_cnt = await session.execute(select(func.count(TeacherClassAssignment.id)))
            if (tca_cnt.scalar() or 0) == 0:
                u_res = await session.execute(select(User).where(User.role == "teacher"))
                by_uname = {u.username: u for u in u_res.scalars().all() if u.username}
                seed_rows = [
                    ("teacher_mat", "Mrs. Ananya Verma", "Class 8", "B", "Mathematics", True),
                    ("teacher_mat", "Mrs. Ananya Verma", "Class 9", "A", "Mathematics", False),
                    ("teacher_phy", "Dr. K. Raman", "Class 8", "B", "Physics", False),
                    ("teacher_phy", "Dr. K. Raman", "Class 9", "A", "Physics", False),
                    ("teacher_che", "Mrs. S. Sen", "Class 8", "B", "Chemistry", False),
                    ("teacher_che", "Mrs. S. Sen", "Class 9", "A", "Chemistry", False),
                    ("teacher_eng", "Mrs. Sunitha Rao", "Class 8", "B", "English Literature", False),
                    ("teacher_eng", "Mrs. Sunitha Rao", "Class 9", "A", "English Literature", False),
                    ("teacher_soc", "Mrs. Kalyani Murthy", "Class 8", "B", "Social Science", False),
                    ("teacher_bio", "Dr. Shalini Gupta", "Class 8", "B", "Biology", False),
                ]
                for uname, tname, cname, sec, subj, is_ct in seed_rows:
                    u_obj = by_uname.get(uname)
                    session.add(TeacherClassAssignment(
                        teacher_user_id=u_obj.id if u_obj else None,
                        teacher_username=uname,
                        teacher_name=u_obj.name if u_obj else tname,
                        class_name=cname,
                        section=sec,
                        subject_name=subj,
                        is_class_teacher=is_ct,
                    ))
                await session.commit()
    except Exception as e:
        print(f"Teacher assignment seed info: {e}")
    
    # Run immediate backlog scan & start background scheduler (skipped during fast test runs)
    worker_task = None
    if os.getenv("EDU360_TESTING") != "1":
        try:
            async with AsyncSessionLocal() as session:
                await BacklogEngine.evaluate_backlogs(session)
        except Exception as e:
            print(f"Initial backlog scan info: {e}")

        worker_task = asyncio.create_task(backlog_scheduler_task(interval_seconds=900))
    yield
    if worker_task:
        worker_task.cancel()


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    lifespan=lifespan,
    description="EDU360 - K-12 Outcomes & Intelligence Platform API"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(teacher.router)
app.include_router(parent.router)
app.include_router(student.router)
app.include_router(remedial.router)
app.include_router(exams.router)
app.include_router(notifications.router)
app.include_router(finance.router)
app.include_router(inventory.kit_read_router)
app.include_router(inventory.shared_router)
app.include_router(inventory.router)
app.include_router(livekit_router.router)
app.include_router(academic.router)
app.include_router(campus.router)
app.include_router(transport.shared_router)
app.include_router(transport.router)

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")


@app.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "mode": "Action & Intelligence Engine Active"
    }

@app.get("/api/system/clock")
async def get_system_clock():
    from app.core.clock import ClockProvider
    return ClockProvider.to_dict()

@app.post("/api/system/clock")
async def set_system_clock(payload: dict):
    from fastapi import HTTPException
    from app.core.clock import ClockProvider
    import datetime
    override_val = payload.get("override_iso")
    if not override_val or override_val == "REALTIME":
        ClockProvider.set_override(None)
    else:
        clean_val = str(override_val).replace("Z", "")
        try:
            ClockProvider.set_override(datetime.datetime.fromisoformat(clean_val))
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid override_iso datetime format")
    return ClockProvider.to_dict()


@app.post("/api/public/enquiries")
async def create_public_website_enquiry(payload: dict):
    """Unauthenticated website endpoint for prospective family admission & demo inquiries."""
    from app.models.models import AdmissionEnquiry
    from app.routers.notifications import create_system_notification

    async with AsyncSessionLocal() as db:
        enquiry = AdmissionEnquiry(
            student_name=(payload.get("student_name") or payload.get("schoolName") or "Website Visitor").strip(),
            parent_name=(payload.get("parent_name") or payload.get("name") or "Prospective Parent").strip(),
            email=(payload.get("email") or "").strip(),
            phone=(payload.get("phone") or "Not provided").strip(),
            target_grade=(payload.get("target_grade") or "Class 8").strip(),
            lead_temperature="warm",
            source=payload.get("source") or "Website",
            notes=payload.get("notes") or "",
            stage="new",
        )
        db.add(enquiry)
        await db.commit()
        await db.refresh(enquiry)
        try:
            await create_system_notification(
                db=db,
                sender_name=enquiry.parent_name,
                sender_role="public_website",
                recipient_role="admissions_coordinator",
                title=f"New Website Inquiry: {enquiry.student_name}",
                message=f"{enquiry.parent_name} submitted an inquiry for {enquiry.target_grade} ({enquiry.source}).",
                notification_type="NEW_ENQUIRY",
                priority="HIGH",
                action_url="/admissions_coordinator",
            )
        except Exception as e:
            print(f"Warning: could not dispatch public enquiry notification: {e}")
        return {
            "id": enquiry.id,
            "student_name": enquiry.student_name,
            "parent_name": enquiry.parent_name,
            "email": enquiry.email,
            "phone": enquiry.phone,
            "target_grade": enquiry.target_grade,
            "stage": enquiry.stage,
            "source": enquiry.source,
        }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
