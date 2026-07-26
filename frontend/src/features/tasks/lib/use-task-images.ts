"use client";

import { useImageDataUrls } from "@/features/media/use-image-data-urls";
import { getTaskImageDataUrl } from "@/features/tasks/api/task-client";

interface TaskImageRef {
  id: string;
  has_image: boolean;
  updated_at: string;
}

/** Task photos by task id; a replaced photo reloads because `updated_at` moves. */
export function useTaskImages(tasks: readonly TaskImageRef[]): Record<string, string> {
  return useImageDataUrls(
    tasks.filter((task) => task.has_image).map((task) => ({ id: task.id, version: task.updated_at })),
    getTaskImageDataUrl,
  );
}
