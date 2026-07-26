"use client";

import { useEffect, useState } from "react";

import { loadProfileToken } from "@/features/identity/lib/profile-storage";
import {
  getSyncStatus,
  subscribeSyncStatus,
  syncNow,
  type SyncStatus,
} from "@/features/storage/sync-engine";

const idle: SyncStatus = {
  pendingCount: 0,
  lastSyncedAt: null,
  isSyncing: false,
  lastError: null,
};

export function useSyncStatus() {
  const [status, setStatus] = useState<SyncStatus>(idle);

  useEffect(() => {
    return subscribeSyncStatus(setStatus);
  }, []);

  async function refresh() {
    setStatus(await getSyncStatus());
  }

  async function runSync() {
    const token = loadProfileToken();
    if (!token) return;
    await syncNow(token);
    await refresh();
  }

  return { ...status, refresh, runSync };
}
