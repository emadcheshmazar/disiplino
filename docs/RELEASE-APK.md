# راهنمای مرحله‌به‌مرحله — APK تمیز برای مخاطب ایران

تاریخ به‌روزرسانی: ۲۶ ژوئیهٔ ۲۰۲۶

این سند **کارهای بیرون کد** است تا به این خروجی برسی:

1. سرور API/فرانت با HTTPS بالا باشد  
2. فایل **APK امضاشده** قابل نصب بدون VPN داشته باشی  
3. نوتیف **داخل اپ** حتماً کار کند؛ نوتیف **بیرون اپ** بدون وابستگی اجباری به گوگل  

کد Capacitor / PWA / sync / auth در ریپو آماده است.

---

## ۰) واقعیت تحریم و انتخاب مسیر (بخوان قبل از هر کار)

منابع فارسی رایج (از جمله راهنماهای پیشخوانک دربارهٔ محدودیت گوگل‌پلی و فیلترینگ، و مسیر انتشار در [پیشخوان کافه‌بازار](https://pishkhan.cafebazaar.ir)) این تصویر را می‌دهند:

| مسیر | برای مخاطب داخل ایران |
| --- | --- |
| Google Play | دو لایه محدودیت: تحریم گوگل + فیلترینگ؛ کاربر عادی معمولاً با VPN یا اصلاً از پلی استفاده نمی‌کند |
| Firebase / FCM | سرویس گوگل؛ پنل و پایداری برای تیم داخل ایران دردسر دارد. سرویس‌های «پوش بومی» اغلب جایگزین کامل سیستم‌عامل نیستند |
| ساخت APK با Capacitor روی ویندوز | تحریم نیست |
| کافه‌بازار / مایکت / دانلود مستقیم APK | مسیر رایج و تمیز توزیع |

**نتیجه عملی این راهنما:** مسیر پیش‌فرض = سرور خودت + APK امضاشده + توزیع ایرانی (کافه‌بازار یا صفحهٔ دانلود).  
Firebase/FCM و Google Play **اختیاری** و در انتهای سند آمده‌اند — برای ارائهٔ اول لازم نیستند.

نوتیف بدون گوگل همین الان در اپ هست:

- کارت درون‌اپ + `GET /notifications/due` + poll  
- deep link `/?reminder=<id>`  

قدم بعدی پیشنهادی برای زنگ بیرون‌اپ روی گوشی ایرانی (بعد از ارائهٔ اول): Capacitor Local Notifications (روی خود دستگاه زمان‌بندی می‌شود).

---

## چک‌لیست مسیر ایران (پیشنهادی)

| # | مورد | انجام شد؟ |
| --- | --- | --- |
| 1 | JDK 21 + Android Studio + SDK | ☐ |
| 2 | دامنه + HTTPS: `https://disciplino.ir` و API `https://disciplino.ir/api/v1` | ☐ |
| 3 | `.env.production` سرور: CORS شامل `http://localhost,capacitor://localhost` | ☐ |
| 4 | `docker compose` پروداکشن و health سبز | ☐ |
| 5 | تست وب روی disciplino.ir | ☐ |
| 6 | keystore بیرون Git + `npm run create:keystore` | ☐ |
| 7 | APK **signed release** با `npm run build:apk:release:prod` | ☐ |
| 8 | نصب روی ۲–۳ گوشی ایرانی بدون VPN | ☐ |
| 9 | آفلاین: دیدن تسک + تیک + sync بعد از آنلاین | ☐ |
| 10 | صفحهٔ دانلود روی سایت **یا** انتشار در کافه‌بازار | ☐ |
| 11 | (اختیاری بعداً) VAPID برای PWA / Local Notifications / FCM | ☐ |

---

## ۱) پیش‌نیازهای ماشین توسعه

1. نصب **JDK 21**:
   ```powershell
   java -version
   ```
2. نصب **Android Studio** (نسخهٔ پایدار فعلی از سایت رسمی؛ در صورت کندی دانلود، از mirror معتبر استفاده کن).
3. از SDK Manager:
   - Android SDK Platform مطابق `frontend/android/variables.gradle`
   - Android SDK Build-Tools
   - Android SDK Platform-Tools
4. اختیاری:
   ```powershell
   $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
   ```

---

## ۲) بالا آوردن سرور (لوکال یا VPS)

### ۲.۱ دامنه و HTTPS

- API: مثلاً `https://api.example.com`
- فرانت/PWA: مثلاً `https://app.example.com`
- گواهی TLS معتبر لازم است؛ WebView اندروید در release معمولاً HTTP ساده را برای API بلاک می‌کند.
- برای مخاطب ایران، هاست/دامنه‌ای انتخاب کن که **بدون VPN** از داخل کشور باز شود.

### ۲.۲ فایل محیط

```powershell
Copy-Item .env.example .env
```

حداقل برای ارائهٔ اول (بدون Firebase):

```env
BACKEND_ENVIRONMENT=production
BACKEND_CORS_ORIGINS=https://app.example.com,http://localhost,capacitor://localhost
NEXT_PUBLIC_API_BASE_URL=https://api.example.com/api/v1
POSTGRES_PASSWORD=<رمز قوی>
JWT_SECRET=<رشتهٔ تصادفی بلند>
# VAPID فقط اگر PWA با Web Push می‌خواهی — برای APK اول اجباری نیست
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:you@example.com
# FCM را خالی بگذار مگر مسیر اختیاری انتهای سند را بروی
FCM_PROJECT_ID=
FCM_SERVICE_ACCOUNT_JSON=
```

نکته‌ها:

- `http://localhost` و `capacitor://localhost` برای Origin وب‌ویو Capacitor لازم‌اند.
- اگر فرانت و API پشت یک دامنه با reverse proxy هستند، CORS را با origin واقعی مرورگر/وب‌ویو ست کن.

### ۲.۳ بالا آوردن

```powershell
docker compose up --build -d
```

Migration در استارت بک‌اند اجرا می‌شود. در صورت نیاز جداگانه:

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m alembic upgrade head
```

سلامت:

- `https://api.example.com/api/v1/health` → وضعیت ok  
- فرانت باز شود و بتوانی پروفایل/تسک بسازی  
- Profile → اعلان‌ها: حتی بدون push، کارت یادآور با due/poll کار می‌کند  

برای لوکال توسعه:

```powershell
# از ریشهٔ ریپو
docker compose up --build -d
# فرانت: http://localhost:3000
# API:   http://localhost:8000/api/v1/health
```

---

## ۳) ساخت APK (بدون Firebase)

### ۳.۱ Build با آدرس عمومی API

آدرس API در زمان build داخل باندل قفل می‌شود. برای گوشی واقعی **هرگز** `localhost` نگذار مگر با `adb reverse`.

```powershell
Set-Location frontend
$env:NEXT_PUBLIC_API_BASE_URL = "https://api.example.com/api/v1"
npm run build:mobile
```

این کار:

1. `next build` → پوشهٔ `out/`  
2. `npx cap sync android` → کپی به پروژهٔ اندروید  

### ۳.۲ باز کردن Android Studio

```powershell
npm run cap:open
```

### ۳.۳ تست سریع (debug) — فقط برای خودت

```powershell
Set-Location frontend
$env:JAVA_HOME = "C:\Program Files\Java\jdk-21"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:NEXT_PUBLIC_API_BASE_URL = "https://api.example.com/api/v1"
npm run build:apk:debug
```

این دستور build وب، sync کپسیتر و Gradle را پشت سر هم اجرا می‌کند. خروجی:

`frontend/android/app/build/outputs/apk/debug/app-debug.apk`

روی گوشی: Settings → اجازهٔ نصب از منبع ناشناس برای همان فایل‌منیجر/مرورگر.

### ۳.۴ APK تمیز برای ارائه (signed release) — این را پخش کن

برای **disciplino.ir** مسیر ساده:

```powershell
Set-Location frontend
$env:JAVA_HOME = "C:\Program Files\Microsoft\jdk-21.0.12.8-hotspot"  # یا مسیر JDK 21 خودت
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
npm run create:keystore          # یک‌بار؛ خروجی در %USERPROFILE%\secrets\disiplino\
npm run build:apk:release:prod   # API = https://disciplino.ir/api/v1
```

- فایل‌های `.jks` و `release-signing.env` را **بیرون Git** بکاپ بگیر؛ گم شدن = آپدیت با همان امضا غیرممکن می‌شود.
- خروجی: `frontend/android/app/build/outputs/apk/release/app-release.apk`

مسیر دستی (اگر خودت keystore داری):

```powershell
$env:DISIPLINO_KEYSTORE_FILE = "D:\secrets\disiplino-release.jks"
$env:DISIPLINO_KEYSTORE_PASSWORD = "<store password>"
$env:DISIPLINO_KEY_ALIAS = "<alias>"
$env:DISIPLINO_KEY_PASSWORD = "<key password>"
$env:NEXT_PUBLIC_API_BASE_URL = "https://disciplino.ir/api/v1"
npm run build:apk:release
```

آیکن launcher، Adaptive Icon و splash برند دیسیپلینو داخل پروژه آماده‌اند. برای فروشگاه ایرانی هنوز باید چند اسکرین‌شات فارسی در اندازه‌های مورد قبول پنل آماده کنی.

اگر رابط گرافیکی را ترجیح می‌دهی، مسیر Android Studio → **Build → Generate Signed App Bundle / APK** همچنان قابل استفاده است.

---

## ۴) توزیع برای کاربر ایرانی

دو مسیر تمیز؛ یکی را انتخاب کن (یا هر دو).

### ۴.۱ صفحهٔ دانلود روی سایت خودت (سریع‌ترین)

1. `app-release.apk` را در `frontend/landing/download/disiplino.apk` بگذار و فرانت را rebuild کن؛ لینک عمومی: `https://disciplino.ir/download/disiplino.apk` (جزئیات در `LANDING.md`).  
2. روی لندینگ دکمهٔ «دانلود APK» همان مسیر را باز می‌کند؛ در صورت نیاز یک خط راهنمای «اجازهٔ نصب از منابع ناشناس» کافی است.  
3. نسخه و تاریخ را زیر دکمه یا در یادداشت انتشار بنویس.  
4. لینک را برای تسترها بفرست؛ بدون VPN باید دانلود شود.

### ۴.۲ کافه‌بازار (تمیزترین برای مخاطب عمومی ایران)

مرجع عملی رایج توسعه‌دهندگان: پیشخوان بازار  
`https://pishkhan.cafebazaar.ir`

مراحل خلاصه (جزئیات پنل ممکن است کمی عوض شود؛ اگر UI فرق داشت همان منطق را دنبال کن):

1. ثبت‌نام / ورود در **پیشخوان کافه‌بازار**.  
2. تکمیل حساب **حقیقی یا حقوقی** (احراز هویت؛ معمولاً کد ملی / مدارک و شماره موبایل به نام متقاضی).  
3. پذیرش قرارداد عرضه و تکمیل پروفایل توسعه‌دهنده (نام نمایشی فارسی).  
4. ایجاد برنامهٔ جدید با package name دقیقاً: `app.disiplino`  
5. بارگذاری **همان APK امضاشدهٔ release** (نه debug).  
6. تکمیل متن‌های فروشگاهی: عنوان، توضیح کوتاه/بلند فارسی، دسته‌بندی، آیکن، اسکرین‌شات، طبقه‌بندی سنی.  
7. ارسال برای بررسی / رهانش؛ بعد از تأیید کارشناسان منتشر می‌شود.  
8. برای نسخهٔ بعد: APK جدید با `versionCode` بالاتر و همان امضای keystore.

**مایکت** مسیر موازی مشابه است (ثبت توسعه‌دهنده → آپلود APK → ارسال برای تأیید). اگر فقط یک مارکت می‌خواهی، برای شروع کافه‌بازار کافی است.

### ۴.۳ Google Play؟

برای مخاطب اصلی ایران **اولویت نیست**. اگر بعداً خواستی، AAB + حساب Play لازم است و کاربر داخل کشور معمولاً باز هم با محدودیت مواجه است.

---

## ۵) نوتیف — چه چیزی را الان روشن کنی

### ۵.۱ حداقل قابل ارائه (اجباری — بدون گوگل)

1. اپ را نصب کن و یک‌بار آنلاین شو (sync/snapshot).  
2. تسک/عادت با یادآور بساز.  
3. وقتی اپ باز است یا بعد از باز کردن مجدد: **کارت درون‌اپ** باید بیاید.  
4. Profile → اعلان‌ها: تنظیم پایان روز / timezone را یک‌بار ذخیره کن.

این مسیر به FCM و VAPID وابسته نیست.

### ۵.۲ PWA روی مرورگر (اختیاری)

اگر نسخهٔ وب نصب‌شونده هم می‌خواهی:

```powershell
npx --yes web-push generate-vapid-keys
```

کلیدها را در `.env` سرور بگذار، سرویس را ری‌استارت کن، روی HTTPS در مرورگر مجوز اعلان بده و «فعال‌سازی push» را بزن.

### ۵.۳ بیرون‌اپ روی APK بدون Firebase (پیشنهاد فاز بعد)

برای زنگ سینی سیستم وقتی اپ بسته است، به‌جای FCM در بازار ایران:

- Capacitor **Local Notifications** روی دستگاه زمان‌بندی شود  
- همان قوانین یادآور از سرور/IndexedDB خوانده شود  

این کار در کد فعلی هنوز به‌صورت کامل اجباری نشده؛ برای ارائهٔ اول لازم نیست.

### ۵.۴ FCM (فقط اگر عمداً می‌خواهی)

اگر سرور و تیم توسعه به کنسول گوگل پایدار دسترسی دارند:

1. Firebase Console → Android app با `app.disiplino`  
2. `frontend/android/app/google-services.json` (gitignored)  
3. سرویس‌اکانت → `FCM_PROJECT_ID` + `FCM_SERVICE_ACCOUNT_JSON` روی سرور  
4. دوباره `build:mobile` و نصب APK  
5. در اپ مسیر نیتیو push را فعال کن  

بدون این فایل، Gradle عمداً پلاگین google-services را skip می‌کند و مشکلی برای مسیر ایران نیست.

---

## ۶) تأیید کیفیت قبل از پخش

1. **آنلاین:** ساخت تسک، تیک، عادت، هدف، journal.  
2. **هواپیما:** باز کردن اپ، دیدن Today، تیک زدن (outbox).  
3. **آنلاین مجدد:** sync در Profile؛ داده روی سرور هم‌تراز شود.  
4. **یادآور:** کارت درون‌اپ دیده شود.  
5. **نصب تازه:** APK را پاک و دوباره نصب کن؛ bootstrap پروفایل و ورود/ثبت‌نام اختیاری را چک کن.

---

## ۷) عیب‌یابی سریع

| علامت | علت محتمل | کار |
| --- | --- | --- |
| API از APK صدا زده نمی‌شود | CORS یا HTTP بدون TLS | originهای Capacitor + HTTPS |
| اپ به `localhost:8000` می‌زند | build با URL اشتباه | دوباره `build:mobile` با URL عمومی |
| کاربر نمی‌تواند دانلود کند | هاست خارج/فیلتر | هاست دسترس داخل + صفحهٔ دانلود یا کافه‌بازار |
| فقط کارت درون‌اپ، زنگ سیستم نیست | FCM/Local Notifications ست نشده | برای ارائهٔ اول طبیعی است؛ بخش ۵.۱ کافی است |
| بازار APK را رد کرد | debug بودن / package / امضا / محتوا | release signed + `app.disiplino` + متن فارسی کامل |
| Web Push کار نمی‌کند | VAPID خالی | فقط برای PWA؛ APK را متوقف نکن |

سلامت API: `GET /api/v1/health`  
تست یادآور سرور (اگر subscription داشته باشی): `POST /api/v1/notifications/test`

---

## ۸) دستورهای خلاصه (کپی‌پیست)

```powershell
# --- سرور ---
Copy-Item .env.example .env
# .env را ویرایش کن (حداقل DB، JWT، CORS، NEXT_PUBLIC_API_BASE_URL)
docker compose up --build -d

# --- APK برای گوشی واقعی ---
Set-Location frontend
$env:NEXT_PUBLIC_API_BASE_URL = "https://api.example.com/api/v1"
npm run build:mobile
npm run cap:open
# Android Studio → Generate Signed APK (release)
# خروجی را روی سایت بگذار یا در pishkhan.cafebazaar.ir بارگذاری کن
```

لوکال سریع:

```powershell
docker compose up --build -d
Start-Process http://localhost:3000
```

---

## ۹) ترتیب پیشنهادی روز ارائه

```text
روز ۱: سرور HTTPS + تست وب (پروفایل، تسک، کارت یادآور)
روز ۲: build:mobile + signed APK + نصب روی گوشی بدون VPN
روز ۳: صفحهٔ دانلود یا ثبت در پیشخوان کافه‌بازار
بعداً: Local Notifications / VAPID / (اختیاری) FCM
```

---

## ۱۰) خارج از scope این راهنما

- حساب Google Play و سیاست‌های پلی  
- iOS بومی / APNs (نیاز به Mac و حساب اپل؛ تا آن زمان PWA مسیر آیفون است)  
- پیاده‌سازی کامل Local Notifications (گام بعد از ارائهٔ APK)  
- هزینه/مدارک دقیق اشتراک سالانهٔ بازار (در پنل پیشخوان همان لحظه نمایش داده می‌شود)

وقتی چک‌لیست بخش «مسیر ایران» تیک خورد، برای مخاطب داخل کشور یک APK تمیز و قابل ارائه داری — بدون وابستگی بحرانی به گوگل.
