import datetime
import json
import logging
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update, or_, and_, desc

from app.core.database import get_db
from app.core.rbac import require_role
from pydantic import BaseModel
from app.models.models import (
    InventoryItem, InventoryMovement, AssetCustodyLog,
    PurchaseOrder, Student, Notification, ExitClearance,
    StudentKitIssue, StoreExpenditure, StoreVendor, TeacherEquipmentRequest, FeeMilestone
)
from app.schemas.schemas import (
    InventoryItemCreate, InventoryItemResponse,
    StockAdjustmentRequest, RequisitionPORequest,
    InventoryMovementResponse, AssetCustodyCheckoutRequest,
    AssetCustodyReturnRequest, AssetCustodyLogResponse,
    ClearanceCheckResponse, PurchaseOrderResponse
)
from app.routers.notifications import create_system_notification

logger = logging.getLogger("edu360.inventory")

router = APIRouter(
    prefix="/api/inventory",
    tags=["inventory"],
    dependencies=[Depends(require_role(["inventory_coordinator", "academic_coordinator", "admin", "principal", "super_admin"]))]
)
shared_router = APIRouter(
    prefix="/api/inventory",
    tags=["inventory"],
    dependencies=[Depends(require_role(["teacher", "inventory_coordinator", "accounts_coordinator", "academic_coordinator", "admin", "principal", "super_admin"]))]
)
kit_read_router = APIRouter(
    prefix="/api/inventory",
    tags=["inventory"],
    dependencies=[Depends(require_role(["parent", "student", "inventory_coordinator", "accounts_coordinator", "academic_coordinator", "admin", "principal", "super_admin"]))]
)


# =========================================================================
# 1. INVENTORY ITEMS & REAGENTS LEDGER
# =========================================================================

@router.get("/items", response_model=List[InventoryItemResponse])
async def get_inventory_items(
    category: Optional[str] = Query(None, description="Filter by category"),
    condition: Optional[str] = Query(None, description="Filter by condition"),
    search: Optional[str] = Query(None, description="Search by name, tag or location"),
    db: AsyncSession = Depends(get_db)
):
    """
    Fetch all inventory items, lab consumables, and digital hardware with optional filters.
    """
    uni_check = await db.execute(select(InventoryItem.id).where(InventoryItem.category == "Uniforms"))
    if not uni_check.scalars().first():
        store_defaults = [
            InventoryItem(
                asset_tag="UNI-SUM-101",
                name="School Complete Summer Uniform Set (Shirt, Trousers/Skirt, Belt & Tie)",
                category="Uniforms",
                sub_category="Summer Uniform",
                location="Central Uniform Store Rack A",
                total_stock=220,
                available_stock=220,
                issued_count=0,
                damaged_count=0,
                reorder_level=35,
                unit_of_measure="Sets",
                unit_cost=1250.0,
                amc_vendor="Raymond School Uniforms & Tailors",
                condition="Optimal",
            ),
            InventoryItem(
                asset_tag="UNI-WIN-102",
                name="School Winter Blazer & House Tracksuit Set",
                category="Uniforms",
                sub_category="Winter Uniform",
                location="Central Uniform Store Rack B",
                total_stock=160,
                available_stock=160,
                issued_count=0,
                damaged_count=0,
                reorder_level=25,
                unit_of_measure="Sets",
                unit_cost=1850.0,
                amc_vendor="Raymond School Uniforms & Tailors",
                condition="Optimal",
            ),
            InventoryItem(
                asset_tag="BK-CBSE-105",
                name="CBSE Class 1–5 Foundation Textbook & Ruled Notebook Bundle",
                category="Books/Stationery",
                sub_category="Primary Curricula",
                location="Central Textbook Repository Shelf 1",
                total_stock=260,
                available_stock=260,
                issued_count=0,
                damaged_count=0,
                reorder_level=40,
                unit_of_measure="Sets",
                unit_cost=520.0,
                amc_vendor="NCERT & CBSE Academic Book Depot",
                condition="Optimal",
            ),
            InventoryItem(
                asset_tag="BK-CBSE-910",
                name="CBSE Class 9–10 Board Exam Textbook, Lab Manual & Atlas Bundle",
                category="Books/Stationery",
                sub_category="Secondary Curricula",
                location="Central Textbook Repository Shelf 5",
                total_stock=240,
                available_stock=240,
                issued_count=0,
                damaged_count=0,
                reorder_level=35,
                unit_of_measure="Sets",
                unit_cost=780.0,
                amc_vendor="NCERT & CBSE Academic Book Depot",
                condition="Optimal",
            ),
        ]
        db.add_all(store_defaults)
        await db.commit()

    query = select(InventoryItem).order_by(InventoryItem.category, InventoryItem.name)

    if category and category.lower() != "all":
        query = query.where(InventoryItem.category == category)
    if condition and condition.lower() != "all":
        query = query.where(InventoryItem.condition == condition)
    if search:
        s = f"%{search.strip()}%"
        query = query.where(
            or_(
                InventoryItem.name.ilike(s),
                InventoryItem.asset_tag.ilike(s),
                InventoryItem.location.ilike(s)
            )
        )

    result = await db.execute(query)
    return result.scalars().all()


@router.post("/items", response_model=InventoryItemResponse, status_code=status.HTTP_201_CREATED)
async def create_inventory_item(
    payload: InventoryItemCreate,
    db: AsyncSession = Depends(get_db)
):
    """
    Provision a new inventory item or lab chemical asset into the database.
    """
    # Check for duplicate asset tag
    existing = await db.execute(select(InventoryItem).where(InventoryItem.asset_tag == payload.asset_tag))
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=400,
            detail=f"Asset Tag '{payload.asset_tag}' already exists in inventory register."
        )

    available = max(0, payload.total_stock - payload.issued_count - payload.damaged_count)
    cond = payload.condition
    if available <= payload.reorder_level:
        cond = "Low Buffer"

    item = InventoryItem(
        asset_tag=payload.asset_tag,
        name=payload.name,
        category=payload.category,
        sub_category=payload.sub_category,
        location=payload.location,
        total_stock=payload.total_stock,
        available_stock=available,
        issued_count=payload.issued_count,
        damaged_count=payload.damaged_count,
        reorder_level=payload.reorder_level,
        unit_of_measure=payload.unit_of_measure,
        unit_cost=payload.unit_cost,
        amc_vendor=payload.amc_vendor,
        amc_valid_until=payload.amc_valid_until,
        condition=cond,
        last_audited=payload.last_audited or datetime.datetime.utcnow().strftime("%d %b %Y")
    )
    db.add(item)
    await db.flush()

    # Log initial movement
    movement = InventoryMovement(
        item_id=item.id,
        movement_type="Initial Stock Provision",
        quantity=payload.total_stock,
        reference_no=item.asset_tag,
        recorded_by="Mrs. Shalini Rao (Store Lead)",
        notes=f"Initial provisioning of {item.name} in {item.location}"
    )
    db.add(movement)
    await db.commit()
    await db.refresh(item)
    return item


class ReorderLevelUpdateRequest(BaseModel):
    reorder_level: int
    updated_by: Optional[str] = "Mrs. Shalini Rao (Store Lead)"


@router.patch("/items/{item_id}/reorder-level", response_model=InventoryItemResponse)
async def update_inventory_reorder_level(
    item_id: int,
    payload: ReorderLevelUpdateRequest,
    db: AsyncSession = Depends(get_db),
):
    """Update an item's minimum buffer threshold and record who set it."""
    item = await db.get(InventoryItem, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Inventory item not found.")
    item.reorder_level = max(0, payload.reorder_level)
    item.buffer_set_by = (payload.updated_by or "Store Lead").strip()
    avail = item.available_stock if item.available_stock is not None else item.total_stock
    item.condition = "Low Buffer" if avail <= item.reorder_level else "Optimal"
    await db.commit()
    await db.refresh(item)
    return item


@router.patch("/items/{item_id}/stock", response_model=InventoryItemResponse)
async def adjust_inventory_stock(
    item_id: int,
    payload: StockAdjustmentRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Quick stock adjustment (+/- count) for laboratory consumption, breakages, or manual restock.
    """
    item = await db.get(InventoryItem, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Inventory item not found.")

    if payload.delta == 0:
        raise HTTPException(status_code=400, detail="Adjustment quantity cannot be 0.")

    reason_low = (payload.reason or "").lower()
    is_breakage = "breakage" in reason_low or "damage" in reason_low

    if is_breakage and payload.delta < 0:
        broken_qty = abs(payload.delta)
        if broken_qty > item.available_stock:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot log {broken_qty} broken units when only {item.available_stock} are available on shelf. For issued items, use Custody -> Inspect / Damage.",
            )
        item.damaged_count = (item.damaged_count or 0) + broken_qty
        item.available_stock = max(0, item.total_stock - item.issued_count - item.damaged_count)
    else:
        min_required_total = (item.issued_count or 0) + (item.damaged_count or 0)
        new_total = item.total_stock + payload.delta
        if new_total < min_required_total:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot reduce total stock below {min_required_total} (Issued: {item.issued_count}, Damaged: {item.damaged_count}).",
            )
        item.total_stock = new_total
        item.available_stock = max(0, new_total - item.issued_count - item.damaged_count)

    # Condition state machine
    if item.available_stock <= item.reorder_level:
        item.condition = "Low Buffer"
    elif item.damaged_count > 0 and item.damaged_count >= item.total_stock * 0.5:
        item.condition = "Needs Attention"
    else:
        item.condition = "Optimal"

    item.last_audited = datetime.datetime.utcnow().strftime("%d %b %Y")

    # Log movement
    movement = InventoryMovement(
        item_id=item.id,
        movement_type=payload.reason,
        quantity=payload.delta,
        reference_no=f"ADJ-{datetime.datetime.utcnow().strftime('%Y%m%d%H%M')}",
        recorded_by=payload.recorded_by or "Mrs. Shalini Rao (Store Lead)",
        notes=payload.notes or f"Stock adjusted by {payload.delta} {item.unit_of_measure} for {payload.reason}"
    )
    db.add(movement)
    await db.commit()
    await db.refresh(item)
    return item


@router.delete("/items/{item_id}")
async def delete_inventory_item(item_id: int, db: AsyncSession = Depends(get_db)):
    """Delete an inventory catalog item (blocked if any units are currently issued in custody)."""
    item = await db.get(InventoryItem, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Inventory item not found.")
    if (item.issued_count or 0) > 0:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot delete '{item.name}' while {item.issued_count} unit(s) are currently issued in custody. Check-in all issued units first.",
        )
    name = item.name
    await db.delete(item)
    await db.commit()
    return {"success": True, "message": f"Deleted '{name}' from inventory catalog."}


# =========================================================================
# 2. 1-CLICK REQUISITION TO ACCOUNTS PO BRIDGE
# =========================================================================

@router.post("/items/{item_id}/requisition-po", response_model=PurchaseOrderResponse)
async def create_requisition_purchase_order(
    item_id: int,
    payload: RequisitionPORequest,
    db: AsyncSession = Depends(get_db)
):
    """
    1-Click Requisition PO bridge: When an item reaches low buffer, auto-drafts a pending
    Purchase Order for the Accounts Coordinator (Mr. Arvind Krishnan) to authorize.
    """
    item = await db.get(InventoryItem, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Inventory item not found.")

    po_count_res = await db.execute(select(PurchaseOrder))
    existing_count = len(po_count_res.scalars().all())
    po_no = f"PO-2026-OCT-{100 + existing_count + 1}"

    items_data = [
        {
            "item_id": item.id,
            "asset_tag": item.asset_tag,
            "item_name": item.name,
            "quantity": payload.quantity,
            "unit_price": payload.unit_price,
            "total": payload.quantity * payload.unit_price,
            "unit": item.unit_of_measure
        }
    ]

    total_amount = payload.quantity * payload.unit_price

    po = PurchaseOrder(
        po_number=po_no,
        department=payload.department or item.category,
        vendor_name=payload.vendor_name,
        items_json=json.dumps(items_data),
        total_amount=total_amount,
        expected_delivery_date=payload.expected_delivery_date or "Within 5 Working Days",
        status="Pending Admin Approval",
        notes=payload.notes or f"Auto-requisitioned by Store Lead: Buffer replenishment for {item.name}"
    )
    db.add(po)

    # In-App Notification for Principal / Admin Approval
    try:
        await create_system_notification(
            db=db,
            sender_name="Mrs. Shalini Rao (Store Lead)",
            sender_role="inventory_coordinator",
            recipient_role="admin",
            title=f"Purchase Approval Needed: {po_no}",
            message=f"Store Lead requested ₹{total_amount:,.2f} for {payload.quantity} {item.unit_of_measure} of {item.name}.",
            notification_type="PO_APPROVAL_REQUIRED",
            priority="HIGH",
            action_url="/admin?tab=inventory_oversight"
        )
    except Exception as e:
        logger.warning(f"Failed to emit notification: {e}")

    await db.commit()
    await db.refresh(po)
    return po


# =========================================================================
# 3. DAILY EQUIPMENT CUSTODY REGISTER (CHECK-IN / CHECK-OUT)
# =========================================================================

@router.get("/custody", response_model=List[AssetCustodyLogResponse])
async def get_custody_logs(
    status: Optional[str] = Query(None, description="Active or Returned"),
    borrower_role: Optional[str] = Query(None, description="Teacher, Student, or Staff"),
    search: Optional[str] = Query(None, description="Search borrower name or item"),
    db: AsyncSession = Depends(get_db)
):
    """
    Fetch daily asset loans and active custody records.
    """
    query = (
        select(AssetCustodyLog, InventoryItem.name, InventoryItem.asset_tag)
        .join(InventoryItem, AssetCustodyLog.item_id == InventoryItem.id)
        .order_by(desc(AssetCustodyLog.checkout_time))
    )

    if status and status.lower() != "all":
        query = query.where(AssetCustodyLog.status == status)
    if borrower_role and borrower_role.lower() != "all":
        query = query.where(AssetCustodyLog.borrower_role == borrower_role)
    if search:
        s = f"%{search.strip()}%"
        query = query.where(
            or_(
                AssetCustodyLog.borrower_name.ilike(s),
                AssetCustodyLog.class_room.ilike(s),
                InventoryItem.name.ilike(s),
                InventoryItem.asset_tag.ilike(s)
            )
        )

    result = await db.execute(query)
    rows = result.all()

    logs = []
    for log, item_name, asset_tag in rows:
        logs.append(
            AssetCustodyLogResponse(
                id=log.id,
                item_id=log.item_id,
                item_name=item_name,
                asset_tag=asset_tag,
                borrower_name=log.borrower_name,
                borrower_role=log.borrower_role,
                borrower_ref_id=log.borrower_ref_id,
                class_room=log.class_room,
                quantity=log.quantity,
                checkout_time=log.checkout_time,
                expected_return_time=log.expected_return_time,
                actual_return_time=log.actual_return_time,
                condition_on_return=log.condition_on_return,
                fine_assessed=log.fine_assessed,
                status=log.status
            )
        )
    return logs


@router.post("/custody/checkout", response_model=AssetCustodyLogResponse)
async def checkout_asset(
    payload: AssetCustodyCheckoutRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Check-out equipment or tablets to a teacher, class or student.
    Decrements available stock and creates an active custody log.
    """
    item = await db.get(InventoryItem, payload.item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Inventory item not found.")

    if item.available_stock < payload.quantity:
        raise HTTPException(
            status_code=400,
            detail=f"Insufficient available stock. Requested: {payload.quantity}, Available: {item.available_stock}."
        )

    # Decrement available, increment issued
    item.available_stock = max(0, item.available_stock - payload.quantity)
    item.issued_count = item.issued_count + payload.quantity

    custody = AssetCustodyLog(
        item_id=item.id,
        borrower_name=payload.borrower_name,
        borrower_role=payload.borrower_role,
        borrower_ref_id=payload.borrower_ref_id,
        class_room=payload.class_room,
        quantity=payload.quantity,
        checkout_time=datetime.datetime.utcnow(),
        expected_return_time=payload.expected_return_time or (datetime.datetime.utcnow() + datetime.timedelta(hours=6)),
        condition_on_return="Pending Return",
        fine_assessed=0.0,
        status="Active"
    )
    db.add(custody)
    await db.flush()

    movement = InventoryMovement(
        item_id=item.id,
        movement_type="Issued on Loan",
        quantity=-payload.quantity,
        reference_no=f"CUST-0{custody.id}",
        recorded_by="Mrs. Shalini Rao (Store Lead)",
        notes=f"Issued {payload.quantity} {item.unit_of_measure} to {payload.borrower_name} ({payload.class_room or payload.borrower_role})"
    )
    db.add(movement)
    await db.commit()
    await db.refresh(custody)

    return AssetCustodyLogResponse(
        id=custody.id,
        item_id=item.id,
        item_name=item.name,
        asset_tag=item.asset_tag,
        borrower_name=custody.borrower_name,
        borrower_role=custody.borrower_role,
        borrower_ref_id=custody.borrower_ref_id,
        class_room=custody.class_room,
        quantity=custody.quantity,
        checkout_time=custody.checkout_time,
        expected_return_time=custody.expected_return_time,
        actual_return_time=custody.actual_return_time,
        condition_on_return=custody.condition_on_return,
        fine_assessed=custody.fine_assessed,
        status=custody.status
    )


@router.post("/custody/{log_id}/return", response_model=AssetCustodyLogResponse)
async def return_asset(
    log_id: int,
    payload: AssetCustodyReturnRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Check-in returned equipment: restores available stock, marks custody log 'Returned',
    and records any damaged count or assessed fee.
    """
    custody = await db.get(AssetCustodyLog, log_id)
    if not custody:
        raise HTTPException(status_code=404, detail="Custody log not found.")

    if custody.status == "Returned":
        raise HTTPException(status_code=400, detail="This custody loan has already been closed and returned.")

    item = await db.get(InventoryItem, custody.item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Linked inventory item not found.")

    custody.status = "Returned"
    custody.actual_return_time = datetime.datetime.utcnow()
    custody.condition_on_return = payload.condition_on_return
    custody.fine_assessed = payload.fine_assessed

    # Calculate restored stock
    returned_intact = max(0, custody.quantity - payload.damaged_qty)
    item.issued_count = max(0, item.issued_count - custody.quantity)
    item.available_stock = item.available_stock + returned_intact
    if payload.damaged_qty > 0:
        item.damaged_count = item.damaged_count + payload.damaged_qty

    # Recheck condition
    if item.available_stock <= item.reorder_level:
        item.condition = "Low Buffer"
    else:
        item.condition = "Optimal"

    movement = InventoryMovement(
        item_id=item.id,
        movement_type="Loan Check-in",
        quantity=returned_intact,
        reference_no=f"RET-0{custody.id}",
        recorded_by="Mrs. Shalini Rao (Store Lead)",
        notes=payload.notes or f"Returned {returned_intact} intact, {payload.damaged_qty} damaged. Condition: {payload.condition_on_return}"
    )
    db.add(movement)

    # Auto-notify Admin (high-value damage) & Accounts (damage recovery fine)
    try:
        damaged_value = (item.unit_cost or 0) * payload.damaged_qty
        if payload.damaged_qty > 0 and (damaged_value >= 5000 or (payload.fine_assessed or 0) > 0):
            await create_system_notification(
                db=db,
                recipient_role="admin",
                sender_name="Mrs. Shalini Rao (Store Lead)",
                sender_role="inventory_coordinator",
                title=f"Asset Damage Recovery Alert: {item.name}",
                message=f"{custody.borrower_name} ({custody.borrower_role}) returned {payload.damaged_qty} damaged unit(s). Assessed recovery: ₹{payload.fine_assessed:,.0f}.",
                notification_type="ASSET_DAMAGE_RECOVERY",
                priority="HIGH",
                action_url="/admin?tab=inventory_oversight",
            )
        if (payload.fine_assessed or 0) > 0:
            await create_system_notification(
                db=db,
                recipient_role="accounts_coordinator",
                sender_name="Mrs. Shalini Rao (Store Lead)",
                sender_role="inventory_coordinator",
                title=f"Damage Recovery Fee: {custody.borrower_name}",
                message=f"Collect ₹{payload.fine_assessed:,.0f} damage recovery for {item.name} ({payload.damaged_qty} unit(s) damaged).",
                notification_type="DAMAGE_RECOVERY_FEE",
                priority="HIGH",
                action_url="/accounts_coordinator",
            )
    except Exception as ne:
        logger.warning(f"Failed to emit damage recovery notification: {ne}")

    await db.commit()
    await db.refresh(custody)

    return AssetCustodyLogResponse(
        id=custody.id,
        item_id=item.id,
        item_name=item.name,
        asset_tag=item.asset_tag,
        borrower_name=custody.borrower_name,
        borrower_role=custody.borrower_role,
        borrower_ref_id=custody.borrower_ref_id,
        class_room=custody.class_room,
        quantity=custody.quantity,
        checkout_time=custody.checkout_time,
        expected_return_time=custody.expected_return_time,
        actual_return_time=custody.actual_return_time,
        condition_on_return=custody.condition_on_return,
        fine_assessed=custody.fine_assessed,
        status=custody.status
    )


# =========================================================================
# 4. TRANSFER CERTIFICATE (TC) EXIT CLEARANCE ASSET AUDIT
# =========================================================================

@router.get("/clearance/student/{student_id}", response_model=ClearanceCheckResponse)
async def check_student_asset_clearance(
    student_id: int,
    db: AsyncSession = Depends(get_db)
):
    """
    Checks if a departing student has any unreturned lab apparatus, sports gear,
    or coding tablets before Transfer Certificate (TC) release.
    """
    student = await db.get(Student, student_id)
    if not student:
        # Handle archived / exited TC preview records present in ExitClearance (or legacy preview ID 999)
        ec_res = await db.execute(
            select(ExitClearance).where(ExitClearance.student_id == student_id).order_by(ExitClearance.id.desc())
        )
        ec = ec_res.scalars().first()
        if ec or student_id == 999:
            return ClearanceCheckResponse(
                student_id=student_id,
                student_name=ec.student_name if ec else "Karan Malhotra",
                is_cleared=True,
                active_hold_count=0,
                pending_items=[],
                total_unpaid_fines=0.0
            )
        raise HTTPException(status_code=404, detail="Student not found.")

    # Match by student name or roll number
    query = (
        select(AssetCustodyLog, InventoryItem.name)
        .join(InventoryItem, AssetCustodyLog.item_id == InventoryItem.id)
        .where(
            AssetCustodyLog.status == "Active",
            or_(
                AssetCustodyLog.borrower_name.ilike(f"%{student.name}%"),
                AssetCustodyLog.borrower_ref_id == student.roll_no,
                AssetCustodyLog.borrower_ref_id == student.admission_no
            )
        )
    )
    result = await db.execute(query)
    active_holds = result.all()

    pending_items = []
    total_fines = 0.0
    for log, item_name in active_holds:
        pending_items.append(f"{log.quantity}x {item_name} (Borrowed {log.checkout_time.strftime('%d %b')})")
        total_fines += log.fine_assessed

    is_cleared = len(pending_items) == 0 and total_fines <= 0.0

    return ClearanceCheckResponse(
        student_id=student.id,
        student_name=student.name,
        is_cleared=is_cleared,
        active_hold_count=len(pending_items),
        pending_items=pending_items,
        total_unpaid_fines=total_fines
    )


@router.post("/items/bulk")
async def bulk_import_inventory_items(payload: dict, db: AsyncSession = Depends(get_db)):
    """Dry-run validate or bulk-insert inventory items from CSV rows."""
    rows = payload.get("rows") or []
    dry_run = bool(payload.get("dry_run", True))

    existing_res = await db.execute(select(InventoryItem.asset_tag))
    existing_tags = {t.strip().upper() for (t,) in existing_res.all() if t}

    valid_rows = []
    errors = []
    duplicate_count = 0
    seen = set()

    for idx, row in enumerate(rows, start=1):
        asset_tag = str(row.get("asset_tag", "")).strip().upper()
        name = str(row.get("name", "")).strip()
        category = str(row.get("category", "Lab Consumables")).strip() or "Lab Consumables"
        if not asset_tag or not name:
            errors.append(f"Row {idx}: missing required 'asset_tag' or 'name'")
            continue
        if asset_tag in existing_tags or asset_tag in seen:
            duplicate_count += 1
            errors.append(f"Row {idx}: duplicate asset_tag '{asset_tag}'")
            continue
        seen.add(asset_tag)
        total_stock = int(row.get("total_stock") or 10)
        reorder_level = int(row.get("reorder_level") or 3)
        valid_rows.append({
            "asset_tag": asset_tag,
            "name": name,
            "category": category,
            "sub_category": str(row.get("sub_category", "General")).strip() or "General",
            "location": str(row.get("location", "Main Store")).strip() or "Main Store",
            "total_stock": total_stock,
            "reorder_level": reorder_level,
            "unit_of_measure": str(row.get("unit_of_measure", "Units")).strip() or "Units",
            "unit_cost": float(row.get("unit_cost") or 500.0),
        })

    if not dry_run and valid_rows:
        for vr in valid_rows:
            cond = "Low Buffer" if vr["total_stock"] <= vr["reorder_level"] else "Optimal"
            db.add(InventoryItem(
                asset_tag=vr["asset_tag"],
                name=vr["name"],
                category=vr["category"],
                sub_category=vr["sub_category"],
                location=vr["location"],
                total_stock=vr["total_stock"],
                available_stock=vr["total_stock"],
                issued_count=0,
                damaged_count=0,
                reorder_level=vr["reorder_level"],
                unit_of_measure=vr["unit_of_measure"],
                unit_cost=vr["unit_cost"],
                condition=cond,
                last_audited=datetime.datetime.utcnow().strftime("%d %b %Y"),
            ))
        await db.commit()
        try:
            total_val = sum(vr["total_stock"] * vr["unit_cost"] for vr in valid_rows)
            await create_system_notification(
                db=db,
                recipient_role="admin",
                sender_name="Mrs. Shalini Rao (Store Lead)",
                sender_role="inventory_coordinator",
                title=f"Bulk Stock Imported: {len(valid_rows)} Items",
                message=f"Store Lead bulk-imported {len(valid_rows)} catalog items (Est. Value ₹{total_val:,.0f}).",
                notification_type="INVENTORY_BULK_IMPORT",
                priority="NORMAL",
                action_url="/admin?tab=inventory_oversight",
            )
        except Exception:
            pass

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
# 5. UNIFORMS, BOOK KITS & STUDENT DISTRIBUTION + LOW-STOCK RADAR
# =========================================================================

class StudentKitIssueCreate(BaseModel):
    student_id: int
    item_id: int
    size_or_variant: str = "Standard"
    quantity: int = 1
    billing_mode: str = "Add to Student Fee Ledger"  # Included in Fee | Add to Student Fee Ledger | Paid at Counter


class StoreExpenditureCreate(BaseModel):
    title: str
    category: str = "Uniforms"
    vendor_name: str
    invoice_ref: Optional[str] = None
    amount: float
    notes: Optional[str] = None


class StoreExpenditureDecision(BaseModel):
    approve: bool = True
    approved_by: str = "Dr. Sunita Kapoor (Principal)"


class StoreExpenditureSettle(BaseModel):
    settlement_ref: str = "UTR-ACCTS-2026"


async def ensure_uniform_and_book_skus(db: AsyncSession):
    res = await db.execute(
        select(InventoryItem.id).where(InventoryItem.category.in_(["Uniforms", "Books/Stationery"])).limit(1)
    )
    if res.first():
        return
    skus = [
        InventoryItem(
            asset_tag="UNI-BLZ-01", name="School Blazer & House Uniform Set",
            category="Uniforms", sub_category="Apparel", location="Uniform Store Rack U-1",
            total_stock=80, available_stock=80, issued_count=0, damaged_count=0,
            reorder_level=15, unit_of_measure="Sets", unit_cost=1850.0,
            condition="Optimal", last_audited=datetime.datetime.utcnow().strftime("%d %b %Y"),
        ),
        InventoryItem(
            asset_tag="UNI-PE-02", name="Sports & PE Tracksuit Kit",
            category="Uniforms", sub_category="Sportswear", location="Uniform Store Rack U-2",
            total_stock=65, available_stock=65, issued_count=0, damaged_count=0,
            reorder_level=12, unit_of_measure="Sets", unit_cost=950.0,
            condition="Optimal", last_audited=datetime.datetime.utcnow().strftime("%d %b %Y"),
        ),
        InventoryItem(
            asset_tag="BK-CLS8-01", name="CBSE Class 8 Complete Textbook & Notebook Bundle",
            category="Books/Stationery", sub_category="Book Kit", location="Book Store Bay B-1",
            total_stock=50, available_stock=50, issued_count=0, damaged_count=0,
            reorder_level=10, unit_of_measure="Bundles", unit_cost=2400.0,
            condition="Optimal", last_audited=datetime.datetime.utcnow().strftime("%d %b %Y"),
        ),
        InventoryItem(
            asset_tag="BK-CLS9-02", name="CBSE Class 9 Complete Textbook & Practical Bundle",
            category="Books/Stationery", sub_category="Book Kit", location="Book Store Bay B-2",
            total_stock=45, available_stock=45, issued_count=0, damaged_count=0,
            reorder_level=10, unit_of_measure="Bundles", unit_cost=2750.0,
            condition="Optimal", last_audited=datetime.datetime.utcnow().strftime("%d %b %Y"),
        ),
    ]
    for sku in skus:
        exists = (await db.execute(select(InventoryItem.id).where(InventoryItem.asset_tag == sku.asset_tag))).first()
        if not exists:
            db.add(sku)
    await db.commit()


@router.get("/low-stock")
async def get_low_stock_items(db: AsyncSession = Depends(get_db)):
    await ensure_uniform_and_book_skus(db)
    res = await db.execute(
        select(InventoryItem).where(InventoryItem.available_stock <= InventoryItem.reorder_level).order_by(InventoryItem.available_stock.asc())
    )
    return res.scalars().all()


@kit_read_router.get("/kit-issues")
async def list_student_kit_issues(
    student_id: Optional[int] = None,
    db: AsyncSession = Depends(get_db),
):
    await ensure_uniform_and_book_skus(db)
    q = select(StudentKitIssue).order_by(StudentKitIssue.id.desc())
    if student_id:
        q = q.where(StudentKitIssue.student_id == student_id)
    res = await db.execute(q)
    return [
        {
            "id": k.id, "student_id": k.student_id, "student_name": k.student_name,
            "class_name": k.class_name, "item_id": k.item_id, "item_name": k.item_name,
            "category": k.category, "size_or_variant": k.size_or_variant,
            "quantity": k.quantity, "unit_price": k.unit_price, "total_amount": k.total_amount,
            "billing_mode": k.billing_mode, "issued_by": k.issued_by,
            "issued_at": k.issued_at.isoformat() if k.issued_at else None,
        }
        for k in res.scalars().all()
    ]


@router.post("/kit-issues", status_code=status.HTTP_201_CREATED)
async def issue_student_kit(req: StudentKitIssueCreate, db: AsyncSession = Depends(get_db)):
    st = await db.get(Student, req.student_id)
    if not st:
        raise HTTPException(status_code=404, detail="Student not found")
    item = await db.get(InventoryItem, req.item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Store item not found")
    if (item.available_stock or 0) < req.quantity:
        raise HTTPException(status_code=400, detail=f"Insufficient stock for {item.name} ({item.available_stock} available).")

    item.available_stock -= req.quantity
    item.issued_count = (item.issued_count or 0) + req.quantity
    if item.available_stock <= (item.reorder_level or 0):
        item.condition = "Low Buffer"

    unit_price = float(item.unit_cost or 0.0)
    total_amt = round(unit_price * req.quantity, 2)

    issue = StudentKitIssue(
        student_id=st.id,
        student_name=st.name,
        class_name=f"{st.class_name}-{st.section}",
        item_id=item.id,
        item_name=item.name,
        category=item.category,
        size_or_variant=req.size_or_variant.strip() or "Standard",
        quantity=req.quantity,
        unit_price=unit_price,
        total_amount=total_amt,
        billing_mode=req.billing_mode,
    )
    db.add(issue)
    db.add(InventoryMovement(
        item_id=item.id,
        movement_type="Student Kit Distribution",
        quantity=-req.quantity,
        reference_no=f"KIT-{st.id}-{item.asset_tag}",
        recorded_by="Mrs. Shalini Rao (Store Lead)",
        notes=f"Issued {req.quantity}x {item.name} ({req.size_or_variant}) to {st.name} [{req.billing_mode}]",
    ))

    if req.billing_mode == "Add to Student Fee Ledger" and total_amt > 0:
        db.add(FeeMilestone(
            student_id=st.id,
            title=f"Store Kit: {item.name} ({req.size_or_variant})",
            amount=total_amt,
            due_date=(datetime.date.today() + datetime.timedelta(days=15)).isoformat(),
            status="Pending",
        ))

    await db.commit()
    await db.refresh(issue)

    try:
        await create_system_notification(
            db=db,
            recipient_user_id=st.parent_user_id if st.parent_user_id else None,
            recipient_role="parent",
            sender_name="Inventory & Store Desk",
            sender_role="inventory_coordinator",
            title=f"Store Kit Issued: {st.name}",
            message=f"{req.quantity}x {item.name} ({req.size_or_variant}) issued. Billing: {req.billing_mode} (₹{total_amt:,.0f}).",
            notification_type="STUDENT_KIT_ISSUED",
            priority="NORMAL",
            action_url="/parent",
        )
        if req.billing_mode == "Add to Student Fee Ledger" and total_amt > 0:
            await create_system_notification(
                db=db,
                recipient_role="accounts_coordinator",
                sender_name="Inventory & Store Desk",
                sender_role="inventory_coordinator",
                title=f"Student Store Fee Billed: {st.name}",
                message=f"Added ₹{total_amt:,.0f} for {item.name} to {st.name}'s fee ledger.",
                notification_type="STORE_FEE_BILLED",
                priority="NORMAL",
                action_url="/accounts_coordinator",
            )
        if item.available_stock <= (item.reorder_level or 0):
            await create_system_notification(
                db=db,
                recipient_role="admin",
                sender_name="Inventory & Store Desk",
                sender_role="inventory_coordinator",
                title=f"Low Stock Alert: {item.name}",
                message=f"Only {item.available_stock} {item.unit_of_measure} left (reorder buffer: {item.reorder_level}).",
                notification_type="LOW_STOCK_ALERT",
                priority="HIGH",
                action_url="/inventory_coordinator",
            )
    except Exception as ne:
        logger.warning(f"Failed to emit kit distribution notifications: {ne}")

    return {
        "id": issue.id, "student_id": issue.student_id, "student_name": issue.student_name,
        "class_name": issue.class_name, "item_id": issue.item_id, "item_name": issue.item_name,
        "category": issue.category, "size_or_variant": issue.size_or_variant,
        "quantity": issue.quantity, "unit_price": issue.unit_price, "total_amount": issue.total_amount,
        "billing_mode": issue.billing_mode, "issued_by": issue.issued_by,
        "issued_at": issue.issued_at.isoformat() if issue.issued_at else None,
    }


# =========================================================================
# 6. STORE EXPENDITURE REQUISITION (Inventory -> Admin -> Accounts)
# =========================================================================

@shared_router.get("/store-expenditures")
async def list_store_expenditures(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(StoreExpenditure).order_by(StoreExpenditure.id.desc()))
    return [
        {
            "id": e.id, "title": e.title, "category": e.category,
            "vendor_name": e.vendor_name, "invoice_ref": e.invoice_ref,
            "amount": e.amount, "notes": e.notes, "status": e.status,
            "requested_by": e.requested_by, "approved_by": e.approved_by,
            "settlement_ref": e.settlement_ref,
            "created_at": e.created_at.isoformat() if e.created_at else None,
        }
        for e in res.scalars().all()
    ]


@shared_router.post("/store-expenditures", status_code=status.HTTP_201_CREATED)
async def request_store_expenditure(req: StoreExpenditureCreate, db: AsyncSession = Depends(get_db)):
    exp = StoreExpenditure(
        title=req.title.strip(),
        category=req.category.strip(),
        vendor_name=req.vendor_name.strip(),
        invoice_ref=(req.invoice_ref or "").strip() or None,
        amount=req.amount,
        notes=(req.notes or "").strip() or None,
        status="Pending Admin Approval",
    )
    db.add(exp)
    await db.commit()
    await db.refresh(exp)

    try:
        await create_system_notification(
            db=db,
            recipient_role="admin",
            sender_name="Mrs. Shalini Rao (Store Lead)",
            sender_role="inventory_coordinator",
            title=f"Store Expenditure Approval Needed: {exp.title} ({exp.vendor_name})",
            message=f"Inventory Coordinator requested ₹{exp.amount:,.2f} for {exp.vendor_name} ({exp.category}).",
            notification_type="STORE_EXPENSE_APPROVAL",
            priority="URGENT",
            action_url="/admin?tab=inventory_oversight",
        )
    except Exception as ne:
        logger.warning(f"Failed to notify admin on store expenditure: {ne}")

    return {
        "id": exp.id, "title": exp.title, "category": exp.category,
        "vendor_name": exp.vendor_name, "invoice_ref": exp.invoice_ref,
        "amount": exp.amount, "notes": exp.notes, "status": exp.status,
        "requested_by": exp.requested_by,
    }


@shared_router.post(
    "/store-expenditures/{exp_id}/admin-decision",
    dependencies=[Depends(require_role(["admin", "principal", "super_admin"]))],
)
async def decide_store_expenditure(exp_id: int, req: StoreExpenditureDecision, db: AsyncSession = Depends(get_db)):
    exp = await db.get(StoreExpenditure, exp_id)
    if not exp:
        raise HTTPException(status_code=404, detail="Store expenditure not found")
    exp.status = "Approved for Settlement" if req.approve else "Rejected"
    exp.approved_by = req.approved_by
    await db.commit()
    await db.refresh(exp)

    try:
        if req.approve:
            await create_system_notification(
                db=db,
                recipient_role="accounts_coordinator",
                sender_name=req.approved_by,
                sender_role="admin",
                title=f"Admin Approved Store Expense: {exp.title}",
                message=f"Approved ₹{exp.amount:,.2f} payable to {exp.vendor_name}. Ready for Accounts settlement.",
                notification_type="STORE_EXPENSE_APPROVED",
                priority="HIGH",
                action_url="/accounts_coordinator",
            )
        await create_system_notification(
            db=db,
            recipient_role="inventory_coordinator",
            sender_name=req.approved_by,
            sender_role="admin",
            title=f"Store Expenditure {('Approved' if req.approve else 'Rejected')}: {exp.title}",
            message=f"Your request of ₹{exp.amount:,.2f} was {('approved and routed to Accounts' if req.approve else 'rejected')}.",
            notification_type="STORE_EXPENSE_DECISION",
            priority="NORMAL",
            action_url="/inventory_coordinator",
        )
    except Exception:
        pass

    return {"success": True, "id": exp.id, "status": exp.status}


@shared_router.post(
    "/store-expenditures/{exp_id}/settle",
    dependencies=[Depends(require_role(["accounts_coordinator", "admin", "principal", "super_admin"]))],
)
async def settle_store_expenditure(exp_id: int, req: StoreExpenditureSettle, db: AsyncSession = Depends(get_db)):
    exp = await db.get(StoreExpenditure, exp_id)
    if not exp:
        raise HTTPException(status_code=404, detail="Store expenditure not found")
    if exp.status != "Approved for Settlement":
        raise HTTPException(status_code=400, detail="Store expenditure must be approved by Admin before settlement.")
    exp.status = "Settled"
    exp.settlement_ref = req.settlement_ref.strip()
    await db.commit()

    try:
        await create_system_notification(
            db=db,
            recipient_role="inventory_coordinator",
            sender_name="Accounts Coordinator",
            sender_role="accounts_coordinator",
            title=f"Store Expenditure Settled: {exp.title}",
            message=f"₹{exp.amount:,.2f} settled to {exp.vendor_name} (Ref: {exp.settlement_ref}).",
            notification_type="STORE_EXPENSE_SETTLED",
            priority="NORMAL",
            action_url="/inventory_coordinator",
        )
    except Exception:
        pass

    return {"success": True, "id": exp.id, "status": exp.status, "settlement_ref": exp.settlement_ref}


# =========================================================================
# 7. STORE VENDOR DIRECTORY (Uniforms, Books, Lab, IT/AV)
# =========================================================================

class StoreVendorCreate(BaseModel):
    name: str
    category: str
    contact_person: Optional[str] = None
    phone: Optional[str] = None
    gstin: Optional[str] = None
    payment_terms: Optional[str] = "Net 15 Days"


@shared_router.get("/vendors")
async def list_store_vendors(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(StoreVendor).order_by(StoreVendor.id.desc()))
    rows = res.scalars().all()
    if not rows:
        defaults = [
            StoreVendor(name="Raymond School Uniforms & Tailors", category="Uniforms", contact_person="Mr. Rajesh Gupta", phone="+91 98450 33101", gstin="29AABCR1234F1Z5", payment_terms="Net 15 Days"),
            StoreVendor(name="NCERT & CBSE Academic Book Depot", category="Books & Stationery", contact_person="Mrs. Kavita Iyer", phone="+91 98450 33102", gstin="29AABCN5678G1Z2", payment_terms="Net 30 Days"),
            StoreVendor(name="Apex Scientific & Lab Reagents Co.", category="Lab Consumables", contact_person="Mr. Sandeep Rao", phone="+91 98450 33103", gstin="29AABCA9012H1Z8", payment_terms="Net 15 Days"),
            StoreVendor(name="EduTech AV & Smart Classroom Systems", category="IT & AV", contact_person="Mr. Vikram Hegde", phone="+91 98450 33104", gstin="29AABCE3456J1Z1", payment_terms="Net 30 Days"),
        ]
        db.add_all(defaults)
        await db.commit()
        res = await db.execute(select(StoreVendor).order_by(StoreVendor.id.desc()))
        rows = res.scalars().all()
    return [
        {
            "id": v.id, "name": v.name, "category": v.category,
            "contact_person": v.contact_person, "phone": v.phone,
            "gstin": v.gstin, "payment_terms": v.payment_terms, "status": v.status,
        }
        for v in rows
    ]


@router.post("/vendors", status_code=status.HTTP_201_CREATED)
async def create_store_vendor(req: StoreVendorCreate, db: AsyncSession = Depends(get_db)):
    vendor = StoreVendor(
        name=req.name.strip(),
        category=req.category.strip(),
        contact_person=(req.contact_person or "").strip() or None,
        phone=(req.phone or "").strip() or None,
        gstin=(req.gstin or "").strip().upper() or None,
        payment_terms=(req.payment_terms or "Net 15 Days").strip(),
    )
    db.add(vendor)
    await db.commit()
    await db.refresh(vendor)
    return {
        "id": vendor.id, "name": vendor.name, "category": vendor.category,
        "contact_person": vendor.contact_person, "phone": vendor.phone,
        "gstin": vendor.gstin, "payment_terms": vendor.payment_terms, "status": vendor.status,
    }


# =========================================================================
# 8. TEACHER EQUIPMENT & LAB REQUESTS (Teacher -> Inventory Coord -> Admin)
# =========================================================================

class TeacherEquipReqCreate(BaseModel):
    teacher_name: str
    department: Optional[str] = "Science / Classroom"
    item_id: Optional[int] = None
    item_name: str
    quantity: int = 1
    urgency: Optional[str] = "Normal"
    needed_by: Optional[str] = None
    purpose: Optional[str] = None


class TeacherEquipReqAction(BaseModel):
    action: str  # issue | escalate_admin | admin_approve | reject
    notes: Optional[str] = None


@shared_router.get("/items-catalog")
async def list_items_for_teachers(db: AsyncSession = Depends(get_db)):
    """Lightweight inventory catalog for teachers requesting lab or classroom equipment."""
    res = await db.execute(select(InventoryItem).order_by(InventoryItem.category, InventoryItem.name))
    return [
        {
            "id": i.id,
            "name": i.name,
            "category": i.category,
            "available_stock": i.available_stock if i.available_stock is not None else i.total_stock,
            "unit_of_measure": i.unit_of_measure or "Units",
        }
        for i in res.scalars().all()
    ]


@shared_router.get("/teacher-requests")
async def list_teacher_equipment_requests(
    teacher_name: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    q = select(TeacherEquipmentRequest).order_by(TeacherEquipmentRequest.id.desc())
    if teacher_name:
        q = q.where(TeacherEquipmentRequest.teacher_name.ilike(f"%{teacher_name.strip()}%"))
    res = await db.execute(q)
    return [
        {
            "id": r.id,
            "teacher_name": r.teacher_name,
            "department": r.department,
            "item_id": r.item_id,
            "item_name": r.item_name,
            "quantity": r.quantity,
            "urgency": r.urgency,
            "needed_by": r.needed_by,
            "purpose": r.purpose,
            "status": r.status,
            "coordinator_notes": r.coordinator_notes,
            "admin_notes": r.admin_notes,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in res.scalars().all()
    ]


@shared_router.post("/teacher-requests", status_code=status.HTTP_201_CREATED)
async def create_teacher_equipment_request(req: TeacherEquipReqCreate, db: AsyncSession = Depends(get_db)):
    rec = TeacherEquipmentRequest(
        teacher_name=req.teacher_name.strip(),
        department=(req.department or "Science / Classroom").strip(),
        item_id=req.item_id,
        item_name=req.item_name.strip(),
        quantity=max(1, req.quantity),
        urgency=req.urgency or "Normal",
        needed_by=(req.needed_by or "").strip() or None,
        purpose=(req.purpose or "").strip() or None,
        status="Pending Store Review",
    )
    db.add(rec)
    await db.commit()
    await db.refresh(rec)

    try:
        await create_system_notification(
            db=db,
            recipient_role="inventory_coordinator",
            sender_name=rec.teacher_name,
            sender_role="teacher",
            title=f"Teacher Equipment Request: {rec.quantity}x {rec.item_name}",
            message=f"{rec.teacher_name} ({rec.department}) requested {rec.quantity}x {rec.item_name}.",
            notification_type="TEACHER_EQUIPMENT_REQUEST",
            priority="HIGH" if rec.urgency == "Urgent" else "NORMAL",
            action_url="/inventory_coordinator?tab=custody",
        )
    except Exception:
        pass

    return {
        "id": rec.id, "teacher_name": rec.teacher_name, "department": rec.department,
        "item_id": rec.item_id, "item_name": rec.item_name, "quantity": rec.quantity,
        "urgency": rec.urgency, "needed_by": rec.needed_by, "purpose": rec.purpose,
        "status": rec.status,
    }


@shared_router.post("/teacher-requests/{req_id}/action")
async def act_on_teacher_equipment_request(
    req_id: int,
    payload: TeacherEquipReqAction,
    db: AsyncSession = Depends(get_db),
):
    rec = await db.get(TeacherEquipmentRequest, req_id)
    if not rec:
        raise HTTPException(status_code=404, detail="Teacher equipment request not found")

    act = payload.action.lower()
    if act == "issue":
        if rec.item_id:
            item = await db.get(InventoryItem, rec.item_id)
            if item:
                avail = item.available_stock if item.available_stock is not None else item.total_stock
                if avail < rec.quantity:
                    raise HTTPException(status_code=400, detail=f"Only {avail} available in store. Escalate to Admin or raise PO.")
                item.available_stock = avail - rec.quantity
                item.issued_count = (item.issued_count or 0) + rec.quantity
                db.add(AssetCustodyLog(
                    item_id=item.id,
                    borrower_name=rec.teacher_name,
                    borrower_role="Teacher",
                    borrower_ref_id=rec.department,
                    quantity=rec.quantity,
                    class_or_dept=rec.department,
                    status="Active",
                ))
        rec.status = "Issued to Teacher"
        rec.coordinator_notes = payload.notes or "Issued from Store Inventory"
        await db.commit()
        try:
            await create_system_notification(
                db=db,
                recipient_role="teacher",
                sender_name="Inventory Coordinator",
                sender_role="inventory_coordinator",
                title=f"Equipment Issued: {rec.item_name}",
                message=f"Your request for {rec.quantity}x {rec.item_name} has been issued by Store Desk.",
                notification_type="TEACHER_EQUIPMENT_ISSUED",
                priority="NORMAL",
                action_url="/teacher",
            )
        except Exception:
            pass
    elif act == "escalate_admin":
        rec.status = "Escalated to Admin"
        rec.coordinator_notes = payload.notes or "Out of stock / requires Principal procurement approval."
        await db.commit()
        try:
            await create_system_notification(
                db=db,
                recipient_role="admin",
                sender_name="Inventory Coordinator",
                sender_role="inventory_coordinator",
                title=f"Admin Approval Needed: Teacher Request ({rec.item_name})",
                message=f"{rec.teacher_name} requested {rec.quantity}x {rec.item_name}. Escalated for procurement approval.",
                notification_type="TEACHER_EQUIPMENT_ESCALATION",
                priority="HIGH",
                action_url="/admin?tab=inventory_oversight",
            )
        except Exception:
            pass
    elif act == "admin_approve":
        rec.status = "Approved by Admin"
        rec.admin_notes = payload.notes or "Approved by Principal. Proceed with PO / Issue."
        await db.commit()
        try:
            await create_system_notification(
                db=db,
                recipient_role="inventory_coordinator",
                sender_name="Dr. Sunita Kapoor (Principal)",
                sender_role="admin",
                title=f"Approved Teacher Equipment Request: {rec.item_name}",
                message=f"Admin approved {rec.quantity}x {rec.item_name} for {rec.teacher_name}. Proceed with PO/Issue.",
                notification_type="TEACHER_EQUIPMENT_APPROVED",
                priority="HIGH",
                action_url="/inventory_coordinator?tab=custody",
            )
        except Exception:
            pass
    elif act == "reject":
        rec.status = "Rejected"
        rec.coordinator_notes = payload.notes or "Request declined."
        await db.commit()
        try:
            await create_system_notification(
                db=db,
                recipient_role="teacher",
                sender_name="School Administration",
                sender_role="inventory_coordinator",
                title=f"Equipment Request Declined: {rec.item_name}",
                message=rec.coordinator_notes,
                notification_type="TEACHER_EQUIPMENT_REJECTED",
                priority="NORMAL",
                action_url="/teacher",
            )
        except Exception:
            pass
    else:
        raise HTTPException(status_code=400, detail="Unsupported action")

    await db.refresh(rec)
    return {"success": True, "id": rec.id, "status": rec.status}
