# Disiplino Frontend

Next.js frontend for Disiplino. The app is RTL-first, Persian-first and uses one static export for the PWA, Capacitor Android app and Chrome extension.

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
$env:NEXT_PUBLIC_API_BASE_URL = "https://api.example.com/api/v1"
npm run build:extension
```

The unpacked Manifest V3 extension and its store-ready ZIP are written under the repository-level `dist/` directory. The build externalizes Next.js inline bootstrap scripts to satisfy Chrome's extension CSP.

The source of truth for product and UX requirements is the root [`docs`](../docs/README.md) folder.
