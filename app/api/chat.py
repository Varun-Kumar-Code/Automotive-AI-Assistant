import uuid

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.conversation import Conversation, Message, MessageRole
from app.models.user import User
from app.models.vehicle import Vehicle
from app.schemas.rag import (
    ChatRequest,
    ChatResponse,
    ConversationDetail,
    ConversationSummary,
    SearchRequest,
    SearchResponse,
    SourceCitation,
)
from app.services.rag import build_sources, generate_rag_answer
from app.services.retrieval import search_similar_chunks

router = APIRouter(prefix="/api/v1", tags=["rag"])

MAX_HISTORY_MESSAGES = 8


def _get_owned_conversation(
    db: Session,
    conversation_id: uuid.UUID,
    owner_id: uuid.UUID,
    *,
    with_messages: bool = False,
) -> Conversation:
    stmt = select(Conversation).where(
        Conversation.id == conversation_id,
        Conversation.owner_id == owner_id,
    )
    if with_messages:
        stmt = stmt.options(selectinload(Conversation.messages))
    conversation = db.scalar(stmt)
    if conversation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found",
        )
    return conversation


@router.post("/search", response_model=SearchResponse)
def semantic_search(
    payload: SearchRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SearchResponse:
    try:
        chunks = search_similar_chunks(
            db,
            owner_id=current_user.id,
            query=payload.query,
            top_k=payload.top_k,
            vehicle_id=payload.vehicle_id,
            document_ids=payload.document_ids,
        )
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    return SearchResponse(
        query=payload.query,
        results=[SourceCitation.model_validate(s) for s in build_sources(chunks)],
    )


@router.post("/chat", response_model=ChatResponse)
def chat_with_manuals(
    payload: ChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ChatResponse:
    vehicle_id = payload.vehicle_id
    if vehicle_id is not None:
        owned_vehicle = db.scalar(
            select(Vehicle).where(
                Vehicle.id == vehicle_id,
                Vehicle.owner_id == current_user.id,
            )
        )
        if owned_vehicle is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Vehicle not found",
            )

    if payload.conversation_id is not None:
        conversation = _get_owned_conversation(
            db,
            payload.conversation_id,
            current_user.id,
            with_messages=True,
        )
        history = conversation.messages[-MAX_HISTORY_MESSAGES:]
        if vehicle_id is None:
            vehicle_id = conversation.vehicle_id
    else:
        title = payload.question.strip()[:80] or "New conversation"
        conversation = Conversation(
            owner_id=current_user.id,
            vehicle_id=vehicle_id,
            title=title,
        )
        db.add(conversation)
        db.flush()
        history = []

    try:
        chunks = search_similar_chunks(
            db,
            owner_id=current_user.id,
            query=payload.question,
            top_k=payload.top_k,
            vehicle_id=vehicle_id,
            document_ids=payload.document_ids,
        )
        answer, sources = generate_rag_answer(payload.question, chunks, history)
    except RuntimeError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    user_msg = Message(
        conversation_id=conversation.id,
        role=MessageRole.USER,
        content=payload.question,
    )
    assistant_msg = Message(
        conversation_id=conversation.id,
        role=MessageRole.ASSISTANT,
        content=answer,
        sources_json=sources,
    )
    db.add(user_msg)
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)

    return ChatResponse(
        conversation_id=conversation.id,
        message_id=assistant_msg.id,
        answer=answer,
        sources=[SourceCitation.model_validate(s) for s in sources],
    )


@router.get("/conversations", response_model=list[ConversationSummary])
def list_conversations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[Conversation]:
    stmt = (
        select(Conversation)
        .where(Conversation.owner_id == current_user.id)
        .order_by(Conversation.updated_at.desc())
    )
    return list(db.scalars(stmt).all())


@router.get("/conversations/{conversation_id}", response_model=ConversationDetail)
def get_conversation(
    conversation_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Conversation:
    return _get_owned_conversation(
        db, conversation_id, current_user.id, with_messages=True
    )


@router.delete(
    "/conversations/{conversation_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_conversation(
    conversation_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    conversation = _get_owned_conversation(db, conversation_id, current_user.id)
    db.delete(conversation)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
