from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Dict, Any
import models
import database
from auth_routes import get_current_user

router = APIRouter(prefix="/history", tags=["history"])

class HistoryCreate(BaseModel):
    data: Dict[str, Any]

@router.post("/save")
def save_history(history: HistoryCreate, current_user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    new_history = models.ExtractionHistory(
        user_id=current_user.id,
        data_json=history.data
    )
    db.add(new_history)
    db.commit()
    db.refresh(new_history)
    return {"status": "success", "message": "History saved", "id": new_history.id}

@router.get("/user")
def get_user_history(current_user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    extractions = db.query(models.ExtractionHistory).filter(
        models.ExtractionHistory.user_id == current_user.id
    ).order_by(models.ExtractionHistory.created_at.desc()).limit(50).all()
    
    result = []
    for ext in extractions:
        parsed_data = ext.data_json
        
        tables_count = 0
        if isinstance(parsed_data, dict):
            tables_count = len(parsed_data.keys())
            
        result.append({
            "id": ext.id,
            "date": ext.created_at.strftime("%d/%m/%Y, %I:%M:%S %p").lower().replace(" am", " am").replace(" pm", " pm"),
            "tables": tables_count,
            "data": parsed_data
        })
        
    return result
