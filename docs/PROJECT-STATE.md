# وضعیت پروژه — دیسیپلینو

## وضعیت اکنون

- تاریخ آخرین به‌روزرسانی: ۲۰ ژوئیهٔ ۲۰۲۶
- فاز فعال: ۰ — نصب و آماده‌سازی
- وضعیت: فاز ۰ در حال انجام است؛ lifecycle تسک و onboarding بدون ثبت‌نام قفل شده‌اند
- کد اپلیکیشن و dependency: اسکلت Next/FastAPI، محیط Python، Alembic، Docker و Compose ایجاد شده‌اند
- اعتبارسنجی محلی: frontend lint/build و backend Ruff/Mypy/Pytest پاس شده‌اند
- اعتبارسنجی Docker: `docker compose config` معتبر است و image frontend ساخته شد؛ build image backend به timeout خارجی PyPI برخورد کرده و باید با اتصال پایدار دوباره اجرا شود
- مرز محصول تثبیت‌شده: Today برای اقدام، Calendar برای History و Inbox برای تسک بدون برنامه؛ UX مرجع در `UX-FOUNDATIONS.md` ثبت شده است

## فازبندی پیشنهادی

| فاز | عنوان | خروجی | وضعیت |
| --- | --- | --- | --- |
| پیش‌فاز | تعریف و پالایش محصول | مستندات مرجع، تصمیم‌ها و نقشه‌ی پروژه | تکمیل‌شده |
| ۰ | نصب و آماده‌سازی | اسکلت Next/FastAPI/Postgres/Docker، profile پایه و quality gate | در حال انجام |
| ۱ | جریان روزانه و Inbox | Task، Subtask، Label، Today و Inbox | شروع نشده |
| ۲ | Habit و Daily Journal | Habit، HabitLog، note و photo روز | شروع نشده |
| ۳ | History و Goal | Calendar History، Goal سبک و Goal Progress | شروع نشده |
| ۴ | Review و یادآور | Weekly Reports، PWA و اعلان حداقلی | شروع نشده |
| ۵ | تثبیت و APK | E2E، بهینه‌سازی، Capacitor و release readiness | شروع نشده |

## مرز فعلی

با دستور صریح کاربر، فاز ۰ آغاز شده است. محدوده‌ی این فاز فقط scaffold، dependencyهای پایه، Docker، volume پایدار، quality gate و onboarding/profile پایه است؛ featureهای Tasks، Habits و سایر ماژول‌ها در فازهای بعدی پیاده‌سازی می‌شوند.

## شروع بعدی

با دستور کاربر برای فاز ۰ باید:

1. `docs/README.md` و اسناد مرجع آن، تاریخچه و وضعیت واقعی پوشه خوانده شوند.
2. نسخه‌های سازگار ابزارها بررسی و lockfileها ثبت شوند.
3. ساختار اولیه بدون featureهای محصول ایجاد شود.
4. کیفیت پایه، volumeهای پایدار و containerهای جدا آماده شوند.
5. نقشه‌ی کدبیس، تاریخچه و وضعیت پروژه به‌روزرسانی شوند.
6. componentهای پایه با RTL، دسترس‌پذیری و micro interactionهای `UX-FOUNDATIONS.md` هم‌راستا باشند.
7. lifecycle تکمیل‌شده‌ی Task و Profile ناشناس پیش از شروع featureهای Tasks پیاده‌سازی و تست شوند.
8. پس از رفع timeout شبکه، `docker compose --env-file .env.example up --build` و health endpoint container اعتبارسنجی شوند.

## معیار کیفیت هر تغییر

- تغییر در محدوده‌ی فاز فعال و یک نیاز واقعی باشد.
- قابلیت جدید باید معیار پذیرش محصول را بگذراند: استفاده‌ی حداقل هفتگی، کمک به مدیریت امروز و نبود مسئولیت موازی.
- type safety، lint و testهای مرتبط بررسی شوند.
- داده و فایل کاربر در restart معمولی از بین نروند.
- مستندات متأثر از تغییر و `AI-HISTORY.md` به‌روزرسانی شوند.
