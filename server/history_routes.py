from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Dict, Any, Optional
import models
import database
from auth_routes import get_optional_current_user

router = APIRouter(prefix="/history", tags=["history"])

class HistoryCreate(BaseModel):
    data: Dict[str, Any]
    email: Optional[str] = None
    source_name: Optional[str] = None

def _resolve_user(current_user: Optional[models.User], email: Optional[str], db: Session) -> models.User:
    if current_user is not None:
        return current_user
    if email and email.strip():
        user = db.query(models.User).filter(func.lower(models.User.email) == email.strip().lower()).first()
        if user:
            return user
    raise HTTPException(status_code=401, detail="Not authenticated or user not found")

def _serialize_history(extractions):
    result = []
    for ext in extractions:
        parsed_data = ext.data_json
        tables_count = len(parsed_data.keys()) if isinstance(parsed_data, dict) else 0
        result.append({
            "id": ext.id,
            "date": ext.created_at.strftime("%d/%m/%Y, %I:%M:%S %p").lower(),
            "tables": tables_count,
            "source_name": ext.source_name,
            "data": parsed_data
        })
    return result

@router.post("/save")
def save_history(
    history: HistoryCreate,
    current_user: Optional[models.User] = Depends(get_optional_current_user),
    db: Session = Depends(database.get_db)
):
    user = _resolve_user(current_user, history.email, db)
    new_history = models.ExtractionHistory(
        user_id=user.id,
        source_name=(history.source_name or "").strip() or None,
        data_json=history.data
    )
    db.add(new_history)
    db.commit()
    db.refresh(new_history)
    return {"status": "success", "message": "History saved", "id": new_history.id}

@router.get("/user")
def get_user_history(
    current_user: Optional[models.User] = Depends(get_optional_current_user),
    db: Session = Depends(database.get_db)
):
    user = _resolve_user(current_user, None, db)
    extractions = db.query(models.ExtractionHistory).filter(
        models.ExtractionHistory.user_id == user.id
    ).order_by(models.ExtractionHistory.created_at.desc()).limit(50).all()
    return _serialize_history(extractions)

@router.get("/user/{email}")
def get_user_history_by_email(
    email: str,
    current_user: Optional[models.User] = Depends(get_optional_current_user),
    db: Session = Depends(database.get_db)
):
    user = _resolve_user(current_user, email, db)
    extractions = db.query(models.ExtractionHistory).filter(
        models.ExtractionHistory.user_id == user.id
    ).order_by(models.ExtractionHistory.created_at.desc()).limit(50).all()
    return _serialize_history(extractions)
