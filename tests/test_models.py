from alembic.config import Config
from alembic.script import ScriptDirectory

from app import models  # noqa: F401
from app.db.session import Base


def test_expected_tables_registered() -> None:
    expected = {
        "users",
        "vehicles",
        "documents",
        "document_chunks",
        "conversations",
        "messages",
    }
    assert expected.issubset(Base.metadata.tables.keys())


def test_document_chunks_has_vector_embedding_column() -> None:
    table = Base.metadata.tables["document_chunks"]
    assert "embedding" in table.columns
    assert "page_number" in table.columns
    assert "metadata_json" in table.columns


def test_alembic_initial_migration_is_loadable() -> None:
    config = Config("alembic.ini")
    script = ScriptDirectory.from_config(config)
    heads = script.get_heads()
    assert heads == ["0001_initial_schema"]
