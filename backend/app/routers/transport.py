import json
import logging
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.rbac import require_role
from app.models.models import BusRoute, Student, TransportDriver, TransportChangeRequest, SecurityAuditLog
from app.routers.notifications import create_system_notification
from app.schemas.schemas import (
    TransportRouteCreate,
    TransportRouteResponse,
    TransportRouteUpdate,
    TransportStudentAssignRequest,
    TransportStudentSummary,
)

logger = logging.getLogger("edu360.transport")

_TRANSPORT_DEPS = [Depends(require_role(["transport_coordinator", "admin", "super_admin"]))]
router = APIRouter(prefix="/api/transport", tags=["transport"], dependencies=_TRANSPORT_DEPS)
shared_router = APIRouter(
    prefix="/api/transport",
    tags=["transport"],
    dependencies=[Depends(require_role(["parent", "admissions_coordinator", "transport_coordinator", "admin", "principal", "super_admin"]))],
)


def _to_route_response(route: BusRoute, count_map: dict[int, int]) -> TransportRouteResponse:
    return TransportRouteResponse(
        id=route.id,
        route_number=route.route_number,
        route_name=route.route_name or "Campus Shuttle",
        driver_name=route.driver_name,
        driver_phone=route.driver_phone,
        vehicle_no=route.vehicle_no,
        stops_json=route.stops_json or "[]",
        current_stop_idx=route.current_stop_idx or 0,
        live_status=route.live_status or "On Route - Moving smoothly",
        eta_mins=route.eta_mins or 10,
        capacity=route.capacity or 50,
        speed_kmh=route.speed_kmh or 0,
        rto_fitness_days=route.rto_fitness_days if route.rto_fitness_days is not None else 120,
        insurance_expiry=route.insurance_expiry,
        vehicle_status=route.vehicle_status or "On Route",
        monthly_fee=route.monthly_fee if route.monthly_fee is not None else 2500.0,
        assigned_students_count=count_map.get(route.id, 0),
    )


@shared_router.get("/routes", response_model=List[TransportRouteResponse])
async def list_transport_routes(db: AsyncSession = Depends(get_db)):
    """List all bus routes/vehicles with live assigned student counts."""
    routes_res = await db.execute(select(BusRoute).order_by(BusRoute.id))
    routes = routes_res.scalars().all()

    counts_res = await db.execute(
        select(Student.bus_route_id, func.count(Student.id))
        .where(Student.bus_route_id.isnot(None))
        .group_by(Student.bus_route_id)
    )
    count_map = {route_id: cnt for route_id, cnt in counts_res.all() if route_id is not None}

    return [_to_route_response(r, count_map) for r in routes]


@router.post("/routes", response_model=TransportRouteResponse, status_code=status.HTTP_201_CREATED)
async def create_transport_route(payload: TransportRouteCreate, db: AsyncSession = Depends(get_db)):
    """Register a new bus route, vehicle, and driver in the database."""
    try:
        json.loads(payload.stops_json)
    except Exception:
        raise HTTPException(status_code=400, detail="stops_json must be valid JSON array.")

    route = BusRoute(
        route_number=payload.route_number.strip(),
        route_name=payload.route_name.strip(),
        driver_name=payload.driver_name.strip(),
        driver_phone=payload.driver_phone.strip(),
        vehicle_no=payload.vehicle_no.strip().upper(),
        stops_json=payload.stops_json,
        current_stop_idx=0,
        live_status=payload.live_status,
        eta_mins=payload.eta_mins,
        capacity=payload.capacity,
        speed_kmh=payload.speed_kmh,
        rto_fitness_days=payload.rto_fitness_days,
        insurance_expiry=payload.insurance_expiry,
        vehicle_status=payload.vehicle_status,
        monthly_fee=payload.monthly_fee,
    )
    db.add(route)
    await db.commit()
    await db.refresh(route)
    return _to_route_response(route, {})


@router.patch("/routes/{route_id}", response_model=TransportRouteResponse)
async def update_transport_route(
    route_id: int,
    payload: TransportRouteUpdate,
    db: AsyncSession = Depends(get_db),
):
    """Update route status, driver, RTO fitness days, speed, or stops."""
    res = await db.execute(select(BusRoute).where(BusRoute.id == route_id))
    route = res.scalars().first()
    if not route:
        raise HTTPException(status_code=404, detail="Bus route not found.")

    update_data = payload.model_dump(exclude_unset=True)
    if "stops_json" in update_data and update_data["stops_json"] is not None:
        try:
            json.loads(update_data["stops_json"])
        except Exception:
            raise HTTPException(status_code=400, detail="stops_json must be valid JSON array.")

    for field, value in update_data.items():
        setattr(route, field, value)

    await db.commit()
    await db.refresh(route)

    if update_data.get("vehicle_status") in ("Delayed", "Maintenance"):
        try:
            assigned_students = (await db.execute(select(Student).where(Student.bus_route_id == route.id))).scalars().all()
            if assigned_students:
                for st in assigned_students:
                    await create_system_notification(
                        db=db,
                        recipient_user_id=st.parent_user_id if st.parent_user_id else None,
                        recipient_role="parent",
                        sender_name="Transport Coordinator",
                        sender_role="transport_coordinator",
                        title=f"Bus Route Alert: {route.route_number} ({route.vehicle_status})",
                        message=f"{route.route_number} ({route.route_name}) for {st.name}: {route.vehicle_status}. {route.live_status or ''}".strip(),
                        notification_type="TRANSPORT_STATUS_ALERT",
                        priority="HIGH",
                        action_url="/parent",
                        metadata_dict={"route_id": route.id, "student_id": st.id, "vehicle_status": route.vehicle_status},
                    )
            else:
                await create_system_notification(
                    db=db,
                    recipient_role="parent",
                    sender_name="Transport Coordinator",
                    sender_role="transport_coordinator",
                    title=f"Bus Route Alert: {route.route_number} ({route.vehicle_status})",
                    message=f"{route.route_number} ({route.route_name}) status updated to {route.vehicle_status}.",
                    notification_type="TRANSPORT_STATUS_ALERT",
                    priority="HIGH",
                    action_url="/parent",
                    metadata_dict={"route_id": route.id, "vehicle_status": route.vehicle_status},
                )
        except Exception as ne:
            logger.warning(f"Failed to dispatch transport status alert: {ne}")

    cnt_res = await db.execute(
        select(func.count(Student.id)).where(Student.bus_route_id == route.id)
    )
    cnt = cnt_res.scalar() or 0
    return _to_route_response(route, {route.id: cnt})


@router.delete("/routes/{route_id}")
async def delete_transport_route(route_id: int, db: AsyncSession = Depends(get_db)):
    """Unassign students from a route and delete the route."""
    res = await db.execute(select(BusRoute).where(BusRoute.id == route_id))
    route = res.scalars().first()
    if not route:
        raise HTTPException(status_code=404, detail="Bus route not found.")

    await db.execute(
        update(Student).where(Student.bus_route_id == route_id).values(bus_route_id=None)
    )
    await db.delete(route)
    await db.commit()
    return {"status": "deleted", "route_id": route_id}


@router.get("/students", response_model=List[TransportStudentSummary])
async def list_transport_students(db: AsyncSession = Depends(get_db)):
    """List students with their current bus route assignment."""
    routes_res = await db.execute(select(BusRoute))
    route_labels = {
        r.id: f"{r.route_number} · {r.route_name or 'Campus Shuttle'}"
        for r in routes_res.scalars().all()
    }

    students_res = await db.execute(select(Student).order_by(Student.class_name, Student.name))
    students = students_res.scalars().all()

    return [
        TransportStudentSummary(
            id=s.id,
            name=s.name,
            class_name=s.class_name,
            section=s.section,
            roll_no=s.roll_no,
            bus_route_id=s.bus_route_id,
            route_label=route_labels.get(s.bus_route_id) if s.bus_route_id else None,
        )
        for s in students
    ]


@router.post("/assign-student", response_model=TransportStudentSummary)
async def assign_student_to_route(
    payload: TransportStudentAssignRequest,
    db: AsyncSession = Depends(get_db),
):
    """Assign or unassign a student to a bus route."""
    s_res = await db.execute(select(Student).where(Student.id == payload.student_id))
    student = s_res.scalars().first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found.")

    route_label = None
    assigned_route = None
    if payload.route_id is not None:
        r_res = await db.execute(select(BusRoute).where(BusRoute.id == payload.route_id))
        assigned_route = r_res.scalars().first()
        if not assigned_route:
            raise HTTPException(status_code=404, detail="Target bus route not found.")
        current_count = (await db.execute(
            select(func.count(Student.id)).where(Student.bus_route_id == assigned_route.id, Student.id != student.id)
        )).scalar() or 0
        if assigned_route.capacity and current_count >= assigned_route.capacity:
            raise HTTPException(status_code=400, detail=f"{assigned_route.route_number} is at full seat capacity ({assigned_route.capacity}/{assigned_route.capacity}).")
        route_label = f"{assigned_route.route_number} · {assigned_route.route_name or 'Campus Shuttle'}"

    student.bus_route_id = payload.route_id

    if payload.attach_transport_fee and assigned_route is not None:
        from app.models.models import FeeMilestone
        fee_title = f"Transport Fee · {assigned_route.route_number}"
        existing_m = await db.execute(
            select(FeeMilestone).where(
                FeeMilestone.student_id == student.id,
                FeeMilestone.title == fee_title,
                FeeMilestone.status == "Pending",
            )
        )
        if not existing_m.scalars().first():
            db.add(FeeMilestone(
                student_id=student.id,
                title=fee_title,
                amount=assigned_route.monthly_fee if assigned_route.monthly_fee is not None else 2500.0,
                due_date="Monthly / Term",
                status="Pending",
            ))

    await db.commit()
    await db.refresh(student)

    try:
        await create_system_notification(
            db=db,
            recipient_user_id=student.parent_user_id if student.parent_user_id else None,
            recipient_role="parent",
            sender_name="Transport Coordinator",
            sender_role="transport_coordinator",
            title=f"Transport Route Updated: {student.name}",
            message=(
                f"{student.name} has been assigned to {route_label}."
                if route_label
                else f"{student.name} has been unassigned from school bus transport."
            ),
            notification_type="TRANSPORT_ASSIGNMENT",
            priority="NORMAL",
            action_url="/parent",
            metadata_dict={"student_id": student.id, "route_id": payload.route_id},
        )
    except Exception as ne:
        logger.warning(f"Failed to notify parent on transport assignment: {ne}")

    return TransportStudentSummary(
        id=student.id,
        name=student.name,
        class_name=student.class_name,
        section=student.section,
        roll_no=student.roll_no,
        bus_route_id=student.bus_route_id,
        route_label=route_label,
    )


# =========================================================================
# DRIVER & ATTENDANT MANAGEMENT (Non-destructive Terminate/Suspend)
# =========================================================================

class DriverCreateRequest(BaseModel):
    name: str
    phone: str
    hmv_license_no: str
    license_expiry: str
    psv_badge_no: Optional[str] = None
    police_verified: bool = False
    pcc_ref_no: Optional[str] = None
    pcc_expiry: Optional[str] = None
    medical_fitness_expiry: Optional[str] = None
    id_proof_type: Optional[str] = None
    id_proof_no: Optional[str] = None
    license_doc_url: Optional[str] = None
    pcc_doc_url: Optional[str] = None
    medical_doc_url: Optional[str] = None
    id_proof_doc_url: Optional[str] = None
    attendant_name: Optional[str] = None
    attendant_phone: Optional[str] = None
    attendant_verified: bool = False
    assigned_route_id: Optional[int] = None


class DriverUpdateRequest(BaseModel):
    police_verified: Optional[bool] = None
    attendant_verified: Optional[bool] = None
    status: Optional[str] = None  # Active | Suspended | Terminated
    assigned_route_id: Optional[int] = None
    attendant_name: Optional[str] = None
    attendant_phone: Optional[str] = None
    psv_badge_no: Optional[str] = None
    pcc_ref_no: Optional[str] = None
    pcc_expiry: Optional[str] = None
    medical_fitness_expiry: Optional[str] = None


def _driver_to_dict(d: TransportDriver) -> dict:
    return {
        "id": d.id,
        "name": d.name,
        "phone": d.phone,
        "hmv_license_no": d.hmv_license_no,
        "license_expiry": d.license_expiry,
        "psv_badge_no": d.psv_badge_no,
        "police_verified": bool(d.police_verified),
        "pcc_ref_no": d.pcc_ref_no,
        "pcc_expiry": d.pcc_expiry,
        "medical_fitness_expiry": d.medical_fitness_expiry,
        "id_proof_type": d.id_proof_type,
        "id_proof_no": d.id_proof_no,
        "license_doc_url": d.license_doc_url,
        "pcc_doc_url": d.pcc_doc_url,
        "medical_doc_url": d.medical_doc_url,
        "id_proof_doc_url": d.id_proof_doc_url,
        "attendant_name": d.attendant_name,
        "attendant_phone": d.attendant_phone,
        "attendant_verified": bool(d.attendant_verified),
        "assigned_route_id": d.assigned_route_id,
        "status": d.status,
    }


@router.get("/drivers")
async def list_drivers(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(TransportDriver).order_by(TransportDriver.id.desc()))
    rows = res.scalars().all()
    if not rows:
        defaults = [
            TransportDriver(
                name="Ramesh Kumar",
                phone="+91 98450 11001",
                hmv_license_no="KA-01-HMV-88412",
                license_expiry="2028-06-30",
                psv_badge_no="PSV-BLR-4410",
                police_verified=True,
                pcc_ref_no="KA-PCC-2026-1091",
                pcc_expiry="2027-06-30",
                medical_fitness_expiry="2027-04-15",
                id_proof_type="Aadhaar Card",
                id_proof_no="XXXX-XXXX-4421",
                attendant_name="Lakshmi Devi",
                attendant_phone="+91 98450 22001",
                attendant_verified=True,
                assigned_route_id=1,
                status="Active",
            ),
            TransportDriver(
                name="Suresh Nair",
                phone="+91 98450 11002",
                hmv_license_no="KA-01-HMV-77319",
                license_expiry="2027-11-15",
                psv_badge_no="PSV-BLR-3382",
                police_verified=True,
                pcc_ref_no="KA-PCC-2026-1144",
                pcc_expiry="2027-08-20",
                medical_fitness_expiry="2027-03-10",
                id_proof_type="Aadhaar Card",
                id_proof_no="XXXX-XXXX-8812",
                attendant_name="Sunita Bai",
                attendant_phone="+91 98450 22002",
                attendant_verified=True,
                assigned_route_id=2,
                status="Active",
            ),
        ]
        db.add_all(defaults)
        await db.commit()
        res = await db.execute(select(TransportDriver).order_by(TransportDriver.id.desc()))
        rows = res.scalars().all()
    else:
        changed = False
        for d in rows:
            if not d.psv_badge_no and d.name == "Ramesh Kumar":
                d.psv_badge_no = "PSV-BLR-4410"
                d.pcc_ref_no = d.pcc_ref_no or "KA-PCC-2026-1091"
                d.pcc_expiry = d.pcc_expiry or "2027-06-30"
                d.medical_fitness_expiry = d.medical_fitness_expiry or "2027-04-15"
                d.id_proof_type = d.id_proof_type or "Aadhaar Card"
                d.id_proof_no = d.id_proof_no or "XXXX-XXXX-4421"
                d.attendant_phone = d.attendant_phone or "+91 98450 22001"
                d.attendant_verified = True
                changed = True
            elif not d.psv_badge_no and d.name == "Suresh Nair":
                d.psv_badge_no = "PSV-BLR-3382"
                d.pcc_ref_no = d.pcc_ref_no or "KA-PCC-2026-1144"
                d.pcc_expiry = d.pcc_expiry or "2027-08-20"
                d.medical_fitness_expiry = d.medical_fitness_expiry or "2027-03-10"
                d.id_proof_type = d.id_proof_type or "Aadhaar Card"
                d.id_proof_no = d.id_proof_no or "XXXX-XXXX-8812"
                d.attendant_phone = d.attendant_phone or "+91 98450 22002"
                d.attendant_verified = True
                changed = True
        if changed:
            await db.commit()
    return [_driver_to_dict(d) for d in rows]


@router.post("/drivers", status_code=status.HTTP_201_CREATED)
async def onboard_driver(req: DriverCreateRequest, db: AsyncSession = Depends(get_db)):
    drv = TransportDriver(
        name=req.name.strip(),
        phone=req.phone.strip(),
        hmv_license_no=req.hmv_license_no.strip().upper(),
        license_expiry=req.license_expiry.strip(),
        psv_badge_no=(req.psv_badge_no or "").strip().upper() or None,
        police_verified=req.police_verified,
        pcc_ref_no=(req.pcc_ref_no or "").strip().upper() or None,
        pcc_expiry=(req.pcc_expiry or "").strip() or None,
        medical_fitness_expiry=(req.medical_fitness_expiry or "").strip() or None,
        id_proof_type=(req.id_proof_type or "").strip() or None,
        id_proof_no=(req.id_proof_no or "").strip() or None,
        license_doc_url=req.license_doc_url,
        pcc_doc_url=req.pcc_doc_url,
        medical_doc_url=req.medical_doc_url,
        id_proof_doc_url=req.id_proof_doc_url,
        attendant_name=(req.attendant_name or "").strip() or None,
        attendant_phone=(req.attendant_phone or "").strip() or None,
        attendant_verified=req.attendant_verified,
        assigned_route_id=req.assigned_route_id,
        status="Active",
    )
    db.add(drv)
    db.add(SecurityAuditLog(
        actor_name="Transport Coordinator",
        actor_role="transport_coordinator",
        action_type="DRIVER_ONBOARDED",
        target_entity=f"{drv.name} ({drv.hmv_license_no})",
        status="VERIFIED" if drv.police_verified else "PENDING",
        details="Onboarded transport driver & attendant with compliance docs.",
    ))
    if drv.assigned_route_id:
        route = await db.get(BusRoute, drv.assigned_route_id)
        if route:
            route.driver_name = drv.name
            route.driver_phone = drv.phone
    await db.commit()
    await db.refresh(drv)
    return _driver_to_dict(drv)


@router.patch("/drivers/{driver_id}")
async def update_driver(driver_id: int, req: DriverUpdateRequest, db: AsyncSession = Depends(get_db)):
    drv = await db.get(TransportDriver, driver_id)
    if not drv:
        raise HTTPException(status_code=404, detail="Driver not found")
    if req.police_verified is not None:
        drv.police_verified = req.police_verified
    if req.attendant_verified is not None:
        drv.attendant_verified = req.attendant_verified
    if req.status is not None:
        drv.status = req.status
        if req.status in ("Suspended", "Terminated"):
            drv.assigned_route_id = None
            await create_system_notification(
                db=db,
                recipient_role="admin",
                sender_name="Transport Coordinator",
                sender_role="transport_coordinator",
                title=f"Driver {req.status}: {drv.name}",
                message=f"Transport driver {drv.name} ({drv.hmv_license_no}) marked {req.status}.",
                notification_type="DRIVER_STATUS_CHANGE",
                priority="HIGH",
                action_url="/admin",
            )
    if req.assigned_route_id is not None:
        drv.assigned_route_id = req.assigned_route_id
    if req.attendant_name is not None:
        drv.attendant_name = req.attendant_name
    if req.attendant_phone is not None:
        drv.attendant_phone = req.attendant_phone
    if req.psv_badge_no is not None:
        drv.psv_badge_no = req.psv_badge_no
    if req.pcc_ref_no is not None:
        drv.pcc_ref_no = req.pcc_ref_no
    if req.pcc_expiry is not None:
        drv.pcc_expiry = req.pcc_expiry
    if req.medical_fitness_expiry is not None:
        drv.medical_fitness_expiry = req.medical_fitness_expiry
    if drv.assigned_route_id:
        route = await db.get(BusRoute, drv.assigned_route_id)
        if route:
            route.driver_name = drv.name
            route.driver_phone = drv.phone
    await db.commit()
    await db.refresh(drv)
    return _driver_to_dict(drv)


# =========================================================================
# PARENT BOARDING / ROUTE CHANGE REQUESTS (Admin Approval -> Transport Notify)
# =========================================================================

class TransportChangeCreate(BaseModel):
    student_id: int
    requested_route_id: Optional[int] = None
    boarding_address: str
    reason: Optional[str] = None


class TransportChangeDecision(BaseModel):
    approve: bool
    admin_remarks: Optional[str] = None


@shared_router.get("/change-requests")
async def list_transport_change_requests(
    student_id: Optional[int] = None,
    db: AsyncSession = Depends(get_db),
):
    q = select(TransportChangeRequest).order_by(TransportChangeRequest.id.desc())
    if student_id:
        q = q.where(TransportChangeRequest.student_id == student_id)
    res = await db.execute(q)
    return [
        {
            "id": r.id, "student_id": r.student_id, "student_name": r.student_name,
            "current_route_id": r.current_route_id, "requested_route_id": r.requested_route_id,
            "boarding_address": r.boarding_address, "reason": r.reason,
            "status": r.status, "admin_remarks": r.admin_remarks,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in res.scalars().all()
    ]


@shared_router.post("/change-requests", status_code=status.HTTP_201_CREATED)
async def submit_transport_change_request(req: TransportChangeCreate, db: AsyncSession = Depends(get_db)):
    st = await db.get(Student, req.student_id)
    if not st:
        raise HTTPException(status_code=404, detail="Student not found")

    rec = TransportChangeRequest(
        student_id=st.id,
        student_name=st.name,
        current_route_id=st.bus_route_id,
        requested_route_id=req.requested_route_id,
        boarding_address=req.boarding_address.strip(),
        reason=(req.reason or "").strip() or None,
        status="Pending Admin Approval",
    )
    db.add(rec)
    await db.commit()
    await db.refresh(rec)

    for target_role, url in [("admin", "/admin"), ("transport_coordinator", "/transport_coordinator")]:
        try:
            await create_system_notification(
                db=db,
                recipient_role=target_role,
                sender_name=st.guardian_name or "Parent",
                sender_role="parent",
                title=f"Bus Route / Boarding Change Request: {st.name}",
                message=f"Requested boarding update to '{rec.boarding_address}'. Pending Admin approval.",
                notification_type="TRANSPORT_CHANGE_REQUEST",
                priority="HIGH",
                action_url=url,
                metadata_dict={"request_id": rec.id, "student_id": st.id},
            )
        except Exception:
            pass

    return {
        "id": rec.id, "student_id": rec.student_id, "student_name": rec.student_name,
        "current_route_id": rec.current_route_id, "requested_route_id": rec.requested_route_id,
        "boarding_address": rec.boarding_address, "reason": rec.reason,
        "status": rec.status,
    }


@router.post(
    "/change-requests/{req_id}/decide",
    dependencies=[Depends(require_role(["admin", "principal", "super_admin", "transport_coordinator"]))],
)
async def decide_transport_change_request(
    req_id: int,
    payload: TransportChangeDecision,
    db: AsyncSession = Depends(get_db),
):
    rec = await db.get(TransportChangeRequest, req_id)
    if not rec:
        raise HTTPException(status_code=404, detail="Transport change request not found")

    st = await db.get(Student, rec.student_id)
    if payload.approve:
        if rec.requested_route_id and st:
            route = await db.get(BusRoute, rec.requested_route_id)
            if route and route.capacity:
                cnt = (await db.execute(
                    select(func.count(Student.id)).where(Student.bus_route_id == route.id, Student.id != st.id)
                )).scalar() or 0
                if cnt >= route.capacity:
                    raise HTTPException(status_code=400, detail=f"{route.route_number} is at full seat capacity.")
            st.bus_route_id = rec.requested_route_id
        rec.status = "Approved"
    else:
        rec.status = "Rejected"
    rec.admin_remarks = payload.admin_remarks
    await db.commit()

    try:
        if st:
            await create_system_notification(
                db=db,
                recipient_user_id=st.parent_user_id if st.parent_user_id else None,
                recipient_role="parent",
                sender_name="School Administration",
                sender_role="admin",
                title=f"Transport Change {rec.status}: {st.name}",
                message=f"Your boarding/route change request ({rec.boarding_address}) was {rec.status.lower()}.",
                notification_type="TRANSPORT_CHANGE_DECISION",
                priority="HIGH",
                action_url="/parent",
            )
        await create_system_notification(
            db=db,
            recipient_role="transport_coordinator",
            sender_name="School Administration",
            sender_role="admin",
            title=f"Route Refactor {rec.status}: {rec.student_name}",
            message=f"Admin {rec.status.lower()} boarding change to '{rec.boarding_address}'. Update bus manifest.",
            notification_type="TRANSPORT_CHANGE_DECISION",
            priority="HIGH",
            action_url="/transport_coordinator",
        )
    except Exception:
        pass

    return {"success": True, "status": rec.status, "id": rec.id}


@shared_router.get("/student/{student_id}/details")
async def get_student_transport_details(student_id: int, db: AsyncSession = Depends(get_db)):
    """Return assigned bus route, vehicle, driver, and attendant details for a student's SIS dossier."""
    st = await db.get(Student, student_id)
    route = None
    if st and st.bus_route_id:
        route = await db.get(BusRoute, st.bus_route_id)
    if not route:
        r_res = await db.execute(select(BusRoute).order_by(BusRoute.id.asc()))
        route = r_res.scalars().first()
    if not route:
        return {"assigned": False}

    drv_res = await db.execute(
        select(TransportDriver)
        .where(TransportDriver.assigned_route_id == route.id, TransportDriver.status == "Active")
        .order_by(TransportDriver.id.desc())
    )
    drv = drv_res.scalars().first()

    stops = []
    try:
        stops = json.loads(route.stops_json or "[]")
    except Exception:
        stops = []

    return {
        "assigned": True,
        "student_id": student_id,
        "route_id": route.id,
        "route_number": route.route_number,
        "route_name": route.route_name or "Campus Shuttle",
        "vehicle_no": route.vehicle_no,
        "vehicle_status": route.vehicle_status or "On Route",
        "live_status": route.live_status or "On Route - Moving smoothly",
        "eta_mins": route.eta_mins or 10,
        "driver_name": drv.name if drv else route.driver_name,
        "driver_phone": drv.phone if drv else route.driver_phone,
        "hmv_license_no": drv.hmv_license_no if drv else None,
        "police_verified": bool(drv.police_verified) if drv else True,
        "attendant_name": drv.attendant_name if drv else None,
        "attendant_phone": drv.attendant_phone if drv else None,
        "attendant_verified": bool(drv.attendant_verified) if drv else False,
        "stops": stops,
    }
