import type {
  HabitSchedule,
  Label,
  NotificationSettings,
  Profile,
  ReminderRule,
  Subtask,
  TaskKind,
  TaskPriority,
  TaskStatus,
} from "@/features/identity/types";

export type TaskDayStatus =
  | "open"
  | "completed"
  | "closed_pending_review"
  | "not_completed"
  | "not_needed";

export type TaskOccurrenceType = "scheduled" | "carry_over";
export type RecurrenceSchedule = "daily" | "weekly";
export type TaskResolution = "completed" | "not_completed" | "not_needed";

export interface ProfileRecord extends Profile {
  token?: string | null;
}

export interface TaskRecord {
  id: string;
  profile_id: string;
  kind: TaskKind;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  status_before_deletion: TaskStatus | null;
  recurrence_schedule: RecurrenceSchedule | null;
  recurrence_weekdays: number[] | null;
  recurrence_start: string | null;
  recurrence_end: string | null;
  due_time: string | null;
  has_image: boolean;
  archived_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskOccurrenceRecord {
  id: string;
  task_id: string;
  profile_id: string;
  day: string;
  occurrence_type: TaskOccurrenceType;
  source_occurrence_id: string | null;
  status: TaskDayStatus;
  created_at: string;
  closed_at: string | null;
}

export interface SubtaskRecord extends Subtask {
  task_id: string;
  deleted_at?: string | null;
}

export interface LabelRecord extends Label {
  profile_id: string;
  deleted_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface TaskLabelRecord {
  taskId: string;
  labelId: string;
}

export interface HabitRecord {
  id: string;
  profile_id: string;
  title: string;
  schedule: HabitSchedule;
  weekdays: number[];
  minimum_value: string | null;
  unit: string | null;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface HabitLogRecord {
  id: string;
  habit_id: string;
  profile_id: string;
  day: string;
  is_completed: boolean;
  value: string | null;
  recorded_at?: string;
  deleted_at?: string | null;
}

export interface GoalActionRecord {
  id: string;
  goal_id: string;
  item_type: "task" | "habit";
  item_id: string;
  deleted_at?: string | null;
}

export interface GoalRecord {
  id: string;
  profile_id: string;
  title: string;
  target_date: string;
  status: "active" | "completed";
  show_on_today: boolean;
  has_image: boolean;
  completed_at: string | null;
  updated_at: string;
  created_at?: string;
  deleted_at?: string | null;
}

export interface DailyEntryRecord {
  id: string;
  profile_id: string;
  day: string;
  note: string | null;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface DailyPhotoRecord {
  id: string;
  entry_id: string;
  profile_id: string;
  content_type: string;
  created_at: string;
  deleted_at?: string | null;
}

export interface ImageBlobRecord {
  id: string;
  kind: "task" | "goal" | "daily_photo";
  ownerId: string;
  blob: Blob;
  contentType: string;
}

export type OutboxMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface OutboxRecord {
  id?: number;
  createdAt: string;
  action: string;
  path: string;
  method: OutboxMethod;
  body: unknown;
  entityType: string;
  entityId: string;
  lastError?: string | null;
  failedAt?: string | null;
}

export interface NotificationSettingsRecord extends NotificationSettings {
  id: string;
  profile_id: string;
}

export interface ReminderRuleRecord extends ReminderRule {
  profile_id: string;
  item_type: "task" | "habit" | "goal";
  item_id: string;
  deleted_at?: string | null;
}

export interface SyncMetaRecord {
  key: string;
  value: string | null;
}

export interface SyncSnapshot {
  profile: Profile;
  tasks: TaskRecord[];
  task_occurrences: TaskOccurrenceRecord[];
  subtasks: SubtaskRecord[];
  labels: LabelRecord[];
  task_labels: Array<{ task_id: string; label_id: string }>;
  habits: HabitRecord[];
  habit_logs: HabitLogRecord[];
  goals: GoalRecord[];
  goal_actions: GoalActionRecord[];
  daily_entries: DailyEntryRecord[];
  daily_photos: DailyPhotoRecord[];
  notification_settings: NotificationSettingsRecord | null;
  reminder_rules: ReminderRuleRecord[];
  generated_at?: string;
}
