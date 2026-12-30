import uuid
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.document import Document, DocumentStatus
from app.models.document_chunk import DocumentChunk
from app.services.embeddings import generate_embeddings


@dataclass(frozen=True)
class RetrievedChunk:
    chunk_id: uuid.UUID
    document_id: uuid.UUID
    filename: str
    page_number: int | None
    content: str
    score: float


def search_similar_chunks(
    db: Session,
    *,
    owner_id: uuid.UUID,
    query: str,
    top_k: int = 5,
    vehicle_id: uuid.UUID | None = None,
    document_ids: list[uuid.UUID] | None = None,
) -> list[RetrievedChunk]:
    query_embedding = generate_embeddings([query], task_type="RETRIEVAL_QUERY")[0]
    distance_expr = DocumentChunk.embedding.cosine_distance(query_embedding).label(
        "distance"
    )

    stmt = (
        select(
            DocumentChunk.id,
            DocumentChunk.document_id,
            Document.filename,
            DocumentChunk.page_number,
            DocumentChunk.content,
            distance_expr,
        )
        .join(Document, DocumentChunk.document_id == Document.id)
        .where(
            Document.owner_id == owner_id,
            Document.status == DocumentStatus.READY,
            DocumentChunk.embedding.is_not(None),
        )
    )

    if vehicle_id is not None:
        stmt = stmt.where(Document.vehicle_id == vehicle_id)
    if document_ids:
        stmt = stmt.where(Document.id.in_(document_ids))

    stmt = stmt.order_by(distance_expr.asc()).limit(top_k)
    rows = db.execute(stmt).all()

    return [
        RetrievedChunk(
            chunk_id=row.id,
            document_id=row.document_id,
            filename=row.filename,
            page_number=row.page_number,
            content=row.content,
            score=round(max(0.0, min(1.0, 1.0 - float(row.distance))), 4),
        )
        for row in rows
    ]
