"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useAppPreferences } from "@/features/preferences/preferences-provider";

export type ConfirmTone = "default" | "danger";

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
}

interface ConfirmRequest extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

export interface ConfirmDialogHandle {
  /** Opens the modal and resolves `true` on confirm, `false` on cancel/dismiss. */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  dialog: ReactNode;
}

/**
 * Shared confirm modal for destructive or irreversible actions.
 * Mobile: bottom sheet. Desktop: centered card.
 */
export function useConfirmDialog(): ConfirmDialogHandle {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setRequest((current) => {
        current?.resolve(false);
        return { ...options, resolve };
      });
    });
  }, []);

  const close = useCallback((value: boolean) => {
    setRequest((current) => {
      current?.resolve(value);
      return null;
    });
  }, []);

  return {
    confirm,
    dialog: request ? (
      <ConfirmDialog
        title={request.title}
        description={request.description}
        confirmLabel={request.confirmLabel}
        cancelLabel={request.cancelLabel}
        tone={request.tone}
        onConfirm={() => close(true)}
        onCancel={() => close(false)}
      />
    ) : null,
  };
}

interface ConfirmDialogProps extends ConfirmOptions {
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  cancelLabel,
  tone = "default",
  onConfirm,
  onCancel,
}: Readonly<ConfirmDialogProps>) {
  const { t } = useAppPreferences();
  const titleId = useId();
  const descriptionId = useId();
  const confirmRef = useRef<HTMLButtonElement>(null);
  const resolvedConfirm = confirmLabel ?? t("confirm");
  const resolvedCancel = cancelLabel ?? t("cancel");

  useEffect(() => {
    const previous = document.activeElement;
    confirmRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [onCancel]);

  return (
    <div
      className="confirm-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <section
        className={`confirm-dialog confirm-dialog--${tone}`}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
      >
        <div className="confirm-dialog__body">
          <h2 id={titleId} className="confirm-dialog__title">
            {title}
          </h2>
          {description ? (
            <p id={descriptionId} className="confirm-dialog__description">
              {description}
            </p>
          ) : null}
        </div>
        <div className="confirm-dialog__actions">
          <button className="secondary-button confirm-dialog__button" type="button" onClick={onCancel}>
            {resolvedCancel}
          </button>
          <button
            ref={confirmRef}
            className={`primary-button confirm-dialog__button${tone === "danger" ? " confirm-dialog__button--danger" : ""}`}
            type="button"
            onClick={onConfirm}
          >
            {resolvedConfirm}
          </button>
        </div>
      </section>
    </div>
  );
}
