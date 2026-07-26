"use client";

import { useEffect, useRef, useState } from "react";

import { loadProfileToken } from "@/features/identity/lib/profile-storage";

export interface ImageRef {
  id: string;
  /** Changes when the picture behind the id changes, so a replacement reloads. */
  version: string;
}

export type ImageLoader = (token: string, id: string) => Promise<string>;

/**
 * Photos are read with the profile token, so they cannot be plain `img` sources.
 *
 * They are kept as data URLs rather than object URLs: nothing has to be revoked,
 * so a re-render can never blank a photo that is already on screen. Goals, tasks
 * and journal days all share this, each with its own loader.
 */
export function useImageDataUrls(
  refs: readonly ImageRef[],
  load: ImageLoader,
): Record<string, string> {
  const [images, setImages] = useState<Record<string, string>>({});
  const loadedRef = useRef<Map<string, string>>(new Map());
  const loadRef = useRef(load);

  useEffect(() => {
    loadRef.current = load;
  });

  const wanted = refs
    .map((ref) => `${ref.id}|${ref.version}`)
    .sort()
    .join(",");

  useEffect(() => {
    const token = loadProfileToken();
    const keys = wanted ? wanted.split(",") : [];
    const missing = keys.filter((key) => loadedRef.current.get(key.split("|")[0]) !== key);
    let isCurrent = true;

    if (token && missing.length) {
      void Promise.all(
        missing.map(async (key) => {
          const id = key.split("|")[0];
          try {
            return [id, key, await loadRef.current(token, id)] as const;
          } catch {
            return null;
          }
        }),
      ).then((results) => {
        const loaded = results.filter((item): item is readonly [string, string, string] => item !== null);
        if (!isCurrent || !loaded.length) return;
        loaded.forEach(([id, key]) => loadedRef.current.set(id, key));
        setImages((current) => ({
          ...current,
          ...Object.fromEntries(loaded.map(([id, , dataUrl]) => [id, dataUrl])),
        }));
      });
    }

    return () => {
      isCurrent = false;
    };
  }, [wanted]);

  return images;
}
