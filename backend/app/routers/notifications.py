import datetime
import json
import logging
from typing import Optional, List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update, or_, and_, func
from app.core.database import get_db
from app.core.rbac import require_role
from app.models.models import Notification

logger = logging.getLogger("edu360.notifications")

router = APIRouter(
    prefix="/api/notifications",
    tags=["notifications"],
    dependencies=[Depends(require_role([
        "admin", "principal", "super_admin",
        "academic_coordinator", "exam_coordinator", "accounts_coordinator", "admissions_coordinator",
        "operation_coordinator", "transport_coordinator", "inventory_coordinator",
        "teacher", "student", "parent"
    ]))]
)

class SendNotificationRequest(BaseModel):
    recipient_user_id: Optional[int] = None
    recipient_role: Optional[str] = None
    sender_name: str
    sender_role: str
    title: str
    message: str
    notification_type: str = "SYSTEM"
    priority: str = "NORMAL"
    action_url: Optional[str] = None
    metadata: Optional[Dict[str, Any]] = None

class MarkAllReadRequest(BaseModel):
    user_id: Optional[int] = None
    role: Optional[str] = None

async def create_system_notification(
    db: AsyncSession,
    sender_name: str,
    sender_role: str,
    title: str,
    message: str,
    notification_type: str,
    priority: str = "NORMAL",
    recipient_user_id: Optional[int] = None,
    recipient_role: Optional[str] = None,
    action_url: Optional[str] = None,
    metadata_dict: Optional[Dict[str, Any]] = None
) -> Notification:
    """
    Internal helper to create and commit a persistent notification with 5-minute deduplication.
    """
    try:
        if recipient_role:
            recipient_role = recipient_role.lower()
        # 1. 5-Minute Deduplication & Spam Protection
        five_mins_ago = datetime.datetime.utcnow() - datetime.timedelta(minutes=5)
        conditions = [
            Notification.notification_type == notification_type,
            Notification.title == title,
            Notification.is_read == False,
            Notification.created_at >= five_mins_ago
        ]
        if recipient_user_id is not None:
            conditions.append(Notification.recipient_user_id == recipient_user_id)
        if recipient_role is not None:
            conditions.append(Notification.recipient_role == recipient_role)
        if action_url is not None:
            conditions.append(Notification.action_url == action_url)

        existing_res = await db.execute(select(Notification).where(and_(*conditions)).limit(1))
        existing = existing_res.scalars().first()
        if existing:
            existing.created_at = datetime.datetime.utcnow()
            existing.message = message
            existing.title = title
            existing.priority = priority
            if metadata_dict:
                existing.metadata_json = json.dumps(metadata_dict)
            await db.commit()
            await db.refresh(existing)
            logger.info(f"Deduplicated notification {existing.id} for {recipient_role or recipient_user_id}")
            return existing

        # 2. Insert fresh notification
        notif = Notification(
            recipient_user_id=recipient_user_id,
            recipient_role=recipient_role,
            sender_name=sender_name,
            sender_role=sender_role,
            title=title,
            message=message,
            notification_type=notification_type,
            priority=priority,
            action_url=action_url,
            metadata_json=json.dumps(metadata_dict or {}),
            is_read=False,
            created_at=datetime.datetime.utcnow()
        )
        db.add(notif)
        await db.commit()
        await db.refresh(notif)
        logger.info(f"Dispatched notification {notif.id} [{priority}] to {recipient_role or recipient_user_id}: {title}")
        return notif
    except Exception as e:
        logger.error(f"Failed to dispatch system notification: {e}")
        raise

def _to_utc_iso(dt: Optional[datetime.datetime]) -> Optional[str]:
    if not dt:
        return None
    iso = dt.isoformat()
    return iso if (iso.endswith("Z") or "+" in iso) else iso + "Z"

@router.get("")
async def get_notifications(
    user_id: Optional[int] = None,
    role: Optional[str] = None,
    unread_only: bool = False,
    limit: int = 50,
    db: AsyncSession = Depends(get_db)
):
    """
    Fetch notifications for a specific user ID or role with unread count.
    """
    query = select(Notification)
    conditions = []
    
    if user_id is not None and role:
        r_clean = role.lower()
        # Match user ID specifically or match role-wide broadcast (recipient_user_id IS NULL) or "all"
        conditions.append(or_(
            Notification.recipient_user_id == user_id,
            and_(
                Notification.recipient_user_id.is_(None),
                Notification.recipient_role.in_([r_clean, r_clean.upper()])
            ),
            Notification.recipient_role.in_(["all", "ALL"])
        ))
    elif user_id is not None:
        conditions.append(or_(
            Notification.recipient_user_id == user_id,
            Notification.recipient_role.in_(["all", "ALL"])
        ))
    elif role:
        r_clean = role.lower()
        conditions.append(or_(
            Notification.recipient_role.in_([r_clean, r_clean.upper()]),
            Notification.recipient_role.in_(["all", "ALL"])
        ))

    if unread_only:
        conditions.append(Notification.is_read == False)

    if conditions:
        query = query.where(and_(*conditions))

    query = query.order_by(Notification.id.desc()).limit(limit)
    res = await db.execute(query)
    notifications = res.scalars().all()

    # Calculate unread count
    unread_query = select(Notification).where(Notification.is_read == False)
    if conditions:
        # replace unread_only filter if any
        base_conds = [c for c in conditions if getattr(c, 'left', None) is not Notification.is_read]
        if base_conds:
            unread_query = unread_query.where(and_(*base_conds))
    
    unread_res = await db.execute(unread_query)
    unread_count = len(unread_res.scalars().all())

    items = []
    for n in notifications:
        meta = {}
        if n.metadata_json:
            try:
                meta = json.loads(n.metadata_json)
            except Exception:
                meta = {}
        items.append({
            "id": n.id,
            "recipient_user_id": n.recipient_user_id,
            "recipient_role": n.recipient_role,
            "sender_name": n.sender_name,
            "sender_role": n.sender_role,
            "title": n.title,
            "message": n.message,
            "notification_type": n.notification_type,
            "priority": n.priority,
            "action_url": n.action_url,
            "metadata": meta,
            "is_read": n.is_read,
            "created_at": _to_utc_iso(n.created_at),
            "read_at": _to_utc_iso(n.read_at)
        })

    return {
        "success": True,
        "unread_count": unread_count,
        "notifications": items
    }

@router.patch("/{notification_id}/read")
async def mark_notification_read(
    notification_id: int,
    db: AsyncSession = Depends(get_db)
):
    """
    Mark a single notification as read.
    """
    res = await db.execute(select(Notification).where(Notification.id == notification_id))
    notif = res.scalar_one_or_none()
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found")

    notif.is_read = True
    notif.read_at = datetime.datetime.utcnow()
    await db.commit()

    return {"success": True, "id": notification_id, "is_read": True}

@router.post("/mark-all-read")
async def mark_all_notifications_read(
    req: MarkAllReadRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Mark all notifications matching user_id or role as read.
    """
    conditions = [Notification.is_read == False]
    if req.user_id is not None and req.role:
        r_clean = req.role.lower()
        conditions.append(or_(
            Notification.recipient_user_id == req.user_id,
            and_(func.lower(Notification.recipient_role) == r_clean, Notification.recipient_user_id.is_(None))
        ))
    elif req.user_id is not None:
        conditions.append(Notification.recipient_user_id == req.user_id)
    elif req.role:
        conditions.append(func.lower(Notification.recipient_role) == req.role.lower())

    await db.execute(
        update(Notification)
        .where(and_(*conditions))
        .values(is_read=True, read_at=datetime.datetime.utcnow())
    )
    await db.commit()

    return {"success": True, "message": "Marked all notifications as read"}

@router.post("/send")
async def send_notification(
    req: SendNotificationRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Create a notification manually or via internal microservice call.
    """
    notif = await create_system_notification(
        db=db,
        recipient_user_id=req.recipient_user_id,
        recipient_role=req.recipient_role,
        sender_name=req.sender_name,
        sender_role=req.sender_role,
        title=req.title,
        message=req.message,
        notification_type=req.notification_type,
        priority=req.priority,
        action_url=req.action_url,
        metadata_dict=req.metadata
    )
    return {
        "success": True,
        "notification_id": notif.id,
        "notification": {
            "id": notif.id,
            "recipient_user_id": notif.recipient_user_id,
            "recipient_role": notif.recipient_role,
            "sender_name": notif.sender_name,
            "sender_role": notif.sender_role,
            "title": notif.title,
            "message": notif.message,
            "notification_type": notif.notification_type,
            "priority": notif.priority,
            "action_url": notif.action_url,
            "is_read": notif.is_read,
            "created_at": _to_utc_iso(notif.created_at),
        }
    }
