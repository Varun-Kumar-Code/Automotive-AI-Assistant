from dataclasses import dataclass
from typing import Any

from app.services.extractors import ExtractedPage


@dataclass(frozen=True)
class TextChunk:
    chunk_index: int
    content: str
    page_number: int | None
    metadata: dict[str, Any]


def _find_split_end(text: str, start: int, target_end: int) -> int:
    if target_end >= len(text):
        return len(text)
    window_start = start + max((target_end - start) // 2, 1)
    for sep in ("\n\n", "\n", ". ", " "):
        idx = text.rfind(sep, window_start, target_end)
        if idx != -1:
            return idx + len(sep)
    return target_end


def chunk_pages(
    pages: list[ExtractedPage],
    *,
    chunk_size: int = 1000,
    chunk_overlap: int = 200,
    source_filename: str = "",
) -> list[TextChunk]:
    if chunk_size <= 0:
        raise ValueError("chunk_size must be positive")
    if chunk_overlap < 0 or chunk_overlap >= chunk_size:
        raise ValueError("chunk_overlap must be >= 0 and < chunk_size")

    chunks: list[TextChunk] = []
    chunk_index = 0

    for page in pages:
        text = page.text.strip()
        if not text:
            continue

        start = 0
        length = len(text)
        while start < length:
            end = _find_split_end(text, start, start + chunk_size)
            piece = text[start:end].strip()
            if piece:
                chunks.append(
                    TextChunk(
                        chunk_index=chunk_index,
                        content=piece,
                        page_number=page.page_number,
                        metadata={
                            "source": source_filename,
                            "page_number": page.page_number,
                        },
                    )
                )
                chunk_index += 1

            if end >= length:
                break
            next_start = max(end - chunk_overlap, start + 1)
            start = next_start

    return chunks
