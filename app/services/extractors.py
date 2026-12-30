from dataclasses import dataclass
from pathlib import Path

import pymupdf
from docx import Document as DocxDocument


@dataclass(frozen=True)
class ExtractedPage:
    page_number: int | None
    text: str


def extract_pdf(file_path: Path) -> list[ExtractedPage]:
    pages: list[ExtractedPage] = []
    with pymupdf.open(file_path) as pdf:
        for index, page in enumerate(pdf, start=1):
            text = page.get_text("text").strip()
            if text:
                pages.append(ExtractedPage(page_number=index, text=text))
    return pages


def extract_docx(file_path: Path) -> list[ExtractedPage]:
    doc = DocxDocument(str(file_path))
    parts: list[str] = []
    for paragraph in doc.paragraphs:
        text = paragraph.text.strip()
        if text:
            parts.append(text)
    for table in doc.tables:
        for row in table.rows:
            row_text = " | ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
            if row_text:
                parts.append(row_text)
    combined = "\n\n".join(parts).strip()
    return [ExtractedPage(page_number=1, text=combined)] if combined else []


def extract_txt(file_path: Path) -> list[ExtractedPage]:
    try:
        text = file_path.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        text = file_path.read_text(encoding="latin-1")
    text = text.strip()
    return [ExtractedPage(page_number=1, text=text)] if text else []


def extract_document_pages(file_path: Path) -> list[ExtractedPage]:
    ext = file_path.suffix.lower()
    if ext == ".pdf":
        return extract_pdf(file_path)
    if ext == ".docx":
        return extract_docx(file_path)
    if ext == ".txt":
        return extract_txt(file_path)
    raise ValueError(f"Unsupported document extension: {ext}")
