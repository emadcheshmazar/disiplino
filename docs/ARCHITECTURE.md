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
| PWA | Web Manifest + Service Worker | نصب‌پذیری، precache شل و push |
| دادهٔ کلاینت آفلاین | Dexie (`disiplino-domain`) + outbox | منبع حقیقت زمان اجرا روی دستگاه؛ sync با سرور |
| i18n و theme | catalog محلی frontend + preference دستگاه | پشتیبانی فارسی RTL و انگلیسی LTR بدون ترجمه‌کردن داده‌ی کاربر |
| APK | Capacitor Android (`webDir: out`) | همان static export داخل WebView؛ FCM برای push نیتیو |
| Chrome Extension | Manifest V3 popup سبک (`frontend/extension`) | ورود با همان حساب، Today + ساخت تسک، REST مستقیم به API؛ سینک از طریق سرور با وب/APK |
| Redis | خارج از MVP | فقط در صورت نیاز اثبات‌شده به صف اعلان یا job پس‌زمینه |

نسخه‌های دقیق در فاز ۰ پس از بررسی سازگاری انتخاب و در lockfile ثبت می‌شوند.

## 3. نمای کلان

```mermaid
flowchart LR
  U["کاربر: وب / PWA / APK"] --> F["Next.js Frontend"]
  E["Chrome Extension popup"] -->|"HTTPS / REST"| A["FastAPI Backend"]
  F -->|"HTTPS / REST"| A
  A --> P[("PostgreSQL")]
  A --> M[("Media Volume / Object Storage")]
  A -. "فقط در صورت نیاز" .-> R[("Redis + Worker")]
  A --> N["Push / Local Notification"]
```

## 4. استقرار Docker و پایداری

`docker compose` در MVP سه سرویس دارد:

- `frontend`: Next.js/PWA (روی `app.disciplino.ir`) به‌همراه لندینگ استاتیک (`frontend/landing` روی `disciplino.ir`)؛ اکستنشن کروم بستهٔ جدا در `frontend/extension`
- `backend`: FastAPI و منطق محصول
- `db`: PostgreSQL

دامنه‌ها: لندینگ و دانلود روی `disciplino.ir`؛ وب‌اپ روی `app.disciplino.ir`؛ جزئیات در `docs/LANDING.md`.

volumeهای دائمی:

- `postgres_data`: داده‌ی PostgreSQL
- `media_data`: عکس‌های Daily Journal در توسعه یا self-host

`redis` و `worker` تنها همراه یک use case مشخصِ اعلان پس‌زمینه اضافه می‌شوند. اجرای عادی، restart یا `docker compose down` نباید داده را پاک کند؛ حذف volume تنها با فرمان صریح و خارج از workflow عادی ممکن است.

در container بک‌اند، `alembic upgrade head` پیش از شروع Uvicorn اجرا می‌شود؛ بنابراین schemaهای نسخه‌دار قبل از پاسخ‌گویی API به‌روز هستند. Compose برای شروع backend منتظر healthcheck PostgreSQL و برای شروع frontend منتظر health endpoint backend می‌ماند.

## 5. مرزهای دامنه

هر ماژول Backend از مرز زیر پیروی می‌کند:

```text
API router → application use case → domain rule → repository port → infrastructure adapter
```

| ماژول | مالکیت | مرز مهم |
| --- | --- | --- |
| `tasks` | Task، Subtask، Label، Recurrence، TaskOccurrence و Inbox state | تنها محل create/edit/delete، بستن روز و تعیین‌تکلیف Task است |
| `habits` | Habit، HabitLog، مقدار، minimum و Streak | Task تولید یا کپی نمی‌کند |
| `today` | read model روز و Agenda Item | فقط composition خواندنی؛ مالک Task/Habit نیست |
| `calendar` | queryهای History ماه/روز | read-only؛ رویداد یا Task نمی‌سازد |
| `daily_journal` | DailyEntry و DailyPhoto | یک entry برای هر کاربر/روز |
| `goals` | Goal، عکس اختیاری آن و reference اختیاری به Task/Habitهای موجود | به project/milestone تبدیل نمی‌شود |
| `media` | اعتبارسنجی و decode کردن data URL عکس | ذخیره‌سازی و مالکیت فایل با ماژول صاحب داده است |
| `reports` | query مرور هفتگی | فقط aggregate کوتاه، بدون analytics store |
| `notifications` | settings، reminder rules، scheduled reminders، push subscriptions و dispatch | یادآور را از لنگر Task/Habit/Goal می‌سازد؛ متن ترجمه‌شده نمی‌سازد |
| `feedback` | FeatureRequest عمومی از لندینگ | بدون auth؛ فقط intake |
| `identity` | Profile ناشناس، token نصب و مهاجرت آینده به حساب واقعی | در MVP ثبت‌نام ندارد؛ فقط مالکیت داده‌ی همان نصب را مشخص می‌کند |

`Inbox` یک ماژول یا جدول مستقل نیست؛ query و stateی از Task است که TaskOccurrence فعال ندارد. این انتخاب، دو مدل Task و دو مسیر CRUD ایجاد نمی‌کند.

در فاز ۱، Task یک‌باره، description، Label و Subtask در یک ماژول و یک فرم مشترک پیاده‌سازی شده‌اند. در فاز recurrence، `TaskOccurrence` منبع اجرای روزانه شد: ساخت برای Today یا Inbox، queryهای Today/Inbox، انتقال Inbox یا review به Today، تکمیل، rollover، resolution، ویرایش و حذف نرم، همگی action-based باقی مانده‌اند.

در فاز ۲، `habits`، `daily_journal` و `calendar` پیاده‌سازی شده‌اند. Habit تنها الگو و `HabitLog` تنها ثبت روزانه را مالک است؛ Today occurrence را query می‌کند و هرگز Task تولید نمی‌کند. عادت فعال از Today ویرایش یا غیرفعال می‌شود و heatmap ۲۸روزه فقط query همان HabitLog است. Daily Journal برای هر Profile/روز حداکثر یک `DailyEntry` دارد و photoها metadata در database و محتوای واقعی در `MEDIA_ROOT` نگه‌داری می‌شوند. نام فایل از UUID تولید می‌شود، read/delete پس از کنترل مالکیت Profile انجام می‌شود و تنها JPEG/PNG/WebP تا ۵MB با signature معتبر پذیرفته می‌شوند. `calendar` service فقط TaskOccurrence، Habit/HabitLog، DailyEntry/DailyPhoto و Goalهای موعددار را برای بازه، ماه یا روز query می‌کند؛ برای حفظ تاریخ، Habit غیرفعال‌شده نیز در پاسخ گذشته باقی می‌ماند. occurrence تنها وقتی ساخته می‌شود که روزی در Today باز شود، پس Calendar علاوه بر رخدادهای ثبت‌شده، روزهای Task تکرارشونده را از خود قاعدهٔ تکرار هم محاسبه می‌کند — دقیقاً همان‌طور که برای Habit انجام می‌دهد. این ورودی‌های محاسبه‌شده با `is_planned` علامت می‌خورند تا با History اشتباه گرفته نشوند، فقط داخل بازهٔ `recurrence_start` تا `recurrence_end` ساخته می‌شوند و روزی که occurrence واقعی دارد را جایگزین نمی‌کنند. Calendar همچنان read-only است و هیچ occurrence نمی‌سازد.

در فاز بعد، اعتبارسنجی عکس در ماژول مشترک `media` جمع شد تا `daily_journal` و `goals` یک قرارداد داشته باشند: بررسی MIME type، سقف ۵MB و signature واقعی فایل. هر ماژول همچنان مالک storage key، مسیر فایل و کنترل مالکیت Profile خودش است. سرویس Goal پس از هر تغییر، flush می‌کند و همان Goal را با `selectinload` دوباره می‌خواند تا هم relationship اقدام‌ها و هم مقدار `updated_at` که سرور تولید می‌کند برای serialization بارگذاری‌شده باشند؛ `refresh` یا خواندن attribute پس از flush این مقادیر را expire می‌کرد و در async context به lazy load و خطا می‌خورد.

`updated_at` هر Goal بخشی از قرارداد API است، نه فقط metadata: frontend عکس Goal را با کلید `id + updated_at` cache می‌کند، پس هر تغییر Goal به‌طور طبیعی cache را باطل می‌کند. بایت عکس به‌جای object URL به data URL تبدیل می‌شود تا طول عمرش به lifecycle کامپوننت وابسته نباشد.

## 6. مدل داده‌ی MVP

| موجودیت | فیلدها و محدودیت‌های کلیدی |
| --- | --- |
| `Profile` | `id`، `display_name` و hash توکن ناشناس؛ مالک تمام داده‌های یک نصب |
| `Task` | title اجباری، `kind` و lifecycle status؛ description، priority، due_time، recurrence metadata و `archived_at` (index‌دار) |
| `TaskOccurrence` | رخداد برنامه‌ریزی‌شده یا carry-over یک Task در یک تاریخ، status و resolution؛ منبع History و باکس تعیین‌تکلیف روز قبل |
| `Subtask` | task_id، title، position، completed_at؛ ترتیب checklist و progress از همین داده محاسبه می‌شود |
| `Label` / `TaskLabel` | لیبل شخصی با نام/رنگ و اتصال چندبه‌چند فقط به Task؛ حذف Label فقط اتصال‌ها را پاک می‌کند |
| `RecurrenceRule` | برای Task template؛ daily یا selected weekdays، شروع و پایان اختیاری |
| `Habit` | name، schedule، minimum_value، unit؛ یادآور جداگانه ندارد و از `reminder_rules` می‌آید |
| `HabitLog` | habit_id، date، completion، value، timestamp؛ منبع streak و heatmap |
| `DailyEntry` | user_id، date، note؛ یکتا برای هر کاربر/روز |
| `DailyPhoto` | daily_entry_id، storage_key، metadata، created_at |
| `Goal` | title، target_date، status، عکس اختیاری (`image_storage_key` و `image_content_type`) و optional recurring_task_id (حداکثر یک مورد) |
| `NotificationSettings` | یک‌به‌یک با Profile: timezone، day_end_time، push_enabled، پیش‌فرض offsetهای Task/Habit/Goal و locale |
| `ReminderRule` | دقیقاً یکی از task_id/habit_id/goal_id، offset_minutes، is_enabled؛ حداکثر پنج قانون برای هر آیتم |
| `ScheduledReminder` | نمونهٔ زمان‌بندی‌شدهٔ یک قانون برای یک روز محلی؛ fire_at UTC، status و acknowledged_at |
| `PushSubscription` | provider (`web_push` امروز؛ `fcm`/`apns` برای فاز Capacitor)، endpoint و کلیدهای web push |

### پروفایل ناشناس و بدون ثبت‌نام

در اولین اجرا، frontend نام کاربر را به endpoint bootstrap می‌فرستد. Backend یک `Profile` با UUID و یک توکن تصادفیِ غیرقابل‌حدس می‌سازد و فقط hash توکن را نگه می‌دارد. raw token فقط یک‌بار در پاسخ bootstrap برمی‌گردد، سپس در `localStorage` همان نصب می‌ماند و در هر درخواست در header `X-Disiplino-Profile-Token` ارسال می‌شود.

- نام کاربر هرگز شناسه یا مجوز دسترسی نیست.
- این token auth کامل یا تجربه‌ی چنددستگاهی نیست؛ فقط داده‌های نصب‌های مختلف را از هم جدا می‌کند.
- token نباید log شود یا پس از bootstrap در پاسخ API دیگری برگردد. `localStorage` به‌معنای امنیت account نیست؛ این MVP برای داده‌های بسیار حساس یا استقرار عمومیِ بدون account ادعای حفاظت سطح‌بالا ندارد.
- بدون ثبت‌نام، انتقال داده به دستگاه دیگر پشتیبانی نمی‌شود.
- در فاز بعدی، credential واقعی به Profile موجود متصل می‌شود تا داده‌ها بدون migration مخرب حفظ شوند.
- در MVP برای استقرار عمومی، این محدودیت باید صریحاً به کاربر اعلام شود؛ داده‌های حساس نباید به امنیت نام کاربر متکی باشند.

### ماشین حالت Task و invariantها

نوع Task فقط یکی از این دو است: `one_off` یا `recurring_template`. `Inbox`، `Today` و `review_pending` نوع نیستند؛ lifecycle state یک Task یک‌باره‌اند.

| نوع | وضعیت‌های معتبر | انتقال‌های مجاز |
| --- | --- | --- |
| `one_off` | `inbox`، `today_open`، `review_pending`، `completed`، `not_completed`، `not_needed`، `deleted` | مطابق جدول transition زیر |
| `recurring_template` | `active`، `ended`، `deleted` | `active → ended/deleted` فقط از امروز به بعد |
| `TaskOccurrence` | `open`، `completed`، `closed_pending_review`، `not_completed`، `not_needed` | `open → completed/closed_pending_review/not_needed`، `completed → open` و `closed_pending_review → completed/not_completed/not_needed` |

| از | action | به | اثر روی `TaskOccurrence` |
| --- | --- | --- |
| `inbox` | `plan_today` | `today_open` | occurrence برنامه‌ریزی‌شده برای امروز ساخته می‌شود |
| `today_open` | `complete` | `completed` | occurrence همان روز completed و snapshot نهایی می‌شود |
| `completed` | `uncomplete` | `today_open` | occurrence completed دوباره `open` می‌شود؛ occurrence جدیدی ساخته نمی‌شود |
| `today_open` | بستن روز | `review_pending` | occurrence باز `closed_pending_review` می‌شود؛ occurrence جدیدی ساخته نمی‌شود |
| `review_pending` | `move_to_today` | `today_open` | occurrence گذشته `not_completed` نهایی و occurrence تازه‌ی carry-over باز می‌شود |
| `review_pending` | `resolve(completed/not_completed/not_needed)` | وضعیت نهایی متناظر | occurrence گذشته با همان resolution نهایی می‌شود |
| `inbox` / `today_open` / `review_pending` | `delete` | `deleted` | حذف نرم برای Undo؛ سپس از queryهای معمول پنهان می‌شود |
| هر وضعیت غیرنهاییِ Task | `archive` | همان وضعیت با `archived_at` | هر occurrence باز `not_needed` بسته می‌شود؛ occurrence تازه ساخته نمی‌شود |
| Task آرشیوشده | `unarchive` | `inbox` برای one-off، وضعیت قبلی برای recurring | occurrence بسته‌شده تغییر نمی‌کند؛ recurring از `recurrence_start` دوباره روز می‌سازد |

Invariantهای لازم:

- یک Task یک‌باره در هر لحظه فقط یک lifecycle state دارد؛ وضعیت روز از TaskOccurrence خوانده می‌شود.
- `Calendar History` فقط snapshot و resolution را می‌خواند و mutation ایجاد نمی‌کند.
- در `move_to_today`، ساب‌تسک‌های باز Task باقی می‌مانند؛ snapshot روز قبل تغییر نمی‌کند.
- `not_completed` و `not_needed` نهایی‌اند و فقط با ساخت Task جدید کار تازه آغاز می‌شود؛ `completed` با action `uncomplete` به `today_open` همان occurrence بازمی‌گردد.
- occurrence recurring مانند occurrence one-off می‌تواند `closed_pending_review` شود؛ Habit هیچ‌گاه در این lifecycle نیست.
- `archived_at` یک status نیست بلکه یک filter است: Task آرشیوشده از Inbox، Today، مرور روز قبل و materialize شدن recurring حذف می‌شود و فقط در query آرشیو دیده می‌شود. آرشیو با حذف نرم یکی نیست؛ حذف Undo کوتاه‌مدت دارد و آرشیو دائمی و بازگشت‌پذیر است.

Transitionهای Task در Backend اعتبارسنجی می‌شوند و همان قواعد در TypeScript برای کار آفلاین پورت شده‌اند. قرارداد منبع حقیقت: **IndexedDB منبع حقیقت زمان اجرا برای همان دستگاه است؛ سرور منبع حقیقت ماندگار و داور نهایی است.** کلاینت mutation را محلی اعمال و در outbox می‌گذارد؛ پس از sync، اگر سرور رد کرد، وضعیت سرور پذیرفته می‌شود. fire یادآور (Web Push / FCM) عمداً سمت سرور می‌ماند.

### Agenda Item مشترک

API Today یک `AgendaItem` خواندنی برمی‌گرداند تا Task و Habit در UI کنار هم باشند:

- Task completion به `Task` یا `TaskOccurrence` می‌رود.
- Habit completion/value به `HabitLog` می‌رود.
- Daily Journal و Goal بخش Today نیستند و Agenda Item هم نیستند؛ هرکدام مقصد مستقل خود را دارند.

## 7. قرارداد API و type safety

- FastAPI/OpenAPI منبع قرارداد API است.
- Pydantic schemaها قرارداد HTTP هستند؛ ORM model هرگز مستقیم پاسخ API نمی‌شود.
- Typeهای client TypeScript از OpenAPI تولید یا به‌صورت کنترل‌شده با آن همگام می‌شوند؛ DTO تکراری دستی نمی‌سازیم.
- TypeScript `strict: true`، type hint کامل Python و static check در quality gate اجرا می‌شوند.
- Calendar و Reports فقط endpointهای query دارند؛ mutationهای Task/Habit/Journal در endpoint مالک همان داده انجام می‌شود.
- APIهای اولیه‌ی Profile: `POST /profiles/bootstrap`، `GET /profiles/me` و `PATCH /profiles/me`؛ endpointهای `me` به header `X-Disiplino-Profile-Token` نیاز دارند و هیچ endpoint ثبت‌نام یا login در MVP نیست.
- APIهای Task همگی Profile-scoped هستند: actionهای lifecycle شامل `POST /tasks/rollover`، `POST /tasks/{id}/plan-today`، `POST /tasks/{id}/complete`، `POST /tasks/{id}/uncomplete`، `POST /tasks/{id}/resolve`، `POST /tasks/{id}/archive`، `POST /tasks/{id}/unarchive` و `POST /tasks/{id}/undo-delete` هستند و `GET /tasks/archived` فقط Taskهای آرشیوشده را می‌دهد. `POST/PATCH /tasks` و مسیرهای `/tasks/{id}/subtasks` فقط details/checklist را تغییر می‌دهند و status enum را مستقیم نمی‌پذیرند. `POST /tasks` با `placement=today` یک `day` می‌گیرد که می‌تواند تاریخ آینده باشد؛ در این حالت occurrence برای همان روز ساخته می‌شود و Task تا رسیدن آن روز در Today دیده نمی‌شود. برای recurrence، `day` نقش `recurrence_start` را دارد و occurrence اولیه فقط وقتی ساخته می‌شود که همان روز در برنامه باشد. API Label در `/labels` است و همواره به Profile فعال محدود می‌شود. Frontend تاریخ محلی را به‌صورت ISO date می‌فرستد.
- API Habit شامل `GET /habits`، `GET /habits/today`، `POST/PATCH /habits`، `DELETE /habits/{id}`، `GET /habits/{id}/heatmap` و `POST /habits/{id}/log` است؛ backend برنامهٔ روز را validate، مقدار Habit را در همان `HabitLog` ثبت و streak را محاسبه می‌کند. archive فقط `is_active` را خاموش می‌کند تا History حفظ شود. API Daily Journal شامل `GET/PATCH /daily-entries/{day}` و مسیرهای عکس است. عکس در client به data URL تبدیل می‌شود، در backend محدودیت و signature بررسی می‌شود و فقط metadata پاسخ JSON می‌گیرد؛ file با header Profile جداگانه خوانده می‌شود. API Calendar شامل فقط `GET /calendar/month`، `GET /calendar/range` و `GET /calendar/days/{day}` است و هیچ endpoint mutation ندارد. `range` برای ماه جلالی لازم است، چون هر ماه جلالی روی دو ماه میلادی می‌افتد؛ backend طول بازه را محدود می‌کند تا query سنگین نشود. تبدیل و نمایش جلالی کامل در frontend انجام می‌شود و API فقط ISO date برمی‌گرداند. API Goal شامل `GET/POST /goals`، `PATCH /goals/{id}`، `POST /goals/{id}/complete`، `POST /goals/{id}/reopen`، `DELETE /goals/{id}` و مسیرهای عکس (`PUT`/`GET`/`DELETE /goals/{id}/image`) است؛ عکس Goal همان قرارداد Daily Photo را دارد: data URL در client، اعتبارسنجی مشترک در `media`، فایل در `MEDIA_ROOT` و metadata در پاسخ JSON.
- API Notifications زیر `/notifications` است: settings، VAPID public key، subscriptions، test، due، acknowledge و disable-rule. قوانین یادآور endpoint جدا ندارند و داخل payload ساخت/ویرایش Task/Habit/Goal به‌صورت `reminders` می‌آیند. هماهنگی دو سرویس در لایهٔ route انجام می‌شود تا ماژول‌های آیتم به `notifications` وابسته نشوند.
- transitionهای Task باید action-based و server-validated باشند؛ مانند `plan_today`، `complete`، `move_to_today`، `resolve` و `delete`، نه تغییر مستقیم enum از سمت client.
- فهرست method مجاز در CORS از schema OpenAPI مشتق می‌شود، نه از یک لیست دستی. method جانمانده فقط در preflight مرورگر شکست می‌خورد، پس تست سمت سرور و curl سبز می‌مانند در حالی که قابلیت برای همهٔ کاربران خراب است؛ `tests/test_cors.py` این پوشش را تضمین می‌کند.

## 8. اصول کد و UX در لایه‌ی فنی

- Router منطق کسب‌وکار ندارد؛ repository قانون دامنه ندارد؛ pageهای Next فقط composition و route هستند.
- قانون completion ساب‌تسک، recurrence و streak تنها یک منبع معتبر دارند.
- Today، Calendar و Reports به read model/API وابسته‌اند، نه به query مستقیم جدول‌های دیگر.
- فرم Task در Today و Inbox یک component و یک contract مشترک دارد؛ تنها default placement متفاوت است.
- mutation روی Calendar ممنوع است؛ History UI باید از نظر فنی read-only باقی بماند.
- تمام surfaceهای frontend باید RTL-first، mobile-first و دارای target لمسی حداقل `44×44px` باشند؛ `UX-FOUNDATIONS.md` قرارداد UX مرجع است.
- تاریخ نمایش‌داده‌شده برای کاربر جلالی/فارسی است؛ timezone و day_end_time در `NotificationSettings` نگه داشته می‌شوند و materializer یادآور لنگرها را در همان timezone می‌سازد.
- PWA با `manifest.webmanifest` و Service Worker دست‌نویس (`public/sw.js`) نصب‌پذیر است: پس از static build، `prepare-pwa.mjs` همهٔ chunkهای runtime را کشف و با hash محتوا داخل SW تزریق می‌کند؛ navigation fallback، push و صف کنش آفلاین نیز در همان SW هستند. بک‌اند payload ساختاریافته می‌فرستد و SW متن fa/en را از catalog خودش می‌سازد؛ token، locale و apiBaseUrl از IndexedDB جداگانهٔ `disiplino-sw` خوانده می‌شوند (هرگز با `disiplino-domain` قاطی نشود).
- Frontend با `output: "export"` ساخته می‌شود و در Docker با nginx سرو می‌گردد؛ Capacitor همان `out/` را در WebView اندروید بسته‌بندی می‌کند (`npm run build:mobile`). build افزونه نیز همین خروجی را کپی می‌کند، bootstrapهای inline تولیدشده توسط Next را برای CSP افزونه externalize می‌کند و Manifest V3/ZIP می‌سازد.
- همگام‌سازی: `GET /sync/snapshot` برای pull؛ push از replay outbox روی endpointهای موجود. createها UUID کلاینت و idempotency می‌پذیرند؛ tombstone روی labels/subtasks/goal_actions/habit_logs حذف آفلاین را پایدار می‌کند.
- Auth: Profile ناشناس با توکن نصب همچنان پایه است؛ `POST /auth/register|login|refresh` حساب ایمیل/پسورد و JWT اختیاری اضافه می‌کند و می‌تواند Profile موجود را بدون migration مخرب وصل کند.
- Scheduler یادآور درون‌فرایندی در lifespan FastAPI با tick حدود ۶۰ ثانیه اجرا می‌شود (`enable_reminder_scheduler`). Materializer پنجرهٔ ۴۸ساعته را upsert می‌کند و Dispatcher با claim اتمیک ارسال می‌کند. `CompositePushSender` بین Web Push (`pywebpush`/VAPID) و FCM HTTP v1 انتخاب می‌کند. بدون VAPID/FCM اپ بالا می‌آید ولی فقط کارت درون‌اپ کار می‌کند.
- reduced motion، keyboard navigation، screen-reader label و کنتراست WCAG AA بخشی از definition of done کامپوننت‌های مشترک‌اند.
- رنگ، spacing، radius، elevation و تم روشن/تیره با semantic design token در frontend تعریف می‌شوند؛ انتخاب اولیه‌ی تم از `prefers-color-scheme` است و نباید منطق یا route جدیدی بسازد.
- UI frontend فقط دو locale `fa` و `en` را ارائه می‌کند. locale فعال `lang` و `dir` ریشه را تعیین می‌کند؛ کامپوننت‌ها از CSS logical properties استفاده می‌کنند. تاریخ/عدد در client format می‌شوند و API فقط ISO/date valueهای language-neutral بازمی‌گرداند.
- ترجیح language و theme در MVP device-local است تا بدون افزودن مسئولیت جدید به Profile کار کند. themeهای `system`، `light` و `dark` روی `data-theme` ریشه اعمال می‌شوند؛ catalog ترجمه تنها متن‌های UI را پوشش می‌دهد، نه داده‌های ثبت‌شده‌ی کاربر.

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

## پیاده‌سازی Goal و recurrence

- `goals` فقط title، target date، completion، عکس اختیاری و reference اختیاری به یک Task یا Habit را نگه می‌دارد. `show_on_today` در سطح داده باقی مانده اما UI آن را نشان نمی‌دهد و همیشه `true` می‌فرستد، چون Today ساختار ثابت دو‌بخشی دارد و Goal صفحهٔ خودش را دارد.
- recurring Task در ماژول `tasks` با template و `TaskOccurrence`های روزانه پیاده‌سازی می‌شود. هر occurrence باز، همانند one-off، می‌تواند به review برود؛ خود template هرگز carry-over یا review نمی‌شود.
- `GET /reports/weekly` فقط aggregate هفت‌روزهٔ Task، HabitLog و Daily Journal است و store تحلیلی یا dashboard ایجاد نمی‌کند.
- Task occurrenceهای باز در پایان روز به `review_pending` همان occurrence منتقل می‌شوند، نه به template. resolve آن occurrence فقط می‌تواند carry-over Today، completed یا not-needed باشد. برای recurring Task، carry-over نباید occurrence زمان‌بندی‌شدهٔ روز جدید را جایگزین یا تغییر دهد؛ این نیازمند مدل occurrence مستقل از Task template است.
- Habit در rollover هیچ transitionی ندارد؛ نبودن completion در `HabitLog` تنها منبع نمایش missed day در heatmap و dashboard Habits است.

## الحاقیهٔ اجرایی ۲۲ ژوئیهٔ ۲۰۲۶ — TaskOccurrence

`TaskDayRecord` جدول legacy است و فقط برای migration تاریخی نگه‌داری می‌شود. کدهای جدید Calendar، Reports و Task lifecycle از `task_occurrences` می‌خوانند. هر occurrence دارای `task_id`، `profile_id`، `day`، `occurrence_type` (`scheduled` یا `carry_over`)، `source_occurrence_id`، `status` و timestamps است.

این جداسازی به سرویس اجازه می‌دهد یک carry-over را با شناسه‌ی رخداد خودش complete/resolve کند؛ حتی وقتی همان Task تکراری برای امروز occurrence برنامه‌ریزی‌شده دارد. actionهای `complete`، `plan-today` و `resolve` یک `occurrence_id` اختیاری می‌پذیرند تا client هیچ‌گاه به حدس‌زدن رخداد متکی نباشد.

- Web Push با VAPID و FCM با HTTP v1 پشت `CompositePushSender` پیاده‌سازی شده‌اند. Capacitor با `@capacitor/push-notifications` توکن را با `provider=fcm` ثبت می‌کند. APNs/iOS بومی همچنان نیازمند Mac و حساب اپل است؛ تا آن زمان PWA نصب‌شده مسیر آیفون است.
- نیاز واقعی به Redis/worker برای صف اعلان هنوز اثبات نشده؛ scheduler تک‌worker با claim اتمیک کافی است.
- محدودیت حجم/فرمت Daily Photo (۵MB، JPEG/PNG/WebP) بسته‌شده است.
- زمان و روش اتصال Profile ناشناس به account واقعی پس از MVP
