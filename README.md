# AutoMind AI

AutoMind AI is a full-stack automotive assistant that uses Retrieval-Augmented Generation (RAG) to answer questions from uploaded vehicle manuals.

Users can maintain a garage of vehicles, upload PDF, DOCX, or TXT manuals, index document content with Google Gemini embeddings, and ask grounded questions through a persistent chat interface. Answers include relevant document excerpts and page citations when available.

## Key Features

- **Account authentication** with registration, login, JWT bearer tokens, and Argon2 password hashing
- **Vehicle garage** with owner-scoped create, list, update, and delete operations
- **Manual ingestion** for PDF, DOCX, and text documents up to 25 MB
- **Semantic retrieval** using 768-dimensional Gemini embeddings and PostgreSQL `pgvector` cosine similarity
- **Grounded answers** generated with Gemini, with filename, page number, relevance score, and source excerpts
- **Conversation history** with the most recent eight messages used as chat context
- **Interactive React interface** for authentication, garage management, document status, and chat

## Technology Stack

| Area | Technology |
| --- | --- |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Alembic |
| Database | PostgreSQL with `pgvector` |
| AI | Google `google-genai` SDK, Gemini embeddings, Gemini chat generation |
| Documents | PyMuPDF, python-docx, and text extraction |
| Authentication | Argon2id via `pwdlib`, JWT via PyJWT |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4 |
| Testing | pytest, HTTPX, and SQLite-backed API test fixtures |

## System Architecture

```text
Browser (React + TypeScript)
           |
           | Vite proxy: /api and /health
           v
FastAPI application
  |-- /api/v1/auth          Account registration and access
  |-- /api/v1/vehicles      Owner-scoped vehicle management
  |-- /api/v1/documents     Upload, ingestion, status, and deletion
  |-- /api/v1/search        Semantic document search
  |-- /api/v1/chat          RAG question answering
  `-- /api/v1/conversations Persistent multi-turn conversations
           |
           +--> PostgreSQL + pgvector
           `--> Google Gemini API
```

PostgreSQL stores users, vehicles, documents, vectorized chunks, conversations, and messages. Uploaded files are stored on the local filesystem under `storage/uploads/`.

## Prerequisites

- Windows with PowerShell
- Python 3.12
- Node.js and npm
- PostgreSQL with the `pgvector` extension available
- A Google Gemini API key

## Installation

### 1. Create the PostgreSQL database

Create a database named `automind_ai` and enable the vector extension:

```sql
psql -U postgres -c "CREATE DATABASE automind_ai;"
psql -U postgres -d automind_ai -c "CREATE EXTENSION IF NOT EXISTS vector;"
```

Adjust credentials in the connection URL to match your PostgreSQL installation.

### 2. Configure the environment

Copy the example configuration and update its placeholders:

```powershell
Copy-Item .env.example .env
```

Generate a dedicated JWT signing secret:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Set the following values in `.env`:

```dotenv
DATABASE_URL=postgresql+psycopg://postgres:YOUR_PASSWORD@127.0.0.1:5432/automind_ai
JWT_SECRET_KEY=YOUR_LONG_RANDOM_SECRET
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
```

Do not commit `.env`. The repository ignores environment files while retaining `.env.example`.

| Setting | Purpose | Default |
| --- | --- | --- |
| `DATABASE_URL` | PostgreSQL SQLAlchemy connection URL | Local PostgreSQL URL |
| `JWT_SECRET_KEY` | Signs stateless access tokens | Local development placeholder |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Access-token lifetime | `60` |
| `MAX_UPLOAD_SIZE_MB` | Maximum uploaded file size | `25` |
| `GEMINI_EMBEDDING_MODEL` | Gemini embedding model | `gemini-embedding-001` |
| `GEMINI_CHAT_MODEL` | Gemini response-generation model | `gemini-2.5-flash` |
| `CHUNK_SIZE_CHARS` | Maximum characters per document chunk | `1800` |
| `CHUNK_OVERLAP_CHARS` | Overlap between adjacent chunks | `250` |

### 3. Set up the backend

From the repository root:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -e ".[dev]"
alembic upgrade head
```

Start the API:

```powershell
uvicorn app.main:app --reload
```

- API root: http://127.0.0.1:8000/
- Interactive API docs: http://127.0.0.1:8000/docs
- Health check: http://127.0.0.1:8000/health
- Database readiness: http://127.0.0.1:8000/health/ready

### 4. Set up the frontend

In a separate terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open http://127.0.0.1:5173/. The Vite development server proxies `/api` and `/health` requests to the backend at port `8000`.

## Typical Workflow

1. Register an account and sign in.
2. Add one or more vehicles to the garage.
3. Upload a PDF, DOCX, or TXT manual and assign it to a vehicle.
4. Start ingestion for the uploaded document.
5. Wait until the document status changes to `ready`.
6. Ask a vehicle-specific question or filter by uploaded documents.
7. Review the answer, page citations, relevance scores, and source excerpts.

Document ingestion replaces existing chunks for the same document, making re-ingestion safe.

## API Overview

Registration and login are public. Protected application routes require a JWT bearer token.

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/v1/auth/register` | Create a user account |
| `POST` | `/api/v1/auth/login` | Obtain a JWT access token |
| `GET` | `/api/v1/auth/me` | Return the authenticated user |
| `GET, POST` | `/api/v1/vehicles` | List or create vehicles |
| `GET, PATCH, DELETE` | `/api/v1/vehicles/{vehicle_id}` | Retrieve, update, or delete a vehicle |
| `GET` | `/api/v1/documents` | List documents |
| `POST` | `/api/v1/documents/upload` | Upload a document |
| `GET` | `/api/v1/documents/{document_id}` | Retrieve a document |
| `POST` | `/api/v1/documents/{document_id}/ingest` | Extract and index a document |
| `DELETE` | `/api/v1/documents/{document_id}` | Delete a document and its stored file |
| `POST` | `/api/v1/search` | Retrieve semantically similar document chunks |
| `POST` | `/api/v1/chat` | Generate a grounded RAG answer |
| `GET` | `/api/v1/conversations` | List conversations |
| `GET, DELETE` | `/api/v1/conversations/{conversation_id}` | Retrieve or delete a conversation |

Full request and response schemas are available from Swagger UI at `/docs`.

## Testing

Run the complete Python test suite:

```powershell
pytest
```

Build the frontend production bundle:

```powershell
cd frontend
npm run build
```

## Project Structure

```text
app/
  api/          FastAPI route modules
  core/         Settings and security helpers
  db/           SQLAlchemy engine and sessions
  models/       Database models
  schemas/      Pydantic API models
  services/     Extraction, chunking, embeddings, retrieval, and RAG
frontend/
  src/
    components/ React interface panels
    api.ts      Frontend API client
    types.ts    Shared TypeScript types
alembic/        Database migrations
tests/          Backend and API tests
storage/uploads Local uploaded document storage
```

## Security and Data Notes

- Passwords are hashed with Argon2id; plain-text passwords are never stored.
- API resources are protected by JWT authentication and owner checks.
- Uploaded files are limited to the configured size and allowed extensions.
- Gemini API keys and database credentials belong only in local environment configuration.
- This project is intended for local development or a controlled deployment environment. Production deployment additionally requires HTTPS, managed secrets, durable object storage, database backups, and appropriate network controls.
