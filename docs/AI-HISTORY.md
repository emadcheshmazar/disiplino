# تاریخچه‌ی کارهای هوش مصنوعی — دیسیپلینو

این فایل لاگ افزایشیِ پروژه است. رکوردهای قبلی حذف یا بازنویسی نمی‌شوند؛ در صورت اصلاح، یک رکورد جدید با ارجاع به رکورد قبلی اضافه می‌شود.

## قالب ثبت

```md
## YYYY-MM-DD — عنوان کوتاه

- فاز:
- درخواست/هدف:
- تغییر انجام‌شده:
- تصمیم‌ها و دلیل:
- اعتبارسنجی:
- مستندات به‌روزشده:
- کار/ریسک بعدی:
```

## 2026-07-20 — ایجاد پایه‌ی مستندات پروژه

- فاز: پیش‌فاز
- درخواست/هدف: ثبت نیازمندی‌های دیسیپلینو و آماده‌سازی مستندات پیش از آغاز نصب و ساخت اپ.
- تغییر انجام‌شده: در `C:\emad\disiplino` پوشه‌ی مستندات تکمیل شد و اسناد محصول، معماری، وضعیت پروژه و نقشه‌ی کدبیس ایجاد شدند.
- تصمیم‌ها و دلیل: معماری هدف شامل Next.js و FastAPI در سرویس‌های Docker جدا، PostgreSQL با volume پایدار و Redis اختیاری است. «تکرارشونده» به‌عنوان وضعیت جدا از اولویت مدل شد تا یک تسک تکراری بتواند هم‌زمان «قورباغه» یا «مهم» باشد. عادت‌ها در نمای روز کنار تسک‌ها دیده می‌شوند اما داده‌شان با `HabitLog` مستقل ذخیره می‌شود تا گزارش و Streak درست بماند.
- اعتبارسنجی: فقط وجود پوشه‌ی `C:\emad\disiplino` و خالی‌بودن آن از کد بررسی شد؛ هیچ وابستگی، اپلیکیشن یا کانتینری اجرا نشد.
- مستندات به‌روزشده: `README.md`، `PRODUCT.md`، `ARCHITECTURE.md`، `PROJECT-STATE.md` و فایل‌های `codebase-map/`.
- کار/ریسک بعدی: آغاز فاز ۰ منوط به دستور صریح کاربر است؛ انتخاب نسخه‌های دقیق ابزارها، auth اولیه و provider اعلان باز هستند.

## 2026-07-20 — پالایش محصول حول مدیریت امروز

- فاز: پیش‌فاز
- درخواست/هدف: اصلاح معماری اطلاعات و مستندات بدون طراحی دوباره‌ی محصول؛ تمرکز بر تجربه‌ی مینیمال، mobile-first و مدیریت روز.
- تغییر انجام‌شده: navigation به Today، Calendar، Inbox، Goals، Reports و More محدود شد. Today تنها صفحه‌ی اجرای روز، Calendar تنها History خواندنی و Inbox تنها محل تسک‌های بدون برنامه شد. Daily Note و Daily Photos در Daily Journal ادغام شدند و صفحه‌ی مستقل Tasks حذف شد.
- تصمیم‌ها و دلیل: Task و Habit در مدل داده جدا باقی ماندند، اما با Agenda مشترک در Today نمایش می‌یابند. Goal به نام، موعد، وضعیت و حداکثر یک recurring task اختیاری محدود شد. برنامه‌ریزی آینده برای Task یک‌باره، تقویم رویدادی، analytics سنگین و reminderهای چندمرحله‌ای برای جلوگیری از feature creep کنار گذاشته شدند.
- اعتبارسنجی: تمام فایل‌های مستندات پیشین خوانده شد و PRODUCT، ARCHITECTURE، PROJECT-STATE، README و نقشه‌ی کدبیس با مرزهای جدید یکدست شدند؛ کد، dependency و کانتینری ایجاد یا اجرا نشد.
- مستندات به‌روزشده: `README.md`، `PRODUCT.md`، `PRODUCT-DECISIONS.md`، `ARCHITECTURE.md`، `PROJECT-STATE.md` و `codebase-map/PLANNED-STRUCTURE.md`.
- کار/ریسک بعدی: فاز ۰ همچنان نیازمند دستور صریح کاربر است. تصمیم auth، provider اعلان و سیاست عکس پیش از پیاده‌سازی نهایی می‌شوند.

## 2026-07-20 — شفاف‌سازی محل تنظیم Habit

- فاز: پیش‌فاز
- درخواست/هدف: حفظ معماری اطلاعاتِ بدون صفحه‌ی اصلی مستقل برای Habits، در عین قابل‌مدیریت‌ماندن عادت‌ها.
- تغییر انجام‌شده: در سند محصول مشخص شد ایجاد و ویرایش Habit از بخش Habits در Today و در sheet/modal انجام می‌شود.
- تصمیم‌ها و دلیل: یک مقصد مستقلِ دیگر به ناوبری اضافه نمی‌شود؛ کاربر در جریان روزانه باقی می‌ماند و تنظیم کم‌مراجعه در تعامل ثانویه انجام می‌شود.
- اعتبارسنجی: مدل navigation و ساختار برنامه‌ریزی‌شده‌ی frontend دوباره بررسی شد؛ route جداگانه برای Habits تعریف نشده و با تصمیم سازگار است.
- مستندات به‌روزشده: `PRODUCT.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: آغاز فاز ۰ همچنان نیازمند دستور صریح کاربر است.

## 2026-07-20 — بازبینی Staff Product Design و پولیش UX

- فاز: پیش‌فاز
- درخواست/هدف: بازبینی کامل محصول بدون بازطراحی، برای رساندن تجربه‌ی Persian-first و mobile-first به سطحی آرام، سریع و یکدست.
- تغییر انجام‌شده: `UX-FOUNDATIONS.md` برای navigation، design language، micro UX، RTL، دسترس‌پذیری و رفتار صفحه‌ها ایجاد شد. `UX-REVIEW.md` شامل audit، چیزهایی که نباید ساخته شوند، candidateهای Post MVP و امتیازهای کیفیت ایجاد شد. اسناد محصول و معماری برای Quick Add زیر پنج ثانیه، History تقویم، Reports زیر بیست ثانیه، نبود Search و رفتار rollover تسک ناتمام یکدست شدند.
- تصمیم‌ها و دلیل: تسک یک‌باره‌ی ناتمام در روز جدید بدون modal در Today دیده می‌شود، اما با `TaskDayRecord` ردّ تاریخی روز قبل از بین نمی‌رود. Search، gesture پنهان، drag/reorder و dashboard تحلیلی برای جلوگیری از مسیرهای موازی و پیچیدگی کنار گذاشته شدند.
- اعتبارسنجی: همه‌ی اسناد محصول موجود بازبینی شدند؛ navigation، data model و codebase map با UX specification جدید تطبیق داده شدند. هیچ کد، dependency یا کانتینری ساخته یا اجرا نشد.
- مستندات به‌روزشده: `README.md`، `PRODUCT.md`، `PRODUCT-DECISIONS.md`، `UX-FOUNDATIONS.md`، `UX-REVIEW.md`، `ARCHITECTURE.md`، `PROJECT-STATE.md`، `codebase-map/PLANNED-STRUCTURE.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: فاز ۰ همچنان نیازمند دستور صریح کاربر است. در زمان scaffold، schema نهایی `TaskDayRecord` و تست rollover باید پیش از featureهای UI تثبیت شوند.

## 2026-07-20 — اصلاح تعیین‌تکلیف تسک‌های روز قبل

- فاز: پیش‌فاز
- درخواست/هدف: تسک ناتمام روز قبل خودکار به Today منتقل نشود؛ کاربر با یک باکس بتواند برای آن تصمیم بگیرد.
- تغییر انجام‌شده: rollover خودکار به Today حذف شد. TaskDayRecord ناتمام روز قبل به `closed_pending_review` بسته می‌شود و Today فقط باکس «تسک‌های نیازمند تصمیم» نشان می‌دهد. bottom sheet مربوطه سه اقدام دارد: انتقال به Today، به‌روزرسانی وضعیت و حذف.
- تصمیم‌ها و دلیل: کاربر کنترل انتقال کار را دارد و agenda امروز بدون انتخاب او شلوغ نمی‌شود. وضعیت روز قبل در History باقی می‌ماند. recurring Task و Habit از این جریان جدا هستند، چون رخداد روز جدیدشان مستقل است.
- اعتبارسنجی: PRODUCT، UX-FOUNDATIONS، UX-REVIEW، ARCHITECTURE، PRODUCT-DECISIONS و نقشه‌ی کدبیس برای حذف تمام ارجاع‌های rollover خودکار و سازگاری با `TaskDayRecord` بازبینی و به‌روزرسانی شدند. هیچ کد یا سرویسی اجرا نشد.
- مستندات به‌روزشده: `PRODUCT.md`، `UX-FOUNDATIONS.md`، `UX-REVIEW.md`، `ARCHITECTURE.md`، `PRODUCT-DECISIONS.md`، `codebase-map/PLANNED-STRUCTURE.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: در فاز پیاده‌سازی، lifecycle و enumهای نهایی TaskDayRecord همراه تست timezone و بستن روز تعریف می‌شوند.

## 2026-07-20 — ثبت مرجع بصری طراحی

- فاز: پیش‌فاز
- درخواست/هدف: استفاده از تصویر ارائه‌شده به‌عنوان guideline بصری برای ظاهر آینده‌ی دیسیپلینو.
- تغییر انجام‌شده: پالت، typography، spacing، radius، elevation، card، آیکون، تم روشن/تیره و رفتار visual مربوط به تصویر در `UX-FOUNDATIONS.md` به token و قاعده‌ی اجرایی تبدیل شد. قرارداد semantic token و `prefers-color-scheme` نیز در معماری ثبت شد.
- تصمیم‌ها و دلیل: تصویر به‌عنوان الهام visual پذیرفته شد، نه طرح یا asset قابل‌کپی. FAB، حلقه‌ی پیشرفت و کارت‌ها فقط در صورت هم‌راستایی با workflow مینیمال فعلی استفاده می‌شوند و قابلیت یا navigation جدید ایجاد نمی‌کنند.
- اعتبارسنجی: تصویر در مسیر ارائه‌شده بازبینی شد و مقادیر بصری استخراج‌شده با اصول قبلیِ RTL، دسترس‌پذیری، card محدود و feature gate تطبیق داده شدند. هیچ asset، کد یا سرویس جدیدی ایجاد نشد.
- مستندات به‌روزشده: `UX-FOUNDATIONS.md`، `UX-REVIEW.md`، `ARCHITECTURE.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: هنگام ساخت design system در فاز ۰/۱، semantic tokenها باید در light/dark mode و با contrast AA اعتبارسنجی شوند.

## 2026-07-20 — آغاز فاز ۰ و onboarding بدون ثبت‌نام

- فاز: ۰ — نصب و آماده‌سازی
- درخواست/هدف: شروع نصب‌های اولیه با مدل اولیه‌ای که فقط نام کاربر را می‌گیرد و ثبت‌نام ندارد.
- تغییر انجام‌شده: lifecycle کامل Task در PRODUCT و ARCHITECTURE ثبت شد. MVP identity به `Profile` ناشناس با UUID و token محلی تغییر کرد تا نام، شناسه‌ی دسترسی نباشد و داده‌ها بعدها به account واقعی وصل شوند. Next.js 16، FastAPI، SQLAlchemy async، Alembic، Dockerfileهای جدا، Docker Compose، volumeهای پایدار، `.env.example`، README و quality gateها ایجاد شدند.
- تصمیم‌ها و دلیل: Profile ناشناس یک onboarding تک‌مرحله‌ای و بدون email/password/OTP می‌دهد، اما عمداً sync چنددستگاهی یا امنیت account کامل ادعا نمی‌کند. Task state machine انتقال‌های Inbox، Today، review_pending، completion و recurring occurrence را در یک منبع معتبر Backend تعریف می‌کند.
- اعتبارسنجی: `npm run lint` و `npm run build` در frontend پاس شدند. `ruff check .`، `mypy app` و `pytest` در backend پاس شدند. `docker compose --env-file .env.example config` معتبر است. image frontend ساخته شد؛ image backend به دلیل timeout اتصال PyPI در Docker build کامل نشد، هرچند dependencyهای همان backend محلی با موفقیت نصب شدند.
- مستندات به‌روزشده: `README.md`، `PRODUCT.md`، `PRODUCT-DECISIONS.md`، `UX-FOUNDATIONS.md`، `UX-REVIEW.md`، `ARCHITECTURE.md`، `PROJECT-STATE.md`، `codebase-map/README.md`، `codebase-map/CURRENT-STRUCTURE.md`، `codebase-map/PLANNED-STRUCTURE.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: Docker backend build با اتصال پایدار دوباره اجرا شود. سپس Profile bootstrap و اولین vertical slice Task lifecycle در فاز ۱ ساخته شوند.
