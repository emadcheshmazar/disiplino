import type { Label, ReminderSettingsPayload, Task, TaskPriority } from "@/features/identity/types";
import { getDomainDb } from "@/features/storage/db";
import { nowIso } from "@/features/storage/lib/date-iso";
import { requireActiveProfileId } from "@/features/storage/lib/session";
import { toTaskResponse } from "@/features/storage/lib/task-mapper";
import { enqueueOutbox } from "@/features/storage/outbox";
import type {
  LabelRecord,
  ReminderRuleRecord,
  SubtaskRecord,
  TaskOccurrenceRecord,
  TaskRecord,
} from "@/features/storage/types";
import {
  createLifecycleState,
  createTaskInState,
  archive as lifecycleArchive,
  complete as lifecycleComplete,
  listReviewPairs,
  listTodayPairs,
  planToday as lifecyclePlanToday,
  postpone as lifecyclePostpone,
  resolveReview as lifecycleResolveReview,
  rollover as lifecycleRollover,
  softDelete as lifecycleSoftDelete,
  applySubtaskCompletion,
  unarchive as lifecycleUnarchive,
  uncomplete as lifecycleUncomplete,
  undoDelete as lifecycleUndoDelete,
} from "@/features/tasks/domain/task-lifecycle";
import { TaskNotFoundError, TaskStatus } from "@/features/tasks/domain/task-domain";

async function loadState(profileId: string) {
  const db = getDomainDb();
  const [tasks, occurrences, subtasks] = await Promise.all([
    db.tasks.where("profile_id").equals(profileId).toArray(),
    db.taskOccurrences.where("profile_id").equals(profileId).toArray(),
    db.subtasks.toArray(),
  ]);
  const taskIds = new Set(tasks.map((task) => task.id));
  return createLifecycleState(
    tasks,
    occurrences,
    subtasks.filter((row) => taskIds.has(row.task_id)),
  );
}

async function persistState(
  state: ReturnType<typeof createLifecycleState>,
  touchedTaskIds: string[],
): Promise<void> {
  const db = getDomainDb();
  await db.transaction(
    "rw",
    db.tasks,
    db.taskOccurrences,
    db.subtasks,
    async () => {
      for (const taskId of touchedTaskIds) {
        const task = state.tasks.get(taskId);
        if (task) await db.tasks.put(task);
        const occs = [...state.occurrences.values()].filter((row) => row.task_id === taskId);
        for (const occurrence of occs) await db.taskOccurrences.put(occurrence);
        const subs = [...state.subtasks.values()].filter((row) => row.task_id === taskId);
        for (const subtask of subs) await db.subtasks.put(subtask);
      }
    },
  );
}

async function labelsForTask(taskId: string): Promise<Label[]> {
  const db = getDomainDb();
  const links = await db.taskLabels.where("taskId").equals(taskId).toArray();
  const labels = await Promise.all(links.map((link) => db.labels.get(link.labelId)));
  return labels
    .filter((label): label is LabelRecord => Boolean(label && !label.deleted_at))
    .map((label) => ({ id: label.id, title: label.title, color: label.color }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

async function remindersFor(itemType: "task", itemId: string): Promise<ReminderRuleRecord[]> {
  const db = getDomainDb();
  return db.reminderRules
    .where("item_id")
    .equals(itemId)
    .filter((row) => row.item_type === itemType && !row.deleted_at)
    .toArray();
}

async function hydrateTask(
  task: TaskRecord,
  occurrence?: TaskOccurrenceRecord | null,
): Promise<Task> {
  const db = getDomainDb();
  const subtasks = await db.subtasks.where("task_id").equals(task.id).toArray();
  return toTaskResponse(task, {
    occurrence,
    labels: await labelsForTask(task.id),
    subtasks,
    reminders: await remindersFor("task", task.id),
  });
}

async function syncReminderRules(
  profileId: string,
  itemType: "task",
  itemId: string,
  reminders?: ReminderSettingsPayload,
): Promise<void> {
  if (!reminders) return;
  const db = getDomainDb();
  const existing = await remindersFor(itemType, itemId);
  await db.reminderRules.bulkDelete(existing.map((row) => row.id));
  const offsets = reminders.offsets_minutes ?? [];
  const enabled = reminders.enabled !== false;
  for (const offset of offsets) {
    await db.reminderRules.put({
      id: crypto.randomUUID(),
      profile_id: profileId,
      item_type: itemType,
      item_id: itemId,
      offset_minutes: offset,
      is_enabled: enabled,
    });
  }
}

export async function getTodayTasks(_token: string, day: string): Promise<Task[]> {
  const profileId = await requireActiveProfileId();
  const state = await loadState(profileId);
  const pairs = listTodayPairs(state, profileId, day);
  await persistState(
    state,
    pairs.map((pair) => pair.task.id),
  );
  return Promise.all(pairs.map((pair) => hydrateTask(pair.task, pair.occurrence)));
}

export async function getInboxTasks(_token: string): Promise<Task[]> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const tasks = await db.tasks
    .where("profile_id")
    .equals(profileId)
    .filter(
      (task) =>
        !task.deleted_at &&
        !task.archived_at &&
        task.status === TaskStatus.INBOX &&
        task.kind === "one_off",
    )
    .toArray();
  return Promise.all(tasks.map((task) => hydrateTask(task)));
}

export async function getArchivedTasks(_token: string): Promise<Task[]> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const tasks = await db.tasks
    .where("profile_id")
    .equals(profileId)
    .filter((task) => Boolean(task.archived_at) && !task.deleted_at)
    .toArray();
  return Promise.all(tasks.map((task) => hydrateTask(task)));
}

export async function getReviewTasks(_token: string): Promise<Task[]> {
  const profileId = await requireActiveProfileId();
  const state = await loadState(profileId);
  const pairs = listReviewPairs(state, profileId);
  return Promise.all(pairs.map((pair) => hydrateTask(pair.task, pair.occurrence)));
}

export async function rolloverTasks(
  _token: string,
  today: string,
): Promise<{ reviewed_task_count: number }> {
  const profileId = await requireActiveProfileId();
  const state = await loadState(profileId);
  const count = lifecycleRollover(state, profileId, today);
  await persistState(state, [...state.tasks.keys()]);
  await enqueueOutbox({
    action: "tasks.rollover",
    path: "/tasks/rollover",
    method: "POST",
    body: { today },
    entityType: "tasks",
    entityId: "rollover",
  });
  return { reviewed_task_count: count };
}

export async function createTask(
  _token: string,
  input: {
    title: string;
    placement: "today" | "inbox";
    day?: string;
    priority?: TaskPriority;
    description?: string | null;
    label_ids?: string[];
    subtasks?: string[];
    recurrence_schedule?: "daily" | "weekly";
    recurrence_weekdays?: number[];
    due_time?: string | null;
    reminders?: ReminderSettingsPayload;
    id?: string;
  },
): Promise<Task> {
  const profileId = await requireActiveProfileId();
  const id = input.id ?? crypto.randomUUID();
  const occurrenceId =
    input.placement === "today" ? crypto.randomUUID() : undefined;
  const nestedSubtasks = (input.subtasks ?? []).map((title) => ({
    id: crypto.randomUUID(),
    title,
  }));
  const state = await loadState(profileId);
  const day = input.placement === "today" ? (input.day ?? null) : null;
  const task = createTaskInState(state, {
    profileId,
    title: input.title,
    day,
    priority: input.priority,
    description: input.description,
    dueTime: input.due_time,
    recurrenceSchedule: input.recurrence_schedule ?? null,
    recurrenceWeekdays: input.recurrence_weekdays,
    subtasks: nestedSubtasks,
    occurrenceId,
    id,
  });
  await persistState(state, [task.id]);
  if (input.label_ids?.length) {
    const db = getDomainDb();
    for (const labelId of input.label_ids) {
      await db.taskLabels.put({ taskId: task.id, labelId });
    }
  }
  await syncReminderRules(profileId, "task", task.id, input.reminders);
  const body = {
    ...input,
    id,
    occurrence_id: occurrenceId,
    subtasks: nestedSubtasks,
  };
  await enqueueOutbox({
    action: "tasks.create",
    path: "/tasks",
    method: "POST",
    body,
    entityType: "task",
    entityId: task.id,
  });
  const occurrence = [...state.occurrences.values()].find(
    (row) => row.task_id === task.id && row.day === day,
  );
  return hydrateTask(task, occurrence);
}

export async function planTaskToday(
  _token: string,
  taskId: string,
  day: string,
  occurrenceId?: string | null,
): Promise<Task> {
  const profileId = await requireActiveProfileId();
  const state = await loadState(profileId);
  const task = lifecyclePlanToday(state, profileId, taskId, day, occurrenceId);
  await persistState(state, [task.id]);
  await enqueueOutbox({
    action: "tasks.planToday",
    path: `/tasks/${taskId}/plan-today`,
    method: "POST",
    body: { day, occurrence_id: occurrenceId ?? undefined },
    entityType: "task",
    entityId: taskId,
  });
  const occurrence = [...state.occurrences.values()].find(
    (row) => row.task_id === taskId && row.day === day && row.status === "open",
  );
  return hydrateTask(task, occurrence);
}

export async function postponeTask(
  _token: string,
  taskId: string,
  fromDay: string,
  toDay: string,
  occurrenceId?: string | null,
): Promise<Task> {
  const profileId = await requireActiveProfileId();
  const state = await loadState(profileId);
  const task = lifecyclePostpone(state, profileId, taskId, fromDay, toDay, occurrenceId);
  await persistState(state, [task.id]);
  await enqueueOutbox({
    action: "tasks.postpone",
    path: `/tasks/${taskId}/postpone`,
    method: "POST",
    body: {
      from_day: fromDay,
      to_day: toDay,
      occurrence_id: occurrenceId ?? undefined,
    },
    entityType: "task",
    entityId: taskId,
  });
  const occurrence = [...state.occurrences.values()].find(
    (row) => row.task_id === taskId && row.day === toDay && row.status === "open",
  );
  return hydrateTask(task, occurrence);
}

export async function promoteSubtaskToTask(
  token: string,
  parentTaskId: string,
  subtaskId: string,
  day: string,
): Promise<{ parent: Task; created: Task }> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const parent = await db.tasks.get(parentTaskId);
  const subtask = await db.subtasks.get(subtaskId);
  if (
    !parent ||
    !subtask ||
    parent.profile_id !== profileId ||
    subtask.task_id !== parentTaskId ||
    subtask.deleted_at
  ) {
    throw new TaskNotFoundError();
  }
  const labelIds = (await labelsForTask(parentTaskId)).map((label) => label.id);
  const created = await createTask(token, {
    title: subtask.title,
    placement: "today",
    day,
    priority: parent.priority as TaskPriority,
    label_ids: labelIds,
  });
  const updatedParent = await deleteSubtask(token, parentTaskId, subtaskId);
  return { parent: updatedParent, created };
}

export async function completeTask(
  _token: string,
  taskId: string,
  day: string,
  occurrenceId?: string | null,
): Promise<Task> {
  const profileId = await requireActiveProfileId();
  const state = await loadState(profileId);
  const task = lifecycleComplete(state, profileId, taskId, day, occurrenceId);
  await persistState(state, [task.id]);
  await enqueueOutbox({
    action: "tasks.complete",
    path: `/tasks/${taskId}/complete`,
    method: "POST",
    body: { day, occurrence_id: occurrenceId ?? undefined },
    entityType: "task",
    entityId: taskId,
  });
  const occurrence = occurrenceId
    ? state.occurrences.get(occurrenceId)
    : [...state.occurrences.values()].find((row) => row.task_id === taskId && row.day === day);
  return hydrateTask(task, occurrence);
}

export async function uncompleteTask(
  _token: string,
  taskId: string,
  day: string,
  occurrenceId?: string | null,
): Promise<Task> {
  const profileId = await requireActiveProfileId();
  const state = await loadState(profileId);
  const task = lifecycleUncomplete(state, profileId, taskId, day, occurrenceId);
  await persistState(state, [task.id]);
  await enqueueOutbox({
    action: "tasks.uncomplete",
    path: `/tasks/${taskId}/uncomplete`,
    method: "POST",
    body: { day, occurrence_id: occurrenceId ?? undefined },
    entityType: "task",
    entityId: taskId,
  });
  const occurrence = occurrenceId
    ? state.occurrences.get(occurrenceId)
    : [...state.occurrences.values()].find((row) => row.task_id === taskId && row.day === day);
  return hydrateTask(task, occurrence);
}

export async function resolveReviewTask(
  _token: string,
  taskId: string,
  resolution: "completed" | "not_completed" | "not_needed",
  occurrenceId?: string | null,
): Promise<Task> {
  const profileId = await requireActiveProfileId();
  const state = await loadState(profileId);
  const task = lifecycleResolveReview(state, profileId, taskId, resolution, occurrenceId);
  await persistState(state, [task.id]);
  await enqueueOutbox({
    action: "tasks.resolve",
    path: `/tasks/${taskId}/resolve`,
    method: "POST",
    body: { resolution, occurrence_id: occurrenceId ?? undefined },
    entityType: "task",
    entityId: taskId,
  });
  return hydrateTask(task);
}

export async function archiveTask(_token: string, taskId: string): Promise<Task> {
  const profileId = await requireActiveProfileId();
  const state = await loadState(profileId);
  const task = lifecycleArchive(state, profileId, taskId);
  await persistState(state, [task.id]);
  await enqueueOutbox({
    action: "tasks.archive",
    path: `/tasks/${taskId}/archive`,
    method: "POST",
    entityType: "task",
    entityId: taskId,
  });
  return hydrateTask(task);
}

export async function unarchiveTask(_token: string, taskId: string): Promise<Task> {
  const profileId = await requireActiveProfileId();
  const state = await loadState(profileId);
  const task = lifecycleUnarchive(state, profileId, taskId);
  await persistState(state, [task.id]);
  await enqueueOutbox({
    action: "tasks.unarchive",
    path: `/tasks/${taskId}/unarchive`,
    method: "POST",
    entityType: "task",
    entityId: taskId,
  });
  return hydrateTask(task);
}

export async function updateTask(
  _token: string,
  taskId: string,
  input: {
    title?: string;
    description?: string | null;
    priority?: TaskPriority;
    label_ids?: string[];
    recurrence_schedule?: "daily" | "weekly" | null;
    recurrence_weekdays?: number[];
    due_time?: string | null;
    reminders?: ReminderSettingsPayload;
  },
): Promise<Task> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const task = await db.tasks.get(taskId);
  if (!task || task.profile_id !== profileId || task.deleted_at) throw new TaskNotFoundError();
  if (input.title !== undefined) task.title = input.title;
  if (input.description !== undefined) task.description = input.description;
  if (input.priority !== undefined) task.priority = input.priority;
  if (input.due_time !== undefined) task.due_time = input.due_time;
  if (input.recurrence_schedule !== undefined && task.kind === "recurring") {
    task.recurrence_schedule = input.recurrence_schedule;
    task.recurrence_weekdays = input.recurrence_weekdays ?? [];
  }
  task.updated_at = nowIso();
  await db.tasks.put(task);
  if (input.label_ids) {
    const existing = await db.taskLabels.where("taskId").equals(taskId).toArray();
    await db.taskLabels.bulkDelete(existing.map((row) => [row.taskId, row.labelId] as [string, string]));
    for (const labelId of input.label_ids) {
      await db.taskLabels.put({ taskId, labelId });
    }
  }
  await syncReminderRules(profileId, "task", taskId, input.reminders);
  await enqueueOutbox({
    action: "tasks.update",
    path: `/tasks/${taskId}`,
    method: "PATCH",
    body: input,
    entityType: "task",
    entityId: taskId,
  });
  return hydrateTask(task);
}

export async function createSubtask(_token: string, taskId: string, title: string): Promise<Task> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const task = await db.tasks.get(taskId);
  if (!task || task.profile_id !== profileId || task.deleted_at) throw new TaskNotFoundError();
  const existing = await db.subtasks.where("task_id").equals(taskId).toArray();
  const id = crypto.randomUUID();
  const subtask: SubtaskRecord = {
    id,
    task_id: taskId,
    title,
    position: existing.filter((row) => !row.deleted_at).length,
    completed_at: null,
    deleted_at: null,
  };
  await db.subtasks.put(subtask);
  await enqueueOutbox({
    action: "tasks.createSubtask",
    path: `/tasks/${taskId}/subtasks`,
    method: "POST",
    body: { id, title },
    entityType: "subtask",
    entityId: id,
  });
  return hydrateTask(task);
}

export async function updateSubtask(
  _token: string,
  taskId: string,
  subtaskId: string,
  input: { title?: string; is_completed?: boolean },
): Promise<Task> {
  const profileId = await requireActiveProfileId();
  const state = await loadState(profileId);
  const subtask = state.subtasks.get(subtaskId);
  if (!subtask || subtask.task_id !== taskId) throw new TaskNotFoundError();
  if (input.title !== undefined) subtask.title = input.title;
  let task = state.tasks.get(taskId)!;
  if (input.is_completed !== undefined) {
    task = applySubtaskCompletion(state, profileId, taskId, subtaskId, input.is_completed);
  } else {
    task.updated_at = nowIso();
  }
  await persistState(state, [taskId]);
  await enqueueOutbox({
    action: "tasks.updateSubtask",
    path: `/tasks/${taskId}/subtasks/${subtaskId}`,
    method: "PATCH",
    body: input,
    entityType: "subtask",
    entityId: subtaskId,
  });
  return hydrateTask(task);
}

export async function deleteSubtask(
  _token: string,
  taskId: string,
  subtaskId: string,
): Promise<Task> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const task = await db.tasks.get(taskId);
  const subtask = await db.subtasks.get(subtaskId);
  if (!task || !subtask || task.profile_id !== profileId || subtask.task_id !== taskId) {
    throw new TaskNotFoundError();
  }
  subtask.deleted_at = nowIso();
  await db.subtasks.put(subtask);
  await enqueueOutbox({
    action: "tasks.deleteSubtask",
    path: `/tasks/${taskId}/subtasks/${subtaskId}`,
    method: "DELETE",
    entityType: "subtask",
    entityId: subtaskId,
  });
  return hydrateTask(task);
}

export async function deleteTask(
  _token: string,
  taskId: string,
): Promise<{ undo_expires_at: string }> {
  const profileId = await requireActiveProfileId();
  const state = await loadState(profileId);
  const today = new Date().toISOString().slice(0, 10);
  const { deletedAt } = lifecycleSoftDelete(state, profileId, taskId, today);
  await persistState(state, [taskId]);
  await enqueueOutbox({
    action: "tasks.delete",
    path: `/tasks/${taskId}`,
    method: "DELETE",
    entityType: "task",
    entityId: taskId,
  });
  return { undo_expires_at: new Date(Date.parse(deletedAt) + 5000).toISOString() };
}

export async function undoDeleteTask(_token: string, taskId: string): Promise<Task> {
  const profileId = await requireActiveProfileId();
  const state = await loadState(profileId);
  const task = lifecycleUndoDelete(state, profileId, taskId);
  await persistState(state, [task.id]);
  await enqueueOutbox({
    action: "tasks.undoDelete",
    path: `/tasks/${taskId}/undo-delete`,
    method: "POST",
    entityType: "task",
    entityId: taskId,
  });
  return hydrateTask(task);
}

export async function uploadTaskImage(
  _token: string,
  taskId: string,
  dataUrl: string,
): Promise<Task> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const task = await db.tasks.get(taskId);
  if (!task || task.profile_id !== profileId || task.deleted_at) throw new TaskNotFoundError();
  const [meta, raw] = dataUrl.split(",", 2);
  const contentType = meta.match(/data:(.*?);/)?.[1] ?? "image/jpeg";
  const binary = atob(raw);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  await db.imageBlobs.put({
    id: crypto.randomUUID(),
    kind: "task",
    ownerId: taskId,
    blob: new Blob([bytes], { type: contentType }),
    contentType,
  });
  task.has_image = true;
  task.updated_at = nowIso();
  await db.tasks.put(task);
  await enqueueOutbox({
    action: "tasks.uploadImage",
    path: `/tasks/${taskId}/image`,
    method: "PUT",
    body: { data_url: dataUrl },
    entityType: "task",
    entityId: taskId,
  });
  return hydrateTask(task);
}

export async function deleteTaskImage(_token: string, taskId: string): Promise<Task> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const task = await db.tasks.get(taskId);
  if (!task || task.profile_id !== profileId || task.deleted_at) throw new TaskNotFoundError();
  const blobs = await db.imageBlobs.where("ownerId").equals(taskId).toArray();
  await db.imageBlobs.bulkDelete(blobs.filter((row) => row.kind === "task").map((row) => row.id));
  task.has_image = false;
  task.updated_at = nowIso();
  await db.tasks.put(task);
  await enqueueOutbox({
    action: "tasks.deleteImage",
    path: `/tasks/${taskId}/image`,
    method: "DELETE",
    entityType: "task",
    entityId: taskId,
  });
  return hydrateTask(task);
}

export async function getTaskImageDataUrl(_token: string, taskId: string): Promise<string> {
  const db = getDomainDb();
  const blob = (await db.imageBlobs.where("ownerId").equals(taskId).toArray()).find(
    (row) => row.kind === "task",
  );
  if (!blob) throw new TaskNotFoundError("Task image was not found.");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob.blob);
  });
}

export async function getLabels(_token: string): Promise<Label[]> {
  const profileId = await requireActiveProfileId();
  const labels = await getDomainDb()
    .labels.where("profile_id")
    .equals(profileId)
    .filter((row) => !row.deleted_at)
    .toArray();
  return labels
    .map((label) => ({ id: label.id, title: label.title, color: label.color }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

export async function createLabel(
  _token: string,
  input: { title: string; color: string; id?: string },
): Promise<Label> {
  const profileId = await requireActiveProfileId();
  const id = input.id ?? crypto.randomUUID();
  const stamp = nowIso();
  const label: LabelRecord = {
    id,
    profile_id: profileId,
    title: input.title,
    color: input.color,
    created_at: stamp,
    updated_at: stamp,
    deleted_at: null,
  };
  await getDomainDb().labels.put(label);
  await enqueueOutbox({
    action: "labels.create",
    path: "/labels",
    method: "POST",
    body: { id, title: input.title, color: input.color },
    entityType: "label",
    entityId: id,
  });
  return { id, title: label.title, color: label.color };
}

export async function updateLabel(
  _token: string,
  labelId: string,
  input: { title?: string; color?: string },
): Promise<Label> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const label = await db.labels.get(labelId);
  if (!label || label.profile_id !== profileId || label.deleted_at) throw new TaskNotFoundError();
  if (input.title !== undefined) label.title = input.title;
  if (input.color !== undefined) label.color = input.color;
  label.updated_at = nowIso();
  await db.labels.put(label);
  await enqueueOutbox({
    action: "labels.update",
    path: `/labels/${labelId}`,
    method: "PATCH",
    body: input,
    entityType: "label",
    entityId: labelId,
  });
  return { id: label.id, title: label.title, color: label.color };
}

export async function deleteLabel(_token: string, labelId: string): Promise<void> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const label = await db.labels.get(labelId);
  if (!label || label.profile_id !== profileId) throw new TaskNotFoundError();
  label.deleted_at = nowIso();
  await db.labels.put(label);
  const links = await db.taskLabels.where("labelId").equals(labelId).toArray();
  await db.taskLabels.bulkDelete(links.map((row) => [row.taskId, row.labelId] as [string, string]));
  await enqueueOutbox({
    action: "labels.delete",
    path: `/labels/${labelId}`,
    method: "DELETE",
    entityType: "label",
    entityId: labelId,
  });
}
