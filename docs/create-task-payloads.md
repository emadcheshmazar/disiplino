# ساخت تسک — `POST /api/v1/tasks`

## مدل تایپ‌اسکریپت

```ts
type TaskPriority = "frog" | "important" | "normal";
type TaskPlacement = "today" | "inbox";
type RecurrenceSchedule = "daily" | "weekly";

interface CreateTaskRequest {
  // الزامی
  title: string; // 1..160

  // اختیاری، پیش‌فرض "today"
  placement?: TaskPlacement;

  // اختیاری + نال‌پذیر، پیش‌فرض null
  // اگر placement === "today" الزامی است، اگر "inbox" باشد باید نباشد
  day?: string | null; // "YYYY-MM-DD"

  // اختیاری، پیش‌فرض "normal"
  priority?: TaskPriority;

  // اختیاری + نال‌پذیر، پیش‌فرض null
  description?: string | null; // حداکثر 2000

  // اختیاری، پیش‌فرض []
  label_ids?: string[]; // UUID

  // اختیاری، پیش‌فرض []
  // برای تسک تکرارشونده باید خالی باشد
  subtasks?: string[]; // هر عنوان 1..160

  // اختیاری + نال‌پذیر، پیش‌فرض null
  recurrence_schedule?: RecurrenceSchedule | null;

  // اختیاری، پیش‌فرض []
  // weekly: حداقل یک عدد | daily: باید خالی باشد
  // 0=دوشنبه 1=سه‌شنبه 2=چهارشنبه 3=پنجشنبه 4=جمعه 5=شنبه 6=یکشنبه
  recurrence_weekdays?: number[]; // 0..6

  // اختیاری + نال‌پذیر، پیش‌فرض null
  due_time?: string | null; // "HH:MM:SS"

  // اختیاری؛ اگر نباشد سرور پیش‌فرض پروفایل را کپی می‌کند
  // حداکثر ۵ فاصله؛ enabled=false همهٔ قوانین را خاموش می‌کند بدون حذف offsetها
  reminders?: {
    enabled?: boolean; // پیش‌فرض true
    offsets_minutes?: number[]; // 0..527040، حداکثر ۵ قلم
  };
}
```

## نمونه‌ها

### ۱. امروز (یک‌باره)

```json
{
  "title": "آماده‌سازی جلسه هفتگی",
  "placement": "today",
  "day": "2026-07-26",
  "priority": "frog",
  "description": "دستور جلسه را از تیم بگیر و اسلایدها را نهایی کن.",
  "label_ids": [
    "550e8400-e29b-41d4-a716-446655440000",
    "550e8400-e29b-41d4-a716-446655440001"
  ],
  "subtasks": ["جمع‌آوری دستور جلسه", "نهایی‌سازی اسلاید", "ارسال دعوت‌نامه"],
  "recurrence_schedule": null,
  "recurrence_weekdays": [],
  "due_time": "14:30:00",
  "reminders": {
    "enabled": true,
    "offsets_minutes": [1440, 30]
  }
}
```

### ۲. روزانه

```json
{
  "title": "ورزش صبحگاهی",
  "placement": "today",
  "day": "2026-07-26",
  "priority": "important",
  "description": "۲۰ دقیقه کشش و دویدن سبک.",
  "label_ids": ["550e8400-e29b-41d4-a716-446655440002"],
  "subtasks": [],
  "recurrence_schedule": "daily",
  "recurrence_weekdays": [],
  "due_time": "07:00:00"
}
```

### ۳. هفتگی (شنبه و دوشنبه)

```json
{
  "title": "مطالعه کتاب",
  "placement": "today",
  "day": "2026-07-26",
  "priority": "normal",
  "description": "هر جلسه حداقل ۳۰ صفحه.",
  "label_ids": ["550e8400-e29b-41d4-a716-446655440003"],
  "subtasks": [],
  "recurrence_schedule": "weekly",
  "recurrence_weekdays": [5, 0],
  "due_time": "21:00:00"
}
```

---

# ساخت لیبل — `POST /api/v1/labels`

لیبل باید قبل از تسک ساخته شود؛ `id` برگشتی همان چیزی است که در `label_ids` تسک می‌گذاری.

## مدل تایپ‌اسکریپت

```ts
interface CreateLabelRequest {
  // الزامی
  title: string; // 1..48

  // الزامی
  color: string; // "#RRGGBB" — دقیقاً شش رقم هگز
}

interface LabelResponse {
  id: string; // UUID
  title: string;
  color: string;
}
```

## نمونه

درخواست:

```json
{
  "title": "کار",
  "color": "#3B82F6"
}
```

پاسخ (۲۰۱):

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "title": "کار",
  "color": "#3B82F6"
}
```

---

# ساخت عادت — `POST /api/v1/habits`

عادت فقط دو حالت دارد: روزانه و هفتگی. برخلاف تسک، عادت `day` و `due_time` و لیبل ندارد.

## مدل تایپ‌اسکریپت

```ts
type HabitSchedule = "daily" | "weekly";

interface CreateHabitRequest {
  // الزامی
  title: string; // 1..120

  // اختیاری، پیش‌فرض "daily"
  schedule?: HabitSchedule;

  // اختیاری، پیش‌فرض []
  // weekly: حداقل یک عدد | daily: نادیده گرفته و [] ذخیره می‌شود
  // 0=دوشنبه 1=سه‌شنبه 2=چهارشنبه 3=پنجشنبه 4=جمعه 5=شنبه 6=یکشنبه
  weekdays?: number[]; // 0..6

  // اختیاری + نال‌پذیر، پیش‌فرض null
  // اگر null باشد عادت فقط تیک‌خوردنی است، اگر عدد باشد مقدارمحور می‌شود
  minimum_value?: number | null; // >= 0

  // اختیاری + نال‌پذیر، پیش‌فرض null
  // فقط وقتی مجاز است که minimum_value داده شده باشد
  unit?: string | null; // 1..24
}
```

## نمونه‌ها

### ۱. روزانه

```json
{
  "title": "نوشیدن آب",
  "schedule": "daily",
  "weekdays": [],
  "minimum_value": 8,
  "unit": "لیوان"
}
```

### ۲. هفتگی (شنبه و دوشنبه)

```json
{
  "title": "دویدن",
  "schedule": "weekly",
  "weekdays": [5, 0],
  "minimum_value": 5,
  "unit": "کیلومتر"
}
```

---

# ساخت هدف — `POST /api/v1/goals`

هدف حالت تکرار ندارد؛ فقط یک تاریخ هدف دارد و می‌تواند به تسک‌ها و عادت‌های موجود لینک شود.

## مدل تایپ‌اسکریپت

```ts
type GoalLinkType = "task" | "habit";

interface GoalActionRequest {
  // الزامی
  item_type: GoalLinkType;

  // الزامی — باید تسک یا عادتِ موجود همین پروفایل باشد، وگرنه ۴۰۹
  item_id: string; // UUID
}

interface GoalRequest {
  // الزامی
  title: string; // 1..160

  // الزامی
  target_date: string; // "YYYY-MM-DD"

  // اختیاری، پیش‌فرض true
  show_on_today?: boolean;

  // اختیاری، پیش‌فرض []
  // یک آیتم تکراری مجاز نیست
  actions?: GoalActionRequest[];
}
```

## نمونه

```json
{
  "title": "آماده شدن برای نیم‌ماراتن",
  "target_date": "2026-12-01",
  "show_on_today": true,
  "actions": [
    { "item_type": "habit", "item_id": "550e8400-e29b-41d4-a716-446655440010" },
    { "item_type": "task", "item_id": "550e8400-e29b-41d4-a716-446655440011" }
  ]
}
```

کاور هدف جدا ست می‌شود: `PUT /api/v1/goals/{goal_id}/image` با بدنه `{ "data_url": "data:image/png;base64,..." }`.
