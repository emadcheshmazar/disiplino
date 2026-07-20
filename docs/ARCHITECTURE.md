# معماری نرم‌افزار — دیسیپلینو

## 1. هدف معماری

معماری باید محصولی سبک و قابل‌نگه‌داری بسازد که یک workflow روزانه‌ی شفاف دارد: Today برای اقدام، Calendar برای History و Inbox برای ثبتِ بدون برنامه. ساختار فنی نباید قابلیت‌های پیچیده‌تر از محصول را تحمیل کند.

- Frontend، API و database در کانتینرهای مستقل‌اند.
- داده با restart، `docker compose down` و deploy عادی پایدار می‌ماند.
- Task و Habit در data model جدا هستند اما در Today با یک قرارداد نمایشی یکپارچه نمایش داده می‌شوند.
- Calendar read-only است و مالک داده‌ی Task، Habit یا Journal نیست.
- کد feature-first، type-safe، SOLID و DRY است؛ abstraction تنها در مرز واقعی دامنه استفاده می‌شود.

## 2. پشته‌ی هدف

| لایه | انتخاب | علت |
| --- | --- | --- |
| Frontend | Next.js + React + TypeScript strict | تجربه‌ی mobile-first، PWA و type safety |
| UI | Tailwind CSS + کامپوننت‌های محلی کوچک | ظاهر آرام، کنترل کامل و خروجی سبک |
| فرم | React Hook Form + Zod | فرم‌های سریع و اعتبارسنجی روشن |
| داده‌ی کلاینت | TanStack Query | cache و mutation بدون global state سنگین |
| Backend | Python + FastAPI + Pydantic | API قراردادی و schemaهای type-safe |
| ORM/Migration | SQLAlchemy 2 + Alembic | مدل پایدار و migration نسخه‌دار |
| Database | PostgreSQL | منبع پایدار داده‌های کاربر و گزارش‌های کوتاه |
| عکس | volume پایدار محلی یا S3-compatible در production | جدایی فایل از عمر کانتینر |
| PWA | Web Manifest + Service Worker | نصب‌پذیری و cache کنترل‌شده |
| APK آینده | Capacitor | بسته‌بندی همان frontend |
| Redis | خارج از MVP | فقط در صورت نیاز اثبات‌شده به صف اعلان یا job پس‌زمینه |

نسخه‌های دقیق در فاز ۰ پس از بررسی سازگاری انتخاب و در lockfile ثبت می‌شوند.

## 3. نمای کلان

```mermaid
flowchart LR
  U["کاربر: وب / PWA / APK"] --> F["Next.js Frontend"]
  F -->|"HTTPS / REST"| A["FastAPI Backend"]
  A --> P[("PostgreSQL")]
  A --> M[("Media Volume / Object Storage")]
  A -. "فقط در صورت نیاز" .-> R[("Redis + Worker")]
  A --> N["Push / Local Notification"]
```

## 4. استقرار Docker و پایداری

`docker compose` در MVP سه سرویس دارد:

- `frontend`: Next.js و PWA
- `backend`: FastAPI و منطق محصول
- `db`: PostgreSQL

volumeهای دائمی:

- `postgres_data`: داده‌ی PostgreSQL
- `media_data`: عکس‌های Daily Journal در توسعه یا self-host

`redis` و `worker` تنها همراه یک use case مشخصِ اعلان پس‌زمینه اضافه می‌شوند. اجرای عادی، restart یا `docker compose down` نباید داده را پاک کند؛ حذف volume تنها با فرمان صریح و خارج از workflow عادی ممکن است.

## 5. مرزهای دامنه

هر ماژول Backend از مرز زیر پیروی می‌کند:

```text
API router → application use case → domain rule → repository port → infrastructure adapter
```

| ماژول | مالکیت | مرز مهم |
| --- | --- | --- |
| `tasks` | Task، Subtask، Label، Recurrence، TaskDayRecord و Inbox state | تنها محل create/edit/delete، بستن روز و تعیین‌تکلیف Task است |
| `habits` | Habit، HabitLog، مقدار، minimum و Streak | Task تولید یا کپی نمی‌کند |
| `today` | read model روز و Agenda Item | فقط composition خواندنی؛ مالک Task/Habit نیست |
| `calendar` | queryهای History ماه/روز | read-only؛ رویداد یا Task نمی‌سازد |
| `daily_journal` | DailyEntry و DailyPhoto | یک entry برای هر کاربر/روز |
| `goals` | Goal و اتصال اختیاری به یک recurring Task | به project/milestone تبدیل نمی‌شود |
| `reports` | query مرور هفتگی | فقط aggregate کوتاه، بدون analytics store |
| `notifications` | preference و dispatch یادآور | اعلان را بر اساس Task/Habit می‌فرستد، نه منطق جداگانه |
| `identity` | Profile ناشناس، token نصب و مهاجرت آینده به حساب واقعی | در MVP ثبت‌نام ندارد؛ فقط مالکیت داده‌ی همان نصب را مشخص می‌کند |

`Inbox` یک ماژول یا جدول مستقل نیست؛ query و stateی از Task است که TaskDayRecord فعال ندارد. این انتخاب، دو مدل Task و دو مسیر CRUD ایجاد نمی‌کند.

## 6. مدل داده‌ی MVP

| موجودیت | فیلدها و محدودیت‌های کلیدی |
| --- | --- |
| `Profile` | `id`، `display_name` و hash توکن ناشناس؛ مالک تمام داده‌های یک نصب |
| `Task` | title اجباری، `kind` و lifecycle status؛ description، priority، optional goal_id و recurrence metadata |
| `TaskDayRecord` | اتصال Task یک‌باره به یک تاریخ، status، snapshot پیشرفت و resolution؛ منبع History و باکس تعیین‌تکلیف روز قبل |
| `Subtask` | task_id، title، status، position |
| `Label` / `TaskLabel` | لیبل شخصی با نام/رنگ و اتصال چندبه‌چند فقط به Task |
| `RecurrenceRule` | برای Task template؛ daily یا selected weekdays، شروع و پایان اختیاری |
| `TaskOccurrence` | وضعیت رخداد recurrent در یک تاریخ؛ بدون تکثیر بی‌رویه‌ی Task |
| `Habit` | name، schedule، minimum_value، unit و reminder_time |
| `HabitLog` | habit_id، date، completion، value، timestamp؛ منبع streak و heatmap |
| `DailyEntry` | user_id، date، note؛ یکتا برای هر کاربر/روز |
| `DailyPhoto` | daily_entry_id، storage_key، metadata، created_at |
| `Goal` | title، target_date، status و optional recurring_task_id (حداکثر یک مورد) |
| `NotificationPreference` | اجازه، کانال و زمان‌های مجاز اعلان |

### پروفایل ناشناس و بدون ثبت‌نام

در اولین اجرا، frontend نام کاربر را به endpoint bootstrap می‌فرستد. Backend یک `Profile` با UUID و یک توکن تصادفیِ غیرقابل‌حدس می‌سازد و فقط hash توکن را نگه می‌دارد. raw token در storage امن مرورگر همان نصب می‌ماند و در هر درخواست به‌عنوان شناسه‌ی Profile ارسال می‌شود.

- نام کاربر هرگز شناسه یا مجوز دسترسی نیست.
- این token auth کامل یا تجربه‌ی چنددستگاهی نیست؛ فقط داده‌های نصب‌های مختلف را از هم جدا می‌کند.
- بدون ثبت‌نام، انتقال داده به دستگاه دیگر پشتیبانی نمی‌شود.
- در فاز بعدی، credential واقعی به Profile موجود متصل می‌شود تا داده‌ها بدون migration مخرب حفظ شوند.
- در MVP برای استقرار عمومی، این محدودیت باید صریحاً به کاربر اعلام شود؛ داده‌های حساس نباید به امنیت نام کاربر متکی باشند.

### ماشین حالت Task و invariantها

نوع Task فقط یکی از این دو است: `one_off` یا `recurring_template`. `Inbox`، `Today` و `review_pending` نوع نیستند؛ lifecycle state یک Task یک‌باره‌اند.

| نوع | وضعیت‌های معتبر | انتقال‌های مجاز |
| --- | --- | --- |
| `one_off` | `inbox`، `today_open`، `review_pending`، `completed`، `not_completed`، `not_needed`، `deleted` | مطابق جدول transition زیر |
| `recurring_template` | `active`، `ended`، `deleted` | `active → ended/deleted` فقط از امروز به بعد |
| `TaskOccurrence` | `open`، `completed`، `missed` | `open → completed/missed` |

| از | action | به | اثر روی `TaskDayRecord` |
| --- | --- | --- |
| `inbox` | `plan_today` | `today_open` | record باز برای امروز ساخته می‌شود |
| `today_open` | `complete` | `completed` | record امروز completed و snapshot نهایی می‌شود |
| `today_open` | بستن روز | `review_pending` | record امروز `closed_pending_review` می‌شود؛ record جدیدی ساخته نمی‌شود |
| `review_pending` | `move_to_today` | `today_open` | record گذشته `not_completed` نهایی و record جدید باز می‌شود |
| `review_pending` | `resolve(completed/not_completed/not_needed)` | وضعیت نهایی متناظر | record گذشته با همان resolution نهایی می‌شود |
| `inbox` / `today_open` / `review_pending` | `delete` | `deleted` | حذف نرم برای Undo؛ سپس از queryهای معمول پنهان می‌شود |

Invariantهای لازم:

- یک Task یک‌باره در هر لحظه فقط یک lifecycle state دارد و حداکثر یک TaskDayRecord باز دارد.
- `Calendar History` فقط snapshot و resolution را می‌خواند و mutation ایجاد نمی‌کند.
- در `move_to_today`، ساب‌تسک‌های باز Task باقی می‌مانند؛ snapshot روز قبل تغییر نمی‌کند.
- `completed`، `not_completed` و `not_needed` نهایی‌اند و فقط با ساخت Task جدید کار تازه آغاز می‌شود.
- رخداد recurring و Habit هیچ‌گاه `review_pending` نمی‌شوند.

تمام transitionها در یک use case/domain service Backend اعتبارسنجی می‌شوند؛ frontend فقط action می‌فرستد و منبع حقیقت نیست.

### Agenda Item مشترک

API Today یک `AgendaItem` خواندنی برمی‌گرداند تا Task و Habit در UI کنار هم باشند:

- Task completion به `Task` یا `TaskOccurrence` می‌رود.
- Habit completion/value به `HabitLog` می‌رود.
- Daily Journal و Goal Progress بخش‌های جداگانه‌ی Today هستند و Agenda Item نیستند.

## 7. قرارداد API و type safety

- FastAPI/OpenAPI منبع قرارداد API است.
- Pydantic schemaها قرارداد HTTP هستند؛ ORM model هرگز مستقیم پاسخ API نمی‌شود.
- Typeهای client TypeScript از OpenAPI تولید یا به‌صورت کنترل‌شده با آن همگام می‌شوند؛ DTO تکراری دستی نمی‌سازیم.
- TypeScript `strict: true`، type hint کامل Python و static check در quality gate اجرا می‌شوند.
- Calendar و Reports فقط endpointهای query دارند؛ mutationهای Task/Habit/Journal در endpoint مالک همان داده انجام می‌شود.
- APIهای اولیه‌ی Profile: `POST /profiles/bootstrap`، `GET /profiles/me` و `PATCH /profiles/me`؛ هیچ endpoint ثبت‌نام یا login در MVP نیست.
- transitionهای Task باید action-based و server-validated باشند؛ مانند `plan_today`، `complete`، `move_to_today`، `resolve` و `delete`، نه تغییر مستقیم enum از سمت client.

## 8. اصول کد و UX در لایه‌ی فنی

- Router منطق کسب‌وکار ندارد؛ repository قانون دامنه ندارد؛ pageهای Next فقط composition و route هستند.
- قانون completion ساب‌تسک، recurrence و streak تنها یک منبع معتبر دارند.
- Today، Calendar و Reports به read model/API وابسته‌اند، نه به query مستقیم جدول‌های دیگر.
- فرم Task در Today و Inbox یک component و یک contract مشترک دارد؛ تنها default placement متفاوت است.
- mutation روی Calendar ممنوع است؛ History UI باید از نظر فنی read-only باقی بماند.
- تمام surfaceهای frontend باید RTL-first، mobile-first و دارای target لمسی حداقل `44×44px` باشند؛ `UX-FOUNDATIONS.md` قرارداد UX مرجع است.
- تاریخ نمایش‌داده‌شده برای کاربر جلالی/فارسی است؛ timezone کاربر در مرز API برای Today، بستن روز و History اعمال می‌شود.
- reduced motion، keyboard navigation، screen-reader label و کنتراست WCAG AA بخشی از definition of done کامپوننت‌های مشترک‌اند.
- رنگ، spacing، radius، elevation و تم روشن/تیره با semantic design token در frontend تعریف می‌شوند؛ انتخاب اولیه‌ی تم از `prefers-color-scheme` است و نباید منطق یا route جدیدی بسازد.

## 9. امنیت و حریم خصوصی پایه

- هر query و mutation به کاربر فعال محدود می‌شود.
- عکس‌ها با storage key غیرقابل حدس ذخیره و پس از بررسی مالکیت ارائه می‌شوند.
- upload از نظر اندازه، MIME type و محتوای تصویر اعتبارسنجی می‌شود.
- secretها فقط از environment variable می‌آیند و هیچ‌گاه در Git ثبت نمی‌شوند.

## 10. تست و کنترل کیفیت هدف

- Backend: unit test قوانین Task/Habit، integration test برای API و Postgres
- Frontend: component test برای Today و فرم Task، E2E برای جریان روزانه
- quality gate: format، lint، type check و test در CI
- E2Eهای ضروری: quick add زیر پنج ثانیه، Inbox-to-Today، بستن تسک ناتمام با حفظ History، bottom sheet تعیین‌تکلیف (انتقال/وضعیت/حذف)، subtask completion، recurring occurrence، habit log/value، Daily Journal، Calendar History، Goal progress و weekly report

## 11. تصمیم‌های باز فاز ۰

- provider دقیق push notification و نیاز واقعی به Redis/worker
- محدودیت حجم/فرمت Daily Photo
- زمان و روش اتصال Profile ناشناس به account واقعی پس از MVP
