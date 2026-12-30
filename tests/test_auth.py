from collections.abc import Generator

import httpx
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.session import get_db
from app.main import app
from app.models.user import User


@pytest.fixture()
def auth_db_session() -> Generator[Session, None, None]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    User.__table__.create(bind=engine)
    TestingSession = sessionmaker(bind=engine, autocommit=False, autoflush=False)

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        db = TestingSession()
        yield db
        db.close()
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


@pytest.mark.anyio
async def test_register_login_and_me_flow(auth_db_session: Session) -> None:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        reg = await client.post(
            "/api/v1/auth/register",
            json={
                "email": "Driver@Example.com",
                "password": "StrongPassword123!",
                "full_name": "Alex Driver",
            },
        )
        assert reg.status_code == 201
        data = reg.json()
        assert data["email"] == "driver@example.com"
        assert "password" not in data
        assert "hashed_password" not in data

        dup = await client.post(
            "/api/v1/auth/register",
            json={
                "email": "driver@example.com",
                "password": "StrongPassword123!",
            },
        )
        assert dup.status_code == 409

        bad_login = await client.post(
            "/api/v1/auth/login",
            json={"email": "driver@example.com", "password": "wrong"},
        )
        assert bad_login.status_code == 401

        login = await client.post(
            "/api/v1/auth/login",
            json={"email": "driver@example.com", "password": "StrongPassword123!"},
        )
        assert login.status_code == 200
        token = login.json()["access_token"]
        assert login.json()["token_type"] == "bearer"

        me_no_auth = await client.get("/api/v1/auth/me")
        assert me_no_auth.status_code == 401

        me = await client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert me.status_code == 200
        assert me.json()["email"] == "driver@example.com"
