import type { Label, ReminderRule, Task } from "@/features/identity/types";
import type {
  ReminderRuleRecord,
  SubtaskRecord,
  TaskOccurrenceRecord,
  TaskRecord,
} from "@/features/storage/types";

export function toTaskResponse(
  task: TaskRecord,
  options: {
    occurrence?: TaskOccurrenceRecord | null;
    labels?: Label[];
    subtasks?: SubtaskRecord[];
    reminders?: ReminderRule[] | ReminderRuleRecord[];
  } = {},
): Task {
  const subtasks = (options.subtasks ?? []).filter((row) => !row.deleted_at);
  const completedCount = subtasks.filter((row) => row.completed_at).length;
  const totalCount = subtasks.length;
  const occurrence = options.occurrence;
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    kind: task.kind,
    priority: task.priority,
    status: task.status,
    created_at: task.created_at,
    updated_at: task.updated_at,
    labels: options.labels ?? [],
    subtasks: subtasks.map((row) => ({
      id: row.id,
      title: row.title,
      position: row.position,
      completed_at: row.completed_at,
    })),
    subtask_completed_count: completedCount,
    subtask_total_count: totalCount,
    subtask_progress_percent: totalCount ? Math.round((completedCount / totalCount) * 100) : 0,
    recurrence_schedule: task.recurrence_schedule,
    recurrence_weekdays: task.recurrence_weekdays ?? [],
    due_time: task.due_time,
    occurrence_id: occurrence?.id ?? null,
    occurrence_day: occurrence?.day ?? null,
    occurrence_status: occurrence?.status ?? null,
    occurrence_type: occurrence?.occurrence_type ?? null,
    occurrence_closed_at: occurrence?.closed_at ?? null,
    has_image: task.has_image,
    archived_at: task.archived_at,
    reminders: (options.reminders ?? []).map((rule) => ({
      id: rule.id,
      offset_minutes: rule.offset_minutes,
      is_enabled: rule.is_enabled,
    })),
  };
}
