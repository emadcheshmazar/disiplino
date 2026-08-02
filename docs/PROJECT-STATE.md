# وضعیت پروژه — دیسیپلینو

## وضعیت اکنون

- تاریخ آخرین به‌روزرسانی: ۲ اوت ۲۰۲۶
- فاز فعال: ۵ — لندینگ مارکتینگ روی دامنه اصلی؛ وب‌اپ روی `app.disciplino.ir`؛ مسیرهای build برای PWA/APK/Extension؛ E2E دستگاه و انتشار فروشگاهی باقی است
- وضعیت: لندینگ استاتیک با دانلود APK/اکستنشن و فرم درخواست ویژگی؛ PWA با precache، APK Capacitor، Chrome Extension popup، Dexie local-first، auth JWT، Web Push/FCM آماده‌اند
- کد: `frontend/landing` + frontend static export روی ساب‌دامین اپ؛ backend `feature_requests` عمومی؛ Capacitor Android + Dexie؛ sync/auth موجود
- اعتبارسنجی: frontend Vitest و build؛ backend Pytest (شامل auth/sync/cors/feature-requests)
- مرز محصول تثبیت‌شده: Today برای اقدام، Calendar برای History و Backlog در Profile؛ UX در `UX-FOUNDATIONS.md`

## فازبندی پیشنهادی

| فاز | عنوان | خروجی | وضعیت |
| --- | --- | --- | --- |
| پیش‌فاز | تعریف و پالایش محصول | مستندات مرجع، تصمیم‌ها و نقشه‌ی پروژه | تکمیل‌شده |
| ۰ | نصب و آماده‌سازی | اسکلت Next/FastAPI/Postgres/Docker، profile پایه و quality gate | تکمیل‌شده |
| ۱ | جریان روزانه و Inbox | Task، Subtask، Label، Today و Inbox | تکمیل‌شده |
| ۲ | Habit، Daily Journal و History | Habit، HabitLog، note، photo، مدیریت عادت و Calendar History | تکمیل‌شده |
| ۳ | Goal سبک و recurrence | Goal با موعد/عکس و Task تکرارشونده | تکمیل‌شده |
| ۴ | Review و یادآور | Weekly Reports، PWA و اعلان | تکمیل‌شده |
| ۵ | تثبیت و APK | local-first، Capacitor، FCM، auth، sync | هسته تکمیل؛ E2E/Play باقی |

## تغییر اخیر — local-first، Capacitor و حساب

- Static export + nginx؛ SW با precache شل و navigation fallback؛ Capacitor Android (`webDir: out`) و `npm run build:mobile`.
- Dexie `disiplino-domain` (جدا از `disiplino-sw`)، پورت قواعد Task/Habit، outbox، `GET /sync/snapshot`، UUID کلاینت و tombstone.
- ثبت‌نام/ورود JWT با اتصال Profile ناشناس؛ توکن در Capacitor Preferences روی نیتیو.
- `CompositePushSender` (Web Push + FCM)؛ کلاینت نیتیو با `@capacitor/push-notifications` و `provider=fcm`.
- CORS شامل `http://localhost` و `capacitor://localhost`.

## تغییر پیشین — نمایش Task تکرارشونده در همهٔ روزهای تقویم

- Task تکرارشونده (daily و weekly) در تقویم و در جزئیات روز دیده می‌شود، حتی برای روزی که هنوز در Today باز نشده.
- Calendar حالا مثل Habit، روزهای تکرار را از خود قاعده محاسبه می‌کند و همچنان read-only است.

## مرز فعلی

فاز ۱ تا ۴ بسته‌اند. هستهٔ فاز ۵ (local-first، Capacitor Android، FCM، auth) در کد است. bootstrap ناشناس همچنان کار می‌کند؛ ثبت‌نام اختیاری Profile را به حساب وصل می‌کند. fire یادآور بیرون‌اپ سمت سرور می‌ماند. APNs/iOS بومی هنوز خارج از scope است.

## شروع بعدی

1. DNS و گواهی TLS برای `app.disciplino.ir`؛ CORS و vhost طبق `docs/LANDING.md` / `deploy/README.md`.
2. گذاشتن `disiplino.apk` و ZIP اکستنشن در `frontend/landing/download/` و rebuild فرانت.
3. نصب JDK 21 و Android SDK روی ماشین build و E2E روی گوشی واقعی.
4. Load unpacked اکستنشن با `APP_URL=https://app.disciplino.ir`؛ سپس ZIP در Chrome Web Store.
5. iOS بومی (APNs) فقط با Mac و حساب اپل؛ تا آن زمان PWA مسیر آیفون است.

## معیار کیفیت هر تغییر

- تغییر در محدوده‌ی فاز فعال و یک نیاز واقعی باشد.
- قابلیت جدید باید معیار پذیرش محصول را بگذراند: استفاده‌ی حداقل هفتگی، کمک به مدیریت امروز و نبود مسئولیت موازی.
- type safety، lint و testهای مرتبط بررسی شوند.
- داده و فایل کاربر در restart معمولی از بین نروند.
- مستندات متأثر از تغییر و `AI-HISTORY.md` به‌روزرسانی شوند.
