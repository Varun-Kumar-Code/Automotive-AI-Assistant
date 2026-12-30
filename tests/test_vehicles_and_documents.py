from collections.abc import Generator
from pathlib import Path

import httpx
import pytest
from pgvector.sqlalchemy import Vector
from sqlalchemy import create_engine
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings
from app.db.session import get_db
from app.main import app
from app.models.conversation import Conversation
from app.models.document import Document
from app.models.document_chunk import DocumentChunk
from app.models.user import User
from app.models.vehicle import Vehicle


@compiles(Vector, "sqlite")
def _compile_vector_sqlite(type_, compiler, **kw) -> str:
    return "TEXT"


@pytest.fixture()
def api_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Generator[None, None, None]:
    monkeypatch.setenv("UPLOAD_DIR", str(tmp_path / "uploads"))
    get_settings.cache_clear()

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
        get_settings.cache_clear()
        engine.dispose()


async def _register_and_login(
    client: httpx.AsyncClient, email: str, password: str = "StrongPass123!"
) -> dict[str, str]:
    reg = await client.post(
        "/api/v1/auth/register", json={"email": email, "password": password}
    )
    assert reg.status_code == 201
    login = await client.post(
        "/api/v1/auth/login", json={"email": email, "password": password}
    )
    assert login.status_code == 200
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.anyio
async def test_vehicle_and_document_crud_with_access_control(api_env: None) -> None:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        alice_headers = await _register_and_login(client, "alice@example.com")
        bob_headers = await _register_and_login(client, "bob@example.com")

        # Alice creates a vehicle
        v_resp = await client.post(
            "/api/v1/vehicles",
            headers=alice_headers,
            json={"make": "Toyota", "model": "Camry", "year": 2024, "nickname": "Daily"},
        )
        assert v_resp.status_code == 201
        vehicle_id = v_resp.json()["id"]

        # Bob cannot read or delete Alice's vehicle
        assert (
            await client.get(f"/api/v1/vehicles/{vehicle_id}", headers=bob_headers)
        ).status_code == 404
        assert (
            await client.delete(f"/api/v1/vehicles/{vehicle_id}", headers=bob_headers)
        ).status_code == 404

        # Invalid extension rejected
        bad_upload = await client.post(
            "/api/v1/documents/upload",
            headers=alice_headers,
            files={"file": ("malware.exe", b"nope", "application/octet-stream")},
        )
        assert bad_upload.status_code == 400

        # Valid TXT upload linked to Alice's vehicle
        upload = await client.post(
            "/api/v1/documents/upload",
            headers=alice_headers,
            data={"vehicle_id": vehicle_id},
            files={"file": ("manual.txt", b"Recommended tire pressure is 35 PSI.", "text/plain")},
        )
        assert upload.status_code == 201
        doc_id = upload.json()["id"]
        assert upload.json()["status"] == "pending"
        assert upload.json()["vehicle_id"] == vehicle_id

        # Bob cannot see Alice's document
        assert (
            await client.get(f"/api/v1/documents/{doc_id}", headers=bob_headers)
        ).status_code == 404
        assert (
            await client.get("/api/v1/documents", headers=bob_headers)
        ).json() == []

        # Alice deletes her document and vehicle
        assert (
            await client.delete(f"/api/v1/documents/{doc_id}", headers=alice_headers)
        ).status_code == 204
        assert (
            await client.delete(f"/api/v1/vehicles/{vehicle_id}", headers=alice_headers)
        ).status_code == 204
