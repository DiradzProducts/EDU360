import hmac
import hashlib
import base64
import json
import time
import uuid
import datetime
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.config import get_livekit_config
from app.core.database import get_db
from app.core.rbac import require_role
from app.models.models import LiveClass, AttendanceRecord, Student
from app.services.ai_analytics import evaluate_attendance_rule
from app.routers.notifications import create_system_notification

router = APIRouter(
    prefix="/api/livekit",
    tags=["livekit"],
    dependencies=[Depends(require_role([
        "admin", "principal", "super_admin",
        "academic_coordinator", "exam_coordinator",
        "teacher", "student"
    ]))]
)

class LiveKitTokenRequest(BaseModel):
    room_name: str
    participant_name: str
    participant_identity: Optional[str] = None
    role: Optional[str] = "STUDENT"  # TEACHER, STUDENT, PARENT, EXAM_COORDINATOR
    metadata: Optional[dict] = None

class LiveKitTokenResponse(BaseModel):
    server_url: str
    token: str
    room_name: str
    participant_identity: str
    participant_name: str
    role: str
    is_cloud_active: bool

def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode('utf-8').rstrip('=')

def generate_livekit_jwt(
    api_key: str,
    api_secret: str,
    room_name: str,
    identity: str,
    name: str,
    role: str = "STUDENT",
    valid_seconds: int = 21600  # 6 hours
) -> str:
    """
    Generates a 100% RFC 7519 compliant HS256 LiveKit AccessToken JWT.
    Enforces role grants:
    - TEACHER: canPublish=True, canSubscribe=True, canPublishData=True, roomAdmin=True
    - STUDENT: canPublish=True, canSubscribe=True, canPublishData=True
    - PARENT: canPublish=True, canSubscribe=True, canPublishData=True
    """
    header = {"alg": "HS256", "typ": "JWT"}
    now = int(time.time())
    
    is_teacher = role.upper() in ["TEACHER", "HOST", "ADMIN"]
    
    video_grants = {
        "room": room_name,
        "roomJoin": True,
        "canPublish": True,
        "canSubscribe": True,
        "canPublishData": True,
        "canPublishSources": ["camera", "microphone", "screen_share"]
    }
    if is_teacher:
        video_grants["roomAdmin"] = True

    payload = {
        "iss": api_key,
        "sub": identity,
        "name": name,
        "metadata": json.dumps({"role": role, "name": name, "joined_at": now}),
        "nbf": now - 5,
        "exp": now + valid_seconds,
        "video": video_grants
    }

    segments = [
        _b64url(json.dumps(header, separators=(',', ':')).encode('utf-8')),
        _b64url(json.dumps(payload, separators=(',', ':')).encode('utf-8'))
    ]
    signing_input = ".".join(segments).encode('utf-8')
    signature = hmac.new(api_secret.encode('utf-8'), signing_input, hashlib.sha256).digest()
    return f"{segments[0]}.{segments[1]}.{_b64url(signature)}"

@router.post("/token", response_model=LiveKitTokenResponse)
async def create_livekit_token(req: LiveKitTokenRequest):
    """
    Issues authenticated LiveKit WebRTC AccessToken for video conferencing.
    Supports Teachers, Students, Parents, and Invigilators.
    """
    cfg = get_livekit_config()
    role_str = (req.role or "STUDENT").lower()
    clean_name = req.participant_name.lower().replace(" ", "_").replace(".", "")
    if req.participant_identity:
        identity = req.participant_identity
    else:
        # Generates a unique session identity per device/tab: e.g. teacher_mrs_ananya_verma_9482_a1b2
        identity = f"{role_str}_{clean_name}_{int(time.time()*1000)%100000}_{uuid.uuid4().hex[:4]}"
    
    token = generate_livekit_jwt(
        api_key=cfg["api_key"],
        api_secret=cfg["api_secret"],
        room_name=req.room_name,
        identity=identity,
        name=req.participant_name,
        role=req.role or "STUDENT"
    )
    
    is_cloud = "demo.livekit.cloud" not in cfg["url"] and cfg["api_key"] != "devkey"

    return LiveKitTokenResponse(
        server_url=cfg["url"],
        token=token,
        room_name=req.room_name,
        participant_identity=identity,
        participant_name=req.participant_name,
        role=req.role or "STUDENT",
        is_cloud_active=is_cloud
    )

@router.get("/config")
async def get_livekit_status():
    cfg = get_livekit_config()
    is_cloud = "demo.livekit.cloud" not in cfg["url"] and cfg["api_key"] != "devkey"
    return {
        "status": "ready",
        "server_url": cfg["url"],
        "is_configured": is_cloud,
        "mode": "LiveKit Cloud Free Tier" if is_cloud else "Developer Local / Standalone Mode"
    }


class StartLiveRoomRequest(BaseModel):
    room_name: str
    teacher_name: str
    subject: Optional[str] = "Mathematics"
    subject_code: Optional[str] = None
    class_name: Optional[str] = "Class 8-B"
    topic: Optional[str] = "Quadratic Equations: Factorization Method"
    class_id: int = 1
    period_no: int = 1

class EndLiveRoomRequest(BaseModel):
    room_name: str

class JoinLiveRoomRequest(BaseModel):
    room_name: str
    student_id: int
    student_name: str
    role: Optional[str] = "STUDENT"
    class_id: int = 1
    subject_code: Optional[str] = None
    period_no: Optional[int] = None


def _resolve_subject_code(subject_name: str = "", room_name: str = "") -> str:
    txt = f"{subject_name} {room_name}".lower()
    if "phys" in txt:
        return "PHYS-802"
    if "chem" in txt:
        return "CHEM-803"
    if "eng" in txt:
        return "ENG-804"
    if "comp" in txt or "cs-" in txt or "cs " in txt:
        return "CS-805"
    return "MATH-801"


def _resolve_class_id_for_room(room_name: str = "", explicit_id: Optional[int] = None) -> int:
    if explicit_id and explicit_id != 1:
        return explicit_id
    r = (room_name or "").lower()
    if "phys" in r:
        return 102
    if "chem" in r:
        return 103
    if "eng" in r:
        return 104
    if "comp" in r or "cs" in r:
        return 105
    return explicit_id or 1

# In-memory store for active live rooms with role coordination
ACTIVE_LIVE_ROOMS: dict = {
    "class-8b-mathematics": {
        "room_name": "class-8b-mathematics",
        "subject": "Mathematics",
        "class_name": "Class 8-B",
        "topic": "Quadratic Equations: Factorization Method",
        "period": "Period 3 (10:30 AM - 11:15 AM)",
        "teacher_name": "Mrs. Ananya Verma",
        "is_live": False,
        "started_at": None,
        "ended_at": None,
        "active_students": [],
        "waiting_students": []
    }
}

@router.get("/rooms/{room_name}/status")
async def get_live_room_status(room_name: str, db: AsyncSession = Depends(get_db)):
    room = ACTIVE_LIVE_ROOMS.get(room_name)
    if not room:
        room = {
            "room_name": room_name,
            "subject": "Mathematics",
            "subject_code": _resolve_subject_code("", room_name),
            "class_name": "Class 8-B",
            "topic": "Active Lecture Session",
            "period": "Current Period",
            "period_no": 1,
            "class_id": _resolve_class_id_for_room(room_name),
            "teacher_name": "Faculty Instructor",
            "is_live": False,
            "started_at": None,
            "ended_at": None,
            "active_students": [],
            "waiting_students": []
        }
        room["started_epoch"] = None
        ACTIVE_LIVE_ROOMS[room_name] = room

    # Hydrate live status & T0 clock from DB if server restarted
    if not room.get("is_live") or not room.get("started_epoch"):
        cls_res = await db.execute(select(LiveClass).where(LiveClass.id == room.get("class_id", 1)))
        cls_row = cls_res.scalars().first()
        if cls_row and cls_row.status == "live" and cls_row.started_at:
            started_utc = cls_row.started_at if cls_row.started_at.tzinfo else cls_row.started_at.replace(tzinfo=datetime.timezone.utc)
            room["is_live"] = True
            room["started_epoch"] = started_utc.timestamp()
            room["started_at"] = started_utc.strftime("%I:%M %p")
    
    started_epoch = room.get("started_epoch")
    elapsed_minutes = max(0.0, round((time.time() - started_epoch) / 60.0, 1)) if (room.get("is_live") and started_epoch) else 0.0

    return {
        "success": True,
        "room_name": room["room_name"],
        "is_live": room["is_live"],
        "teacher_name": room["teacher_name"],
        "subject": room["subject"],
        "class_name": room["class_name"],
        "topic": room["topic"],
        "started_at": room["started_at"],
        "started_epoch": started_epoch,
        "elapsed_minutes": elapsed_minutes,
        "active_students_count": len(room.get("active_students", [])),
        "waiting_students_count": len(room.get("waiting_students", [])),
        "active_students": room.get("active_students", []),
        "waiting_students": room.get("waiting_students", [])
    }

@router.post("/rooms/start")
async def start_live_room(req: StartLiveRoomRequest, db: AsyncSession = Depends(get_db)):
    now_str = time.strftime("%I:%M %p")
    now_epoch = time.time()
    sub_code = req.subject_code or _resolve_subject_code(req.subject or "", req.room_name)
    room = ACTIVE_LIVE_ROOMS.get(req.room_name, {})
    room.update({
        "room_name": req.room_name,
        "subject": req.subject or room.get("subject", "Mathematics"),
        "subject_code": sub_code,
        "class_name": req.class_name or room.get("class_name", "Class 8-B"),
        "topic": req.topic or room.get("topic", "Quadratic Equations"),
        "teacher_name": req.teacher_name,
        "class_id": _resolve_class_id_for_room(req.room_name, req.class_id),
        "period_no": req.period_no,
        "is_live": True,
        "started_at": now_str,
        "started_epoch": now_epoch,
        "ended_at": None
    })
    target_cls_id = room["class_id"]
    cls_res = await db.execute(select(LiveClass).where(LiveClass.id == target_cls_id))
    cls_row = cls_res.scalars().first()
    if cls_row:
        cls_row.status = "live"
        cls_row.started_at = datetime.datetime.utcnow()
        await db.commit()
    waiting = room.get("waiting_students", [])
    active = room.get("active_students", [])
    for ws in waiting:
        if not any(a["student_id"] == ws["student_id"] for a in active):
            active.append(ws)
    room["waiting_students"] = []
    room["active_students"] = active
    ACTIVE_LIVE_ROOMS[req.room_name] = room

    return {
        "success": True,
        "message": f"Live class session for {room['class_name']} {room['subject']} is now LIVE!",
        "room": room
    }

@router.post("/rooms/end")
async def end_live_room(req: EndLiveRoomRequest, db: AsyncSession = Depends(get_db)):
    room = ACTIVE_LIVE_ROOMS.get(req.room_name)
    if room:
        room["is_live"] = False
        room["started_epoch"] = None
        room["ended_at"] = time.strftime("%I:%M %p")
        room["active_students"] = []
        room["waiting_students"] = []
    target_cls_id = _resolve_class_id_for_room(req.room_name, room.get("class_id") if room else None)
    cls_res = await db.execute(select(LiveClass).where(LiveClass.id == target_cls_id))
    cls_row = cls_res.scalars().first()
    if cls_row:
        cls_row.status = "completed"
        cls_row.started_at = None
        await db.commit()
    return {
        "success": True,
        "message": "Live class session concluded by teacher.",
        "room_name": req.room_name
    }

@router.post("/rooms/join")
async def join_live_room(req: JoinLiveRoomRequest, db: AsyncSession = Depends(get_db)):
    room = ACTIVE_LIVE_ROOMS.get(req.room_name)
    if not room:
        room = {
            "room_name": req.room_name,
            "subject": "Mathematics",
            "subject_code": req.subject_code or _resolve_subject_code("", req.room_name),
            "class_name": "Class 8-B",
            "topic": "Active Lecture Session",
            "period_no": req.period_no or 1,
            "class_id": req.class_id,
            "teacher_name": "Mrs. Ananya Verma",
            "is_live": False,
            "started_at": None,
            "started_epoch": None,
            "ended_at": None,
            "active_students": [],
            "waiting_students": []
        }
        ACTIVE_LIVE_ROOMS[req.room_name] = room

    target_class_id = _resolve_class_id_for_room(req.room_name, req.class_id if req.class_id != 1 else room.get("class_id"))
    if not room.get("is_live") or not room.get("started_epoch"):
        cls_res = await db.execute(select(LiveClass).where(LiveClass.id == target_class_id))
        cls_row = cls_res.scalars().first()
        if cls_row and cls_row.status == "live" and cls_row.started_at:
            started_utc = cls_row.started_at if cls_row.started_at.tzinfo else cls_row.started_at.replace(tzinfo=datetime.timezone.utc)
            room["is_live"] = True
            room["started_epoch"] = started_utc.timestamp()
            room["started_at"] = started_utc.strftime("%I:%M %p")

    st_entry = {
        "student_id": req.student_id,
        "student_name": req.student_name,
        "timestamp": time.strftime("%I:%M %p")
    }

    if room["is_live"]:
        started_epoch = room.get("started_epoch") or time.time()
        elapsed_minutes = max(0.0, round((time.time() - started_epoch) / 60.0, 1))
        is_student = (req.role or "STUDENT").upper() == "STUDENT"

        attendance_status, rationale = evaluate_attendance_rule(elapsed_minutes)
        if not is_student:
            attendance_status = "Present"

        if is_student and req.student_id:
            from app.routers.teacher import _sync_live_record_to_sis
            st_res = await db.execute(select(Student).where(Student.id == req.student_id))
            st_obj = st_res.scalars().first()
            rec_res = await db.execute(
                select(AttendanceRecord)
                .where(AttendanceRecord.class_id == target_class_id, AttendanceRecord.student_id == req.student_id)
                .order_by(AttendanceRecord.id.desc())
            )
            record = rec_res.scalars().first()
            if not record:
                record = AttendanceRecord(
                    class_id=target_class_id,
                    student_id=req.student_id,
                    student_name=st_obj.name if st_obj else req.student_name,
                    date=datetime.date.today().isoformat(),
                )
                db.add(record)

            if (record.status or "") not in ("Leave", "Excused Leave", "Excused"):
                record.minutes_late = elapsed_minutes
                record.status = attendance_status
                record.join_timestamp = f"+{elapsed_minutes:.1f}m ({datetime.datetime.utcnow().strftime('%H:%M:%S')})"
                record.teacher_override = False
                await db.flush()

                sub_code = req.subject_code or room.get("subject_code") or _resolve_subject_code(room.get("subject", ""), req.room_name)
                p_no = req.period_no or room.get("period_no") or 1
                cls_name = st_obj.class_name if st_obj else "Class 8"
                sec_name = st_obj.section if st_obj else "B"

                if attendance_status != "Pending Gatekeeper":
                    await _sync_live_record_to_sis(
                        db,
                        record,
                        subject_code=sub_code,
                        class_name=cls_name,
                        section=sec_name,
                        period_no=p_no,
                    )

                if attendance_status in ("Late", "Pending Gatekeeper"):
                    try:
                        await create_system_notification(
                            db=db,
                            recipient_user_id=2,
                            recipient_role="teacher",
                            sender_name="LiveKit Attendance Engine",
                            sender_role="system",
                            title=f"Live Class {attendance_status}: {record.student_name}",
                            message=f"{record.student_name} joined +{elapsed_minutes:.1f}m into {sub_code} ({rationale}).",
                            notification_type="LATE_JOIN_APPROVAL",
                            priority="URGENT" if attendance_status == "Pending Gatekeeper" else "NORMAL",
                            action_url="/teacher?tab=live_class",
                            metadata_dict={"student_id": req.student_id, "minutes_late": elapsed_minutes, "status": attendance_status},
                        )
                    except Exception:
                        pass
                elif attendance_status == "Absent":
                    try:
                        await create_system_notification(
                            db=db,
                            recipient_user_id=st_obj.parent_user_id if st_obj and st_obj.parent_user_id else None,
                            recipient_role="parent",
                            sender_name="LiveKit Attendance Engine",
                            sender_role="system",
                            title=f"Student Absence Notice: {sub_code}",
                            message=f"{record.student_name} exceeded the 20-minute entry cutoff (+{elapsed_minutes:.1f}m) and was marked ABSENT.",
                            notification_type="STUDENT_ABSENT",
                            priority="CRITICAL",
                            action_url="/parent?tab=leave",
                            metadata_dict={"student_id": req.student_id, "minutes_late": elapsed_minutes, "status": "Absent"},
                        )
                    except Exception:
                        pass

                await db.commit()

        if elapsed_minutes > 20.0 and is_student:
            st_entry["minutes_elapsed"] = elapsed_minutes
            st_entry["attendance_status"] = "Absent"
            st_entry["is_late"] = True
            st_entry["locked_out"] = True
            return {
                "admitted": False,
                "pending_gatekeeper": False,
                "locked": True,
                "is_live": True,
                "minutes_elapsed": elapsed_minutes,
                "attendance_status": "Absent",
                "is_late": True,
                "rationale": f"Session Locked: Joined at +{elapsed_minutes:.1f}m (>20m threshold). Entry closed; marked Absent.",
                "lock_reason": "The class has been in progress for over 20 minutes. To protect classroom continuity, live entry is locked. You are marked Absent for the live session, and your parent has been notified.",
                "rule_triggered": "20-Minute Session Lockout Policy",
                "message": "Class locked (>20m elapsed). Auto-marked Absent in SIS.",
                "room": room
            }

        is_late = attendance_status in ("Late", "Pending Gatekeeper", "Critical")

        st_entry["minutes_elapsed"] = elapsed_minutes
        st_entry["attendance_status"] = attendance_status
        st_entry["is_late"] = is_late

        if not any(a["student_id"] == req.student_id for a in room["active_students"]):
            room["active_students"].append(st_entry)
        room["waiting_students"] = [w for w in room["waiting_students"] if w["student_id"] != req.student_id]
        return {
            "admitted": attendance_status != "Pending Gatekeeper",
            "pending_gatekeeper": attendance_status == "Pending Gatekeeper",
            "locked": False,
            "is_live": True,
            "minutes_elapsed": elapsed_minutes,
            "attendance_status": attendance_status,
            "is_late": is_late,
            "rationale": rationale,
            "rule_triggered": "4-Tier Live Attendance Rule",
            "message": f"Live class status with {room['teacher_name']}: {attendance_status}.",
            "room": room
        }
    else:
        if not any(w["student_id"] == req.student_id for w in room["waiting_students"]):
            room["waiting_students"].append(st_entry)
        return {
            "admitted": False,
            "is_live": False,
            "message": f"Teacher {room['teacher_name']} has not started the class yet. Placed in waiting lobby.",
            "waiting_position": len(room["waiting_students"]),
            "room": room
        }

@router.post("/rooms/leave")
async def leave_live_room(req: JoinLiveRoomRequest):
    room = ACTIVE_LIVE_ROOMS.get(req.room_name)
    if room:
        room["active_students"] = [a for a in room.get("active_students", []) if a["student_id"] != req.student_id]
        room["waiting_students"] = [w for w in room.get("waiting_students", []) if w["student_id"] != req.student_id]
    return {"success": True, "message": "Left live room."}
