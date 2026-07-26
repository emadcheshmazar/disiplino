"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { type CropSource, loadImageForCrop } from "@/features/media/image-file";
import { useAppPreferences } from "@/features/preferences/preferences-provider";

/** Every stored photo is square, so one crop step keeps cards and cells even. */
const OUTPUT_MAX_SIZE = 1024;
const MAX_ZOOM = 3;

interface Frame {
  /** Side of the on-screen crop window in CSS pixels. */
  side: number;
  /** Screen pixels per source pixel at zoom 1, where the photo just covers the window. */
  baseScale: number;
}

function clamp(value: number, limit: number): number {
  return Math.min(limit, Math.max(-limit, value));
}

/** How far the photo may slide before an edge would enter the window. */
function panLimits(image: HTMLImageElement, frame: Frame, zoom: number): { x: number; y: number } {
  const scale = frame.baseScale * zoom;
  return {
    x: Math.max(0, (image.naturalWidth * scale - frame.side) / 2),
    y: Math.max(0, (image.naturalHeight * scale - frame.side) / 2),
  };
}

function toSquareDataUrl(
  image: HTMLImageElement,
  frame: Frame,
  zoom: number,
  offset: { x: number; y: number },
): string {
  const scale = frame.baseScale * zoom;
  const sourceSide = frame.side / scale;
  const sourceX = image.naturalWidth / 2 - offset.x / scale - sourceSide / 2;
  const sourceY = image.naturalHeight / 2 - offset.y / scale - sourceSide / 2;
  const size = Math.max(1, Math.min(OUTPUT_MAX_SIZE, Math.round(sourceSide)));
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) return "";
  // JPEG has no transparency, so a transparent PNG would otherwise turn black.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, size, size);
  context.drawImage(image, sourceX, sourceY, sourceSide, sourceSide, 0, 0, size, size);
  return canvas.toDataURL("image/jpeg", 0.9);
}

interface ImageCropperProps {
  file: File;
  onCancel: () => void;
  onCropped: (dataUrl: string) => Promise<void> | void;
  onUnreadable: () => void;
}

/**
 * Squares a picked photo before it is uploaded.
 *
 * Cropping here rather than on the server also bounds the upload: whatever the
 * camera produced, what leaves the device is one square, at most 1024 pixels.
 */
export function ImageCropper({ file, onCancel, onCropped, onUnreadable }: Readonly<ImageCropperProps>) {
  const { t } = useAppPreferences();
  const [source, setSource] = useState<CropSource | null>(null);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isSaving, setIsSaving] = useState(false);
  const windowRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const unreadableRef = useRef(onUnreadable);

  useEffect(() => {
    unreadableRef.current = onUnreadable;
  });

  /* Keyed on the file alone: re-running this would revoke the URL of the very
     image on screen. */
  useEffect(() => {
    let loaded: CropSource | null = null;
    let isCurrent = true;
    void loadImageForCrop(file)
      .then((next) => {
        loaded = next;
        if (isCurrent) {
          setSource(next);
        } else {
          next.release();
        }
      })
      .catch(() => {
        if (isCurrent) unreadableRef.current();
      });
    return () => {
      isCurrent = false;
      loaded?.release();
    };
  }, [file]);

  const measure = useCallback(() => {
    const element = windowRef.current;
    if (!element || !source) return;
    const side = element.clientWidth;
    const shortestSide = Math.min(source.image.naturalWidth, source.image.naturalHeight);
    setFrame({ side, baseScale: side / shortestSide });
  }, [source]);

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);

  /* Derived, not stored: zooming out or a narrower screen shrinks how far the
     photo may sit off-centre, and the view must follow at once. */
  const limits = source && frame ? panLimits(source.image, frame, zoom) : { x: 0, y: 0 };
  const view = { x: clamp(offset.x, limits.x), y: clamp(offset.y, limits.y) };

  function startDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!source || !frame) return;
    dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !source || !frame) return;
    const deltaX = event.clientX - drag.x;
    const deltaY = event.clientY - drag.y;
    dragRef.current = { ...drag, x: event.clientX, y: event.clientY };
    setOffset({ x: clamp(view.x + deltaX, limits.x), y: clamp(view.y + deltaY, limits.y) });
  }

  function endDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
  }

  async function confirm() {
    if (!source || !frame || isSaving) return;
    setIsSaving(true);
    try {
      await onCropped(toSquareDataUrl(source.image, frame, zoom, view));
    } finally {
      setIsSaving(false);
    }
  }

  const scale = frame ? frame.baseScale * zoom : 1;

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-label={t("cropTitle")}>
      <div className="cropper">
        <h2>{t("cropTitle")}</h2>
        <p>{t("cropHint")}</p>
        <div
          ref={windowRef}
          className="cropper__window"
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {source ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              alt=""
              src={source.image.src}
              draggable={false}
              style={{
                width: source.image.naturalWidth * scale,
                height: source.image.naturalHeight * scale,
                transform: `translate(calc(-50% + ${view.x}px), calc(-50% + ${view.y}px))`,
              }}
            />
          ) : null}
        </div>
        <label className="cropper__zoom">
          <span>{t("cropZoom")}</span>
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
            disabled={!source}
          />
        </label>
        <div className="sheet-actions">
          <button type="button" className="secondary-button" onClick={onCancel} disabled={isSaving}>
            {t("cancel")}
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={() => void confirm()}
            disabled={!source || isSaving}
          >
            {isSaving ? t("saving") : t("cropConfirm")}
          </button>
        </div>
      </div>
    </div>
  );
}
