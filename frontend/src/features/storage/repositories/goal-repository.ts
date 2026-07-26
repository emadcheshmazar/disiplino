import type { Goal, ReminderSettingsPayload } from "@/features/identity/types";
import { getDomainDb } from "@/features/storage/db";
import { nowIso } from "@/features/storage/lib/date-iso";
import { requireActiveProfileId } from "@/features/storage/lib/session";
import { enqueueOutbox } from "@/features/storage/outbox";
import type { GoalActionRecord, GoalRecord } from "@/features/storage/types";

export interface GoalInput {
  title: string;
  target_date: string;
  show_on_today?: boolean;
  actions?: Array<{ item_type: "task" | "habit"; item_id: string }>;
  reminders?: ReminderSettingsPayload;
}

async function hydrateGoal(goal: GoalRecord): Promise<Goal> {
  const actions = await getDomainDb()
    .goalActions.where("goal_id")
    .equals(goal.id)
    .filter((row) => !row.deleted_at)
    .toArray();
  return {
    id: goal.id,
    title: goal.title,
    target_date: goal.target_date,
    status: goal.status,
    show_on_today: goal.show_on_today,
    has_image: goal.has_image,
    actions: actions.map((action) => ({
      id: action.id,
      item_type: action.item_type,
      item_id: action.item_id,
    })),
    completed_at: goal.completed_at,
    updated_at: goal.updated_at,
  };
}

export async function getGoals(_token: string, todayOnly = false): Promise<Goal[]> {
  const profileId = await requireActiveProfileId();
  const goals = await getDomainDb()
    .goals.where("profile_id")
    .equals(profileId)
    .filter((goal) => {
      if (goal.deleted_at) return false;
      if (todayOnly) return goal.show_on_today && goal.status === "active";
      return true;
    })
    .toArray();
  return Promise.all(goals.map(hydrateGoal));
}

export async function createGoal(_token: string, input: GoalInput & { id?: string }): Promise<Goal> {
  const profileId = await requireActiveProfileId();
  const id = input.id ?? crypto.randomUUID();
  const stamp = nowIso();
  const goal: GoalRecord = {
    id,
    profile_id: profileId,
    title: input.title,
    target_date: input.target_date,
    status: "active",
    show_on_today: input.show_on_today ?? true,
    has_image: false,
    completed_at: null,
    updated_at: stamp,
    created_at: stamp,
    deleted_at: null,
  };
  await getDomainDb().goals.put(goal);
  for (const action of input.actions ?? []) {
    const row: GoalActionRecord = {
      id: crypto.randomUUID(),
      goal_id: id,
      item_type: action.item_type,
      item_id: action.item_id,
      deleted_at: null,
    };
    await getDomainDb().goalActions.put(row);
  }
  await enqueueOutbox({
    action: "goals.create",
    path: "/goals",
    method: "POST",
    body: { show_on_today: true, actions: [], ...input, id },
    entityType: "goal",
    entityId: id,
  });
  return hydrateGoal(goal);
}

export async function updateGoal(
  _token: string,
  id: string,
  input: GoalInput,
): Promise<Goal> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const goal = await db.goals.get(id);
  if (!goal || goal.profile_id !== profileId || goal.deleted_at) {
    throw new Error("Goal was not found.");
  }
  goal.title = input.title;
  goal.target_date = input.target_date;
  goal.show_on_today = input.show_on_today ?? goal.show_on_today;
  goal.updated_at = nowIso();
  await db.goals.put(goal);
  const existing = await db.goalActions.where("goal_id").equals(id).toArray();
  for (const action of existing) {
    action.deleted_at = nowIso();
    await db.goalActions.put(action);
  }
  for (const action of input.actions ?? []) {
    await db.goalActions.put({
      id: crypto.randomUUID(),
      goal_id: id,
      item_type: action.item_type,
      item_id: action.item_id,
      deleted_at: null,
    });
  }
  await enqueueOutbox({
    action: "goals.update",
    path: `/goals/${id}`,
    method: "PATCH",
    body: { show_on_today: true, actions: [], ...input },
    entityType: "goal",
    entityId: id,
  });
  return hydrateGoal(goal);
}

export async function completeGoal(_token: string, id: string): Promise<Goal> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const goal = await db.goals.get(id);
  if (!goal || goal.profile_id !== profileId || goal.deleted_at) {
    throw new Error("Goal was not found.");
  }
  goal.status = "completed";
  goal.completed_at = nowIso();
  goal.updated_at = goal.completed_at;
  await db.goals.put(goal);
  await enqueueOutbox({
    action: "goals.complete",
    path: `/goals/${id}/complete`,
    method: "POST",
    entityType: "goal",
    entityId: id,
  });
  return hydrateGoal(goal);
}

export async function reopenGoal(_token: string, id: string): Promise<Goal> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const goal = await db.goals.get(id);
  if (!goal || goal.profile_id !== profileId || goal.deleted_at) {
    throw new Error("Goal was not found.");
  }
  goal.status = "active";
  goal.completed_at = null;
  goal.updated_at = nowIso();
  await db.goals.put(goal);
  await enqueueOutbox({
    action: "goals.reopen",
    path: `/goals/${id}/reopen`,
    method: "POST",
    entityType: "goal",
    entityId: id,
  });
  return hydrateGoal(goal);
}

export async function deleteGoal(_token: string, id: string): Promise<void> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const goal = await db.goals.get(id);
  if (!goal || goal.profile_id !== profileId) throw new Error("Goal was not found.");
  goal.deleted_at = nowIso();
  goal.updated_at = goal.deleted_at;
  await db.goals.put(goal);
  await enqueueOutbox({
    action: "goals.delete",
    path: `/goals/${id}`,
    method: "DELETE",
    entityType: "goal",
    entityId: id,
  });
}

export async function uploadGoalImage(
  _token: string,
  id: string,
  dataUrl: string,
): Promise<Goal> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const goal = await db.goals.get(id);
  if (!goal || goal.profile_id !== profileId || goal.deleted_at) {
    throw new Error("Goal was not found.");
  }
  const [meta, raw] = dataUrl.split(",", 2);
  const contentType = meta.match(/data:(.*?);/)?.[1] ?? "image/jpeg";
  const binary = atob(raw);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  await db.imageBlobs.put({
    id: crypto.randomUUID(),
    kind: "goal",
    ownerId: id,
    blob: new Blob([bytes], { type: contentType }),
    contentType,
  });
  goal.has_image = true;
  goal.updated_at = nowIso();
  await db.goals.put(goal);
  await enqueueOutbox({
    action: "goals.uploadImage",
    path: `/goals/${id}/image`,
    method: "PUT",
    body: { data_url: dataUrl },
    entityType: "goal",
    entityId: id,
  });
  return hydrateGoal(goal);
}

export async function deleteGoalImage(_token: string, id: string): Promise<Goal> {
  const profileId = await requireActiveProfileId();
  const db = getDomainDb();
  const goal = await db.goals.get(id);
  if (!goal || goal.profile_id !== profileId || goal.deleted_at) {
    throw new Error("Goal was not found.");
  }
  const blobs = await db.imageBlobs.where("ownerId").equals(id).toArray();
  await db.imageBlobs.bulkDelete(blobs.filter((row) => row.kind === "goal").map((row) => row.id));
  goal.has_image = false;
  goal.updated_at = nowIso();
  await db.goals.put(goal);
  await enqueueOutbox({
    action: "goals.deleteImage",
    path: `/goals/${id}/image`,
    method: "DELETE",
    entityType: "goal",
    entityId: id,
  });
  return hydrateGoal(goal);
}

export async function getGoalImageDataUrl(_token: string, id: string): Promise<string> {
  const blob = (await getDomainDb().imageBlobs.where("ownerId").equals(id).toArray()).find(
    (row) => row.kind === "goal",
  );
  if (!blob) throw new Error("Goal image was not found.");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob.blob);
  });
}
