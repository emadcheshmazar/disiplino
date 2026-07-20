# ساختار فعلی کدبیس — فاز ۰

این سند مسیرهای موجود را ثبت می‌کند. برای ساختار هدف و ماژول‌های آینده، `PLANNED-STRUCTURE.md` مرجع مکمل است.

```text
C:\emad\disiplino\
├── frontend/                         # Next.js 16 + TypeScript + Tailwind CSS
│   ├── src/app/layout.tsx             # metadata، زبان فارسی و RTL سراسری
│   ├── src/app/globals.css            # semantic tokenهای light/dark و shell فاز ۰
│   ├── src/app/page.tsx               # صفحه‌ی placeholder فاز ۰
│   ├── next.config.ts                 # standalone output برای Docker
│   ├── Dockerfile                     # image production مستقل frontend
│   └── package-lock.json              # lockfile وابستگی‌های Node
├── backend/                           # FastAPI + Python 3.13
│   ├── app/main.py                    # factory اپ، CORS و router versioned
│   ├── app/api/router.py              # تجمیع routeهای API
│   ├── app/api/routes/health.py       # `GET /api/v1/health`
│   ├── app/core/config.py             # settings type-safe و environment
│   ├── app/core/database.py           # async SQLAlchemy foundation و Base
│   ├── app/modules/identity/          # جایگاه Profile ناشناس و account آینده
│   ├── app/modules/tasks/             # جایگاه lifecycle تسک
│   ├── migrations/                    # Alembic async scaffold؛ هنوز revision ندارد
│   ├── tests/test_health.py           # تست API health
│   ├── pyproject.toml                 # وابستگی‌ها و quality config
│   ├── requirements.lock              # snapshot نسخه‌های نصب‌شده در فاز ۰
│   └── Dockerfile                     # image production مستقل backend
├── docs/                              # منبع حقیقت محصول و پروژه
├── infra/README.md                    # مرز config زیرساخت و secretها
├── docker-compose.yml                 # frontend، backend، PostgreSQL و volumeهای پایدار
├── .env.example                       # نمونه متغیرهای محیطی بدون secret واقعی
└── README.md                          # راهنمای اجرا و quality check محلی
```

## وضعیت ماژول‌ها

| ماژول | وضعیت | توضیح |
| --- | --- | --- |
| Identity/Profile | scaffold شده | ساخت Profile نام‌محور در فاز ۱ پیاده می‌شود؛ auth وجود ندارد |
| Tasks | scaffold شده | lifecycle در اسناد قفل است؛ model/API در فاز ۱ ساخته می‌شود |
| Today، Inbox، Habits، Calendar، Journal، Goals، Reports | ایجاد نشده | خارج از محدوده‌ی فاز ۰ |
| Database schema | scaffold شده | Base و Alembic آماده‌اند؛ اولین migration همراه Profile/Task ساخته می‌شود |
