# Disiplino Frontend

Next.js frontend for Disiplino. The app is RTL-first, Persian-first and uses one static export for the PWA and Capacitor Android app. The Chrome extension is a separate lightweight popup under `extension/`.

## Commands

```powershell
npm run dev
npm run lint
npm run test
npm run build
```

`npm run build` also injects the generated Next.js chunks into the versioned PWA cache.

## Android APK

JDK 21 and Android SDK Platform 36 are required.

```powershell
$env:NEXT_PUBLIC_API_BASE_URL = "https://api.example.com/api/v1"
npm run build:apk:debug
```

For a signed release, set:

```text
DISIPLINO_KEYSTORE_FILE
DISIPLINO_KEYSTORE_PASSWORD
DISIPLINO_KEY_ALIAS
DISIPLINO_KEY_PASSWORD
```

Then run `npm run build:apk:release`.

## Chrome extension

```powershell
$env:NEXT_PUBLIC_API_BASE_URL = "https://disciplino.ir/api/v1"
$env:NEXT_PUBLIC_APP_URL = "https://app.disciplino.ir"
npm run build:extension
```

Packages `extension/` into `../dist/chrome-extension` (and a store ZIP). See [`docs/RELEASE-EXTENSION.md`](../docs/RELEASE-EXTENSION.md).

Marketing landing preview: `npm run landing` → http://localhost:3100. Production split: `disciplino.ir` (landing) / `app.disciplino.ir` (web app) — [`docs/LANDING.md`](../docs/LANDING.md).

The source of truth for product and UX requirements is the root [`docs`](../docs/README.md) folder.
