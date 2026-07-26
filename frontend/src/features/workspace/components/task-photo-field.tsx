"use client";

/* eslint-disable @next/next/no-img-element */

import { useState } from "react";

import { loadProfileToken } from "@/features/identity/lib/profile-storage";
import type { Task } from "@/features/identity/types";
import { ImageCropper } from "@/features/media/components/image-cropper";
import { useAppPreferences } from "@/features/preferences/preferences-provider";
import { deleteTaskImage, uploadTaskImage } from "@/features/tasks/api/task-client";
import { useTaskImages } from "@/features/tasks/lib/use-task-images";

interface TaskPhotoFieldProps {
  task: Task;
  onTaskChange: (task: Task) => void;
  onError: (message: string) => void;
}

/** One photo per task, kept beside its note exactly like the day's own keepsake. */
export function TaskPhotoField({ task, onTaskChange, onError }: Readonly<TaskPhotoFieldProps>) {
  const { t } = useAppPreferences();
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const imageUrl = useTaskImages([task])[task.id];

  async function upload(dataUrl: string) {
    const token = loadProfileToken();
    if (!token) return;
    setIsSaving(true);
    try {
      onTaskChange(await uploadTaskImage(token, task.id, dataUrl));
      setPendingFile(null);
    } catch {
      setPendingFile(null);
      onError(t("photoSaveError"));
    } finally {
      setIsSaving(false);
    }
  }

  async function remove() {
    const token = loadProfileToken();
    if (!token) return;
    setIsSaving(true);
    try {
      onTaskChange(await deleteTaskImage(token, task.id));
    } catch {
      onError(t("photoSaveError"));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <fieldset className="task-photo">
      <legend>{t("taskPhoto")}</legend>
      {task.has_image ? (
        <figure className="task-photo__preview">
          {imageUrl ? <img src={imageUrl} alt="" /> : null}
        </figure>
      ) : null}
      <div className="task-photo__actions">
        <label className="photo-upload">
          {task.has_image ? t("changeGoalCover") : t("photo")}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={isSaving}
            onChange={(event) => {
              setPendingFile(event.target.files?.[0] ?? null);
              event.target.value = "";
            }}
          />
        </label>
        {task.has_image ? (
          <button
            type="button"
            className="text-button text-button--danger"
            disabled={isSaving}
            onClick={() => void remove()}
          >
            {t("deletePhoto")}
          </button>
        ) : null}
      </div>
      {pendingFile ? (
        <ImageCropper
          file={pendingFile}
          onCancel={() => setPendingFile(null)}
          onCropped={(dataUrl) => upload(dataUrl)}
          onUnreadable={() => {
            setPendingFile(null);
            onError(t("photoTypeError"));
          }}
        />
      ) : null}
    </fieldset>
  );
}
