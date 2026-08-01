# وضعیت پروژه — دیسیپلینو

## وضعیت اکنون

- تاریخ آخرین به‌روزرسانی: ۳۱ ژوئیهٔ ۲۰۲۶
- فاز فعال: ۵ — مسیرهای build برای PWA، APK و Chrome Extension تکمیل؛ E2E دستگاه و انتشار فروشگاهی باقی است
- وضعیت: PWA با precache تولیدشده از build، APK Capacitor با branding و build امضاشده، Chrome Extension Manifest V3، Dexie local-first با outbox/sync، ثبت‌نام/ورود JWT، Web Push و پل FCM آماده‌اند
- کد: frontend static export + Capacitor Android + Dexie `disiplino-domain`؛ backend sync snapshot، tombstone، FCM sender و `/auth/*`
- اعتبارسنجی: frontend Vitest (parity دامنه) و build؛ backend Pytest (شامل auth/sync/cors) پاس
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

1. نصب JDK 21 و Android SDK Platform 36 روی ماشین build و اجرای `build:apk:debug` روی گوشی واقعی.
2. E2E جریان روزانه، آفلاین read/write، و مسیرهای یادآور روی PWA/APK/Extension.
3. ساخت keystore نهایی و انتشار APK؛ `google-services.json` و secretهای امضا بیرون از Git.
4. بارگذاری ZIP افزونه در Chrome Web Store و تکمیل metadata و screenshotهای فروشگاه.
5. iOS بومی (APNs) فقط با Mac و حساب اپل؛ تا آن زمان PWA مسیر آیفون است.

## معیار کیفیت هر تغییر

- تغییر در محدوده‌ی فاز فعال و یک نیاز واقعی باشد.
- قابلیت جدید باید معیار پذیرش محصول را بگذراند: استفاده‌ی حداقل هفتگی، کمک به مدیریت امروز و نبود مسئولیت موازی.
- type safety، lint و testهای مرتبط بررسی شوند.
- داده و فایل کاربر در restart معمولی از بین نروند.
- مستندات متأثر از تغییر و `AI-HISTORY.md` به‌روزرسانی شوند.
