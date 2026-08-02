# Disiplino

Disiplino is a Persian-first, mobile-first app for managing today. One static Next.js frontend is packaged as a web/PWA build and an Android APK; a separate Chrome Manifest V3 popup extension talks to the same API. The product and technical source of truth live in [docs/README.md](docs/README.md).

## Implemented status

The workspace contains the Next.js frontend (static export + PWA), FastAPI backend, PostgreSQL Docker service and Capacitor Android project. Tasks, Habits, Journal, Calendar, Goals, Weekly Reports, Web Push reminders, local-first IndexedDB sync, email/password auth and FCM registration for the APK are implemented.

## Android APK (Capacitor)

Prerequisites: JDK 21, Android Studio/SDK. Point the build at a public HTTPS API (not `localhost` on the phone):

```powershell
Set-Location frontend
$env:NEXT_PUBLIC_API_BASE_URL = "https://api.example.com/api/v1"
npm run build:mobile
npm run cap:open
```

Then assemble a debug/release APK in Android Studio. Add `android/app/google-services.json` for FCM (gitignored) and configure `FCM_PROJECT_ID` / `FCM_SERVICE_ACCOUNT_JSON` on the backend.

The command-line build can produce the APK directly:

```powershell
$env:JAVA_HOME = "C:\Program Files\Java\jdk-21"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:NEXT_PUBLIC_API_BASE_URL = "https://api.example.com/api/v1"
npm run build:apk:debug
```

For a signed release, set the four `DISIPLINO_KEY*` variables documented in [`docs/RELEASE-APK.md`](docs/RELEASE-APK.md), then run `npm run build:apk:release`.

## Chrome extension

Lightweight toolbar popup (Today + create task + sync). Full steps: [`docs/RELEASE-EXTENSION.md`](docs/RELEASE-EXTENSION.md).

```powershell
Set-Location frontend
$env:NEXT_PUBLIC_API_BASE_URL = "https://disciplino.ir/api/v1"
$env:NEXT_PUBLIC_APP_URL = "https://app.disciplino.ir"
npm run build:extension
```

Outputs:

- unpacked extension: `dist/chrome-extension/`
- Chrome Web Store ZIP: `dist/disiplino-chrome-extension.zip`

For local testing, open `chrome://extensions`, enable Developer mode and choose **Load unpacked**.

Marketing landing (local preview): `npm run landing` → http://localhost:3100. Production: `https://disciplino.ir` (app at `https://app.disciplino.ir`). See [`docs/LANDING.md`](docs/LANDING.md).

## Run with Docker

```powershell
Copy-Item .env.example .env
docker compose up --build
```

- Frontend: `http://localhost:3000`
- Backend health: `http://localhost:8000/api/v1/health`

If either local port is in use, change `BACKEND_PORT` or `FRONTEND_PORT` in `.env`. When changing `BACKEND_PORT`, update `NEXT_PUBLIC_API_BASE_URL` to the same port before rebuilding the frontend image.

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
