from typing import Any

from google import genai
from google.genai import types

from app.core.config import get_settings
from app.models.conversation import Message
from app.services.retrieval import RetrievedChunk

SYSTEM_INSTRUCTION = (
    "You are AutoMind AI, a helpful and precise automotive assistant. "
    "Answer the user's question ONLY using the provided vehicle manual excerpts. "
    "Write in clear, concise, well-structured paragraphs or short bullet points with blank lines between sections. "
    "Cite every factual claim inline using the format [filename, p.X] when a page number is available. "
    "If the provided excerpts do not contain the answer, clearly say that the uploaded documents "
    "do not contain that information—do not guess or invent specifications."
)


def build_sources(chunks: list[RetrievedChunk]) -> list[dict[str, Any]]:
    return [
        {
            "document_id": str(chunk.document_id),
            "filename": chunk.filename,
            "page_number": chunk.page_number,
            "score": chunk.score,
            "excerpt": chunk.content[:280],
        }
        for chunk in chunks
    ]


def build_rag_prompt(
    question: str,
    chunks: list[RetrievedChunk],
    history: list[Message],
) -> str:
    parts: list[str] = []

    if history:
        history_lines = [
            f"{msg.role.value.capitalize()}: {msg.content}" for msg in history
        ]
        parts.append("Recent conversation:\n" + "\n".join(history_lines))

    if chunks:
        context_blocks = []
        for idx, chunk in enumerate(chunks, start=1):
            page_label = f"p.{chunk.page_number}" if chunk.page_number is not None else "n/a"
            context_blocks.append(
                f"[{idx}] Source: {chunk.filename} ({page_label})\n{chunk.content}"
            )
        parts.append("Manual excerpts:\n" + "\n\n".join(context_blocks))
    else:
        parts.append("Manual excerpts:\n(No relevant excerpts found.)")

    parts.append(f"User question:\n{question}")
    return "\n\n---\n\n".join(parts)


def generate_rag_answer(
    question: str,
    chunks: list[RetrievedChunk],
    history: list[Message],
) -> tuple[str, list[dict[str, Any]]]:
    sources = build_sources(chunks)
    if not chunks:
        return (
            "I could not find relevant information in your uploaded documents to answer that question. "
            "Try uploading and ingesting the relevant vehicle manual first.",
            [],
        )

    settings = get_settings()
    if not settings.gemini_api_key:
        raise RuntimeError(
            "GEMINI_API_KEY is not configured. Add it to your .env file."
        )

    prompt = build_rag_prompt(question, chunks, history)
    client = genai.Client(api_key=settings.gemini_api_key)
    response = client.models.generate_content(
        model=settings.gemini_chat_model,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_INSTRUCTION,
            temperature=0.2,
        ),
    )
    answer = (response.text or "").strip()
    if not answer:
        answer = "I was unable to generate a response from the retrieved excerpts."
    return answer, sources
