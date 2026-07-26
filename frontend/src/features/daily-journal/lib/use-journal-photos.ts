"use client";

import { getDailyPhotoDataUrl } from "@/features/daily-journal/api/daily-journal-client";
import { useImageDataUrls } from "@/features/media/use-image-data-urls";

/** Journal photos by id. A photo is never edited, so its id is its version. */
export function useJournalPhotos(photoIds: readonly string[]): Record<string, string> {
  return useImageDataUrls(
    photoIds.map((id) => ({ id, version: id })),
    getDailyPhotoDataUrl,
  );
}
