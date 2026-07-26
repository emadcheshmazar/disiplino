export interface Profile {
  id: string;
  display_name: string;
  created_at: string;
  updated_at: string;
}

export interface ReminderRule {
  id: string;
  offset_minutes: number;
  is_enabled: boolean;
}

export interface ReminderSettingsPayload {
  enabled?: boolean;
  offsets_minutes?: number[];
}

export interface NotificationSettings {
  timezone: string;
  day_end_time: string;
  push_enabled: boolean;
  default_task_offsets: number[];
  default_habit_offsets: number[];
  default_goal_offsets: number[];
  locale: string;
}

export interface PushSubscriptionRecord {
  id: string;
  provider: "web_push" | "fcm" | "apns";
  endpoint: string;
  user_agent: string | null;
  created_at: string;
  last_success_at: string | null;
}

export interface DueReminder {
  scheduled_id: string;
  rule_id: string;
  item_type: "task" | "habit" | "goal";
  item_id: string;
  title: string;
  offset_minutes: number;
  target_day: string;
  fire_at: string;
  due_at: string;
}

export interface ScheduledReminder {
  id: string;
  rule_id: string;
  target_day: string;
  fire_at: string;
  status: "pending" | "sending" | "sent" | "skipped" | "failed";
  acknowledged_at: string | null;
}

export interface TestNotificationResult {
  devices: number;
  delivered: number;
  detail: string | null;
}

export interface BootstrapProfileResponse {
  profile: Profile;
  token: string;
}

export type TaskPriority = "frog" | "important" | "normal";
export type TaskKind = "one_off" | "recurring";
export type TaskStatus =
  | "inbox"
  | "today_open"
  | "review_pending"
  | "completed"
  | "not_completed"
  | "not_needed"
  | "deleted";

export interface Task {
  id: string;
  title: string;
  description: string | null;
  kind: TaskKind;
  priority: TaskPriority;
  status: TaskStatus;
  created_at: string;
  updated_at: string;
  labels: Label[];
  subtasks: Subtask[];
  subtask_completed_count: number;
  subtask_total_count: number;
  subtask_progress_percent: number;
  recurrence_schedule: "daily" | "weekly" | null;
  recurrence_weekdays: number[];
  due_time: string | null;
  occurrence_id: string | null;
  occurrence_day: string | null;
  occurrence_status:
    | "open"
    | "completed"
    | "closed_pending_review"
    | "not_completed"
    | "not_needed"
    | null;
  occurrence_type: "scheduled" | "carry_over" | null;
  occurrence_closed_at: string | null;
  has_image: boolean;
  archived_at: string | null;
  reminders?: ReminderRule[];
}

export interface Label {
  id: string;
  title: string;
  color: string;
}

export interface Subtask {
  id: string;
  title: string;
  position: number;
  completed_at: string | null;
}

export type HabitSchedule = "daily" | "weekly";

export interface Habit {
  id: string;
  title: string;
  schedule: HabitSchedule;
  weekdays: number[];
  minimum_value: string | null;
  unit: string | null;
  is_active: boolean;
  created_at: string;
  reminders?: ReminderRule[];
}

export interface HabitToday extends Habit {
  day: string;
  is_completed: boolean;
  value: string | null;
  streak: number;
}

export interface HabitHeatmapDay {
  day: string;
  is_scheduled: boolean;
  is_completed: boolean;
}

export interface HabitHeatmap {
  habit: Habit;
  days: HabitHeatmapDay[];
}

export interface DailyPhoto {
  id: string;
  content_type: string;
  created_at: string;
}

export interface DailyEntry {
  day: string;
  note: string | null;
  photos: DailyPhoto[];
}

export interface Goal {
  id: string;
  title: string;
  target_date: string;
  status: "active" | "completed";
  show_on_today: boolean;
  has_image: boolean;
  actions: Array<{ id: string; item_type: "task" | "habit"; item_id: string }>;
  completed_at: string | null;
  updated_at: string;
  reminders?: ReminderRule[];
}

export interface WeeklyReport {
  start_day: string;
  end_day: string;
  completed_task_count: number;
  task_count: number;
  completed_habit_count: number;
  habit_log_count: number;
  journal_day_count: number;
}

export interface CalendarGoal {
  id: string;
  title: string;
  has_image: boolean;
  is_completed: boolean;
  updated_at: string;
}

export interface CalendarDaySummary {
  day: string;
  task_count: number;
  completed_task_count: number;
  scheduled_habit_count: number;
  completed_habit_count: number;
  has_journal: boolean;
  journal_photo_id: string | null;
  has_goal_due: boolean;
  goals: CalendarGoal[];
}

export interface CalendarMonth {
  month: string;
  days: CalendarDaySummary[];
}

export interface CalendarDayDetail {
  day: string;
  tasks: Array<{ id: string; title: string; priority: TaskPriority; status: string; is_planned: boolean }>;
  habits: Array<{ id: string; title: string; is_completed: boolean; value: string | null; unit: string | null }>;
  goals: CalendarGoal[];
  journal: { note: string | null; photo_ids: string[] } | null;
}
