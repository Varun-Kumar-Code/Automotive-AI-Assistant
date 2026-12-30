# AutoMind AI

Production-quality, full-stack **Automotive AI Assistant** powered by Retrieval-Augmented Generation (RAG). Upload vehicle owner manuals (PDF, DOCX, TXT), index them into **PostgreSQL + `pgvector`** using **Google Gemini Embeddings**, and chat with grounded answers, inline source citations, page numbers, and persistent multi-turn conversation history.

## Tech Stack

- **Backend**: Python 3.12, FastAPI, SQLAlchemy 2.x, Alembic, Pydantic Settings
- **Database**: PostgreSQL 18 + `pgvector` (native Windows installation, no Docker)
- **AI / RAG**: Official `google-genai` SDK (`gemini-embedding-001` 768-dim + `gemini-2.5-flash`)
- **Document Parsing**: PyMuPDF (`pymupdf`), `python-docx`, UTF-8/latin-1 TXT
- **Auth**: Argon2id (`pwdlib[argon2]`) + stateless JWT bearer auth (`PyJWT`)
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, `lucide-react`

## Architecture

```text
React + TypeScript (Vite :5173)
        │  /api & /health proxy (or CORS)
        ▼
FastAPI Backend (:8000)
  ├── /api/v1/auth          (register, login, me)
  ├── /api/v1/vehicles      (multi-vehicle CRUD, owner-scoped)
  ├── /api/v1/documents     (upload PDF/DOCX/TXT, ingest, delete)
  ├── /api/v1/search        (pgvector cosine similarity search)
  ├── /api/v1/chat          (grounded RAG chat with citations)
  └── /api/v1/conversations (persistent chat history)
        │
        ├── PostgreSQL 18 + pgvector 1.0.0 (users, vehicles, documents, document_chunks, conversations, messages)
        └── Google Gemini API (embeddings + generation)
```

## Quick Start

### 1. Environment variables
Copy `.env.example` to `.env` and fill in your local PostgreSQL password, a random `JWT_SECRET_KEY`, and your Google AI Studio `GEMINI_API_KEY`:

```powershell
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(32))"
```

### 2. Backend & Migrations
```powershell
.\.venv\Scripts\pip install -e ".[dev]"
.\.venv\Scripts\alembic upgrade head
.\.venv\Scripts\uvicorn app.main:app --reload
```
- API Docs: `http://127.0.0.1:8000/docs`
- DB Readiness: `http://127.0.0.1:8000/health/ready`

### 3. Tests
```powershell
.\.venv\Scripts\pytest
```

### 4. Frontend
```powershell
cd frontend
npm install
npm run dev
```
Open `http://127.0.0.1:5173`.
