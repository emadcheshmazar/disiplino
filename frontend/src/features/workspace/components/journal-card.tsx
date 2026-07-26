"use client";

/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useState } from "react";

import { formatJalaliShort } from "@/features/calendar/lib/jalali";
import {
  deleteDailyPhoto,
  getDailyEntry,
  updateDailyNote,
  uploadDailyPhoto,
} from "@/features/daily-journal/api/daily-journal-client";
import { useJournalPhotos } from "@/features/daily-journal/lib/use-journal-photos";
import { loadProfileToken } from "@/features/identity/lib/profile-storage";
import type { DailyEntry } from "@/features/identity/types";
import { ImageCropper } from "@/features/media/components/image-cropper";
import { useAppPreferences } from "@/features/preferences/preferences-provider";

interface JournalCardProps {
  day: string;
  onError: (message?: string) => void;
  onNotice: (message: string) => void;
}

/**
 * The day's note and photos, read as one piece rather than as a form.
 *
 * A day that has something in it is shown as a keepsake — the first photo behind
 * the date, the words underneath — and only turns back into a form when the user
 * asks to write. An empty day shows just the invitation.
 */
export function JournalCard({ day, onError, onNotice }: Readonly<JournalCardProps>) {
  const { locale, t } = useAppPreferences();
  const [entry, setEntry] = useState<DailyEntry | null>(null);
  const [draft, setDraft] = useState("");
  const [isWriting, setIsWriting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const photos = entry?.photos ?? [];
  const photoUrls = useJournalPhotos(photos.map((photo) => photo.id));
  const [cover, ...rest] = photos;
  const note = entry?.note?.trim() ?? "";

  const load = useCallback(async () => {
    const token = loadProfileToken();
    if (!token) return;
    try {
      const next = await getDailyEntry(token, day);
      setEntry(next);
      setDraft(next.note ?? "");
    } catch {
      onError(t("journalLoadError"));
    }
  }, [day, onError, t]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function saveNote() {
    const token = loadProfileToken();
    if (!token || isSaving) return;
    setIsSaving(true);
    try {
      setEntry(await updateDailyNote(token, day, draft.trim()));
      setIsWriting(false);
      onNotice(t("journalSaved"));
    } catch {
      onError(t("journalSaveError"));
    } finally {
      setIsSaving(false);
    }
  }

  async function addPhoto(dataUrl: string) {
    const token = loadProfileToken();
    if (!token) return;
    try {
      const photo = await uploadDailyPhoto(token, day, dataUrl);
      setEntry((current) =>
        current ? { ...current, photos: [...current.photos, photo] } : { day, note: null, photos: [photo] },
      );
      setPendingFile(null);
      onNotice(t("photoSaved"));
    } catch {
      setPendingFile(null);
      onError(t("photoSaveError"));
    }
  }

  async function removePhoto(photoId: string) {
    const token = loadProfileToken();
    if (!token) return;
    try {
      await deleteDailyPhoto(token, photoId);
      setEntry((current) =>
        current ? { ...current, photos: current.photos.filter((photo) => photo.id !== photoId) } : current,
      );
    } catch {
      onError(t("photoSaveError"));
    }
  }

  const isEmpty = !note && photos.length === 0;

  return (
    <>
      <article className={`journal-card ${isEmpty ? "is-empty" : ""}`}>
        {cover ? (
          <figure className="journal-card__media">
            {photoUrls[cover.id] ? <img src={photoUrls[cover.id]} alt="" /> : null}
            <figcaption>{formatJalaliShort(day, locale)}</figcaption>
            <button
              type="button"
              className="journal-card__remove"
              onClick={() => void removePhoto(cover.id)}
              aria-label={t("deletePhoto")}
            >
              ×
            </button>
          </figure>
        ) : null}

        <div className="journal-card__body">
          {!cover ? <p className="journal-card__date">{formatJalaliShort(day, locale)}</p> : null}
          {isWriting ? (
            <textarea
              className="journal-card__input"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={t("journalPlaceholder")}
              maxLength={4000}
              rows={4}
              autoFocus
            />
          ) : (
            <p className={note ? "journal-card__note" : "journal-card__prompt"}>
              {note || t("journalPlaceholder")}
            </p>
          )}

          {rest.length ? (
            <div className="journal-card__thumbs">
              {rest.map((photo) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => void removePhoto(photo.id)}
                  aria-label={t("deletePhoto")}
                >
                  {photoUrls[photo.id] ? <img src={photoUrls[photo.id]} alt="" /> : null}
                </button>
              ))}
            </div>
          ) : null}

          <div className="journal-card__actions">
            {isWriting ? (
              <>
                <button
                  type="button"
                  className="secondary-button primary-button--compact"
                  onClick={() => {
                    setDraft(entry?.note ?? "");
                    setIsWriting(false);
                  }}
                >
                  {t("cancel")}
                </button>
                <button
                  type="button"
                  className="primary-button primary-button--compact"
                  onClick={() => void saveNote()}
                  disabled={isSaving}
                >
                  {isSaving ? t("saving") : t("saveNote")}
                </button>
              </>
            ) : (
              <>
                <label className="photo-upload">
                  {t("photo")}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => {
                      setPendingFile(event.target.files?.[0] ?? null);
                      event.target.value = "";
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="secondary-button primary-button--compact"
                  onClick={() => setIsWriting(true)}
                >
                  {note ? t("editNote") : t("writeNote")}
                </button>
              </>
            )}
          </div>
        </div>
      </article>

      {pendingFile ? (
        <ImageCropper
          file={pendingFile}
          onCancel={() => setPendingFile(null)}
          onCropped={(dataUrl) => addPhoto(dataUrl)}
          onUnreadable={() => {
            setPendingFile(null);
            onError(t("photoTypeError"));
          }}
        />
      ) : null}
    </>
  );
}
