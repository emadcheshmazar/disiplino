import { addDaysIso, nowIso } from "@/features/storage/lib/date-iso";
import type {
  SubtaskRecord,
  TaskOccurrenceRecord,
  TaskRecord,
  TaskResolution,
} from "@/features/storage/types";
import {
  TaskDayStatus,
  TaskKind,
  TaskNotFoundError,
  TaskOccurrenceType,
  TaskStatus,
  TaskTransitionError,
  isScheduledForDay,
  validateRecurrence,
} from "@/features/tasks/domain/task-domain";

export interface TaskLifecycleState {
  tasks: Map<string, TaskRecord>;
  occurrences: Map<string, TaskOccurrenceRecord>;
  subtasks: Map<string, SubtaskRecord>;
}

export function createLifecycleState(
  tasks: TaskRecord[],
  occurrences: TaskOccurrenceRecord[],
  subtasks: SubtaskRecord[],
): TaskLifecycleState {
  return {
    tasks: new Map(tasks.map((task) => [task.id, structuredClone(task)])),
    occurrences: new Map(occurrences.map((row) => [row.id, structuredClone(row)])),
    subtasks: new Map(subtasks.map((row) => [row.id, structuredClone(row)])),
  };
}

function requireTask(state: TaskLifecycleState, profileId: string, taskId: string): TaskRecord {
  const task = state.tasks.get(taskId);
  if (!task || task.profile_id !== profileId || task.deleted_at) {
    throw new TaskNotFoundError();
  }
  return task;
}

function subtasksFor(state: TaskLifecycleState, taskId: string): SubtaskRecord[] {
  return [...state.subtasks.values()]
    .filter((row) => row.task_id === taskId && !row.deleted_at)
    .sort((a, b) => a.position - b.position);
}

function occurrencesForTask(state: TaskLifecycleState, taskId: string): TaskOccurrenceRecord[] {
  return [...state.occurrences.values()]
    .filter((row) => row.task_id === taskId)
    .sort((a, b) => a.day.localeCompare(b.day) || a.created_at.localeCompare(b.created_at));
}

function getOccurrence(
  state: TaskLifecycleState,
  taskId: string,
  day: string,
  occurrenceType: string,
): TaskOccurrenceRecord | undefined {
  return [...state.occurrences.values()].find(
    (row) =>
      row.task_id === taskId && row.day === day && row.occurrence_type === occurrenceType,
  );
}

function reviewOccurrences(state: TaskLifecycleState, profileId: string): TaskOccurrenceRecord[] {
  return [...state.occurrences.values()].filter((row) => {
    if (row.profile_id !== profileId || row.status !== TaskDayStatus.CLOSED_PENDING_REVIEW) {
      return false;
    }
    const task = state.tasks.get(row.task_id);
    return Boolean(task && !task.deleted_at && !task.archived_at);
  });
}

function newId(): string {
  return crypto.randomUUID();
}

export function materializeRecurringForDay(
  state: TaskLifecycleState,
  profileId: string,
  day: string,
): TaskOccurrenceRecord[] {
  const created: TaskOccurrenceRecord[] = [];
  for (const task of state.tasks.values()) {
    if (
      task.profile_id !== profileId ||
      task.kind !== TaskKind.RECURRING ||
      task.deleted_at ||
      task.archived_at ||
      task.status === TaskStatus.DELETED
    ) {
      continue;
    }
    if (task.recurrence_start && task.recurrence_start > day) continue;
    if (task.recurrence_end && task.recurrence_end < day) continue;
    if (!isScheduledForDay(task.recurrence_schedule, task.recurrence_weekdays, day)) continue;
    if (getOccurrence(state, task.id, day, TaskOccurrenceType.SCHEDULED)) continue;
    const occurrence: TaskOccurrenceRecord = {
      id: newId(),
      task_id: task.id,
      profile_id: profileId,
      day,
      occurrence_type: TaskOccurrenceType.SCHEDULED,
      source_occurrence_id: null,
      status: TaskDayStatus.OPEN,
      created_at: nowIso(),
      closed_at: null,
    };
    state.occurrences.set(occurrence.id, occurrence);
    created.push(occurrence);
  }
  return created;
}

export function rollover(state: TaskLifecycleState, profileId: string, today: string): number {
  const openBefore = [...state.occurrences.values()].filter((row) => {
    if (row.profile_id !== profileId || row.status !== TaskDayStatus.OPEN || row.day >= today) {
      return false;
    }
    const task = state.tasks.get(row.task_id);
    return Boolean(task && !task.deleted_at && !task.archived_at);
  });
  const closedAt = nowIso();
  for (const occurrence of openBefore) {
    occurrence.status = TaskDayStatus.CLOSED_PENDING_REVIEW;
    occurrence.closed_at = closedAt;
    const task = state.tasks.get(occurrence.task_id);
    if (task?.kind === TaskKind.ONE_OFF) {
      task.status = TaskStatus.REVIEW_PENDING;
      task.updated_at = closedAt;
    }
  }
  return openBefore.length;
}

export function planToday(
  state: TaskLifecycleState,
  profileId: string,
  taskId: string,
  day: string,
  occurrenceId?: string | null,
): TaskRecord {
  const task = requireTask(state, profileId, taskId);
  let reviews = reviewOccurrences(state, profileId).filter((row) => row.task_id === task.id);
  if (task.status !== TaskStatus.INBOX && !reviews.length) {
    throw new TaskTransitionError("Task cannot be planned for today from its current state.");
  }
  if (occurrenceId) {
    reviews = reviews.filter((row) => row.id === occurrenceId);
    if (!reviews.length) {
      throw new TaskTransitionError("Task review occurrence was not found.");
    }
  }
  const closedAt = nowIso();
  for (const review of reviews) {
    review.status = TaskDayStatus.NOT_COMPLETED;
    review.closed_at = closedAt;
  }
  const occurrenceType = reviews.length
    ? TaskOccurrenceType.CARRY_OVER
    : TaskOccurrenceType.SCHEDULED;
  if (getOccurrence(state, task.id, day, occurrenceType)) {
    throw new TaskTransitionError("Task already has this occurrence for the selected day.");
  }
  if (
    (task.status === TaskStatus.INBOX || task.status === TaskStatus.REVIEW_PENDING) &&
    task.kind === TaskKind.ONE_OFF
  ) {
    task.status = TaskStatus.TODAY_OPEN;
  }
  const occurrence: TaskOccurrenceRecord = {
    id: newId(),
    task_id: task.id,
    profile_id: profileId,
    day,
    occurrence_type: occurrenceType,
    source_occurrence_id: reviews[0]?.id ?? null,
    status: TaskDayStatus.OPEN,
    created_at: nowIso(),
    closed_at: null,
  };
  state.occurrences.set(occurrence.id, occurrence);
  task.updated_at = nowIso();
  return task;
}

export function postpone(
  state: TaskLifecycleState,
  profileId: string,
  taskId: string,
  fromDay: string,
  toDay: string,
  occurrenceId?: string | null,
): TaskRecord {
  if (toDay <= fromDay) {
    throw new TaskTransitionError("The target day must be after the current day.");
  }
  const task = requireTask(state, profileId, taskId);
  if (task.archived_at) {
    throw new TaskTransitionError("An archived task cannot be postponed.");
  }
  let occurrence: TaskOccurrenceRecord;
  if (occurrenceId) {
    const selected = state.occurrences.get(occurrenceId);
    if (
      !selected ||
      selected.task_id !== task.id ||
      selected.day !== fromDay ||
      selected.status !== TaskDayStatus.OPEN
    ) {
      throw new TaskTransitionError("Open task occurrence was not found for the selected day.");
    }
    occurrence = selected;
  } else {
    occurrence = findOpenOccurrence(state, task.id, fromDay);
  }
  const openOnTarget = [...state.occurrences.values()].some(
    (row) => row.task_id === task.id && row.day === toDay && row.status === TaskDayStatus.OPEN,
  );
  if (openOnTarget) {
    throw new TaskTransitionError("Task already has an open occurrence on the target day.");
  }
  const closedAt = nowIso();
  occurrence.status = TaskDayStatus.NOT_NEEDED;
  occurrence.closed_at = closedAt;
  let target = getOccurrence(state, task.id, toDay, TaskOccurrenceType.CARRY_OVER);
  if (target) {
    target.status = TaskDayStatus.OPEN;
    target.closed_at = null;
    target.source_occurrence_id = occurrence.id;
  } else {
    target = {
      id: newId(),
      task_id: task.id,
      profile_id: profileId,
      day: toDay,
      occurrence_type: TaskOccurrenceType.CARRY_OVER,
      source_occurrence_id: occurrence.id,
      status: TaskDayStatus.OPEN,
      created_at: closedAt,
      closed_at: null,
    };
    state.occurrences.set(target.id, target);
  }
  if (task.kind === TaskKind.ONE_OFF) {
    task.status = TaskStatus.TODAY_OPEN;
  }
  task.updated_at = closedAt;
  return task;
}

function findOpenOccurrence(
  state: TaskLifecycleState,
  taskId: string,
  day: string,
): TaskOccurrenceRecord {
  const candidates = [TaskOccurrenceType.CARRY_OVER, TaskOccurrenceType.SCHEDULED]
    .map((type) => getOccurrence(state, taskId, day, type))
    .filter((row): row is TaskOccurrenceRecord => Boolean(row && row.status === TaskDayStatus.OPEN));
  if (candidates.length !== 1) {
    throw new TaskTransitionError("Select a specific task occurrence to complete.");
  }
  return candidates[0];
}

function findCompletedOccurrence(
  state: TaskLifecycleState,
  taskId: string,
  day: string,
): TaskOccurrenceRecord {
  const candidates = [TaskOccurrenceType.CARRY_OVER, TaskOccurrenceType.SCHEDULED]
    .map((type) => getOccurrence(state, taskId, day, type))
    .filter(
      (row): row is TaskOccurrenceRecord => Boolean(row && row.status === TaskDayStatus.COMPLETED),
    );
  if (candidates.length !== 1) {
    throw new TaskTransitionError("Select a specific task occurrence to reopen.");
  }
  return candidates[0];
}

function completeTask(
  state: TaskLifecycleState,
  task: TaskRecord,
  occurrence: TaskOccurrenceRecord,
): TaskRecord {
  if (occurrence.status !== TaskDayStatus.OPEN) {
    throw new TaskTransitionError("Only an open task occurrence can be completed.");
  }
  const closedAt = nowIso();
  if (task.kind === TaskKind.ONE_OFF) {
    for (const subtask of subtasksFor(state, task.id)) {
      if (!subtask.completed_at) subtask.completed_at = closedAt;
    }
    task.status = TaskStatus.COMPLETED;
  }
  occurrence.status = TaskDayStatus.COMPLETED;
  occurrence.closed_at = closedAt;
  task.updated_at = closedAt;
  return task;
}

export function complete(
  state: TaskLifecycleState,
  profileId: string,
  taskId: string,
  day: string,
  occurrenceId?: string | null,
): TaskRecord {
  const task = requireTask(state, profileId, taskId);
  let occurrence: TaskOccurrenceRecord;
  if (!occurrenceId) {
    occurrence = findOpenOccurrence(state, task.id, day);
  } else {
    const selected = state.occurrences.get(occurrenceId);
    if (!selected || selected.task_id !== task.id || selected.day !== day) {
      throw new TaskTransitionError("Task occurrence was not found for the selected day.");
    }
    occurrence = selected;
  }
  return completeTask(state, task, occurrence);
}

export function uncomplete(
  state: TaskLifecycleState,
  profileId: string,
  taskId: string,
  day: string,
  occurrenceId?: string | null,
): TaskRecord {
  const task = requireTask(state, profileId, taskId);
  let occurrence: TaskOccurrenceRecord;
  if (!occurrenceId) {
    occurrence = findCompletedOccurrence(state, task.id, day);
  } else {
    const selected = state.occurrences.get(occurrenceId);
    if (!selected || selected.task_id !== task.id || selected.day !== day) {
      throw new TaskTransitionError("Task occurrence was not found for the selected day.");
    }
    occurrence = selected;
  }
  if (occurrence.status !== TaskDayStatus.COMPLETED) {
    throw new TaskTransitionError("Only a completed task occurrence can be reopened.");
  }
  occurrence.status = TaskDayStatus.OPEN;
  occurrence.closed_at = null;
  if (task.kind === TaskKind.ONE_OFF) {
    task.status = TaskStatus.TODAY_OPEN;
  }
  task.updated_at = nowIso();
  return task;
}

export function resolveReview(
  state: TaskLifecycleState,
  profileId: string,
  taskId: string,
  resolution: TaskResolution,
  occurrenceId?: string | null,
): TaskRecord {
  const task = requireTask(state, profileId, taskId);
  let reviews = reviewOccurrences(state, profileId).filter((row) => row.task_id === task.id);
  if (occurrenceId) {
    reviews = reviews.filter((row) => row.id === occurrenceId);
  }
  if (!reviews.length) {
    throw new TaskTransitionError("Task review record is missing.");
  }
  const closedAt = nowIso();
  for (const occurrence of reviews) {
    occurrence.status = resolution;
    occurrence.closed_at = closedAt;
  }
  const stillReviewing = reviewOccurrences(state, profileId).some((row) => row.task_id === task.id);
  if (task.kind === TaskKind.ONE_OFF && !stillReviewing) {
    task.status = resolution;
  }
  task.updated_at = closedAt;
  return task;
}

export function archive(state: TaskLifecycleState, profileId: string, taskId: string): TaskRecord {
  const task = requireTask(state, profileId, taskId);
  if (task.archived_at) {
    throw new TaskTransitionError("Task is already archived.");
  }
  const closedAt = nowIso();
  for (const occurrence of occurrencesForTask(state, task.id)) {
    if (occurrence.status === TaskDayStatus.OPEN) {
      occurrence.status = TaskDayStatus.NOT_NEEDED;
      occurrence.closed_at = closedAt;
    }
  }
  task.archived_at = closedAt;
  task.updated_at = closedAt;
  return task;
}

export function unarchive(state: TaskLifecycleState, profileId: string, taskId: string): TaskRecord {
  const task = state.tasks.get(taskId);
  if (!task || task.profile_id !== profileId || task.deleted_at) {
    throw new TaskNotFoundError();
  }
  if (!task.archived_at) {
    throw new TaskTransitionError("Task is not archived.");
  }
  task.archived_at = null;
  if (task.kind === TaskKind.ONE_OFF) {
    task.status = TaskStatus.INBOX;
  }
  task.updated_at = nowIso();
  return task;
}

export function softDelete(
  state: TaskLifecycleState,
  profileId: string,
  taskId: string,
  today: string,
): { task: TaskRecord; deletedAt: string } {
  const task = requireTask(state, profileId, taskId);
  const deletedAt = nowIso();
  for (const occurrence of [...state.occurrences.values()]) {
    if (
      occurrence.task_id === task.id &&
      occurrence.day === today &&
      occurrence.status === TaskDayStatus.OPEN
    ) {
      occurrence.status = TaskDayStatus.NOT_NEEDED;
      occurrence.closed_at = deletedAt;
    }
  }
  task.status_before_deletion = task.status;
  task.status = TaskStatus.DELETED;
  task.deleted_at = deletedAt;
  task.updated_at = deletedAt;
  return { task, deletedAt };
}

export function undoDelete(
  state: TaskLifecycleState,
  profileId: string,
  taskId: string,
  undoWindowSeconds = 5,
): TaskRecord {
  const task = state.tasks.get(taskId);
  if (!task || task.profile_id !== profileId || !task.deleted_at || !task.status_before_deletion) {
    throw new TaskNotFoundError();
  }
  const deletedAt = Date.parse(task.deleted_at);
  if (Number.isNaN(deletedAt) || Date.now() - deletedAt > undoWindowSeconds * 1000) {
    throw new TaskTransitionError("The undo window has expired.");
  }
  task.status = task.status_before_deletion;
  task.status_before_deletion = null;
  task.deleted_at = null;
  task.updated_at = nowIso();
  return task;
}

export function applySubtaskCompletion(
  state: TaskLifecycleState,
  profileId: string,
  taskId: string,
  subtaskId: string,
  isCompleted: boolean,
): TaskRecord {
  const task = requireTask(state, profileId, taskId);
  const subtask = state.subtasks.get(subtaskId);
  if (!subtask || subtask.task_id !== task.id || subtask.deleted_at) {
    throw new TaskNotFoundError();
  }
  const stamp = nowIso();
  subtask.completed_at = isCompleted ? stamp : null;
  if (!isCompleted && task.status === TaskStatus.COMPLETED) {
    const completed = occurrencesForTask(state, task.id).find(
      (row) => row.status === TaskDayStatus.COMPLETED,
    );
    if (!completed) {
      throw new TaskTransitionError("Completed task day record is missing.");
    }
    completed.status = TaskDayStatus.OPEN;
    completed.closed_at = null;
    task.status = TaskStatus.TODAY_OPEN;
  }
  task.updated_at = stamp;
  const refreshedSubtasks = subtasksFor(state, task.id);
  if (
    isCompleted &&
    task.status === TaskStatus.TODAY_OPEN &&
    refreshedSubtasks.length &&
    refreshedSubtasks.every((row) => row.completed_at)
  ) {
    const open = occurrencesForTask(state, task.id).find(
      (row) => row.status === TaskDayStatus.OPEN,
    );
    if (!open) {
      throw new TaskTransitionError("Open task occurrence is missing.");
    }
    return completeTask(state, task, open);
  }
  return task;
}

export function createOneOffPlannedToday(
  state: TaskLifecycleState,
  input: {
    profileId: string;
    title: string;
    day: string;
    priority?: TaskRecord["priority"];
    description?: string | null;
    dueTime?: string | null;
    id?: string;
  },
): { task: TaskRecord; occurrence: TaskOccurrenceRecord } {
  const stamp = nowIso();
  const task: TaskRecord = {
    id: input.id ?? newId(),
    profile_id: input.profileId,
    kind: TaskKind.ONE_OFF,
    title: input.title,
    description: input.description ?? null,
    priority: input.priority ?? "normal",
    status: TaskStatus.TODAY_OPEN,
    status_before_deletion: null,
    recurrence_schedule: null,
    recurrence_weekdays: null,
    recurrence_start: null,
    recurrence_end: null,
    due_time: input.dueTime ?? null,
    has_image: false,
    archived_at: null,
    deleted_at: null,
    created_at: stamp,
    updated_at: stamp,
  };
  const occurrence: TaskOccurrenceRecord = {
    id: newId(),
    task_id: task.id,
    profile_id: input.profileId,
    day: input.day,
    occurrence_type: TaskOccurrenceType.SCHEDULED,
    source_occurrence_id: null,
    status: TaskDayStatus.OPEN,
    created_at: stamp,
    closed_at: null,
  };
  state.tasks.set(task.id, task);
  state.occurrences.set(occurrence.id, occurrence);
  return { task, occurrence };
}

export function createTaskInState(
  state: TaskLifecycleState,
  input: {
    profileId: string;
    title: string;
    day: string | null;
    priority?: TaskRecord["priority"];
    description?: string | null;
    dueTime?: string | null;
    recurrenceSchedule?: TaskRecord["recurrence_schedule"];
    recurrenceWeekdays?: number[];
    subtaskTitles?: string[];
    subtasks?: Array<{ id?: string; title: string }>;
    occurrenceId?: string;
    id?: string;
  },
): TaskRecord {
  const isRecurring = input.recurrenceSchedule != null;
  if (isRecurring && input.day == null) {
    throw new TaskTransitionError("A recurring task needs a start day.");
  }
  const weekdays = validateRecurrence(input.recurrenceSchedule, input.recurrenceWeekdays ?? []);
  const stamp = nowIso();
  const task: TaskRecord = {
    id: input.id ?? newId(),
    profile_id: input.profileId,
    kind: isRecurring ? TaskKind.RECURRING : TaskKind.ONE_OFF,
    title: input.title,
    description: input.description ?? null,
    priority: input.priority ?? "normal",
    status: input.day != null ? TaskStatus.TODAY_OPEN : TaskStatus.INBOX,
    status_before_deletion: null,
    recurrence_schedule: input.recurrenceSchedule ?? null,
    recurrence_weekdays: isRecurring ? weekdays : null,
    recurrence_start: isRecurring ? input.day : null,
    recurrence_end: null,
    due_time: input.dueTime ?? null,
    has_image: false,
    archived_at: null,
    deleted_at: null,
    created_at: stamp,
    updated_at: stamp,
  };
  state.tasks.set(task.id, task);
  if (
    input.day != null &&
    (!isRecurring || isScheduledForDay(input.recurrenceSchedule, weekdays, input.day))
  ) {
    const occurrence: TaskOccurrenceRecord = {
      id: input.occurrenceId ?? newId(),
      task_id: task.id,
      profile_id: input.profileId,
      day: input.day,
      occurrence_type: TaskOccurrenceType.SCHEDULED,
      source_occurrence_id: null,
      status: TaskDayStatus.OPEN,
      created_at: stamp,
      closed_at: null,
    };
    state.occurrences.set(occurrence.id, occurrence);
  }
  const nested: Array<{ id?: string; title: string }> =
    input.subtasks ??
    (input.subtaskTitles ?? []).map((title) => ({ title }));
  for (const [position, row] of nested.entries()) {
    const subtask: SubtaskRecord = {
      id: row.id ?? newId(),
      task_id: task.id,
      title: row.title,
      position,
      completed_at: null,
      deleted_at: null,
    };
    state.subtasks.set(subtask.id, subtask);
  }
  return task;
}

export function listTodayPairs(
  state: TaskLifecycleState,
  profileId: string,
  day: string,
): Array<{ task: TaskRecord; occurrence: TaskOccurrenceRecord }> {
  materializeRecurringForDay(state, profileId, day);
  return [...state.occurrences.values()]
    .filter((row) => {
      if (row.profile_id !== profileId || row.day !== day) return false;
      if (row.status !== TaskDayStatus.OPEN && row.status !== TaskDayStatus.COMPLETED) return false;
      const task = state.tasks.get(row.task_id);
      return Boolean(task && !task.deleted_at && !task.archived_at);
    })
    .map((occurrence) => ({
      task: state.tasks.get(occurrence.task_id)!,
      occurrence,
    }))
    .sort((a, b) => a.task.created_at.localeCompare(b.task.created_at));
}

export function listReviewPairs(
  state: TaskLifecycleState,
  profileId: string,
): Array<{ task: TaskRecord; occurrence: TaskOccurrenceRecord }> {
  return reviewOccurrences(state, profileId).map((occurrence) => ({
    task: state.tasks.get(occurrence.task_id)!,
    occurrence,
  }));
}

/** Exported for tests that assert day arithmetic stays local. */
export function previousIsoDay(day: string): string {
  return addDaysIso(day, -1);
}
