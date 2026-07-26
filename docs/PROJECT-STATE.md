# وضعیت پروژه — دیسیپلینو

## وضعیت اکنون

- تاریخ آخرین به‌روزرسانی: ۲۶ ژوئیهٔ ۲۰۲۶
- فاز فعال: ۴ تکمیل‌شده؛ فاز ۵ (تثبیت و APK) بعدی است
- وضعیت: ناوبری workspace، Goals، recurrence، Weekly Review، PWA نصب‌پذیر و یادآور چندفاصله با Web Push و کارت درون‌اپ آماده‌اند
- کد اپلیکیشن و dependency: frontend Next با foundation فارسی/انگلیسی، تم، تقویم جلالی، manifest/SW و ماژول `features/notifications`؛ backend FastAPI با ماژول `notifications`، scheduler درون‌فرایندی و `pywebpush`
- اعتبارسنجی محلی: frontend lint/build و backend Ruff/Mypy/Pytest پاس شده‌اند
- مرز محصول تثبیت‌شده: Today برای اقدام، Calendar برای History و Backlog پنل کاربر برای تسک بدون برنامه؛ UX مرجع در `UX-FOUNDATIONS.md` ثبت شده است

## فازبندی پیشنهادی

| فاز | عنوان | خروجی | وضعیت |
| --- | --- | --- | --- |
| پیش‌فاز | تعریف و پالایش محصول | مستندات مرجع، تصمیم‌ها و نقشه‌ی پروژه | تکمیل‌شده |
| ۰ | نصب و آماده‌سازی | اسکلت Next/FastAPI/Postgres/Docker، profile پایه و quality gate | تکمیل‌شده |
| ۱ | جریان روزانه و Inbox | Task، Subtask، Label، Today و Inbox | تکمیل‌شده |
| ۲ | Habit، Daily Journal و History | Habit، HabitLog، note، photo، مدیریت عادت و Calendar History | تکمیل‌شده |
| ۳ | Goal سبک و recurrence | Goal با موعد/عکس و Task تکرارشونده | تکمیل‌شده |
| ۴ | Review و یادآور | Weekly Reports، PWA و اعلان | تکمیل‌شده |
| ۵ | تثبیت و APK | E2E، بهینه‌سازی، Capacitor + FCM و release readiness | شروع نشده |

## تغییر اخیر — PWA و یادآور چندفاصله

- PWA با `manifest.webmanifest`، آیکن ۱۹۲/۵۱۲، Service Worker دست‌نویس و جریان نصب (دکمهٔ `beforeinstallprompt` و راهنمای iOS «افزودن به صفحهٔ اصلی») اضافه شد.
- ماژول frontend `features/notifications` client API، هوک اشتراک Web Push، پل IndexedDB برای SW، فیلد مشترک یادآور در فرم‌های Task/Habit/Goal، پنل اعلان‌ها در Profile و کارت درون‌اپ را دارد.
- یادآور حداکثر پنج فاصله تا لنگر آیتم است؛ کنش «تایید» همان نمونه را می‌بندد و «خاموش کردن» همان قانون را غیرفعال می‌کند. روی iOS دکمه‌های سیستمی نیستند و deep link `/?reminder=` کارت درون‌اپ را باز می‌کند.
- کلیدهای VAPID از env/`docker-compose` می‌آیند؛ بدون آن‌ها اپ بالا می‌آید و فقط مسیر درون‌اپ کار می‌کند.

## تغییر پیشین — نمایش Task تکرارشونده در همهٔ روزهای تقویم

- Task تکرارشونده (daily و weekly) در تقویم و در جزئیات روز دیده می‌شود، حتی برای روزی که هنوز در Today باز نشده.
- Calendar حالا مثل Habit، روزهای تکرار را از خود قاعده محاسبه می‌کند و همچنان read-only است.

## مرز فعلی

فاز ۱ تا ۴ برای MVP روزانه بسته‌اند: Task/Habit/Goal، Journal، Calendar History، Weekly Report، PWA و یادآور Web Push. Profile همچنان ناشناس و دستگاه‌محلی است. APK بومی با Capacitor/FCM و APNs بیرون از این فاز است.

## شروع بعدی

فاز ۵ — تثبیت و APK:

1. E2E جریان روزانه و مسیرهای یادآور (تایید / خاموش کردن / deep link iOS).
2. Capacitor + FCM برای APK اندروید؛ مدل `PushSubscription.provider` از قبل چندارائه‌دهنده است.
3. iOS بومی (APNs) فقط با Mac و حساب توسعه‌دهندهٔ اپل؛ تا آن زمان PWA نصب‌شده تنها مسیر اعلان آیفون است.
4. مسیر دسترسی Daily Journal و Weekly Report که از نوار اصلی خارج شده‌اند با یک تصمیم صریح روشن شود.

## معیار کیفیت هر تغییر

- تغییر در محدوده‌ی فاز فعال و یک نیاز واقعی باشد.
- قابلیت جدید باید معیار پذیرش محصول را بگذراند: استفاده‌ی حداقل هفتگی، کمک به مدیریت امروز و نبود مسئولیت موازی.
- type safety، lint و testهای مرتبط بررسی شوند.
- داده و فایل کاربر در restart معمولی از بین نروند.
- مستندات متأثر از تغییر و `AI-HISTORY.md` به‌روزرسانی شوند.
