import datetime
import json
import logging
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.rbac import require_role
from app.models.models import (
    LibraryBook, LibraryLoan, VisitorGatePass, CurriculumGradeSchema,
    Student, SecurityAuditLog, SchoolModuleConfig
)
from app.routers.notifications import create_system_notification

logger = logging.getLogger("edu360.campus")

router = APIRouter(
    prefix="/api/campus",
    tags=["campus"],
    dependencies=[Depends(require_role([
        "operation_coordinator", "academic_coordinator", "inventory_coordinator",
        "accounts_coordinator", "teacher", "admin", "principal", "super_admin"
    ]))]
)

_OPS_MODULE_META = {
    "library": ("ops_library", "Library Desk"),
    "gatepass": ("ops_gatepass", "Gate-Pass & Student Outpass"),
    "tasks": ("ops_tasks", "Campus Ops Tasks"),
}


class LibraryBookCreate(BaseModel):
    isbn: str
    title: str
    author: str
    category: str = "Academic"
    shelf_location: str = "Rack A-1"
    total_copies: int = 5


class LibraryIssueRequest(BaseModel):
    book_id: int
    borrower_name: str
    borrower_role: str = "Student"
    student_id: Optional[int] = None
    due_date: Optional[str] = None


class LibraryReturnRequest(BaseModel):
    fine_amount: float = 0.0


class VisitorCheckInRequest(BaseModel):
    visitor_name: str
    visitor_phone: str
    purpose: str
    host_name: str = "Front Office"
    pass_type: str = "Visitor"  # Visitor | Early Pickup
    student_id: Optional[int] = None


class OpsModuleConfigUpdate(BaseModel):
    library: bool = False
    gatepass: bool = False
    tasks: bool = False


async def _load_ops_config(db: AsyncSession) -> dict:
    keys = [meta[0] for meta in _OPS_MODULE_META.values()]
    res = await db.execute(select(SchoolModuleConfig).where(SchoolModuleConfig.module_key.in_(keys)))
    by_key = {row.module_key: row for row in res.scalars().all()}
    created = False
    config = {}
    for short_key, (db_key, label) in _OPS_MODULE_META.items():
        row = by_key.get(db_key)
        if not row:
            row = SchoolModuleConfig(
                module_key=db_key,
                label=label,
                category="Campus Operations",
                description=f"Optional toggle for {label} (held by default)",
                enabled=False,
            )
            db.add(row)
            created = True
        config[short_key] = bool(row.enabled)
    if created:
        await db.commit()
    return config


@router.get("/ops-config")
async def get_ops_module_config(db: AsyncSession = Depends(get_db)):
    return await _load_ops_config(db)


@router.put("/ops-config")
async def update_ops_module_config(req: OpsModuleConfigUpdate, db: AsyncSession = Depends(get_db)):
    await _load_ops_config(db)
    desired = {"library": req.library, "gatepass": req.gatepass, "tasks": req.tasks}
    keys = [meta[0] for meta in _OPS_MODULE_META.values()]
    res = await db.execute(select(SchoolModuleConfig).where(SchoolModuleConfig.module_key.in_(keys)))
    by_key = {row.module_key: row for row in res.scalars().all()}
    for short_key, (db_key, _) in _OPS_MODULE_META.items():
        if db_key in by_key:
            by_key[db_key].enabled = desired[short_key]
    await db.commit()
    return {"success": True, "config": desired}


@router.get("/students")
async def list_campus_students(db: AsyncSession = Depends(get_db)):
    """Lightweight student list for staff dropdowns (Library loans, Gate-pass)."""
    res = await db.execute(select(Student).order_by(Student.class_name, Student.name))
    return [
        {"id": s.id, "name": s.name, "class_name": s.class_name, "section": s.section}
        for s in res.scalars().all()
    ]


@router.get("/library/books")
async def get_library_books(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(LibraryBook).order_by(LibraryBook.id.asc()))
    rows = res.scalars().all()
    if not rows:
        defaults = [
            LibraryBook(isbn="978-81-7450-123-1", title="NCERT Mathematics Class 10", author="NCERT Editorial", category="Academic", shelf_location="Rack A-1", total_copies=12, available_copies=11),
            LibraryBook(isbn="978-81-7450-124-8", title="Concepts of Physics Vol 1", author="H.C. Verma", category="Science", shelf_location="Rack B-2", total_copies=8, available_copies=8),
            LibraryBook(isbn="978-0-14-345123-5", title="Wings of Fire", author="A.P.J. Abdul Kalam", category="Biography", shelf_location="Rack C-4", total_copies=6, available_copies=6),
            LibraryBook(isbn="978-0-19-807123-9", title="Oxford School Atlas", author="Oxford Press", category="Reference", shelf_location="Rack D-1", total_copies=10, available_copies=10),
        ]
        db.add_all(defaults)
        await db.commit()
        res = await db.execute(select(LibraryBook).order_by(LibraryBook.id.asc()))
        rows = res.scalars().all()
    return [
        {
            "id": b.id, "isbn": b.isbn, "title": b.title, "author": b.author,
            "category": b.category, "shelf_location": b.shelf_location,
            "total_copies": b.total_copies, "available_copies": b.available_copies,
        }
        for b in rows
    ]


@router.post("/library/books")
async def add_library_book(req: LibraryBookCreate, db: AsyncSession = Depends(get_db)):
    existing = await db.execute(select(LibraryBook).where(LibraryBook.isbn == req.isbn))
    if existing.scalars().first():
        raise HTTPException(status_code=400, detail="Book with this ISBN already exists")
    book = LibraryBook(
        isbn=req.isbn, title=req.title, author=req.author,
        category=req.category, shelf_location=req.shelf_location,
        total_copies=req.total_copies, available_copies=req.total_copies,
    )
    db.add(book)
    await db.commit()
    await db.refresh(book)
    return {
        "id": book.id, "isbn": book.isbn, "title": book.title, "author": book.author,
        "category": book.category, "shelf_location": book.shelf_location,
        "total_copies": book.total_copies, "available_copies": book.available_copies,
    }


@router.post("/library/books/bulk")
async def bulk_import_library_books(payload: dict, db: AsyncSession = Depends(get_db)):
    """Dry-run validate or bulk-insert library books from CSV rows."""
    rows = payload.get("rows") or []
    dry_run = bool(payload.get("dry_run", True))

    existing_res = await db.execute(select(LibraryBook.isbn))
    existing_isbns = {i.strip() for (i,) in existing_res.all() if i}

    valid_rows, errors, seen = [], [], set()
    duplicate_count = 0

    for idx, row in enumerate(rows, start=1):
        isbn = str(row.get("isbn", "")).strip()
        title = str(row.get("title", "")).strip()
        author = str(row.get("author", "")).strip()
        if not isbn or not title or not author:
            errors.append(f"Row {idx}: missing required 'isbn', 'title', or 'author'")
            continue
        if isbn in existing_isbns or isbn in seen:
            duplicate_count += 1
            errors.append(f"Row {idx}: duplicate isbn '{isbn}'")
            continue
        seen.add(isbn)
        copies = int(row.get("total_copies") or 5)
        valid_rows.append({
            "isbn": isbn, "title": title, "author": author,
            "category": str(row.get("category", "General")).strip() or "General",
            "shelf_location": str(row.get("shelf_location", "Rack A-1")).strip() or "Rack A-1",
            "total_copies": copies,
        })

    if not dry_run and valid_rows:
        for vr in valid_rows:
            db.add(LibraryBook(
                isbn=vr["isbn"], title=vr["title"], author=vr["author"],
                category=vr["category"], shelf_location=vr["shelf_location"],
                total_copies=vr["total_copies"], available_copies=vr["total_copies"],
            ))
        await db.commit()

    return {
        "dry_run": dry_run, "total_rows": len(rows),
        "valid_count": len(valid_rows), "duplicate_count": duplicate_count,
        "error_count": len(errors), "errors": errors[:20],
        "inserted_count": 0 if dry_run else len(valid_rows),
    }


@router.get("/library/loans")
async def get_library_loans(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(LibraryLoan).order_by(LibraryLoan.id.desc()))
    return [
        {
            "id": l.id, "book_id": l.book_id, "book_title": l.book_title,
            "borrower_name": l.borrower_name, "borrower_role": l.borrower_role,
            "student_id": l.student_id, "due_date": l.due_date,
            "status": l.status, "fine_amount": l.fine_amount,
        }
        for l in res.scalars().all()
    ]


@router.post("/library/issue")
async def issue_library_book(req: LibraryIssueRequest, db: AsyncSession = Depends(get_db)):
    book = await db.get(LibraryBook, req.book_id)
    if not book:
        raise HTTPException(status_code=404, detail="Library book not found")
    if (book.available_copies or 0) <= 0:
        raise HTTPException(status_code=400, detail="No available copies left to issue")

    book.available_copies -= 1
    due = req.due_date or (datetime.date.today() + datetime.timedelta(days=14)).isoformat()
    loan = LibraryLoan(
        book_id=book.id, book_title=book.title, borrower_name=req.borrower_name,
        borrower_role=req.borrower_role, student_id=req.student_id,
        due_date=due, status="Issued", fine_amount=0.0,
    )
    db.add(loan)
    await db.commit()
    await db.refresh(loan)
    if req.student_id:
        try:
            await create_system_notification(
                db=db,
                recipient_user_id=None,
                recipient_role="student",
                sender_name="Library Desk",
                sender_role="operation_coordinator",
                title=f"Library Book Issued: {book.title}",
                message=f"Issued to {req.borrower_name}. Please return by {due}.",
                notification_type="LIBRARY_BOOK_ISSUED",
                priority="NORMAL",
                action_url="/student",
                metadata_dict={"student_id": req.student_id, "loan_id": loan.id, "due_date": due},
            )
        except Exception as ne:
            logger.warning(f"Failed to notify student on library issue: {ne}")
    return {
        "id": loan.id, "book_id": loan.book_id, "book_title": loan.book_title,
        "borrower_name": loan.borrower_name, "borrower_role": loan.borrower_role,
        "student_id": loan.student_id, "due_date": loan.due_date,
        "status": loan.status, "fine_amount": loan.fine_amount,
    }


@router.post("/library/loans/{loan_id}/return")
async def return_library_book(loan_id: int, req: LibraryReturnRequest, db: AsyncSession = Depends(get_db)):
    loan = await db.get(LibraryLoan, loan_id)
    if not loan:
        raise HTTPException(status_code=404, detail="Library loan not found")
    if loan.status == "Returned":
        return {"success": True, "message": "Already returned"}

    loan.status = "Returned"
    loan.returned_at = datetime.datetime.utcnow()
    loan.fine_amount = req.fine_amount or 0.0
    book = await db.get(LibraryBook, loan.book_id)
    if book and book.available_copies < book.total_copies:
        book.available_copies += 1
    await db.commit()
    return {"success": True, "message": f"Returned '{loan.book_title}'"}


@router.get("/visitors")
async def get_visitors(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(VisitorGatePass).order_by(VisitorGatePass.id.desc()))
    return [
        {
            "id": v.id, "visitor_name": v.visitor_name, "visitor_phone": v.visitor_phone,
            "purpose": v.purpose, "host_name": v.host_name, "pass_type": v.pass_type,
            "badge_no": v.badge_no, "status": v.status,
            "checked_in_at": v.checked_in_at.isoformat() if v.checked_in_at else None,
            "checked_out_at": v.checked_out_at.isoformat() if v.checked_out_at else None,
        }
        for v in res.scalars().all()
    ]


@router.post("/visitors/check-in")
async def check_in_visitor(req: VisitorCheckInRequest, db: AsyncSession = Depends(get_db)):
    badge_no = f"GP-{int(datetime.datetime.utcnow().timestamp()) % 10000:04d}"
    vp = VisitorGatePass(
        visitor_name=req.visitor_name, visitor_phone=req.visitor_phone,
        purpose=req.purpose, host_name=req.host_name, pass_type=req.pass_type,
        student_id=req.student_id, badge_no=badge_no, status="Checked In",
    )
    db.add(vp)
    await db.commit()
    await db.refresh(vp)

    # Child-Safety Guard: Notify Parent on Student Early Pickup / Outpass
    if req.pass_type == "Early Pickup" and req.student_id:
        std = await db.get(Student, req.student_id)
        if std:
            try:
                await create_system_notification(
                    db=db,
                    recipient_user_id=std.parent_user_id if std.parent_user_id else None,
                    recipient_role="parent",
                    sender_name="Operation Coordinator",
                    sender_role="operation_coordinator",
                    title=f"Campus Outpass Issued: {std.name}",
                    message=f"Gate Pass {badge_no} issued for Early Pickup by {req.visitor_name} ({req.purpose}).",
                    notification_type="STUDENT_OUTPASS_ALERT",
                    priority="CRITICAL",
                    action_url="/parent",
                    metadata_dict={"student_id": std.id, "badge_no": badge_no, "pass_type": req.pass_type},
                )
            except Exception as ne:
                logger.warning(f"Failed to notify parent on outpass: {ne}")

    db.add(SecurityAuditLog(
        actor_name="Operation Coordinator",
        actor_role="operation_coordinator",
        action_type="GATE_PASS_ISSUED",
        target_entity=f"{req.pass_type}: {badge_no} ({req.visitor_name})",
        status="VERIFIED",
        details=req.purpose,
    ))
    await db.commit()
    return {
        "id": vp.id, "visitor_name": vp.visitor_name, "visitor_phone": vp.visitor_phone,
        "purpose": vp.purpose, "host_name": vp.host_name, "pass_type": vp.pass_type,
        "badge_no": vp.badge_no, "status": vp.status,
        "checked_in_at": vp.checked_in_at.isoformat() if vp.checked_in_at else None,
        "checked_out_at": None,
    }


@router.post("/visitors/{pass_id}/check-out")
async def check_out_visitor(pass_id: int, db: AsyncSession = Depends(get_db)):
    vp = await db.get(VisitorGatePass, pass_id)
    if not vp:
        raise HTTPException(status_code=404, detail="Gate pass not found")
    vp.status = "Checked Out"
    vp.checked_out_at = datetime.datetime.utcnow()
    await db.commit()
    if vp.pass_type == "Early Pickup" and vp.student_id:
        std = await db.get(Student, vp.student_id)
        if std:
            try:
                await create_system_notification(
                    db=db,
                    recipient_user_id=std.parent_user_id if std.parent_user_id else None,
                    recipient_role="parent",
                    sender_name="Operation Coordinator",
                    sender_role="operation_coordinator",
                    title=f"Campus Departure Confirmed: {std.name}",
                    message=f"Gate Pass {vp.badge_no} checked out at campus gate with {vp.visitor_name}.",
                    notification_type="STUDENT_OUTPASS_CHECKOUT",
                    priority="HIGH",
                    action_url="/parent",
                    metadata_dict={"student_id": std.id, "badge_no": vp.badge_no},
                )
            except Exception as ne:
                logger.warning(f"Failed to notify parent on outpass checkout: {ne}")
    return {"success": True, "message": f"Badge {vp.badge_no} checked out."}


@router.get("/curricula")
async def get_curricula(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(CurriculumGradeSchema).order_by(CurriculumGradeSchema.id.asc()))
    rows = res.scalars().all()
    if not rows:
        defaults = [
            CurriculumGradeSchema(board_code="CBSE", board_name="CBSE (9-Point Grading Scale)", grading_rules_json=json.dumps([{"grade": "A1", "range": "91-100"}, {"grade": "A2", "range": "81-90"}]), is_active=True),
            CurriculumGradeSchema(board_code="ICSE", board_name="ICSE / ISC (Percentage + Group Weightage)", grading_rules_json=json.dumps([{"grade": "1", "range": "90-100"}, {"grade": "2", "range": "80-89"}]), is_active=False),
        ]
        db.add_all(defaults)
        await db.commit()
        res = await db.execute(select(CurriculumGradeSchema).order_by(CurriculumGradeSchema.id.asc()))
        rows = res.scalars().all()
    return [
        {
            "id": c.id, "board_code": c.board_code, "board_name": c.board_name,
            "grading_rules": json.loads(c.grading_rules_json or "[]"), "is_active": c.is_active,
        }
        for c in rows
    ]


@router.post("/curricula/{board_code}/activate")
async def activate_curriculum(board_code: str, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(CurriculumGradeSchema))
    for c in res.scalars().all():
        c.is_active = (c.board_code.upper() == board_code.upper())
    await db.commit()
    return {"success": True, "active_board": board_code.upper()}
