# وضعیت پروژه — دیسیپلینو

## وضعیت اکنون

- تاریخ آخرین به‌روزرسانی: ۲۵ ژوئیهٔ ۲۰۲۶
- فاز فعال: ۳ و ۴ — Goals، recurrence و Weekly Review
- وضعیت: ناوبری workspace به صفحه‌های مستقل Today، Habits، Goals و Calendar با FAB مرکزی ساخت Task و صفحهٔ Profile/Settings بازطراحی شده است؛ Today تسک‌ها را بر اساس قورباغه/مهم/عادی دسته‌بندی می‌کند، همهٔ تاریخ‌ها با date picker جلالی مشترک انتخاب می‌شوند و Profile دو بخش Backlog و Archive دارد
- کد اپلیکیشن و dependency: frontend Next با foundation فارسی/انگلیسی، تم و تقویم جلالی (`jalaali-js`)، backend FastAPI، migrationهای Profile/Task/Details/Habit/Journal/Goal تا `task archive`، محیط Python، Alembic، Docker و Compose آماده‌اند
- اعتبارسنجی محلی: frontend lint/build و backend Ruff/Mypy/Pytest (۲۶ تست) پاس شده‌اند
- اعتبارسنجی Docker: imageهای frontend/backend ساخته شده‌اند؛ migrationهای Profile/Task در startup اجرا و APIهای health/bootstrap/me/update و lifecycle واقعی Task در Compose تأیید شده‌اند. Profile پس از `docker compose down` و بالا آمدن مجدد با همان token بازیابی شد. frontend وابستگی health به backend دارد و CORS آن با port override هماهنگ است.
- مرز محصول تثبیت‌شده: Today برای اقدام، Calendar برای History و Backlog پنل کاربر برای تسک بدون برنامه؛ UX مرجع در `UX-FOUNDATIONS.md` ثبت شده است

## فازبندی پیشنهادی

| فاز | عنوان | خروجی | وضعیت |
| --- | --- | --- | --- |
| پیش‌فاز | تعریف و پالایش محصول | مستندات مرجع، تصمیم‌ها و نقشه‌ی پروژه | تکمیل‌شده |
| ۰ | نصب و آماده‌سازی | اسکلت Next/FastAPI/Postgres/Docker، profile پایه و quality gate | تکمیل‌شده |
| ۱ | جریان روزانه و Inbox | Task، Subtask، Label، Today و Inbox | تکمیل‌شده |
| ۲ | Habit، Daily Journal و History | Habit، HabitLog، note، photo، مدیریت عادت و Calendar History | تکمیل‌شده |
| ۳ | Goal سبک و recurrence | Goal با موعد/عکس و Task تکرارشونده | تکمیل‌شده |
| ۴ | Review و یادآور | Weekly Reports، PWA و اعلان حداقلی | گزارش هفتگی تکمیل‌شده؛ PWA/اعلان باقی است |
| ۵ | تثبیت و APK | E2E، بهینه‌سازی، Capacitor و release readiness | شروع نشده |

## تغییر اخیر — نمایش Task تکرارشونده در همهٔ روزهای تقویم

- Task تکرارشونده (daily و weekly) در تقویم و در جزئیات روز دیده می‌شود، حتی برای روزی که هنوز در Today باز نشده. پیش از این occurrence فقط هنگام باز‌شدن همان روز ساخته می‌شد و تقویم چون فقط سطرهای ثبت‌شده را می‌خواند، آن روزها را خالی نشان می‌داد.
- Calendar حالا مثل Habit، روزهای تکرار را از خود قاعده محاسبه می‌کند و همچنان read-only است. ورودی محاسبه‌شده با `is_planned` علامت می‌خورد، در UI کم‌رنگ و با برچسب «برنامه‌ریزی‌شده» دیده می‌شود و روزی که occurrence واقعی دارد را جایگزین نمی‌کند.
- `is_scheduled_for_day` از داخل `TaskService` به `tasks/domain.py` منتقل شد تا Calendar بدون وابستگی به سرویس Task همان قاعده را بخواند.

## تغییر پیشین — ویرایش Goal

- Goal قابل ویرایش شد: دکمهٔ ویرایش روی کارت، همان فرم ساخت را پیش‌پر باز می‌کند و نام، موعد، عکس و اقدام متصل را تغییر می‌دهد. عکسِ انتخاب‌نشده یعنی «عکس فعلی بماند» و ویرایش، وضعیت Goal کامل‌شده را عوض نمی‌کند.
- باگ ۵۰۰ در `PATCH /goals/{id}` رفع شد: جایگزینی کامل `actions` سطر تکراری insert می‌کرد و به constraint یکتای `uq_goal_actions_goal_item` می‌خورد، پس ویرایشی که همان لینک قبلی را می‌فرستاد همیشه شکست می‌خورد. حالا لینک‌های بدون تغییر دست‌نخورده می‌مانند.
- همان constraint فقط در migration بود و به مدل ORM اضافه شد تا تست‌های schema-from-metadata بتوانند این کلاس از باگ را بگیرند.

## تغییر قدیمی‌تر — زمان‌بندی جلالی، Archive، Backlog و پیشرفت عادت

- date picker جلالی مشترک (`JalaliDatePicker`) ساخته شد و جای `input[type=date]` را در فرم Task و Goal گرفت؛ هیچ فرمی دیگر تاریخ میلادی نمی‌گیرد.
- Task یک‌باره تاریخ و ساعت را با هم می‌گیرد و می‌تواند برای روزی در آینده ثبت شود؛ در حالت daily/weekly فقط ساعت گرفته می‌شود و انتخاب روزهای هفته با ترتیب شنبه‌محور انجام می‌شود.
- Archive برای Task اضافه شد: ستون `tasks.archived_at`، endpointهای `GET /tasks/archived` و `POST /tasks/{id}/archive|unarchive`. آرشیو، روزهای بازِ همان Task را «لازم نیست» می‌کند و بازگردانی، Task را به Backlog برمی‌گرداند.
- Backlog همان Inbox است و در پنل کاربر دیده می‌شود: ساخت با نام و توضیح اختیاری، و «تبدیل به تسک» که modal ساخت Task را پیش‌پر باز می‌کند و پس از تأیید، آیتم از Backlog حذف می‌شود.
- خطای نمایش‌نشدن عکس Goal رفع شد: تصویر به‌جای object URL به data URL تبدیل می‌شود و در hook مشترک `useGoalImages` با کلید `id + updated_at` cache می‌شود، پس هیچ re-render عکسِ روی صفحه را revoke نمی‌کند. `GoalResponse` و `CalendarGoalResponse` مقدار `updated_at` دارند و هر تغییر Goal پس از flush دوباره خوانده می‌شود تا `MissingGreenlet` تکرار نشود.
- عادت اندازه‌گیری‌شدنی progress bar درصد و دکمهٔ «ثبت» دارد؛ کارت Goal بزرگ‌تر و خانه‌های تقویم بلندتر شدند؛ modal بستهٔ Task دیگر divider اضافه ندارد.

## تغییر قدیمی‌تر — Uncheck، Goal با عکس و Calendar جلالی

- خطای ذخیرهٔ Goal رفع شد: پس از `flush`، `refresh` باعث expire شدن رابطهٔ `actions` و خطای `MissingGreenlet` در serialization و پاسخ ۵۰۰ می‌شد؛ اکنون Goal با `selectinload` دوباره خوانده می‌شود و تست رگرسیون دارد.
- `POST /tasks/{id}/uncomplete` اضافه شد؛ زدن تیک یک تسک انجام‌شده آن را به `open` و تسک یک‌باره را به `today_open` برمی‌گرداند.
- Goal عکس اختیاری دارد: `PUT/GET/DELETE /goals/{id}/image` با اعتبارسنجی مشترک تصویر، به‌همراه `reopen` و `delete`. کارت Goal مربعی است و عکس تمام کارت را با gradient پر می‌کند.
- `GET /calendar/range` اضافه شد تا یک ماه جلالی که روی دو ماه میلادی می‌افتد در یک درخواست بیاید؛ هر روز فهرست Goalهای موعددار خود را هم برمی‌گرداند.
- Calendar با `jalaali-js` کاملاً جلالی شد (هفته از شنبه)، فیلتر Task/Habit/Goal/Journal دارد، ارتفاع خانه‌ها بیشتر شد و روزِ موعد Goal عکس همان Goal را نمایش می‌دهد.
- توست‌ها جای snackbar و نوار خطای قبلی را گرفتند: بالای نوار پایین، تمام‌عرض، با آیکن، متن چندخطی، action (مثل Undo) و بستن دستی.
- تیتر «سلام …» از header حذف شد؛ هر مقصد تیتر و توضیح کوتاه خودش را در header دارد.
- لایهٔ بصری بر پایهٔ تصویر مرجع بازنویسی شد: توکن‌های semantic رنگ، مقیاس radius و سه سطح shadow؛ کارت‌ها با سطح و سایه از صفحه جدا می‌شوند نه با border؛ نوار پایین و دکمهٔ Profile بنفش شدند و Today کارت «پیشرفت امروز» با حلقهٔ درصد دارد. رفتار و ساختار صفحه‌ها تغییر نکرد.

## مرز فعلی

فاز ۱ با Task یک‌باره، Quick Add، Inbox، Today، completion و مرور تسک‌های روز قبل تکمیل شده است. فرم مشترک Details در Today/Inbox، توضیح، اولویت، چند Label رنگی، Subtask مرتب، progress، completion cascade و حذف نرم با Undo پنج‌ثانیه‌ای به همان Task domain افزوده شدند. `TaskDayRecord` legacy است و اجرا/History جدید با `TaskOccurrence` انجام می‌شود. در فاز ۲، Habit روزانه/روزهای منتخب با ثبت تک‌لمسی یا مقدار، streak، ویرایش/غیرفعال‌سازی و heatmap ۲۸روزه، و Daily Journal با note و photo امنِ volume-persistent به Today افزوده شدند. Calendar جلالی فقط History تسک، عادت، هدف، یادداشت و عکس‌های روز را می‌خواند و هیچ mutation ندارد. در فاز ۳ و ۴، Goal با موعد، اقدام‌های متصل، عکس اختیاری و complete/reopen، Task تکرارشونده روی `TaskOccurrence` و مرور هفتگی aggregate اضافه شدند. سپس زمان‌بندی Task به تاریخ و ساعت گسترش یافت، همهٔ ورودی‌های تاریخ به date picker جلالی مشترک منتقل شدند و پنل کاربر با Backlog و Archive تکمیل شد.

## شروع بعدی

باقی‌ماندهٔ فاز ۴ فقط PWA و یادآور حداقلی است:

1. PWA را به installability و کار offlineِ خواندنی محدود کن؛ sync یا cache نوشتنی وارد scope نشود.
2. یادآور را به یک زمان مشخص برای هر Task/Habit محدود نگه دار؛ منطق «هوشمند» یا تکرار اعلان نساز.
3. مسیر دسترسی Daily Journal و Weekly Report که از نوار اصلی خارج شده‌اند با یک تصمیم صریح روشن شود (Inbox اکنون به‌عنوان Backlog در پنل کاربر دیده می‌شود).
4. Calendar همچنان History read-only و Today تنها محل اقدام روزانه باقی بماند.

## معیار کیفیت هر تغییر

- تغییر در محدوده‌ی فاز فعال و یک نیاز واقعی باشد.
- قابلیت جدید باید معیار پذیرش محصول را بگذراند: استفاده‌ی حداقل هفتگی، کمک به مدیریت امروز و نبود مسئولیت موازی.
- type safety، lint و testهای مرتبط بررسی شوند.
- داده و فایل کاربر در restart معمولی از بین نروند.
- مستندات متأثر از تغییر و `AI-HISTORY.md` به‌روزرسانی شوند.
