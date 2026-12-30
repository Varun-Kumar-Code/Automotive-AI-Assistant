from pathlib import Path

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.document import Document, DocumentStatus
from app.models.document_chunk import DocumentChunk
from app.services.chunking import chunk_pages
from app.services.embeddings import generate_embeddings
from app.services.extractors import extract_document_pages


def ingest_document(db: Session, document: Document) -> Document:
    settings = get_settings()
    document.status = DocumentStatus.PROCESSING
    document.error_message = None
    db.commit()

    try:
        file_path = Path(document.storage_path)
        if not file_path.exists():
            raise FileNotFoundError(f"Stored file not found: {document.filename}")

        pages = extract_document_pages(file_path)
        if not pages:
            raise ValueError("No extractable text found in document")

        chunks = chunk_pages(
            pages,
            chunk_size=settings.chunk_size_chars,
            chunk_overlap=settings.chunk_overlap_chars,
            source_filename=document.filename,
        )
        if not chunks:
            raise ValueError("Document produced zero chunks")

        vectors = generate_embeddings(
            [c.content for c in chunks],
            task_type="RETRIEVAL_DOCUMENT",
        )

        # Replace existing chunks so re-ingestion is idempotent
        db.execute(
            delete(DocumentChunk).where(DocumentChunk.document_id == document.id)
        )
        for chunk, vector in zip(chunks, vectors, strict=True):
            db.add(
                DocumentChunk(
                    document_id=document.id,
                    chunk_index=chunk.chunk_index,
                    content=chunk.content,
                    page_number=chunk.page_number,
                    metadata_json=chunk.metadata,
                    embedding=vector,
                )
            )

        document.page_count = max(
            (p.page_number for p in pages if p.page_number is not None),
            default=len(pages),
        )
        document.status = DocumentStatus.READY
        document.error_message = None
        db.commit()
        db.refresh(document)
        return document
    except Exception as exc:
        db.rollback()
        document.status = DocumentStatus.FAILED
        document.error_message = str(exc)[:500]
        db.add(document)
        db.commit()
        db.refresh(document)
        raise
