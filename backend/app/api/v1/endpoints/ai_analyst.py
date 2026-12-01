import json
from typing import Optional, List
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.api.deps import get_current_user, get_verified_dataset
from app.database.session import get_db
from app.models.user import User
from app.models.dataset import DatasetColumn
from app.models.ai_analyst import Conversation, Message
from app.services.ingestion.file_parser import get_active_dataset_dataframe
from app.services.analyst.analyst_service import analyze_question

router = APIRouter()

class ChatRequest(BaseModel):
    dataset_id: str
    question: str
    conversation_id: Optional[str] = None

@router.post("/chat")
def chat_with_data(
    req: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Natural language analytics query with verifiable SQL execution (FR-033 - FR-040)."""
    dataset = get_verified_dataset(req.dataset_id, db, current_user)
    df, _ = get_active_dataset_dataframe(dataset.id, dataset.storage_path, dataset.format)
    cols = db.query(DatasetColumn).filter(DatasetColumn.dataset_id == dataset.id).all()
    cols_meta = [
        {"column_name": c.column_name, "physical_type": c.physical_type, "semantic_type": c.semantic_type}
        for c in cols
    ]

    if req.conversation_id:
        conv = db.query(Conversation).filter(
            Conversation.id == req.conversation_id,
            Conversation.user_id == current_user.id
        ).first()
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found")
    else:
        conv = Conversation(
            workspace_id=dataset.workspace_id,
            dataset_id=dataset.id,
            user_id=current_user.id
        )
        db.add(conv)
        db.flush()

    db.add(Message(conversation_id=conv.id, role="user", content=req.question))

    result = analyze_question(req.question, dataset.name, cols_meta, df)

    assistant_msg = Message(
        conversation_id=conv.id,
        role="assistant",
        content=result["answer"],
        metadata_json=json.dumps({
            "sufficient_data": result["sufficient_data"],
            "traceability": result["traceability"],
            "data": result["data"][:15]
        })
    )
    db.add(assistant_msg)
    db.commit()

    return {
        "conversation_id": conv.id,
        "message_id": assistant_msg.id,
        "answer": result["answer"],
        "sufficient_data": result["sufficient_data"],
        "traceability": result["traceability"],
        "data": result["data"]
    }

@router.get("/conversations")
def list_conversations(
    dataset_id: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    q = db.query(Conversation).filter(Conversation.user_id == current_user.id)
    if dataset_id:
        q = q.filter(Conversation.dataset_id == dataset_id)
    convs = q.order_by(Conversation.created_at.desc()).limit(25).all()
    out = []
    for c in convs:
        first_msg = db.query(Message).filter(Message.conversation_id == c.id, Message.role == "user").order_by(Message.created_at.asc()).first()
        out.append({
            "id": c.id,
            "dataset_id": c.dataset_id,
            "workspace_id": c.workspace_id,
            "title": first_msg.content[:60] if first_msg else "Analytic Conversation",
            "created_at": c.created_at
        })
    return out

@router.get("/conversations/{conversation_id}")
def get_conversation_messages(
    conversation_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    conv = db.query(Conversation).filter(
        Conversation.id == conversation_id, Conversation.user_id == current_user.id
    ).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    msgs = db.query(Message).filter(Message.conversation_id == conv.id).order_by(Message.created_at.asc()).all()
    return {
        "id": conv.id,
        "dataset_id": conv.dataset_id,
        "messages": [
            {
                "id": m.id,
                "role": m.role,
                "content": m.content,
                "metadata": json.loads(m.metadata_json or "{}"),
                "created_at": m.created_at
            }
            for m in msgs
        ]
    }
