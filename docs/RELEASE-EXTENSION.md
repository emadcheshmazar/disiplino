# راهنمای اکستنشن کروم — دیسیپلینو

تاریخ به‌روزرسانی: ۱ اوت ۲۰۲۶

اکستنشن یک **popup دراپ‌داون** سبک است (کلیک روی آیکن نوار ابزار): ورود با همان حساب، Today (تسک + عادت)، ساخت تسک، به‌روزرسانی از سرور، و باز کردن وب‌اپ در تب جدید.

## مدل سینک (وب / APK / اکستنشن)

```text
همان حساب (ایمیل/رمز)
        │
        ├─ وب / PWA  → profile_token دستگاه ۱ → Dexie + outbox + /sync/snapshot
        ├─ APK       → profile_token دستگاه ۲ → Dexie + outbox + /sync/snapshot
        └─ Extension → profile_token دستگاه ۳ → REST مستقیم (today / create / complete)
                              ↓
                         PostgreSQL (منبع پایدار)
```

- لاگین روی هر کلاینت یک **device token** جدید می‌سازد و توکن‌های قبلی را باطل نمی‌کند.
- تغییر در اکستنشن فوراً روی سرور است؛ برای دیدن روی وب/APK: دکمهٔ «به‌روزرسانی از سرور» در Profile (یا رفرش وب پس از sync خودکار).
- تغییر در وب/APK پس از push به سرور، با دکمهٔ «به‌روز» داخل popup اکستنشن دیده می‌شود.

---

## کارهای بیرون کد (تو)

| # | کار | سطح |
| --- | --- | --- |
| 1 | سرور production بالا باشد (`https://disciplino.ir` و API `/api/v1`) | لازم |
| 2 | حساب واقعی برای تست داشته باشی (همان اکانتی که روی وب/APK لاگین است) | لازم |
| 3 | بیلد اکستنشن (دستور پایین) | لازم |
| 4 | در Chrome: `chrome://extensions` → Developer mode → **Load unpacked** → پوشهٔ `dist/chrome-extension` | لازم |
| 5 | در popup با همان ایمیل/رمز وب لاگین کن | لازم |
| 6 | تست دوطرفه: تسک در اکستنشن بساز → در وب/APK «به‌روزرسانی از سرور»؛ برعکس هم با دکمهٔ «به‌روز» popup | لازم |
| 7 | (اختیاری) ZIP را در [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) آپلود کن | انتشار |
| 8 | (اختیاری توزیع ایران) ZIP یا پوشهٔ unpacked را در صفحهٔ دانلود بگذار + راهنمای نصب دستی | انتشار |

**بیلد production (PowerShell):**

```powershell
cd c:\emad\disiplino\frontend
$env:NEXT_PUBLIC_API_BASE_URL = "https://disciplino.ir/api/v1"
$env:NEXT_PUBLIC_APP_URL = "https://app.disciplino.ir"
npm run build:extension
```

خروجی:

- unpacked: `c:\emad\disiplino\dist\chrome-extension`
- zip فروشگاه: `c:\emad\disiplino\dist\disiplino-chrome-extension.zip`

ZIP را برای صفحهٔ دانلود لندینگ کپی کن به `frontend/landing/download/disiplino-chrome-extension.zip`.

**بیلد با API لوکال:**

```powershell
$env:NEXT_PUBLIC_API_BASE_URL = "http://localhost:8000/api/v1"
$env:NEXT_PUBLIC_APP_URL = "http://localhost:3000"
npm run build:extension
```

---

## کارهای داخل کد (انجام‌شده در ریپو)

| مورد | مسیر |
| --- | --- |
| Popup HTML/CSS/JS | `frontend/extension/` |
| API client اکستنشن + storage | `frontend/extension/api.js`, `storage.js` |
| Build Manifest V3 + ZIP | `frontend/scripts/build-extension.mjs` |
| دکمهٔ باز کردن اپ | `APP_URL` تزریق‌شده در `config.js` |

CORS جدا برای `chrome-extension://` معمولاً لازم نیست: درخواست‌ها از extension page با `host_permissions` می‌روند، نه مثل وب از origin صفحه.

---

## چک‌لیست smoke

1. آیکن نوار ابزار → popup باز می‌شود (نه تب کامل اپ).
2. بدون لاگین فقط فرم ورود دیده می‌شود.
3. بعد از لاگین: لیست امروز، تیک تسک/عادت، افزودن تسک.
4. «باز کردن اپ در تب جدید» → `https://app.disciplino.ir`.
5. «به‌روز» دادهٔ تازه از سرور می‌آورد.
6. داده بین اکستنشن و وب/APK با همان حساب یکی است.
