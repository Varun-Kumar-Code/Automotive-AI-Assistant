from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "AutoMind AI"
    app_version: str = "0.1.0"
    database_url: str = (
        "postgresql+psycopg://postgres:YOUR_PASSWORD@127.0.0.1:5432/automind_ai"
    )
    embedding_dimensions: int = 768
    jwt_secret_key: str = "CHANGE_ME_USE_A_LONG_RANDOM_SECRET"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    upload_dir: str = "storage/uploads"
    max_upload_size_mb: int = 25
    gemini_api_key: str | None = None
    gemini_embedding_model: str = "gemini-embedding-001"
    gemini_chat_model: str = "gemini-2.5-flash"
    chunk_size_chars: int = 1800
    chunk_overlap_chars: int = 250
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]


@lru_cache
def get_settings() -> Settings:
    return Settings()
