import re
import time

from google import genai
from google.genai import errors, types

from app.core.config import get_settings

BATCH_SIZE = 25
MAX_RETRIES = 4
DEFAULT_RETRY_SECONDS = 30.0


def _extract_retry_seconds(message: str) -> float:
    match = re.search(r"retry\s+in\s+([\d.]+)s", message, re.IGNORECASE)
    if match:
        return min(float(match.group(1)) + 2.0, 90.0)
    match = re.search(r"retryDelay['\"]?\s*[:=]\s*['\"]?(\d+(?:\.\d+)?)s", message)
    if match:
        return min(float(match.group(1)) + 2.0, 90.0)
    return DEFAULT_RETRY_SECONDS


def _embed_batch_with_retry(
    client: genai.Client,
    *,
    model: str,
    batch: list[str],
    config: types.EmbedContentConfig,
) -> list[list[float]]:
    last_error: Exception | None = None
    for attempt in range(MAX_RETRIES):
        try:
            response = client.models.embed_content(
                model=model,
                contents=batch,
                config=config,
            )
            if not response.embeddings or len(response.embeddings) != len(batch):
                raise RuntimeError("Embedding API returned unexpected number of vectors")
            vectors: list[list[float]] = []
            for item in response.embeddings:
                if item.values is None:
                    raise RuntimeError("Embedding API returned an empty vector")
                vectors.append(list(item.values))
            return vectors
        except errors.APIError as exc:
            last_error = exc
            if exc.code == 429 and attempt < MAX_RETRIES - 1:
                wait_seconds = _extract_retry_seconds(str(exc))
                time.sleep(wait_seconds)
                continue
            raise RuntimeError(f"Gemini embedding error ({exc.code}): {exc.message}") from exc

    raise RuntimeError(f"Gemini embedding rate limit exceeded: {last_error}")


def generate_embeddings(
    texts: list[str],
    *,
    task_type: str = "RETRIEVAL_DOCUMENT",
) -> list[list[float]]:
    if not texts:
        return []

    settings = get_settings()
    if not settings.gemini_api_key:
        raise RuntimeError(
            "GEMINI_API_KEY is not configured. Add it to your .env file."
        )

    client = genai.Client(api_key=settings.gemini_api_key)
    config = types.EmbedContentConfig(
        task_type=task_type,
        output_dimensionality=settings.embedding_dimensions,
    )
    embeddings: list[list[float]] = []

    for i in range(0, len(texts), BATCH_SIZE):
        batch = texts[i : i + BATCH_SIZE]
        embeddings.extend(
            _embed_batch_with_retry(
                client,
                model=settings.gemini_embedding_model,
                batch=batch,
                config=config,
            )
        )

    return embeddings
