import httpx
import pytest
from sqlalchemy.exc import OperationalError

from app.api import health as health_module
from app.main import app


async def get_response(path: str) -> httpx.Response:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(
        transport=transport,
        base_url="http://test",
    ) as client:
        return await client.get(path)


@pytest.mark.anyio
async def test_health_check() -> None:
    response = await get_response("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "automind-ai"}


@pytest.mark.anyio
async def test_readiness_check_connected(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(health_module, "check_database_connection", lambda: None)

    response = await get_response("/health/ready")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "automind-ai",
        "database": "connected",
    }


@pytest.mark.anyio
async def test_readiness_check_unavailable(monkeypatch: pytest.MonkeyPatch) -> None:
    def fail() -> None:
        raise OperationalError("SELECT 1", {}, Exception("connection failed"))

    monkeypatch.setattr(health_module, "check_database_connection", fail)

    response = await get_response("/health/ready")

    assert response.status_code == 503
    assert response.json() == {"detail": "Database connection unavailable"}


@pytest.mark.anyio
async def test_swagger_docs_are_available() -> None:
    response = await get_response("/docs")

    assert response.status_code == 200
    assert "swagger-ui" in response.text.lower()
