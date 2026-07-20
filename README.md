# Disiplino

Disiplino is a Persian-first, mobile-first app for managing today. The product and technical source of truth live in [docs/README.md](docs/README.md).

## Phase 0 status

The workspace contains the Next.js frontend, FastAPI backend, PostgreSQL Docker service and persistence configuration. Product features are intentionally not implemented yet.

## Run with Docker

```powershell
Copy-Item .env.example .env
docker compose up --build
```

- Frontend: `http://localhost:3000`
- Backend health: `http://localhost:8000/api/v1/health`

`docker compose down` keeps the database and uploaded-media volumes. Do not use `docker compose down -v` unless intentionally deleting local data.

## Local quality checks

```powershell
Set-Location frontend
npm run lint
npm run build

Set-Location ..\backend
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m mypy app
.\.venv\Scripts\python.exe -m pytest
```
