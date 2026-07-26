"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useAppPreferences } from "@/features/preferences/preferences-provider";

export type ToastTone = "success" | "error" | "info";

export interface Toast {
  id: number;
  tone: ToastTone;
  message: string;
  action?: { label: string; onAction: () => void };
}

export interface ToastInput {
  tone: ToastTone;
  message: string;
  action?: { label: string; onAction: () => void };
  durationMs?: number;
}

const DEFAULT_DURATION_MS = 4500;

export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const timers = useRef<number[]>([]);

  useEffect(() => () => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(
    ({ durationMs = DEFAULT_DURATION_MS, ...input }: ToastInput) => {
      const id = nextId.current;
      nextId.current += 1;
      // Keep the stack short so a toast never covers the page it explains.
      setToasts((current) => [...current.slice(-2), { id, ...input }]);
      timers.current.push(
        window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), durationMs),
      );
      return id;
    },
    [],
  );

  return { toasts, showToast, dismissToast };
}

function ToastIcon({ tone }: Readonly<{ tone: ToastTone }>) {
  if (tone === "success") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12.5 2.5 2.5L16 9.5" />
      </svg>
    );
  }
  if (tone === "error") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v5M12 16h.01" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </svg>
  );
}

export function ToastStack({ toasts, onDismiss }: Readonly<{ toasts: Toast[]; onDismiss: (id: number) => void }>) {
  const { t } = useAppPreferences();
  if (!toasts.length) return null;
  return (
    <div className="toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast--${toast.tone}`} role={toast.tone === "error" ? "alert" : "status"}>
          <span className="toast__icon"><ToastIcon tone={toast.tone} /></span>
          <p className="toast__message">{toast.message}</p>
          {toast.action ? (
            <button
              className="toast__action"
              type="button"
              onClick={() => {
                onDismiss(toast.id);
                toast.action?.onAction();
              }}
            >
              {toast.action.label}
            </button>
          ) : null}
          <button className="toast__close" type="button" aria-label={t("dismissToast")} onClick={() => onDismiss(toast.id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="m7 7 10 10M17 7 7 17" />
            </svg>
          </button>
        </div>
      ))}
    </div>
  );
}
