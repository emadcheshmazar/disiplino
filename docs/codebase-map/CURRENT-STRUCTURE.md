# ساختار فعلی کدبیس — پایان فاز ۴

این سند مسیرهای موجود را ثبت می‌کند. برای ساختار هدف و ماژول‌های آینده، `PLANNED-STRUCTURE.md` مرجع مکمل است.

```text
C:\emad\disiplino\
├── frontend/                         # Next.js 16 + TypeScript + Tailwind CSS
│   ├── landing/                       # لندینگ مارکتینگ (disciplino.ir)
│   │   ├── index.html / styles.css / main.js
│   │   └── download/                  # APK و ZIP اکستنشن برای سرو عمومی
│   ├── public/
│   │   ├── manifest.webmanifest       # Web App Manifest نصب‌پذیر
│   │   ├── sw.js                      # Service Worker دست‌نویس (push، actions، صف آفلاین)
│   │   ├── icon-192.png
│   │   └── icon-512.png
│   ├── extension/                     # popup سبک Chrome MV3 (Today + create + sync)
│   ├── scripts/prepare-pwa.mjs        # تزریق chunkها و hash نسخه به cache شل
│   ├── scripts/build-mobile.mjs       # static build + Capacitor sync
│   ├── scripts/build-apk.mjs          # APK debug/release و امضای env-based
│   ├── scripts/build-extension.mjs    # بسته‌بندی popup MV3 و ZIP فروشگاه
│   ├── src/app/layout.tsx             # metadata، manifest، theme-color، زبان فارسی و RTL
│   ├── src/app/globals.css            # semantic tokenها، نوار پایین، توست، چیپ یادآور و کارت
│   ├── src/app/page.tsx               # composition صفحه‌ی نخست (وب‌اپ روی app.)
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
│   ├── src/features/notifications/     # client، SW bridge، push hook، reminder-field و کارت درون‌اپ
│   ├── src/features/workspace/         # صفحه‌های Today/Habits/Goals/Calendar/Profile، Details و توست
│   ├── next.config.ts                 # output: "export" برای PWA/Capacitor/Extension
│   ├── package.json                    # وابستگی‌ها و فرمان‌های build هر سه کلاینت
│   ├── nginx.conf                      # Host-based: landing vs app + /api/ proxy
│   ├── Dockerfile                     # image production: out + landing
│   └── package-lock.json              # lockfile وابستگی‌های Node
├── backend/                           # FastAPI + Python 3.13
│   ├── app/main.py                    # factory اپ، lifespan scheduler و CORS
│   ├── app/modules/feedback/          # درخواست ویژگی عمومی از لندینگ
│   ├── app/api/routes/feature_requests.py
│   ├── app/api/router.py              # تجمیع routeهای API versioned
│   ├── app/api/routes/health.py       # `GET /api/v1/health`
│   ├── app/api/routes/profiles.py     # bootstrap، me و ویرایش نام Profile
│   ├── app/api/routes/tasks.py         # action API برای Task + sync یادآور در route
│   ├── app/api/routes/labels.py        # CRUD profile-scoped برای Labelهای Task
│   ├── app/api/routes/habits.py        # Habit + sync یادآور در route
│   ├── app/api/routes/daily_journal.py # note/photo روز و دسترسی file مالک‌محور
│   ├── app/api/routes/goals.py         # Goal + sync یادآور در route
│   ├── app/api/routes/calendar.py      # query read-only ماه، بازه و روز
│   ├── app/api/routes/reports.py       # query مرور هفتگی
│   ├── app/api/routes/notifications.py # settings، VAPID، subscriptions، due، ack، disable، test
│   ├── app/api/dependencies/           # وابستگی Profile، Task، Habit، Journal، Goal، Calendar و Notifications
│   ├── app/core/config.py             # settings type-safe شامل VAPID و scheduler
│   ├── app/core/database.py           # engine، Base و session transaction per request
│   ├── app/modules/identity/          # model، service، repository، domain و DTOهای Profile
│   ├── app/modules/tasks/             # Task/TaskOccurrence/Subtask/Label و use caseهای lifecycle
│   ├── app/modules/habits/            # Habit/HabitLog، schedule، مقدار و streak
│   ├── app/modules/daily_journal/     # DailyEntry/DailyPhoto و ذخیره‌سازی عکس روز
│   ├── app/modules/goals/             # Goal، اقدام‌های متصل و عکس هدف
│   ├── app/modules/media/images.py    # اعتبارسنجی مشترک data URL عکس
│   ├── app/modules/calendar/           # read model بازه/ماه/روز
│   ├── app/modules/notifications/     # settings، rules، materializer، dispatcher، web push
│   ├── migrations/                    # Alembic async + migrationهای profiles تا notifications
│   ├── tests/                         # identity، task، habit، journal، goal، calendar، notifications، reminder
│   ├── pyproject.toml                 # وابستگی‌ها شامل pywebpush، cryptography، tzdata
│   ├── requirements.lock              # snapshot نسخه‌های نصب‌شده
│   └── Dockerfile                     # image production مستقل backend
├── docs/                              # منبع حقیقت محصول و پروژه
├── infra/README.md                    # مرز config زیرساخت و secretها
├── docker-compose.yml                 # frontend، backend، PostgreSQL، volumeها و VAPID
├── .env.example                       # نمونه متغیرهای محیطی بدون secret واقعی
└── README.md                          # راهنمای اجرا و quality check محلی
```

## وضعیت ماژول‌ها

| ماژول | وضعیت | توضیح |
| --- | --- | --- |
| Identity/Profile | پیاده‌سازی‌شده | Profile نام‌محور، token هش‌شده، bootstrap، read و ویرایش نام از صفحهٔ Profile؛ account وجود ندارد |
| Tasks | پیاده‌سازی‌شده | Task یک‌باره/تکرارشونده، TaskOccurrence، description، تاریخ و ساعت، Label، Subtask، progress، cascade completion، Inbox/Today/review، rollover، edit، uncomplete، archive/unarchive و soft-delete/Undo؛ فیلد `reminders` در create/update |
| Today | پیاده‌سازی‌شده | دو بخش ثابت Tasks و Habits امروز، گروه‌بندی قورباغه/مهم/عادی، Quick Add با accordion جزئیات، تعیین‌تکلیف روز قبل و Undo |
| Habits | پیاده‌سازی‌شده | Habit روزانه/روزهای منتخب، مقدار/حداقل با progress bar، HabitLog، streak، edit/archive، heatmap و فیلد یادآور |
| Profile panel | پیاده‌سازی‌شده | تغییر نام، زبان و تم، پنل اعلان‌ها، Backlog و Archive |
| Daily Journal | پایه پیاده‌سازی‌شده | یک note و چند photo برای هر روز؛ عکس با کنترل نوع/حجم و مالکیت Profile |
| Goals | پیاده‌سازی‌شده | Goal با موعد، اقدام‌های متصل، complete/reopen، حذف، عکس اختیاری و فیلد یادآور |
| Calendar History | پیاده‌سازی‌شده | تقویم جلالی با query بازه، فیلتر Task/Habit/Goal/Journal و detail کاملاً read-only |
| Media | پیاده‌سازی‌شده | اعتبارسنجی مشترک عکس برای Journal و Goal |
| Reports | پایه پیاده‌سازی‌شده | مرور هفتگی aggregate بدون analytics store |
| Notifications | پیاده‌سازی‌شده | settings، reminder rules، scheduled reminders، Web Push، scheduler، کارت درون‌اپ و PWA |
| Language/Theme | پایه پیاده‌سازی‌شده | catalog فارسی/انگلیسی، RTL/LTR و preference تم سیستم/روشن/تیره در device-local frontend |
| Database schema | پیاده‌سازی‌شده | migrationهای profiles تا notifications آماده‌اند |
