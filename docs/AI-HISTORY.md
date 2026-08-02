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

## 2026-08-02 — لندینگ مارکتینگ روی دامنه اصلی و اپ روی app.

- فاز: ۵
- درخواست/هدف: لندینگ معرفی محصول روی `disciplino.ir` با CTA به وب‌اپ، بخش درخواست ویژگی، دانلود اکستنشن+راهنما، دانلود APK؛ انتقال اپ به `app.disciplino.ir`.
- تغییر انجام‌شده:
  - سایت استاتیک `frontend/landing/` (هیرو برند، Today mock، دانلود، فرم feature request).
  - nginx فرانت بر اساس `Host`: لندینگ روی `disciplino.ir`، اپ روی `app.disciplino.ir`؛ `/api/` روی هر دو؛ `/download/` از docroot لندینگ.
  - host nginx و bootstrap برای `app.disciplino.ir`؛ CORS نمونه با ساب‌دامین اپ.
  - `POST /api/v1/feature-requests` + جدول `feature_requests` + تست.
  - پیش‌فرض `NEXT_PUBLIC_APP_URL` اکستنشن → `https://app.disciplino.ir`؛ داک `LANDING.md`.
- تصمیم‌ها و دلیل: لندینگ جدا از Next export تا Capacitor/`out` دست‌نخورده بماند؛ نصب اتوماتیک اکستنشن فقط از Chrome Web Store ممکن است پس راهنمای Load unpacked روی لندینگ است.
- اعتبارسنجی: `pytest tests/test_feature_requests.py` پاس.
- مستندات به‌روزشده: `LANDING.md`, `deploy/README.md`, `PROJECT-STATE.md`, `CURRENT-STRUCTURE.md`, READMEها، `AI-HISTORY.md`.
- کار/ریسک بعدی: DNS+TLS برای `app.`، کپی APK/ZIP به `landing/download/`، rebuild/deploy، smoke لندینگ و اپ.

## 2026-08-01 — اکستنشن کروم popup سبک با سینک حساب

- فاز: ۵
- درخواست/هدف: اکستنشن تمیز با dropdown popup شامل Today، ایجاد تسک، باز کردن اپ در تب جدید، و سینک با وب/APK وقتی کاربر لاگین است.
- تغییر انجام‌شده:
  - بسته‌بندی قبلی (کل static export Next داخل افزونه) با popup سبک MV3 در `frontend/extension` جایگزین شد.
  - ورود با `/auth/login` و `X-Disiplino-Profile-Token`؛ Today از REST (`/tasks/today`, `/habits/today`)؛ ساخت/تیک تسک و ثبت عادت مستقیم روی API.
  - دکمهٔ به‌روزرسانی از سرور در popup؛ دکمهٔ باز کردن `NEXT_PUBLIC_APP_URL` در تب جدید.
  - `build-extension.mjs` فقط همین بسته را می‌سازد و config را تزریق می‌کند.
  - راهنمای بیرون‌کد: `docs/RELEASE-EXTENSION.md`.
- تصمیم‌ها و دلیل: popup باید فوری و سبک باشد؛ سینک چنددستگاهی از قبل با profile access tokens روی سرور پشتیبانی می‌شود؛ Dexie داخل افزونه لازم نیست.
- اعتبارسنجی: `npm run build:extension` با API مطلق؛ manifest دارای `default_popup`.
- مستندات به‌روزشده: `RELEASE-EXTENSION.md`, `ARCHITECTURE.md`, `PROJECT-STATE.md`, `CURRENT-STRUCTURE.md`, READMEها، `AI-HISTORY.md`.
- کار/ریسک بعدی: Load unpacked روی Chrome واقعی و smoke تست سینک دوطرفه با وب/APK.

## 2026-07-31 — pipeline مشترک PWA، APK و Chrome Extension

- فاز: ۵
- درخواست/هدف: ساخت خروجی‌های PWA، APK و Chrome Extension از پروژهٔ موجود.
- تغییر انجام‌شده:
  - build عادی Next اکنون `prepare-pwa.mjs` را اجرا می‌کند؛ script همهٔ chunkهای runtime را از `out/` پیدا می‌کند، hash محتوایی cache را می‌سازد و فهرست precache را به Service Worker تزریق می‌کند.
  - مسیر APK با `build:apk:debug` و `build:apk:release` اضافه شد؛ build release امضا را فقط از متغیرهای محیط می‌خواند. آیکن‌های launcher/adaptive و splash پیش‌فرض Capacitor با برند دیسیپلینو جایگزین شدند.
  - افزونهٔ Chrome Manifest V3 روی همان static export ساخته شد. build، scriptهای inline مربوط به React Flight را externalize می‌کند تا CSP سخت‌گیرانهٔ افزونه حفظ شود، host permission را به origin همان API محدود می‌کند و هم پوشهٔ unpacked و هم ZIP فروشگاهی می‌سازد.
  - Next.js و eslint-config-next از 16.2.10 به آخرین patch شاخهٔ فعلی، 16.2.12، ارتقا یافتند.
- تصمیم‌ها و دلیل: هر سه کلاینت یک UI، domain و IndexedDB مشترک دارند؛ wrapper لینک‌محور برای افزونه ساخته نشد. secret امضای Android و artifactهای `dist/` وارد Git نمی‌شوند.
- اعتبارسنجی: lint، Vitest و static build پاس شدند؛ PWA بدون marker حل‌نشده و با ۲۱ asset تولیدشده ساخته شد؛ Manifest V3 توسط Chrome parse شد، host permission و نبود inline script بررسی شد و ZIP تولید شد. `npm audit --omit=dev` هنوز سه هشدار build-time برای PostCSS/Sharp توکار Next نشان می‌دهد و fix سازگار upstream ندارد؛ این node_modules وارد image نهایی nginx یا ZIP افزونه نمی‌شود. build APK روی این ماشین عمداً با پیام روشن متوقف شد چون فقط Java 8 نصب است و JDK 21 لازم دارد.
- مستندات به‌روزشده: README ریشه و frontend، `RELEASE-APK.md`، `ARCHITECTURE.md`، `PROJECT-STATE.md`، `codebase-map/CURRENT-STRUCTURE.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: نصب JDK 21 + Android SDK 36 و تست APK روی گوشی؛ سپس smoke test افزونه به‌صورت unpacked و آماده‌سازی listingهای فروشگاهی.

## 2026-07-26 — بازنویسی RELEASE-APK مسیر ایران

- فاز: ۵
- درخواست/هدف: راهنمای بیرون‌کد را دقیق و مرحله‌به‌مرحله بر اساس محدودیت گوگل‌پلی/FCM و مسیر کافه‌بازار بازنویسی کن؛ سپس commit/push و بالا آوردن اپ.
- تغییر انجام‌شده: `docs/RELEASE-APK.md` با مسیر پیش‌فرض سرور HTTPS + APK signed + کافه‌بازار/دانلود مستقیم؛ FCM/Play اختیاری؛ نوتیف حداقل = کارت درون‌اپ.
- تصمیم‌ها و دلیل: مخاطب ایران نباید به Firebase/Play وابسته باشد؛ منابع فارسی محدودیت پلی و مسیر پیشخوان بازار را تأیید می‌کنند.
- اعتبارسنجی: سند بازبینی شد؛ گام بعدی عملیاتی کردن روی محیط کاربر.
- مستندات به‌روزشده: `RELEASE-APK.md`، `AI-HISTORY.md`.
- کار/ریسک بعدی: Local Notifications به‌عنوان زنگ بیرون‌اپ بدون گوگل.

## 2026-07-26 — راهنمای انتشار APK و تکمیل باقی‌ماندهٔ پلن

- فاز: ۵
- درخواست/هدف: بستن todoهای باقی‌ماندهٔ پلن (precache/Capacitor/FCM/CORS که در کد بودند) و نوشتن داک مرحله‌به‌مرحلهٔ بیرون‌کد تا خروجی نهایی.
- تغییر انجام‌شده:
  - تأیید و تکمیل پل نیتیو FCM: اعلان سیستم در payload FCM، `wireNativePushHandlers`، اتصال به کارت درون‌اپ.
  - سند جدید `docs/RELEASE-APK.md` با چک‌لیست سرور، VAPID، Firebase، `build:mobile`، نصب APK و عیب‌یابی.
  - ارجاع از `docs/README.md` و `PROJECT-STATE`.
- تصمیم‌ها و دلیل: خروجی «APK لایو روی گوشی» عمداً بیرون کد است؛ راهنما همان قرارداد عملیاتی را می‌بندد بدون ادعای deploy خودکار.
- اعتبارسنجی: وجود SW precache، Capacitor android، CORS تست، FcmSender؛ lint هدف روی فایل‌های نوتیف.
- مستندات به‌روزشده: `RELEASE-APK.md`، `README.md` (docs)، `PROJECT-STATE.md`، `AI-HISTORY.md`.
- کار/ریسک بعدی: اجرای عملی `RELEASE-APK.md` روی محیط کاربر.

## 2026-07-26 — local-first، Capacitor/APK، sync و حساب (هستهٔ فاز ۵)

- فاز: ۵
- درخواست/هدف: PWA/APK با کار آفلاین خواندن+نوشتن، همگام‌سازی با سرور، Capacitor اندروید و ثبت‌نام واقعی بدون حذف Profile ناشناس.
- تغییر انجام‌شده:
  - **شل آفلاین:** `sw.js` با precache و navigation fallback؛ CORS WebView؛ Docker nginx از قبل.
  - **Capacitor:** `capacitor.config.ts`، پروژهٔ `android/`، `build:mobile`، Preferences و Push Notifications؛ کلاینت FCM در `native-push.ts`.
  - **local-first:** Dexie `disiplino-domain`، دامنهٔ TS برای task/habit/calendar/reports، repositoryهای محلی + outbox، `sync-engine`، remap clientها.
  - **بک‌اند:** `/sync/snapshot`، UUID idempotent، tombstoneها، `FcmSender`/`CompositePushSender`، `/auth/*` با JWT و اتصال Profile ناشناس.
  - **تست:** Vitest parity دامنه؛ pytest برای auth/sync/cors.
- تصمیم‌ها و دلیل: منطق دامنه در دو زبان با parity test؛ fire یادآور سمت سرور ماند تا Web Push/FCM یک منبع داشته باشند؛ `disiplino-sw` از دامنه جدا ماند.
- اعتبارسنجی: frontend `build`/`test`؛ backend `pytest` کامل؛ eslint با ignore کردن `android/**`.
- مستندات به‌روزشده: `PROJECT-STATE.md`، `ARCHITECTURE.md`، `AI-HISTORY.md`.
- کار/ریسک بعدی: E2E آفلاین+sync، `google-services.json`/keystore، adaptive icon نهایی، APNs.

## 2026-07-26 — PWA و یادآور چندفاصله (پایان فاز ۴)

- فاز: ۴
- درخواست/هدف: بستن باقی‌ماندهٔ فاز ۴ با PWA، اشتراک Web Push، کنش‌های تایید/خاموش‌کردن، فیلد یادآور در فرم‌ها، پنل اعلان‌ها، کارت درون‌اپ و همگام‌سازی مستندات.
- تغییر انجام‌شده:
  - **PWA:** `manifest.webmanifest`، آیکن ۱۹۲/۵۱۲، لینک در `layout.tsx`، Service Worker دست‌نویس `public/sw.js` و جریان نصب (دکمهٔ `beforeinstallprompt` + راهنمای iOS).
  - **Frontend notifications:** `features/notifications` با client، پل IndexedDB، هوک push، `reminder-field` مشترک، `reminder-card`، پنل Profile و bootstrap timezone/locale.
  - **SW actions:** feature detection روی `Notification.maxActions`، ack/disable با صف آفلاین، `postMessage` وقتی اپ باز است و deep link `/?reminder=` برای iOS.
  - **Docs/env:** `ARCHITECTURE`، `PROJECT-STATE`، codebase-map و `AI-HISTORY` به‌روز شدند؛ VAPID از قبل در `.env.example` و `docker-compose.yml` بود و همان قرارداد حفظ شد. فاز آیندهٔ Capacitor/FCM ثبت شد.
- تصمیم‌ها و دلیل: کارت درون‌اپ مسیر درجه‌یک است چون iOS دکمه‌های اعلان ندارد. قوانین یادآور endpoint جدا ندارند تا جریان موازی ساخته نشود. Materializer سمت سرور invalidation از ماژول‌های آیتم را بی‌نیاز می‌کند.
- اعتبارسنجی: frontend `npm run lint` و `npm run build` پس از رفع lint مربوط به setState در effect؛ TypeScript در build پاس شد.
- مستندات به‌روزشده: `ARCHITECTURE.md`، `PROJECT-STATE.md`، `PRODUCT-DECISIONS.md`، `codebase-map/*`، `README.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: فاز ۵ — E2E، Capacitor + FCM؛ APNs فقط با Mac و حساب اپل.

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

## 2026-07-20 — تکمیل Profile محلی و اعتبارسنجی کامل Docker

- فاز: پایان ۰ — نصب و آماده‌سازی
- درخواست/هدف: پیاده‌سازی تمیز onboarding نام‌محور، Profile ناشناس و اجرای کامل سرویس‌ها پیش از ورود به Taskها.
- تغییر انجام‌شده: مدل `Profile`، migration `20260720_0001`، repository/service/domain و endpointهای bootstrap، `me` و ویرایش نام ساخته شد. raw token فقط در bootstrap بازگردانده می‌شود، hash آن در PostgreSQL می‌ماند و frontend token را در `localStorage` همان نصب نگه می‌دارد. UI RTL اولین ورود با حالت loading، خطا و دسترس‌پذیری پایه پیاده‌سازی شد. Docker backend پیش از Uvicorn migrationها را اجرا می‌کند و پورت‌های محلی Compose قابل تنظیم شدند.
- تصمیم‌ها و دلیل: Profile به‌جای login کامل فقط مرز مالکیت داده‌ی دستگاه است؛ نام مجوز دسترسی نیست. migration در startup از ناسازگاری schema در توسعه جلوگیری می‌کند و port override بدون توقف سرویس‌های محلی دیگر امکان اعتبارسنجی را می‌دهد.
- اعتبارسنجی: backend: `ruff check .`، `mypy app` و `pytest` (۶ تست) پاس شدند؛ migration به‌صورت offline SQL تولید شد. frontend: `npm run lint` و `npm run build` پاس شدند. Docker Compose با پورت‌های جایگزین ساخته و اجرا شد؛ health، Profile bootstrap/read/update و پاسخ HTTP frontend واقعی تأیید شدند. Profile تست پس از `docker compose down` و بالا آمدن مجدد با همان token بازیابی شد. onboarding RTL در مرورگر محلی نیز بازبینی شد.
- مستندات به‌روزشده: `README.md`، `ARCHITECTURE.md`، `PROJECT-STATE.md`، `docs/README.md`، `codebase-map/CURRENT-STRUCTURE.md`، `codebase-map/README.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: شروع فاز ۱ با vertical slice Task/TaskDayRecord، Inbox و Today؛ بدون واردکردن Habit یا Calendar به همان slice.

## 2026-07-20 — آغاز فاز ۱: Task، Today، Inbox و foundation دو‌زبانه

- فاز: ۱ — جریان روزانه و Inbox
- درخواست/هدف: پیش از ادامهٔ UI، فارسی/انگلیسی، RTL/LTR و تم روشن/تیره به مرجع طراحی افزوده شود؛ سپس نخستین vertical slice واقعی Task ساخته شود.
- تغییر انجام‌شده: اسناد UX، محصول، تصمیم‌ها و معماری برای localeهای `fa`/`en`، alignment منطقی، فرمت نمایش وابسته به زبان و themeهای سیستم/روشن/تیره به‌روز شدند. در backend مدل‌های `Task` و `TaskDayRecord`، migration `20260720_0002`، use caseهای action-based و endpointهای Today/Inbox/review/rollover ساخته شد. در frontend catalog ترجمه، preferenceهای device-local، UI Today/Inbox، Quick Add، completion، انتقال از Inbox و تعیین‌تکلیف تسک روز قبل پیاده‌سازی شد.
- تصمیم‌ها و دلیل: زبان و تم فقط presentation preference هستند و مدل داده یا workflow موازی نمی‌سازند. slice Task فقط کار یک‌باره را پوشش می‌دهد تا تکرار، Habit، Calendar، Label و Subtask زودتر از نیاز وارد معماری نشوند.
- اعتبارسنجی: `npm run lint` و `npm run build` پاس شدند. backend: `ruff check .`، `mypy app` و `pytest` (۱۱ تست) پاس شدند؛ هر دو migration به SQL معتبر تبدیل شدند. Docker Compose با migration Task بالا آمد و API واقعیِ Inbox → Today → completion و rollover → review → move-to-today تأیید شد. CORS در Compose به متغیر واقعی تنظیمات backend متصل و parsing آن type-safe شد؛ healthcheck backend نیز افزوده شد تا frontend تنها پس از آماده‌شدن API شروع شود. در تست مرورگر، onboarding، Quick Add، Today، فارسی/انگلیسی و تم تیره به‌صورت واقعی تأیید شدند.
- مستندات به‌روزشده: `UX-FOUNDATIONS.md`، `PRODUCT.md`، `PRODUCT-DECISIONS.md`، `ARCHITECTURE.md`، `PROJECT-STATE.md`، `README.md`، `docs/README.md`، `codebase-map/CURRENT-STRUCTURE.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: Subtask، Label، فرم Details و حذف نرم با Undo در همان Task vertical slice؛ سپس Habit و Daily Journal به فاز ۲ می‌روند.

## 2026-07-21 — تکمیل فاز ۱: Details، Subtask، Label و Undo Task

- فاز: ۱ — جریان روزانه و Inbox
- درخواست/هدف: تکمیل کامل و تمیز ماژول Task بدون تست دستی محصول؛ اجرای فقط quality checkهای کد و واگذاری flow تست به کاربر.
- تغییر انجام‌شده: `Task` به description، Label چندبه‌چند و checklist مرتب Subtask گسترش یافت. completion ساب‌تسک آخر، Task را خودکار کامل می‌کند؛ completion دستی همهٔ ساب‌تسک‌های باز را کامل می‌کند و بازکردن ساب‌تسکِ Task کامل، parent را دوباره باز می‌کند. فرم Details مشترک Today/Inbox، ایجاد inline Label، progress بصری و حذف نرم با endpoint بازگردانی محدود پنج‌ثانیه‌ای اضافه شدند. migration `20260721_0003` schema را نسخه‌دار می‌کند.
- تصمیم‌ها و دلیل: Label و Subtask به‌جای ماژول یا فرم موازی، زیر مالکیت `tasks` ماندند. Undo در backend هم محدودیت زمانی دارد تا پس از ناپدیدشدن snackbar امکان بازگردانی نامحدود ایجاد نشود. Today و Inbox همچنان فقط placementهای یک مدل Task هستند.
- اعتبارسنجی: frontend `npm run lint` و `npm run build` پاس شدند. backend `ruff check .`، `mypy app` و `pytest` (۱۴ تست) پاس شدند؛ migration جدید با `alembic upgrade head --sql` تولید SQL معتبر کرد. بنا بر درخواست کاربر، هیچ تست دستی UI یا E2E محصولی اجرا نشد.
- مستندات به‌روزشده: `README.md`، `ARCHITECTURE.md`، `PROJECT-STATE.md`، `docs/README.md`، `codebase-map/README.md`، `codebase-map/CURRENT-STRUCTURE.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: فاز ۲ با Habit/HabitLog و Daily Journal آغاز شود؛ recurring Task و Calendar وارد آن slice نشوند.

## 2026-07-21 — آغاز فاز ۲: Habit و Daily Journal در Today

- فاز: ۲ — Habit و Daily Journal
- درخواست/هدف: اجرای مرحلهٔ بعدی محصول با حفظ استقلال Task/Habit و تمرکز Today.
- تغییر انجام‌شده: ماژول‌های `habits` و `daily_journal`، migration `20260721_0004` و APIهای Profile-scoped ساخته شدند. Habit برنامهٔ روزانه یا روزهای منتخب، minimum/value، HabitLog و streak دارد. Today فقط occurrence برنامه‌ریزی‌شده را نمایش و ثبت می‌کند. Daily Journal به یک note و چند photo برای هر Profile/روز محدود است؛ عکس JPEG/PNG/WebP تا ۵MB پس از بررسی data URL و signature در `MEDIA_ROOT` volume ذخیره و فقط پس از بررسی مالکیت ارائه می‌شود. UI دو‌زبانهٔ Today برای ساخت/ثبت Habit، note و photo افزوده شد.
- تصمیم‌ها و دلیل: Habit هرگز Task تولید نمی‌کند و Journal صفحهٔ مستقل نمی‌سازد؛ هر دو فقط نیاز پرتکرارِ امروز را پوشش می‌دهند. storage key عکس UUID است، نه نام کاربر یا فایل ورودی، تا مسیر قابل حدس نباشد.
- اعتبارسنجی: frontend `npm run lint` و `npm run build` پاس شدند. backend `ruff check .`، `mypy app` و `pytest` (۱۷ تست) پاس شدند؛ `alembic upgrade head --sql` migration جدید را معتبر ساخت. تست دستی UI/E2E اجرا نشد.
- مستندات به‌روزشده: `README.md`، `ARCHITECTURE.md`، `PROJECT-STATE.md`، `docs/README.md`، `codebase-map/README.md`، `codebase-map/CURRENT-STRUCTURE.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: edit/archive Habit و heatmap خواندنی، سپس Calendar History read-only برای Task/Habit/Journal؛ goal و report هنوز وارد نمی‌شوند.

## 2026-07-21 — تکمیل فاز ۲: مدیریت عادت و Calendar History

- فاز: ۲ — Habit، Daily Journal و History
- درخواست/هدف: تکمیل مدیریت سبک Habit و تاریخچهٔ خواندنی تقویم، بدون تبدیل هیچ‌کدام به dashboard یا صفحهٔ برنامه‌ریزی.
- تغییر انجام‌شده: عادت‌های فعال از Today قابل ویرایش و غیرفعال‌سازی شدند و heatmap ۲۸روزه از HabitLog نمایش داده می‌شود. ماژول و API read-only `calendar`، نمای ماه و detail روز را برای TaskDayRecord، عادت‌های برنامه‌ریزی‌شده/ثبت‌شده، Daily Journal و عکس‌های همان روز اضافه کرد. عکس‌های Calendar با همان کنترل مالکیت ژورنال خوانده می‌شوند.
- تصمیم‌ها و دلیل: archive به‌جای حذف واقعی Habit، فقط فعال‌بودن آن را خاموش می‌کند تا داده و History گذشته از دست نرود. Calendar endpoint mutation ندارد و روزهای آینده در UI قابل انتخاب نیستند؛ Today همچنان تنها محل اقدام روزانه می‌ماند. Habit غیرفعال‌شده در query تاریخ گذشته هم دیده می‌شود تا History تحریف نشود.
- اعتبارسنجی: backend `ruff check app tests`، `mypy app` و `pytest` (۱۸ تست) پاس شدند. frontend `npm run lint` و `npm run build` پاس شدند. بنا بر درخواست کاربر، هیچ تست دستی UI یا E2E محصولی اجرا نشد. اجرای `mypy app tests` به‌علت type issueهای موجود در تست‌های Task (خارج از تغییر حاضر) پاس نمی‌شود؛ type check خود اپلیکیشن پاک است.
- مستندات به‌روزشده: `README.md`، `PRODUCT.md`، `ARCHITECTURE.md`، `PROJECT-STATE.md`، `docs/README.md`، `codebase-map/README.md`، `codebase-map/CURRENT-STRUCTURE.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: فاز ۳ فقط Goal سبک و Goal Progress است؛ پیش از آن recurring Task نباید ضمنی یا ناقص وارد scope شود.

## 2026-07-21 — Goal، تسک تکرارشونده و Weekly Review

- فاز: ۳ و بخشی از ۴
- تغییر انجام‌شده: Goal سبک با موعد، تکمیل دستی، preference نمایش در Today و link اختیاری به یک Task یا Habit ساخته شد. Task تکرارشوندهٔ روزانه/روزهای منتخب در همان ماژول Tasks رخداد روزانه ایجاد می‌کند و وارد Inbox/review نمی‌شود. Weekly Review فقط aggregate هفت‌روزهٔ Task، HabitLog و Journal است.
- تصمیم‌ها و دلیل: Goal صاحب کار جدید نیست و فقط reference می‌دهد؛ بنابراین Task/Habit ماهیت مستقل خود را حفظ می‌کنند. Report هیت‌مپ یا dashboard موازی نمی‌سازد.
- اعتبارسنجی: backend Ruff/Mypy/Pytest (۱۸ تست) و frontend lint/build پاس شدند.

## 2026-07-21 — یکدست‌سازی rollover تسک و Habit

- تصمیم محصول: هر occurrence بازِ Task، از جمله recurring، روز بعد در باکس تعیین‌تکلیف دیده می‌شود و فقط move-to-today، complete یا delete دارد. Habit هرگز carry-over یا review ندارد؛ missed day فقط در log/heatmap ثبت می‌شود.
- دلیل: کار ناتمام به تصمیم کاربر نیاز دارد، اما Habit یک رفتار روزانه است و انتقال‌دادنش به روز دیگر معنای استمرار را مخدوش می‌کند.
- اثر معماری: recurring Task به occurrence مستقل نیاز دارد تا carry-over روز قبل با occurrence زمان‌بندی‌شدهٔ روز جدید تداخل نکند.

## 2026-07-22 — اجرای مدل مستقل TaskOccurrence

- درخواست/هدف: تبدیل تصمیم rollover به رفتاری دقیق برای Task یک‌باره و recurring، بدون انتقال یا تغییر Habit.
- تغییر انجام‌شده: migration `20260722_0007`، مدل `TaskOccurrence` با نوع `scheduled/carry_over`، انتقال دادهٔ تاریخی، APIهای occurrence-aware و read modelهای Calendar/Reports اضافه شدند. `occurrence_id` در actionهای complete، plan-today و resolve پذیرفته می‌شود. زمان اختیاری Task نیز به schema و فرم Details افزوده شد.
- اعتبارسنجی: `ruff check app tests`، `mypy app`، `pytest -q` (۱۹ تست)، `npm run lint` و `npm run build` پاس شدند.
- تصمیم: occurrence منبع حقیقت وضعیت روز است؛ template recurring هرگز به‌دلیل یک روز ناتمام تغییر وضعیت یا حذف نمی‌شود.

## 2026-07-25 — بازطراحی ظاهر نوار پایین workspace

- فاز: UI polish روی foundation موبایل
- درخواست/هدف: هم‌راستا کردن ظاهر bottom nav با طرح مرجع (کپسول سفید، notch مرکزی، FAB سبز، نقطهٔ فعال).
- تغییر انجام‌شده: استایل `workspace-bottom-nav` با mask برای برش دایره‌ای، FAB شناور سبز، آیکن‌های خطی SVG و نشانگر نقطه‌ای متحرک به‌روز شد. منطق tabها و مقصد Add/Habits/Goals همان ماند.
- تصمیم‌ها و دلیل: فقط ظاهر ناوبری تغییر کرد تا حس محصول با مرجع بصری یکی شود؛ ساختار اطلاعات و routeها دست نخورده ماند.
- اعتبارسنجی: `npm run lint` در frontend پاس شد.
- مستندات به‌روزشده: `PROJECT-STATE.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: در صورت نیاز، هم‌رنگ‌سازی گسترده‌تر UI با پالت سبز یا حفظ dual-tone با primary بنفش فعلی.

## 2026-07-25 — تفکیک صفحه‌های اصلی و Profile

- فاز: بازطراحی navigation و جریان ساخت Task
- درخواست/هدف: تبدیل نوار پایین به Today، Habits، Add، Goals و Calendar؛ حذف indicator نقطه‌ای؛ انتقال تنظیمات و تغییر نام به صفحهٔ Profile.
- تغییر انجام‌شده: چهار مقصد نوار به viewهای مستقل تبدیل شدند و cardهای wrapper صفحه حذف شدند. FAB مرکزی بدون وضعیت فعال، modal ساخت Task امروز را باز می‌کند؛ فرم ساخت ابتدا فقط نام را نشان می‌دهد و جزئیات در accordion اختیاری است. API تغییر نام به frontend افزوده و Profile/Settings با icon کاربر در header در دسترس قرار گرفت.
- تصمیم‌ها و دلیل: Add یک action است نه مقصد navigation، بنابراین وضعیت فعال ندارد و بازکردنش مقصد فعلی را تغییر نمی‌دهد. رنگ سبز icon تنها indicator مقصد فعال است.
- اعتبارسنجی: frontend `npm run lint` و `npm run build` پاس شدند.
- مستندات به‌روزشده: `PRODUCT.md`، `UX-FOUNDATIONS.md`، `PROJECT-STATE.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: بررسی بصری روی viewport موبایل واقعی و تصمیم جداگانه دربارهٔ مسیر دسترسی Inbox، Journal و Weekly Report که از نوار اصلی حذف شده‌اند.

## 2026-07-25 — uncheck تسک، Goal با عکس و تقویم جلالی

- فاز: تکمیل تجربهٔ صفحه‌های مستقل
- درخواست/هدف: رفع خطای ذخیرهٔ Goal، افزودن uncheck تسک، توست واضح و کامل، کارت مربعی Goal با عکس، دو‌بخشی‌کردن Today، تیتر/توضیح اختصاصی هر صفحه و تقویم کاملاً جلالی با فیلتر و عکس هدف در روز موعد.
- تغییر انجام‌شده:
  - **رفع باگ Goal:** `GoalService.create` پس از insert، همان Goal را با `selectinload` دوباره می‌خواند. پیش از این `session.refresh` رابطهٔ `actions` را expire می‌کرد و serialization در async context به lazy load و خطای ۵۰۰ می‌خورد. تست `test_created_goal_is_serializable_with_its_actions` این regression را قفل می‌کند.
  - **uncheck تسک:** action و endpoint `POST /tasks/{id}/uncomplete` رخداد `completed` را به `open` برمی‌گرداند و در UI جای دکمهٔ تکمیل را می‌گیرد.
  - **عکس Goal:** ماژول مشترک `media` برای اعتبارسنجی data URL ساخته شد، `daily_journal` به آن منتقل شد و `goals` با migration `20260725_0008` و مسیرهای `PUT`/`GET`/`DELETE /goals/{id}/image` عکس اختیاری گرفت. کارت Goal مربعی شد و عکس با gradient تیره کل کارت را پر می‌کند.
  - **تقویم جلالی:** endpoint `GET /calendar/range` با محدودیت طول بازه اضافه شد و پاسخ تقویم Goalهای موعددار را هم برمی‌گرداند. frontend با `jalaali-js` ماه، نام ماه، طول ماه، شروع هفته از شنبه و شمارهٔ روز را جلالی محاسبه می‌کند، چیپ‌های فیلتر Task/Habit/Goal/Journal دارد و در روز موعد Goal عکس آن را داخل خانهٔ بلندتر نشان می‌دهد.
  - **توست و صفحه‌ها:** سیستم توست واحد (`useToasts` و `ToastStack`) جای پیام‌های پراکنده و snackbar قدیمی را گرفت؛ توست بالای نوار پایین، تمام‌عرض، چندخطی و با action اختیاری «برگردان» است. Today به دو بخش Tasks و Habits محدود شد و هر صفحه به‌جای «سلام»، تیتر و توضیح کوتاه خودش را دارد.
- تصمیم‌ها و دلیل: گزینهٔ «نمایش در امروز» از UI حذف شد، چون Today ساختار ثابت دارد و Goal صفحهٔ مستقل دارد؛ فیلد در سطح داده مانده و همیشه `true` ارسال می‌شود. `completed → open` تنها انتقال جدید است و وضعیت‌های نهایی دیگر دست‌نخورده ماندند تا History تحریف نشود. تقویم بر پایهٔ محاسبهٔ جلالی در client ساخته شد و API فقط ISO date می‌دهد.
- اعتبارسنجی: backend `ruff check app tests`، `mypy app` و `pytest -q` (۲۳ تست) پاس شدند؛ `alembic upgrade head --sql` migration جدید را معتبر ساخت. frontend `npm run lint` و `npm run build` پاس شدند. اسموک‌تست HTTP روی استک docker: ساخت Goal، upload/حذف عکس، uncomplete تسک و `calendar/range` پاسخ درست دادند.
- مستندات به‌روزشده: `PRODUCT.md`، `PRODUCT-DECISIONS.md`، `UX-FOUNDATIONS.md`، `ARCHITECTURE.md`، `PROJECT-STATE.md`، `codebase-map/CURRENT-STRUCTURE.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: مسیر دسترسی Inbox، Daily Journal و Weekly Report هنوز از نوار اصلی خارج است و تصمیم مستقل می‌خواهد؛ همچنین بررسی بصری تقویم جلالی روی ماه‌های ۳۱روزه و اسفند سال کبیسه در دستگاه واقعی.

## 2026-07-25 — زمان‌بندی جلالی، Archive، Backlog و پیشرفت عادت

- فاز: تکمیل جریان زمان‌بندی و پنل کاربر
- درخواست/هدف: جلالی‌کردن همهٔ date pickerها، گرفتن تاریخ و ساعت برای Task با استثنای daily/weekly، آرشیو تسک و بازگردانی از پنل کاربر، بخش Backlog با تبدیل به تسک، رفع نمایش‌نشدن عکس Goal، بزرگ‌ترکردن کارت Goal، progress bar عادت، گروه‌بندی تسک‌های امروز و حذف divider مودال بستهٔ Task.
- تغییر انجام‌شده:
  - **date picker جلالی:** `JalaliDatePicker` مشترک با گرید ماه جلالی، جابه‌جایی ماه، میان‌بر «امروز» و حالت پاک‌کردن ساخته شد و جای `input[type=date]` را در فرم Task و Goal گرفت. `WEEKDAY_OPTIONS` با ترتیب شنبه‌محور و نگاشت به اندیس API به `calendar/lib/jalali.ts` اضافه شد و `WeekdayPicker` مشترک بین فرم Task و Habit است.
  - **زمان‌بندی Task:** فرم Task تاریخ و ساعت را با هم می‌گیرد و تاریخ می‌تواند آینده باشد. در حالت daily/weekly فیلد تاریخ به ساعت تبدیل می‌شود، چون روزها از برنامهٔ تکرار می‌آیند؛ `day` برای تکرار نقش `recurrence_start` را دارد.
  - **Archive:** migration `20260725_0009` ستون index‌دار `tasks.archived_at` را اضافه کرد. `archive` هر occurrence باز را `not_needed` می‌بندد و `unarchive` تسک یک‌باره را به Inbox برمی‌گرداند. repository آرشیوشده‌ها را از Inbox، Today، مرور و materialize کردن recurring حذف می‌کند. endpointهای `GET /tasks/archived` و `POST /tasks/{id}/archive|unarchive` اضافه شدند.
  - **Backlog:** پنل Profile دو بخش تازه گرفت: Backlog روی همان Inbox API با فرم نام/توضیح و دکمهٔ «تبدیل به تسک» که modal ساخت Task را پیش‌پر باز می‌کند، و Archive با فهرست مینیمال و دکمهٔ بازگردانی. `ProfilePage` از `task-workspace.tsx` جدا شد.
  - **رفع باگ عکس Goal:** ریشه دو چیز بود؛ در backend خواندن `updated_at` پس از flush به `MissingGreenlet` می‌خورد و در frontend، object URL با هر re-render revoke می‌شد. حالا هر تغییر Goal پس از flush دوباره با `selectinload` خوانده می‌شود، `updated_at` در `GoalResponse` و `CalendarGoalResponse` هست، و hook `useGoalImages` عکس را به data URL تبدیل و با کلید `id + updated_at` cache می‌کند.
  - **UI:** کارت Goal بزرگ‌تر و خانه‌های تقویم بلندتر شدند، عادت اندازه‌گیری‌شدنی progress bar درصد و دکمهٔ «ثبت» گرفت، Today تسک‌ها را در سه گروه قورباغه/مهم/عادی با آیکن اختصاصی نشان می‌دهد و divider‌های حالت بستهٔ مودال Task حذف شدند.
- تصمیم‌ها و دلیل: Backlog مدل داده‌ای تازه نگرفت و همان Inbox ماند تا دو مسیر CRUD موازی ساخته نشود. آرشیو status تازه نیست بلکه یک filter است، پس ماشین حالت Task دست‌نخورده ماند و آرشیو با حذف نرمِ Undo‌دار اشتباه گرفته نمی‌شود. درصد عادت ذخیره نمی‌شود و از مقدار ثبت‌شده و حداقل عادت محاسبه می‌شود.
- اعتبارسنجی: backend `ruff check app tests`، `mypy app` و `pytest -q` (۲۶ تست) پاس شدند؛ frontend `npm run lint` و `npm run build` پاس شدند. اسموک‌تست HTTP روی استک docker: تسک با تاریخ فردا از Today امروز بیرون ماند و فردا دیده شد، daily هر روز و weekly فقط روزهای انتخابی ساخته شد، archive تسک را از Today و آرشیو daily را از روزهای بعد حذف کرد، unarchive تسک را به Inbox برگرداند، و upload/fetch/complete/reopen/delete عکس Goal با `has_image` و `updated_at` درست پاسخ دادند.
- مستندات به‌روزشده: `PRODUCT-DECISIONS.md`، `UX-FOUNDATIONS.md`، `ARCHITECTURE.md`، `PROJECT-STATE.md`، `codebase-map/CURRENT-STRUCTURE.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: بازگردانی تسک تکرارشونده از آرشیو، روزهای بستهٔ بازهٔ آرشیو را دوباره باز نمی‌کند و فقط از امروز به بعد روز می‌سازد؛ اگر کاربر انتظار دیگری داشته باشد باید تصمیم صریح گرفته شود. همچنین بک‌لاگ و Inbox یک داده‌اند و اگر بعداً Inbox مقصد مستقلی بگیرد، نام‌گذاری باید یکی شود.

## 2026-07-25 — رفع بلاک‌شدن آپلود عکس در CORS و پیام خطای گمراه‌کننده

- فاز: رفع باگ روی جریان عکس Goal
- درخواست/هدف: آپلود عکس در مرورگر با خطای CORS شکست می‌خورد ولی پیام «عکس ذخیره نشد. فقط JPEG، PNG یا WebP تا ۵ مگابایت.» نمایش داده می‌شد.
- تغییر انجام‌شده:
  - **ریشهٔ باگ:** `allow_methods` در CORSMiddleware یک لیست دستیِ `GET, POST, PATCH, DELETE` بود، اما آپلود عکس Goal روی `PUT /goals/{id}/image` است. preflight با `400 Disallowed CORS method` رد می‌شد، مرورگر درخواست را نمی‌فرستاد و `fetch` reject می‌کرد. حالا لیست از schema OpenAPI مشتق می‌شود، پس با هر endpoint تازه خودبه‌خود هم‌گام می‌ماند.
  - **تست رگرسیون:** `tests/test_cors.py` بررسی می‌کند همهٔ methodهای OpenAPI در پاسخ preflight مجازند و preflight آپلود عکس Goal با `PUT` موفق است. این تست روی کد قبلی شکست می‌خورد.
  - **پیام درست:** خطای شبکه دیگر به‌عنوان خطای فرمت گزارش نمی‌شود. client هدف، `fetch` رد‌شده را به `ProfileApiError` با status صفر تبدیل می‌کند و UI بین «سرور در دسترس نیست»، «عکس پشتیبانی نمی‌شود» (۴۲۲ یا رد شدن در خود مرورگر) و خطای عمومی ذخیره تفاوت می‌گذارد.
  - **اعتبارسنجی سمت client:** ماژول مشترک `features/media/image-file.ts` هم‌قاعده با `app/modules/media/images.py` نوع و حجم فایل را پیش از آپلود بررسی می‌کند و جای دو نسخهٔ تکراری `fileToDataUrl` در Goal و Journal را گرفت. پیام «فقط JPEG، PNG یا WebP تا ۵ مگابایت» حالا فقط وقتی دیده می‌شود که واقعاً همان مشکل باشد.
- تصمیم‌ها و دلیل: لیست دستی method حذف شد چون این کلاس از باگ فقط در مرورگر دیده می‌شود و هیچ تست سمت سرور یا curl آن را نمی‌گیرد. پیام خطا نباید علتی را ادعا کند که نمی‌داند؛ خطای حمل‌ونقل و خطای اعتبارسنجی دو چیز جدا هستند.
- اعتبارسنجی: backend `ruff`، `mypy` و `pytest -q` (۲۸ تست) پاس شدند؛ frontend `npm run lint` و `npm run build` پاس شدند. روی استک docker بازساخته‌شده: preflight `PUT` با ۲۰۰ و `access-control-allow-methods: DELETE, GET, PATCH, POST, PUT` پاسخ داد، آپلود واقعی cross-origin با `has_image=true` موفق شد، خواندن فایل عکس هدر CORS داشت و data URL نامعتبر همچنان ۴۲۲ گرفت.
- مستندات به‌روزشده: `ARCHITECTURE.md`، `codebase-map/CURRENT-STRUCTURE.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: بقیهٔ clientهای frontend هنوز خطای شبکه را از خطای HTTP جدا نمی‌کنند؛ پیام‌هایشان عمومی و بی‌ادعا است، اما اگر جایی پیام علت‌محور اضافه شد باید همین تفکیک را بگیرد.

## 2026-07-25 — ویرایش Goal و رفع خطای ۵۰۰ در به‌روزرسانی آن

- فاز: تکمیل جریان Goal
- درخواست/هدف: کاربر بتواند Goal ساخته‌شده را ویرایش کند.
- تغییر انجام‌شده:
  - **ویرایش در همان فرم:** کارت Goal دکمهٔ ویرایش گرفت و همان فرم ساخت را پیش‌پر باز می‌کند؛ فرم دوم یا مسیر موازی ساخته نشد. state فرم به یک `GoalDraft` واحد تبدیل شد که «در حال ساخت» و «در حال ویرایش» را با وجود یا نبود خودِ Goal از هم جدا می‌کند، پس همان دکمهٔ بالای صفحه در حالت باز «انصراف» می‌شود.
  - **رفع باگ ۵۰۰ در `PATCH /goals/{id}`:** `GoalService.update` کل لیست `actions` را جایگزین می‌کرد. SQLAlchemy سطر تازه را پیش از حذف سطر قدیمی insert می‌کرد و constraint یکتای `uq_goal_actions_goal_item` آن را رد می‌کرد؛ یعنی هر ویرایشی که همان اقدام متصل را دوباره می‌فرستاد ۵۰۰ می‌گرفت. حالا `_reconcile_actions` لینک‌های بدون تغییر را نگه می‌دارد و فقط تفاوت‌ها را حذف یا اضافه می‌کند.
  - **هم‌ترازی مدل و دیتابیس:** `uq_goal_actions_goal_item` فقط در migration بود و در مدل ORM نبود، پس تست‌هایی که schema را از `Base.metadata` می‌سازند هرگز نمی‌توانستند این باگ را ببینند. constraint به `GoalAction.__table_args__` اضافه شد (بقیهٔ جدول‌ها از قبل هم‌تراز بودند) و `test_editing_a_goal_keeps_the_links_it_already_had` روی کد قبلی شکست می‌خورد.
  - **حفظ لینک نامرئی:** فهرست «اقدام متصل» فقط کارها و عادت‌های امروز را نشان می‌دهد. اگر Goal به موردی خارج از این فهرست وصل باشد، همان مقدار به‌عنوان «اقدام متصل فعلی» در select می‌ماند تا ویرایش، لینکی را که کاربر اصلاً نمی‌بیند حذف نکند.
- تصمیم‌ها و دلیل: ویرایش با فرم مشترک انجام شد چون UX-FOUNDATIONS فرم موازی را رد می‌کند. عکس از فرم ویرایش جدا نشد: انتخاب فایل اختیاری است و نبودنش عکس فعلی را دست‌نخورده می‌گذارد، چون حذف عکس اقدام صریح خودش را روی کارت دارد. Goal کامل‌شده هم قابل ویرایش است و ویرایش وضعیت آن را عوض نمی‌کند.
- اعتبارسنجی: backend `ruff check app tests`، `mypy app` و `pytest -q` (۲۹ تست) پاس شدند؛ frontend `npm run lint` و `npm run build` پاس شدند. اسموک‌تست HTTP روی استک docker: ویرایش با همان لینک قبلی ۲۰۰ گرفت (پیش از رفع، ۵۰۰ می‌داد)، حذف لینک `actions` را خالی کرد، عکس پس از ویرایش هنوز سرو شد و ویرایش Goal کامل‌شده وضعیت `completed` را حفظ کرد.
- مستندات به‌روزشده: `UX-FOUNDATIONS.md`، `PROJECT-STATE.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: مسیر `PATCH /goals/{id}` برای «Goal پیدا نشد» و «اقدام متصل پیدا نشد» هر دو `ValueError` می‌دهد و هر دو ۴۰۴ می‌شوند؛ متن پیام درست است ولی status دومی دقیق نیست.

## 2026-07-25 — دیده‌شدن Task تکرارشونده در روزهای دیگر و تقویم

- فاز: رفع باگ روی Calendar و recurrence
- درخواست/هدف: تسک‌های تکرارشوندهٔ daily و weekly در روزهای دیگر و در تقویم نمایش داده نمی‌شدند.
- تغییر انجام‌شده:
  - **ریشهٔ باگ:** `TaskOccurrence` فقط وقتی ساخته می‌شود که `list_today` برای یک روز مشخص صدا زده شود؛ یعنی materialize کردن به باز‌شدن همان روز در Today گره خورده بود. Calendar فقط سطرهای ثبت‌شده را می‌خواند، پس هر روزی که کاربر بازش نکرده بود صفر تسک نشان می‌داد. اسموک‌تست این را دقیقاً نشان داد: فردا `tasks=0` بود و بلافاصله بعد از صدا‌زدن `GET /tasks/today?day=فردا` همان روز `tasks=2` شد.
  - **راه‌حل:** Calendar روزهای تکرار را از خود قاعده محاسبه می‌کند، همان‌طور که از قبل برای Habit انجام می‌داد. `_task_entries` رخدادهای ثبت‌شده را با روزهای محاسبه‌شده ادغام می‌کند، روزی که occurrence واقعی دارد را دست نمی‌زند و محاسبه را داخل بازهٔ `recurrence_start` تا `recurrence_end` نگه می‌دارد. Task حذف‌شده یا آرشیوشده اصلاً محاسبه نمی‌شود. هیچ occurrence تازه‌ای نوشته نمی‌شود، پس قاعدهٔ read-only بودن Calendar شکسته نشد.
  - **جدا نگه‌داشتن plan از History:** ورودی محاسبه‌شده در پاسخ `is_planned=true` دارد و در UI کم‌رنگ و با برچسب «برنامه‌ریزی‌شده» و تیک نقطه‌چین دیده می‌شود. بدون این علامت، یک روز آیندهٔ محاسبه‌شده از یک روز ثبت‌شدهٔ باز قابل تشخیص نبود.
  - **جای درست قاعده:** `_is_scheduled_for_day` از static خصوصی `TaskService` به `tasks/domain.py` منتقل شد تا Calendar بدون وابستگی به سرویس Task همان قاعده را بخواند؛ قرینهٔ `habits/domain.py` که Calendar از قبل استفاده می‌کرد. در محل import هر دو نام alias گرفتند تا معلوم باشد کدام قاعده صدا زده می‌شود.
  - **تست:** `tests/test_calendar_service.py` اضافه شد: پرشدن همهٔ روزها برای daily بدون هیچ occurrence، محدود‌ماندن weekly به روزهای خودش، تکرار‌نشدن روزی که ثبت شده، علامت‌خوردن روز محاسبه‌شده و بیرون‌نزدن از بازهٔ تکرار و از Task آرشیو/حذف‌شده. fixture دیتابیس موقت به `tests/conftest.py` منتقل شد چون حالا دو فایل تست به آن نیاز دارند.
- تصمیم‌ها و دلیل: materialize کردن در Calendar انجام نشد، چون نوشتن در مسیر خواندن هم قاعدهٔ read-only را می‌شکند و هم برای هر ماهی که کاربر ورق می‌زند سطر می‌سازد. محاسبه برای روزهای گذشته هم انجام می‌شود، چون «برنامه» واقعیتی است که در خود Task ذخیره شده و خالی‌بودن روز صرفاً به‌خاطر باز‌نشدن اپ، خودش گمراه‌کننده بود؛ اما status این روزها ثبت‌شده تلقی نمی‌شود.
- اعتبارسنجی: backend `ruff check app tests`، `mypy app` و `pytest -q` (۳۵ تست) پاس شدند؛ frontend `npm run lint` و `npm run build` پاس شدند. اسموک‌تست HTTP روی استک بازساخته‌شده: بدون باز‌کردن هیچ روزی، daily روی تمام هفت روز و weekly فقط روی روزهای انتخابی دیده شد، جزئیات فردا هر دو را با `is_planned=true` برگرداند، تکمیل تسک در امروز همان روز را `completed` و `done=1` نگه داشت و بعد از archive، روزهای آینده دیگر آن تسک را نشان ندادند.
- مستندات به‌روزشده: `ARCHITECTURE.md`، `UX-FOUNDATIONS.md`، `PROJECT-STATE.md`، `codebase-map/CURRENT-STRUCTURE.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: Habit هنوز بدون تاریخ شروع محاسبه می‌شود، پس عادتی که امروز ساخته شده روی روزهای گذشتهٔ همان ماه هم «برنامه‌ریزی‌شده» دیده می‌شود؛ Task این مشکل را ندارد چون `recurrence_start` دارد.

## 2026-07-25 — بازطراحی لایهٔ بصری بر پایهٔ تصویر مرجع

- فاز: پولیش UI بدون تغییر رفتار
- درخواست/هدف: ظاهر اپ به تصویر مرجع نزدیک شود، اما خاصیت‌هایی که روی کارت‌ها تعریف شده‌اند دست‌نخورده بمانند.
- تغییر انجام‌شده:
  - **لایهٔ توکن:** پالت کامل semantic (`--color-success/warning/danger/info`)، مقیاس radius (۸/۱۲/۱۶/۲۰) و سه سطح shadow نرم به‌اضافهٔ shadow رنگیِ primary به `globals.css` اضافه شد. نام تکراری `--shadow-surface` حذف شد تا برای هر مفهوم یک نام بماند. پس‌زمینهٔ صفحه به `#f4f5fb` و تم تیره به `#0b1120/#161f33` رفت تا سطح سفید کارت از صفحه جدا شود.
  - **کارت به‌جای کادر:** ردیف Task، ردیف Habit، کارت‌های صفحه، پنل‌های Profile، فرم Goal، خانه‌های تقویم و استیت خالی دیگر با border یک‌پیکسلی مرزبندی نمی‌شوند؛ سطح روشن + shadow این کار را می‌کند. لیست‌های داخل کارت (mini-list، گزارش، مدیریت Habit) سطح فرورفته می‌گیرند تا کارت تو در تو ساخته نشود.
  - **رنگ ناوبری:** FAB، آیکن فعال نوار پایین و دکمهٔ Profile از سبز `#2d815f` به بنفش اصلی رسیدند؛ نام متغیر هم از `--nav-green` به `--nav-accent` تغییر کرد تا با رنگش دروغ نگوید.
  - **حلقهٔ پیشرفت Today:** شمارندهٔ متنیِ کنار تیتر Tasks جای خود را به کارت «پیشرفت امروز» با حلقهٔ درصد (conic-gradient) داد. داده همان `completedTaskCount/taskCount` قبلی است، درصد با ارقام محلی نوشته می‌شود و کارت فقط وقتی تسکی برای امروز باشد دیده می‌شود.
  - **کنترل‌ها:** ورودی‌ها سطح فرورفته و focus ring بنفش گرفتند، دکمهٔ ثانویه border ضخیم‌تر و پس‌زمینهٔ سطح، چیپ ساعت و تکرار شکل pill با دو رنگ متفاوت، روز انتخاب‌شدهٔ date picker و weekday picker پرشدهٔ بنفش، و روز انتخاب‌شدهٔ تقویم پس‌زمینهٔ بنفش با نقطه‌های سفید.
- تصمیم‌ها و دلیل: هیچ markup ی جز `today-page.tsx` تغییر نکرد، پس رفتار، دسترس‌پذیری و ساختار صفحه‌ها همان است و ریسک تغییر در CSS محدود ماند. تصویر مرجع برای Goal نوار درصد و برای Habit آیکن رنگی نشان می‌دهد؛ هیچ‌کدام ساخته نشد چون داده‌شان وجود ندارد و افزودنشان یعنی قابلیت جدید، نه پولیش ظاهری. نشانهٔ روز جاری در تقویم به دایرهٔ کم‌رنگ تبدیل شد اما وقتی همان روز انتخاب شده باشد کنار می‌رود تا دو نشانه روی هم نیفتد.
- اعتبارسنجی: frontend `npm run lint` و `npm run build` پاس شدند و image فرانت بازساخته و بالا آمد؛ stylesheet سروشده روی `localhost:3000` توکن‌های تازه و `conic-gradient` را دارد و دیگر اثری از سبز `#2d815f` در آن نیست.
- مستندات به‌روزشده: `UX-FOUNDATIONS.md`، `PROJECT-STATE.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: تم تیره فقط با خواندن توکن‌ها بررسی شد و روی دستگاه واقعی دیده نشده؛ کنتراست سطح فرورفتهٔ ورودی‌ها روی surface تیره ارزش یک نگاه دارد.

## 2026-07-25 — رفع پرش صفحه هنگام تیک‌زدن Task

- فاز: رفع رگرسیون UI
- درخواست/هدف: با تیک‌زدن تسک، صفحه به بالا می‌پرید.
- تغییر انجام‌شده: مقصر توست نبود (توست `position: fixed` است و در layout جا اشغال نمی‌کند). `handleComplete` بعد از تیک `refreshWorkspace` را صدا می‌زند و آن `isLoading` را true می‌کند؛ `TodayPage` با این flag کارت «پیشرفت امروز» را unmount و خط «در حال بارگذاری» را mount می‌کرد. یعنی وسط تعامل کاربر حدود صد و پنجاه پیکسل از بالای محتوا کم و زیاد می‌شد و مرورگر scroll را جمع می‌کرد. حالا کارت پیشرفت تا وقتی تسکی در حافظه هست روی صفحه می‌ماند و خط بارگذاری فقط در بار اولِ خالی دیده می‌شود (`isLoading && taskCount === 0`)؛ رفرش بعد از mutation دیگر هیچ چیزی را جابه‌جا نمی‌کند و فقط محتوای همان ردیف‌ها به‌روز می‌شود.
- تصمیم‌ها و دلیل: به‌جای دست‌زدن به `refreshWorkspace` یا نگه‌داشتن scroll با کد، منبع پرش حذف شد: حالت loading وقتی معنا دارد که چیزی برای نشان‌دادن نباشد. این کار همهٔ فراخوان‌های `refreshWorkspace` (تیک، برداشتن تیک، undo، انتقال به امروز) را با هم درست می‌کند.
- اعتبارسنجی: `npm run lint` و `npm run build` پاس شدند و image فرانت بازساخته و بالا آمد. تأیید نهایی روی دستگاه با کاربر است.
- مستندات به‌روزشده: `AI-HISTORY.md`.
- کار/ریسک بعدی: در حالت «هیچ تسکی برای امروز نیست»، رفرش هنوز خط بارگذاری را جای استیت خالی می‌گذارد؛ چون هر دو ارتفاع نزدیکی دارند پرش محسوس نیست، اما اگر بعداً استیت خالی بزرگ‌تر شد باید همان‌جا هم ثابت بماند.

## 2026-07-25 — حلقهٔ پیشرفت امروز با رنگ اولویت هر تسک

- فاز: پولیش UI
- درخواست/هدف: حلقهٔ پیشرفت امروز به‌جای یک رنگ، به رنگ اولویتِ تسک‌های تیک‌خورده پر شود؛ کمان‌ها به ترتیب تیک بنشینند و وقتی روز ۱۰۰٪ شد هم‌رنگ‌ها با انیمیشن کنار هم جمع شوند.
- تغییر انجام‌شده:
  - **ترتیب تیک از سرور:** `TaskOccurrence.closed_at` از قبل موقع تکمیل ست و موقع برداشتن تیک پاک می‌شد، ولی در پاسخ API نبود. `occurrence_closed_at` به `TaskResponse` اضافه شد تا ترتیب تیک بعد از refresh و روی دستگاه دیگر هم همان بماند؛ نگه‌داشتن ترتیب در state کلاینت با اولین reload از بین می‌رفت. migration لازم نبود چون ستون از قبل وجود داشت.
  - **حلقهٔ چندتکه:** `today-progress.tsx` اضافه شد. حلقه دیگر conic-gradient نیست؛ برای هر تسک تیک‌خورده یک `<circle>` با `stroke-dasharray` به طول محیط تقسیم بر تعداد کل و `stroke-dashoffset` برابر جایگاهش رسم می‌شود. conic-gradient انتخاب نشد چون stopهایش قابل transition نیستند و همین انیمیشنِ خواسته‌شده را غیرممکن می‌کرد.
  - **انیمیشن جابه‌جایی:** ترتیب DOM همیشه ترتیب تیک است و فقط `stroke-dashoffset` عوض می‌شود. اگر به‌جای offset، خود المان‌ها مرتب می‌شدند، React گره‌های DOM را جابه‌جا می‌کرد و transition وسط راه قطع می‌شد.
  - **رنگ مشترک:** `--priority-frog/important/normal` به توکن‌ها اضافه شد و هم آیکن گروه‌های Today و هم کمان‌های حلقه از همان می‌خوانند، پس رنگ حلقه با راهنمای زیرش هرگز واگرا نمی‌شود. `PRIORITY_ORDER` هم از `task-workspace.tsx` به `features/tasks/lib/priority.ts` منتقل شد تا حلقه بدون import چرخه‌ای همان ترتیب را بخواند.
  - `TodayPage` به‌جای دو شمارندهٔ آماده، خود `tasks` را می‌گیرد، چون حلقه به اولویت و زمان تیک هر تسک نیاز دارد.
- تصمیم‌ها و دلیل: تجمیع رنگ‌ها فقط در ۱۰۰٪ اتفاق می‌افتد، چون تا وقتی کاری باقی است ترتیب تیک اطلاعات واقعی می‌دهد و بازچینش زودهنگام آن را دور می‌ریزد. مقایسهٔ زمان تیک با `Date.parse` انجام می‌شود نه مقایسهٔ رشته، تا دقت متفاوت در قالب ISO ترتیب را خراب نکند.
- اعتبارسنجی: backend `ruff check app tests` و `pytest -q` (۳۶ تست، شامل `test_response_reports_when_a_day_was_ticked`) پاس شدند؛ frontend `npm run lint`، `tsc --noEmit` و `npm run build` پاس شدند. اسموک‌تست HTTP: سه تسک (دو قورباغه، یک مهم) ساخته شد، «مهم» و بعد یک «قورباغه» تیک خوردند و پاسخ `today` همان دو زمان تیک را با فاصلهٔ درست برگرداند، یعنی حلقه اول نارنجی و بعد سبز پر می‌شود.
- مستندات به‌روزشده: `UX-FOUNDATIONS.md` و `AI-HISTORY.md`.
- کار/ریسک بعدی: انیمیشن جمع‌شدن رنگ‌ها روی دستگاه واقعی دیده نشده و فقط ریاضی و ترتیب داده تأیید شده است.
