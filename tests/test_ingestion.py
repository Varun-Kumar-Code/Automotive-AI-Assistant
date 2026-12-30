from collections.abc import Generator
from pathlib import Path

import pymupdf
import pytest
from docx import Document as DocxDocument
from pgvector.sqlalchemy import Vector
from sqlalchemy import create_engine, select
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.models.document import Document, DocumentStatus
from app.models.document_chunk import DocumentChunk
from app.models.user import User
from app.models.vehicle import Vehicle
from app.services import ingestion as ingestion_module
from app.services.chunking import chunk_pages
from app.services.extractors import ExtractedPage, extract_document_pages


@compiles(Vector, "sqlite")
def _compile_vector_sqlite(type_, compiler, **kw) -> str:
    return "TEXT"


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    User.__table__.create(bind=engine)
    Vehicle.__table__.create(bind=engine)
    Document.__table__.create(bind=engine)
    DocumentChunk.__table__.create(bind=engine)
    TestingSession = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    db = TestingSession()
    try:
        yield db
    finally:
        db.close()
        engine.dispose()


def test_extract_pdf_docx_and_txt(tmp_path: Path) -> None:
    # TXT
    txt_file = tmp_path / "notes.txt"
    txt_file.write_text("Coolant should be checked monthly.", encoding="utf-8")
    txt_pages = extract_document_pages(txt_file)
    assert len(txt_pages) == 1
    assert "Coolant" in txt_pages[0].text

    # DOCX
    docx_file = tmp_path / "service.docx"
    docx = DocxDocument()
    docx.add_paragraph("Replace cabin air filter every 15,000 miles.")
    docx.save(str(docx_file))
    docx_pages = extract_document_pages(docx_file)
    assert len(docx_pages) == 1
    assert "cabin air filter" in docx_pages[0].text

    # PDF (2 pages)
    pdf_file = tmp_path / "manual.pdf"
    pdf = pymupdf.open()
    p1 = pdf.new_page()
    p1.insert_text((72, 72), "Page 1: Tire pressure is 35 PSI.")
    p2 = pdf.new_page()
    p2.insert_text((72, 72), "Page 2: Oil change every 5,000 miles.")
    pdf.save(str(pdf_file))
    pdf.close()

    pdf_pages = extract_document_pages(pdf_file)
    assert len(pdf_pages) == 2
    assert pdf_pages[0].page_number == 1
    assert pdf_pages[1].page_number == 2


def test_chunk_pages_preserves_page_numbers_and_overlap() -> None:
    pages = [
        ExtractedPage(page_number=1, text="A " * 80 + "B " * 80),
        ExtractedPage(page_number=2, text="C " * 50),
    ]
    chunks = chunk_pages(pages, chunk_size=120, chunk_overlap=20, source_filename="m.pdf")
    assert len(chunks) >= 3
    assert chunks[0].page_number == 1
    assert chunks[-1].page_number == 2
    assert chunks[-1].metadata["source"] == "m.pdf"
    assert [c.chunk_index for c in chunks] == list(range(len(chunks)))


def test_ingest_document_stores_chunks_and_sets_ready(
    tmp_path: Path, db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    user = User(email="ing@example.com", hashed_password="hash")
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    txt_file = tmp_path / "manual.txt"
    txt_file.write_text(
        "Recommended tire pressure is 35 PSI front and rear. " * 4, encoding="utf-8"
    )
    doc = Document(
        owner_id=user.id,
        filename="manual.txt",
        storage_path=str(txt_file),
        content_type="text/plain",
        file_size_bytes=txt_file.stat().st_size,
        status=DocumentStatus.PENDING,
    )
    db_session.add(doc)
    db_session.commit()
    db_session.refresh(doc)

    monkeypatch.setattr(
        ingestion_module,
        "generate_embeddings",
        lambda texts, task_type="RETRIEVAL_DOCUMENT": [[0.1] * 768 for _ in texts],
    )

    result = ingestion_module.ingest_document(db_session, doc)
    assert result.status == DocumentStatus.READY
    assert result.page_count == 1

    stored = db_session.scalars(
        select(DocumentChunk).where(DocumentChunk.document_id == doc.id)
    ).all()
    assert len(stored) >= 1
    assert stored[0].page_number == 1
