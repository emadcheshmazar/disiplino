"use client";

import { getGoalImageDataUrl } from "@/features/goals/api/goal-client";
import { useImageDataUrls } from "@/features/media/use-image-data-urls";

interface GoalImageRef {
  id: string;
  has_image: boolean;
  updated_at: string;
}

/** Cover images by goal id; a replaced cover reloads because `updated_at` moves. */
export function useGoalImages(goals: readonly GoalImageRef[]): Record<string, string> {
  return useImageDataUrls(
    goals
      .filter((goal) => goal.has_image)
      .map((goal) => ({ id: goal.id, version: goal.updated_at })),
    getGoalImageDataUrl,
  );
}
