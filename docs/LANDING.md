# لندینگ مارکتینگ و ساب‌دامین اپ

تاریخ به‌روزرسانی: ۲ اوت ۲۰۲۶

| آدرس | محتوا |
| --- | --- |
| `https://disciplino.ir` | لندینگ معرفی محصول (`frontend/landing/`) |
| `https://app.disciplino.ir` | وب‌اپ فعلی (static export Next) |
| `https://disciplino.ir/download/disiplino.apk` | دانلود مستقیم APK |
| `https://disciplino.ir/download/disiplino-chrome-extension.zip` | ZIP اکستنشن |
| `POST /api/v1/feature-requests` | ثبت درخواست ویژگی از فرم لندینگ |

## رفتار nginx

داخل container فرانت، `Host` مشخص می‌کند کدام docroot سرو شود:

- `disciplino.ir` / `www` → `/usr/share/nginx/landing`
- `app.disciplino.ir` و پیش‌فرض → `/usr/share/nginx/html` (اپ)

هر دو host مسیر `/api/` را به backend پروکسی می‌کنند. host nginx روی سرور هر سه نام را به loopback `:3001` می‌فرستد.

## پیش‌نیاز DNS و TLS

1. رکورد A/AAAA برای `app.disciplino.ir` به همان IP مبدأ.
2. گواهی Let's Encrypt باید SAN برای `app.disciplino.ir` داشته باشد (`certbot --expand`).
3. CORS پروداکشن: `https://app.disciplino.ir` را به `BACKEND_CORS_ORIGINS` اضافه کن.

## پیش‌نمایش محلی لندینگ

```powershell
cd frontend
npm run landing
```

فرم درخواست ویژگی در لوکال فقط وقتی کار می‌کند که API روی همان origin پروکسی شده باشد (یا backend جدا با CORS). در پروداکشن همان‌origin است.

## فایل‌های دانلود

قبل از `docker compose build` فرانت (یا با volume روی سرور) این دو فایل را در `frontend/landing/download/` بگذار:

- `disiplino.apk` از `npm run build:apk:release:prod`
- `disiplino-chrome-extension.zip` از `npm run build:extension` با
  `NEXT_PUBLIC_APP_URL=https://app.disciplino.ir`

نصب اتوماتیک اکستنشن از وب‌سایت فقط از طریق Chrome Web Store ممکن است؛ مسیر فعلی ایران = ZIP + راهنمای Load unpacked روی لندینگ.
