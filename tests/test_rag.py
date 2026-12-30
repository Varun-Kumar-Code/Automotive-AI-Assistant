import uuid
from collections.abc import Generator

import httpx
import pytest
from pgvector.sqlalchemy import Vector
from sqlalchemy import create_engine
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.api import chat as chat_module
from app.db.session import get_db
from app.main import app
from app.models.conversation import Conversation, Message, MessageRole
from app.models.document import Document
from app.models.document_chunk import DocumentChunk
from app.models.user import User
from app.models.vehicle import Vehicle
from app.services.rag import build_rag_prompt
from app.services.retrieval import RetrievedChunk


@compiles(Vector, "sqlite")
def _compile_vector_sqlite(type_, compiler, **kw) -> str:
    return "TEXT"


@pytest.fixture()
def rag_env() -> Generator[None, None, None]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    User.__table__.create(bind=engine)
    Vehicle.__table__.create(bind=engine)
    Document.__table__.create(bind=engine)
    DocumentChunk.__table__.create(bind=engine)
    Conversation.__table__.create(bind=engine)
    Message.__table__.create(bind=engine)
    TestingSession = sessionmaker(bind=engine, autocommit=False, autoflush=False)

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        yield
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_build_rag_prompt_includes_history_and_citations() -> None:
    chunk = RetrievedChunk(
        chunk_id=uuid.uuid4(),
        document_id=uuid.uuid4(),
        filename="camry.pdf",
        page_number=12,
        content="Recommended tire pressure is 35 PSI.",
        score=0.92,
    )
    history = [Message(role=MessageRole.USER, content="What car is this?")]
    prompt = build_rag_prompt("What is the tire pressure?", [chunk], history)

    assert "camry.pdf (p.12)" in prompt
    assert "35 PSI" in prompt
    assert "What car is this?" in prompt


@pytest.mark.anyio
async def test_chat_and_conversation_history_flow(
    rag_env: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    doc_id = uuid.uuid4()
    fake_chunk = RetrievedChunk(
        chunk_id=uuid.uuid4(),
        document_id=doc_id,
        filename="manual.pdf",
        page_number=3,
        content="Engine oil capacity is 4.2 quarts of 0W-20.",
        score=0.89,
    )

    monkeypatch.setattr(
        chat_module,
        "search_similar_chunks",
        lambda *args, **kwargs: [fake_chunk],
    )
    monkeypatch.setattr(
        chat_module,
        "generate_rag_answer",
        lambda q, chunks, history: (
            "The oil capacity is 4.2 quarts of 0W-20 [manual.pdf, p.3].",
            [
                {
                    "document_id": str(doc_id),
                    "filename": "manual.pdf",
                    "page_number": 3,
                    "score": 0.89,
                    "excerpt": fake_chunk.content,
                }
            ],
        ),
    )

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        assert (
            await client.post(
                "/api/v1/auth/register",
                json={"email": "rag@example.com", "password": "StrongPassword123!"},
            )
        ).status_code == 201
        token = (
            await client.post(
                "/api/v1/auth/login",
                json={"email": "rag@example.com", "password": "StrongPassword123!"},
            )
        ).json()["access_token"]
        h = {"Authorization": f"Bearer {token}"}

        # Semantic search
        search_resp = await client.post(
            "/api/v1/search", headers=h, json={"query": "oil capacity"}
        )
        assert search_resp.status_code == 200
        assert search_resp.json()["results"][0]["filename"] == "manual.pdf"

        # First chat turn creates conversation
        chat1 = await client.post(
            "/api/v1/chat", headers=h, json={"question": "What is the oil capacity?"}
        )
        assert chat1.status_code == 200
        conv_id = chat1.json()["conversation_id"]
        assert "4.2 quarts" in chat1.json()["answer"]
        assert chat1.json()["sources"][0]["page_number"] == 3

        # Conversation history persists user + assistant messages
        detail = await client.get(f"/api/v1/conversations/{conv_id}", headers=h)
        assert detail.status_code == 200
        assert len(detail.json()["messages"]) == 2
        assert detail.json()["messages"][1]["sources"][0]["filename"] == "manual.pdf"

        # Delete conversation
        assert (
            await client.delete(f"/api/v1/conversations/{conv_id}", headers=h)
        ).status_code == 204
