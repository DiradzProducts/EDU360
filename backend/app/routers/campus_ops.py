import datetime
import json
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.rbac import require_role
from app.models.models import CurriculumGradeSchema, FeeMilestone, LibraryBook, LibraryLoan, Student, VisitorGatePass

_STAFF_DEPS = [Depends(require_role(["admin", "super_admin", "academic_coordinator", "inventory_coordinator", "accounts_coordinator", "teacher"]))]
router = APIRouter(prefix="/api/campus", tags=["campus_ops"], dependencies=_STAFF_DEPS)


@router.get("/students")
async def list_campus_students(db: AsyncSession = Depends(get_db)):
    """Lightweight student list for staff dropdowns (Library loans, PDC, Gate-pass)."""
    res = await db.execute(select(Student).order_by(Student.class_name, Student.name))
    return [
        {"id": s.id, "name": s.name, "class_name": s.class_name, "section": s.section}
        for s in res.scalars().all()
    ]


# =========================================================================
# 1. LIBRARY MANAGEMENT
# =========================================================================

@router.get("/library/books")
async def list_library_books(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(LibraryBook).order_by(LibraryBook.title))
    return [
        {
            "id": b.id,
            "isbn": b.isbn,
            "title": b.title,
            "author": b.author,
            "category": b.category,
            "shelf_location": b.shelf_location,
            "total_copies": b.total_copies,
            "available_copies": b.available_copies,
        }
        for b in res.scalars().all()
    ]


@router.post("/library/books", status_code=201)
async def add_library_book(payload: dict, db: AsyncSession = Depends(get_db)):
    isbn = str(payload.get("isbn", "")).strip()
    title = str(payload.get("title", "")).strip()
    author = str(payload.get("author", "")).strip()
    if not isbn or not title or not author:
        raise HTTPException(status_code=400, detail="isbn, title, and author are required.")

    existing = await db.execute(select(LibraryBook).where(LibraryBook.isbn == isbn))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail=f"Book with ISBN '{isbn}' already exists.")

    copies = int(payload.get("total_copies") or 5)
    book = LibraryBook(
        isbn=isbn,
        title=title,
        author=author,
        category=str(payload.get("category", "General")).strip(),
        shelf_location=str(payload.get("shelf_location", "Rack A-1")).strip(),
        total_copies=copies,
        available_copies=copies,
    )
    db.add(book)
    await db.commit()
    await db.refresh(book)
    return {
        "id": book.id,
        "isbn": book.isbn,
        "title": book.title,
        "author": book.author,
        "category": book.category,
        "shelf_location": book.shelf_location,
        "total_copies": book.total_copies,
        "available_copies": book.available_copies,
    }


@router.post("/library/books/bulk")
async def bulk_import_library_books(payload: dict, db: AsyncSession = Depends(get_db)):
    """Dry-run validate or bulk-insert library books from CSV rows."""
    rows = payload.get("rows") or []
    dry_run = bool(payload.get("dry_run", True))

    existing_res = await db.execute(select(LibraryBook.isbn))
    existing_isbns = {i.strip() for (i,) in existing_res.all() if i}

    valid_rows = []
    errors = []
    duplicate_count = 0
    seen = set()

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
            "isbn": isbn,
            "title": title,
            "author": author,
            "category": str(row.get("category", "General")).strip() or "General",
            "shelf_location": str(row.get("shelf_location", "Rack A-1")).strip() or "Rack A-1",
            "total_copies": copies,
        })

    if not dry_run and valid_rows:
        for vr in valid_rows:
            db.add(LibraryBook(
                isbn=vr["isbn"],
                title=vr["title"],
                author=vr["author"],
                category=vr["category"],
                shelf_location=vr["shelf_location"],
                total_copies=vr["total_copies"],
                available_copies=vr["total_copies"],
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


@router.get("/library/loans")
async def list_library_loans(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(LibraryLoan).order_by(LibraryLoan.id.desc()))
    return [
        {
            "id": l.id,
            "book_id": l.book_id,
            "book_title": l.book_title,
            "borrower_name": l.borrower_name,
            "borrower_role": l.borrower_role,
            "student_id": l.student_id,
            "due_date": l.due_date,
            "status": l.status,
            "fine_amount": l.fine_amount,
        }
        for l in res.scalars().all()
    ]


@router.post("/library/issue", status_code=201)
async def issue_library_book(payload: dict, db: AsyncSession = Depends(get_db)):
    book_id = int(payload.get("book_id") or 0)
    borrower_name = str(payload.get("borrower_name", "")).strip()
    due_date = str(payload.get("due_date", (datetime.date.today() + datetime.timedelta(days=14)).isoformat())).strip()
    if not book_id or not borrower_name:
        raise HTTPException(status_code=400, detail="book_id and borrower_name are required.")

    b_res = await db.execute(select(LibraryBook).where(LibraryBook.id == book_id))
    book = b_res.scalars().first()
    if not book:
        raise HTTPException(status_code=404, detail="Book not found.")
    if book.available_copies <= 0:
        raise HTTPException(status_code=400, detail="No available copies left for this book.")

    book.available_copies -= 1
    loan = LibraryLoan(
        book_id=book.id,
        book_title=book.title,
        borrower_name=borrower_name,
        borrower_role=str(payload.get("borrower_role", "Student")).strip(),
        student_id=payload.get("student_id"),
        due_date=due_date,
        status="Issued",
    )
    db.add(loan)
    await db.commit()
    await db.refresh(loan)
    return {
        "id": loan.id,
        "book_id": loan.book_id,
        "book_title": loan.book_title,
        "borrower_name": loan.borrower_name,
        "borrower_role": loan.borrower_role,
        "student_id": loan.student_id,
        "due_date": loan.due_date,
        "status": loan.status,
        "fine_amount": loan.fine_amount,
    }


@router.post("/library/loans/{loan_id}/return")
async def return_library_book(loan_id: int, payload: dict, db: AsyncSession = Depends(get_db)):
    l_res = await db.execute(select(LibraryLoan).where(LibraryLoan.id == loan_id))
    loan = l_res.scalars().first()
    if not loan:
        raise HTTPException(status_code=404, detail="Loan record not found.")
    if loan.status == "Returned":
        raise HTTPException(status_code=400, detail="Book already returned.")

    fine = float(payload.get("fine_amount") or 0.0)
    loan.status = "Returned"
    loan.returned_at = datetime.datetime.utcnow()
    loan.fine_amount = fine

    b_res = await db.execute(select(LibraryBook).where(LibraryBook.id == loan.book_id))
    book = b_res.scalars().first()
    if book:
        book.available_copies = min(book.total_copies, book.available_copies + 1)

    if fine > 0 and loan.student_id:
        db.add(FeeMilestone(
            student_id=loan.student_id,
            title=f"Library Overdue Fine ({loan.book_title})",
            amount=fine,
            due_date="Immediate",
            status="Pending",
        ))

    await db.commit()
    return {"id": loan.id, "status": loan.status, "fine_amount": loan.fine_amount}


# =========================================================================
# 2. VISITOR MANAGEMENT & STUDENT GATE-PASS
# =========================================================================

@router.get("/visitors")
async def list_visitors(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(VisitorGatePass).order_by(VisitorGatePass.id.desc()))
    return [
        {
            "id": v.id,
            "visitor_name": v.visitor_name,
            "visitor_phone": v.visitor_phone,
            "purpose": v.purpose,
            "host_name": v.host_name,
            "pass_type": v.pass_type,
            "badge_no": v.badge_no,
            "status": v.status,
            "checked_in_at": v.checked_in_at.isoformat() if v.checked_in_at else None,
            "checked_out_at": v.checked_out_at.isoformat() if v.checked_out_at else None,
        }
        for v in res.scalars().all()
    ]


@router.post("/visitors/check-in", status_code=201)
async def check_in_visitor(payload: dict, db: AsyncSession = Depends(get_db)):
    name = str(payload.get("visitor_name", "")).strip()
    phone = str(payload.get("visitor_phone", "")).strip()
    purpose = str(payload.get("purpose", "")).strip()
    if not name or not phone or not purpose:
        raise HTTPException(status_code=400, detail="visitor_name, visitor_phone, and purpose are required.")

    badge_no = f"GP-{int(datetime.datetime.utcnow().timestamp()) % 10000:04d}"
    vp = VisitorGatePass(
        visitor_name=name,
        visitor_phone=phone,
        purpose=purpose,
        host_name=str(payload.get("host_name", "Principal / Front Office")).strip(),
        pass_type=str(payload.get("pass_type", "Visitor")).strip(),
        student_id=payload.get("student_id"),
        badge_no=badge_no,
        status="Checked In",
    )
    db.add(vp)
    await db.commit()
    await db.refresh(vp)
    return {
        "id": vp.id,
        "visitor_name": vp.visitor_name,
        "visitor_phone": vp.visitor_phone,
        "purpose": vp.purpose,
        "host_name": vp.host_name,
        "pass_type": vp.pass_type,
        "badge_no": vp.badge_no,
        "status": vp.status,
        "checked_in_at": vp.checked_in_at.isoformat() if vp.checked_in_at else None,
        "checked_out_at": None,
    }


@router.post("/visitors/{pass_id}/check-out")
async def check_out_visitor(pass_id: int, db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(VisitorGatePass).where(VisitorGatePass.id == pass_id))
    vp = res.scalars().first()
    if not vp:
        raise HTTPException(status_code=404, detail="Visitor gate-pass not found.")
    vp.status = "Checked Out"
    vp.checked_out_at = datetime.datetime.utcnow()
    await db.commit()
    return {"id": vp.id, "status": vp.status, "checked_out_at": vp.checked_out_at.isoformat()}


# =========================================================================
# 3. MULTI-CURRICULUM GRADEBOOK SCHEMAS (CBSE / ICSE / STATE / IB)
# =========================================================================

@router.get("/curricula")
async def list_curricula(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(CurriculumGradeSchema).order_by(CurriculumGradeSchema.id))
    return [
        {
            "id": c.id,
            "board_code": c.board_code,
            "board_name": c.board_name,
            "grading_rules": json.loads(c.grading_rules_json or "[]"),
            "is_active": bool(c.is_active),
        }
        for c in res.scalars().all()
    ]


@router.post("/curricula/{board_code}/activate")
async def activate_curriculum(board_code: str, db: AsyncSession = Depends(get_db)):
    code = board_code.strip().upper()
    res = await db.execute(select(CurriculumGradeSchema).where(CurriculumGradeSchema.board_code == code))
    target = res.scalars().first()
    if not target:
        raise HTTPException(status_code=404, detail=f"Curriculum '{code}' not found.")

    await db.execute(update(CurriculumGradeSchema).values(is_active=False))
    target.is_active = True
    await db.commit()
    return {"board_code": target.board_code, "board_name": target.board_name, "is_active": True}
