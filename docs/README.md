# مستندات دیسیپلینو

این پوشه مرجع محصول و پروژه‌ی **Disiplino** است. فاز ۰ تا ۵ (هسته) تکمیل شده‌اند: Profile، Task/Habit/Goal، Journal، Calendar، Reports، PWA، یادآور Web Push/FCM، local-first sync، Capacitor Android، auth و Chrome extension popup. برای APK: `docs/RELEASE-APK.md`؛ برای اکستنشن: `docs/RELEASE-EXTENSION.md`؛ برای لندینگ و `app.` ساب‌دامین: `docs/LANDING.md`.

## منبع حقیقت و ترتیب خواندن

پیش از هر تغییر اجرایی یا محصولی باید این موارد خوانده و سپس وضعیت واقعی فایل‌ها و کیفیت کد بررسی شود:

1. `docs/PROJECT-STATE.md` — فاز فعال، مرز کار و کیفیت لازم
2. `docs/AI-HISTORY.md` — تصمیم‌ها و تغییرهای پیشین
3. `docs/PRODUCT.md` — vision، workflow، IA و scope MVP
4. `docs/PRODUCT-DECISIONS.md` — دلیل تصمیم‌های بزرگ، هم‌پوشانی‌های حذف‌شده و قواعد admission
5. `docs/UX-FOUNDATIONS.md` — زبان طراحی، رفتارهای micro UX، RTL و دسترس‌پذیری
6. `docs/UX-REVIEW.md` — audit محصول، موارد ممنوع، ایده‌های post-MVP و امتیاز کیفیت
7. `docs/ARCHITECTURE.md` — مرزهای فنی، داده و استقرار
8. `docs/codebase-map/` — مسیر واقعی ماژول‌ها و فایل‌ها

## فهرست

| فایل | کاربرد |
| --- | --- |
| `PRODUCT.md` | تعریف محصول، workflow روزانه، navigation و رفتار MVP |
| `PRODUCT-DECISIONS.md` | منطق تصمیم‌های محصول و کنترل feature creep |
| `UX-FOUNDATIONS.md` | مشخصات زبان طراحی، interaction و mobile-first UX |
| `UX-REVIEW.md` | بازبینی کامل محصول و UX، امتیاز کیفیت و scope آینده |
| `ARCHITECTURE.md` | پشته فنی، مرز ماژول‌ها، data model و استقرار |
| `PROJECT-STATE.md` | فازبندی، وضعیت و معیار کیفیت |
| `AI-HISTORY.md` | لاگ زمان‌دار تغییرها و نتیجه‌ی اعتبارسنجی |
| `RELEASE-APK.md` | راهنمای بیرون‌کد: سرور، VAPID، FCM، ساخت و نصب APK، نوتیف لایو |
| `RELEASE-EXTENSION.md` | راهنمای بیرون‌کد: بیلد، Load unpacked، سینک اکستنشن با وب/APK |
| `LANDING.md` | لندینگ `disciplino.ir`، اپ روی `app.disciplino.ir`، دانلود و feature request |
| `codebase-map/README.md` | فهرست زنده مسیرهای واقعی |
| `codebase-map/CURRENT-STRUCTURE.md` | مسیرها و مسئولیت فایل‌های موجود |
| `codebase-map/PLANNED-STRUCTURE.md` | ساختار هدف پیش از ایجاد کد |

## قانون به‌روزرسانی مستندات

- تغییر رفتار، scope، navigation یا UX: `PRODUCT.md` و در صورت تصمیم مهم `PRODUCT-DECISIONS.md`
- تغییر زبان بصری، micro interaction، RTL یا accessibility: `UX-FOUNDATIONS.md`
- بازبینی کیفیت محصول، scope ممنوع یا candidateهای آینده: `UX-REVIEW.md`
- تغییر فنی، data model یا مرز ماژول: `ARCHITECTURE.md`
- ایجاد، حذف یا انتقال فایل/ماژول: فایل‌های `codebase-map/`
- اقدام معنادار، تصمیم یا نتیجه تست: `AI-HISTORY.md`
- تغییر فاز، کار بعدی یا ریسک: `PROJECT-STATE.md`

هر قابلیت پیشنهادی باید پیش از ورود به scope سه شرط را هم‌زمان داشته باشد: استفاده‌ی حداقل هفتگی، هم‌راستایی با «مدیریت امروز» و نداشتن مسئولیت یا هم‌پوشانی با قابلیت موجود. شباهت با محصولات معروف دلیل پذیرش قابلیت نیست.
