# ساختار فعلی کدبیس — پایان فاز ۴

این سند مسیرهای موجود را ثبت می‌کند. برای ساختار هدف و ماژول‌های آینده، `PLANNED-STRUCTURE.md` مرجع مکمل است.

```text
C:\emad\disiplino\
├── frontend/                         # Next.js 16 + TypeScript + Tailwind CSS
│   ├── src/app/layout.tsx             # metadata، زبان فارسی و RTL سراسری
│   ├── src/app/globals.css            # semantic tokenهای light/dark، نوار پایین، توست و کارت هدف
│   ├── src/app/page.tsx               # composition صفحه‌ی نخست
│   ├── src/features/identity/         # API client، token storage و onboarding نام‌محور
│   ├── src/features/preferences/       # ترجمه fa/en، direction و preference تم محلی
│   ├── src/features/tasks/             # API client Task، Subtask، Label، Undo، uncomplete و archive
│   ├── src/features/habits/            # API client Habit و ثبت روزانهٔ آن
│   ├── src/features/daily-journal/     # API client note/photo روز و فایل عکس مالک‌محور
│   ├── src/features/goals/api/         # API client Goal، complete/reopen و عکس هدف
│   ├── src/features/goals/lib/         # hook بارگذاری و cache عکس هدف با کلید `id + updated_at`
│   ├── src/features/calendar/api/      # API client تاریخچهٔ ماه، بازه و روز
│   ├── src/features/calendar/lib/      # تبدیل و format تاریخ جلالی روی `jalaali-js`
│   ├── src/features/calendar/components/ # date picker جلالی مشترک همهٔ فرم‌ها
│   ├── src/features/media/             # خواندن و اعتبارسنجی فایل عکس، هم‌قاعده با backend
│   ├── src/features/reports/           # API client مرور هفتگی
│   ├── src/features/workspace/         # صفحه‌های Today/Habits/Goals/Calendar/Profile، Details و توست
│   ├── next.config.ts                 # standalone output برای Docker
│   ├── package.json                    # وابستگی‌ها شامل `jalaali-js`
│   ├── Dockerfile                     # image production مستقل frontend
│   └── package-lock.json              # lockfile وابستگی‌های Node
├── backend/                           # FastAPI + Python 3.13
│   ├── app/main.py                    # factory اپ، CORS مشتق از OpenAPI و router versioned
│   ├── app/api/router.py              # تجمیع routeهای API versioned
│   ├── app/api/routes/health.py       # `GET /api/v1/health`
│   ├── app/api/routes/profiles.py     # bootstrap، me و ویرایش نام Profile
│   ├── app/api/routes/tasks.py         # action API برای Task/Today/Inbox/review، uncomplete و archive
│   ├── app/api/routes/labels.py        # CRUD profile-scoped برای Labelهای Task
│   ├── app/api/routes/habits.py        # create/manage Habit و occurrence امروز
│   ├── app/api/routes/daily_journal.py # note/photo روز و دسترسی file مالک‌محور
│   ├── app/api/routes/goals.py         # Goal، complete/reopen و مسیرهای عکس هدف
│   ├── app/api/routes/calendar.py      # query read-only ماه، بازه و روز
│   ├── app/api/routes/reports.py       # query مرور هفتگی
│   ├── app/api/dependencies/           # وابستگی Profile، Task، Habit، Journal، Goal و Calendar
│   ├── app/core/config.py             # settings type-safe و environment
│   ├── app/core/database.py           # engine، Base و session transaction per request
│   ├── app/modules/identity/          # model، service، repository، domain و DTOهای Profile
│   ├── app/modules/tasks/             # Task/TaskOccurrence/Subtask/Label و use caseهای lifecycle
│   ├── app/modules/habits/            # Habit/HabitLog، schedule، مقدار و streak
│   ├── app/modules/daily_journal/     # DailyEntry/DailyPhoto و ذخیره‌سازی عکس روز
│   ├── app/modules/goals/             # Goal، اقدام‌های متصل و عکس هدف
│   ├── app/modules/media/images.py    # اعتبارسنجی مشترک data URL عکس (type، حجم، signature)
│   ├── app/modules/calendar/           # read model بازه/ماه/روز از Task، Habit، Journal و Goal
│   ├── migrations/                    # Alembic async + migrationهای profiles تا task archive
│   ├── tests/test_identity.py          # تست domain و APIهای Profile با repository حافظه‌ای
│   ├── tests/test_task_service.py      # تست Inbox/Today، ownership، rollover، uncomplete و archive
│   ├── tests/test_habit_service.py     # تست schedule، مقدار، streak و heatmap
│   ├── tests/test_daily_journal_service.py # تست note و ذخیره/حذف عکس روز
│   ├── tests/conftest.py               # fixture دیتابیس موقت ساخته‌شده از خود مدل‌ها
│   ├── tests/test_goal_service.py      # تست serialization هدف، عکس، ویرایش و مرز Profile
│   ├── tests/test_calendar_service.py  # تست نمایش روزهای Task تکرارشونده و جدا‌بودن plan از History
│   ├── tests/test_health.py            # تست API health
│   ├── tests/test_cors.py              # تست preflight برای همهٔ methodهای API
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
| Identity/Profile | پیاده‌سازی‌شده | Profile نام‌محور، token هش‌شده، bootstrap، read و ویرایش نام از صفحهٔ Profile؛ account وجود ندارد |
| Tasks | پیاده‌سازی‌شده | Task یک‌باره/تکرارشونده، TaskOccurrence، description، تاریخ و ساعت، Label، Subtask، progress، cascade completion، Inbox/Today/review، rollover، edit، uncomplete، archive/unarchive و soft-delete/Undo |
| Today | پیاده‌سازی‌شده | دو بخش ثابت Tasks و Habits امروز، گروه‌بندی قورباغه/مهم/عادی، Quick Add با accordion جزئیات، تعیین‌تکلیف روز قبل و Undo |
| Habits | پیاده‌سازی‌شده | Habit روزانه/روزهای منتخب، مقدار/حداقل با progress bar و دکمهٔ ثبت، HabitLog، streak، edit/archive و heatmap ۲۸روزه در صفحهٔ Habits |
| Profile panel | پیاده‌سازی‌شده | تغییر نام، زبان و تم به‌همراه دو بخش Backlog (ساخت و تبدیل به تسک) و Archive (فهرست و بازگردانی) |
| Daily Journal | پایه پیاده‌سازی‌شده | یک note و چند photo برای هر روز؛ عکس با کنترل نوع/حجم و مالکیت Profile |
| Goals | پیاده‌سازی‌شده | Goal با موعد، اقدام‌های متصل، complete/reopen، حذف و عکس اختیاری؛ کارت مربعی با عکس در صفحهٔ مستقل |
| Calendar History | پیاده‌سازی‌شده | تقویم جلالی با query بازه، فیلتر Task/Habit/Goal/Journal، عکس هدف در روز موعد و detail کاملاً read-only |
| Media | پیاده‌سازی‌شده | اعتبارسنجی مشترک عکس برای Journal و Goal؛ ذخیره‌سازی با ماژول صاحب داده است |
| Reports | پایه پیاده‌سازی‌شده | مرور هفتگی aggregate بدون analytics store |
| Language/Theme | پایه پیاده‌سازی‌شده | catalog فارسی/انگلیسی، RTL/LTR و preference تم سیستم/روشن/تیره در device-local frontend |
| Database schema | پیاده‌سازی‌شده | migrationهای `profiles`، `tasks`، `task details`، `habit/journal`، `goals/recurrence`، `goal actions`، `task occurrences`، `goal image` و `task archive` آماده‌اند |
