# ساختار برنامه‌ریزی‌شده‌ی پروژه

این ساختار هدف فاز ۰ و فازهای بعدی است. بخشی از مسیرها اکنون ایجاد شده‌اند؛ برای فهرست دقیق فایل‌های موجود، `CURRENT-STRUCTURE.md` را بخوانید.

```text
C:\emad\disiplino\
├── docs/                              # اسناد مرجع، وضعیت، تصمیم‌ها و تاریخچه
│   └── codebase-map/                   # راهنمای یافتن فایل‌ها و ماژول‌ها
├── frontend/                           # Next.js + TypeScript
│   ├── src/
│   │   ├── app/                        # routeها: onboarding, today, calendar, inbox, goals, reports, more
│   │   ├── features/
│   │   │   ├── tasks/                  # فرم مشترک Task، card، subtask و review روز قبل
│   │   │   ├── today/                  # composition اجرای روز، Agenda و باکس تعیین‌تکلیف
│   │   │   ├── onboarding/             # دریافت نام و bootstrap پروفایل ناشناس
│   │   │   ├── inbox/                  # query و triage Taskهای unplanned
│   │   │   ├── habits/                 # تنظیم Habit در sheet و ثبت روزانه
│   │   │   ├── calendar/               # History خواندنی روز/ماه
│   │   │   ├── daily-journal/          # note و photo امروز
│   │   │   ├── goals/                  # Goal سبک با موعد، عکس و اقدام‌های متصل
│   │   │   ├── reports/                # مرور هفتگی
│   │   │   ├── notifications/          # push client، SW bridge، reminder-field و کارت درون‌اپ
│   │   │   └── settings/               # labels، settings و about
│   │   ├── components/                 # primitiveهای UI مشترک و کوچک
│   │   ├── lib/                        # API client، utility و config
│   │   └── types/                      # typeهای API تولیدشده/مشترک
│   ├── public/                         # manifest، sw.js، icon و assetهای PWA
│   ├── tests/                          # frontend/component/E2E tests
│   ├── Dockerfile
│   └── package.json
├── backend/                            # FastAPI + Python
│   ├── app/
│   │   ├── api/                        # routerها، dependencyها و HTTP schemaها
│   │   ├── modules/
│   │   │   ├── tasks/                  # شامل lifecycle، inbox state، TaskOccurrence و بستن روز
│   │   │   ├── habits/
│   │   │   ├── today/                  # read model Agenda
│   │   │   ├── calendar/               # read-only History query
│   │   │   ├── daily_journal/
│   │   │   ├── goals/
│   │   │   ├── reports/
│   │   │   ├── notifications/
│   │   │   └── identity/               # Profile ناشناس و اتصال آینده به account
│   │   ├── core/                       # config، database، logging و security
│   │   └── main.py                     # entry point FastAPI
│   ├── migrations/                     # Alembic migrationها
│   ├── tests/                          # unit و integration tests
│   ├── Dockerfile
│   └── pyproject.toml
├── infra/                              # config غیرمحرمانه و نمونه env
├── docker-compose.yml                  # frontend/backend/db و volumeها
├── .env.example                        # متغیرهای نمونه، بدون secret
└── README.md                           # راهنمای اجرا پس از فاز ۰
```

## مرزهای مهم ساختار

| مفهوم | مسیر مالک | قاعده |
| --- | --- | --- |
| Task form | `frontend/src/features/tasks` | Today و Inbox از یک فرم استفاده می‌کنند |
| Inbox | Task query/state | جدول یا CRUD مستقل ندارد |
| Today | `features/today` / `modules/today` | composition روز است، مالک داده نیست |
| Calendar | `features/calendar` / `modules/calendar` | فقط History، بدون mutation |
| Daily Journal | `features/daily-journal` / `modules/daily_journal` | Note و Photos یک feature و یک Daily Entry هستند |
| Goal | `features/goals` / `modules/goals` | یک Goal، حداکثر یک recurring task متصل |
| Notifications | `features/notifications` / `modules/notifications` | یادآور داخل فرم آیتم؛ Web Push امروز، FCM/APNs در فاز Capacitor |
| PWA | `frontend/public` | manifest + SW دست‌نویس؛ بدون workbox چون `output: "export"` است |

تفاوت با واقعیت فعلی: ناوبری واقعی Today/Habits/Goals/Calendar/Profile است نه routeهای جداگانهٔ Next؛ Inbox به‌عنوان Backlog در Profile دیده می‌شود. پس از ساخت هر مسیر واقعی، `CURRENT-STRUCTURE.md` مرجع قطعی است.
