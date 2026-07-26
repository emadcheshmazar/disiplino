import { getDomainDb } from "@/features/storage/db";
import type { OutboxMethod, OutboxRecord } from "@/features/storage/types";

export interface EnqueueOutboxInput {
  action: string;
  path: string;
  method: OutboxMethod;
  body?: unknown;
  entityType: string;
  entityId: string;
}

export async function enqueueOutbox(input: EnqueueOutboxInput): Promise<number> {
  const db = getDomainDb();
  const id = await db.outbox.add({
    createdAt: new Date().toISOString(),
    action: input.action,
    path: input.path,
    method: input.method,
    body: input.body ?? null,
    entityType: input.entityType,
    entityId: input.entityId,
    lastError: null,
    failedAt: null,
  });
  return id as number;
}

export async function listPendingOutbox(): Promise<OutboxRecord[]> {
  const db = getDomainDb();
  const rows = await db.outbox.orderBy("id").toArray();
  return rows.filter((row) => !row.failedAt);
}

export async function removeOutbox(id: number): Promise<void> {
  await getDomainDb().outbox.delete(id);
}

export async function markOutboxFailed(id: number, error: string): Promise<void> {
  await getDomainDb().outbox.update(id, {
    lastError: error,
    failedAt: new Date().toISOString(),
  });
}

export async function countPendingOutbox(): Promise<number> {
  const pending = await listPendingOutbox();
  return pending.length;
}
