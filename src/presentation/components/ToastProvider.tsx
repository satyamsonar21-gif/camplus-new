"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangleIcon,
  BellIcon,
  CheckCircleIcon,
  CheckIcon,
  CopyIcon,
  XIcon,
} from "./Icons";

export type ToastVariant = "success" | "info" | "warning" | "error";

export interface ToastAction {
  readonly label: string;
  readonly copiedLabel?: string;
  readonly copyText?: string;
  readonly onClick?: () => void | Promise<void>;
}

export interface ToastOptions {
  readonly variant?: ToastVariant;
  readonly title: string;
  readonly description?: string;
  readonly durationMs?: number;
  readonly action?: ToastAction;
}

interface ToastRecord {
  readonly id: number;
  readonly variant: ToastVariant;
  readonly title: string;
  readonly description?: string;
  readonly durationMs: number;
  readonly action?: ToastAction;
}

export interface ToastContextValue {
  readonly pushToast: (options: ToastOptions) => number;
  readonly dismissToast: (id: number) => void;
}

const NOOP_TOAST_CONTEXT: ToastContextValue = {
  pushToast: () => 0,
  dismissToast: () => undefined,
};

const ToastContext = createContext<ToastContextValue>(NOOP_TOAST_CONTEXT);

const VARIANT_STYLES: Record<
  ToastVariant,
  {
    readonly border: string;
    readonly iconWrap: string;
    readonly bar: string;
    readonly title: string;
  }
> = {
  success: {
    border: "border-emerald-200/90 bg-white/95",
    iconWrap: "bg-emerald-100 text-emerald-800",
    bar: "bg-emerald-600",
    title: "text-emerald-950",
  },
  info: {
    border: "border-indigo-200/90 bg-white/95",
    iconWrap: "bg-indigo-100 text-indigo-800",
    bar: "bg-indigo-600",
    title: "text-slate-900",
  },
  warning: {
    border: "border-amber-200/90 bg-white/95",
    iconWrap: "bg-amber-100 text-amber-800",
    bar: "bg-amber-500",
    title: "text-amber-950",
  },
  error: {
    border: "border-rose-200/90 bg-white/95",
    iconWrap: "bg-rose-100 text-rose-800",
    bar: "bg-rose-600",
    title: "text-rose-950",
  },
};

function ToastIcon({ variant }: { readonly variant: ToastVariant }) {
  switch (variant) {
    case "success":
      return <CheckCircleIcon className="h-4 w-4" />;
    case "warning":
    case "error":
      return <AlertTriangleIcon className="h-4 w-4" />;
    default:
      return <BellIcon className="h-4 w-4" />;
  }
}

function ToastCard({
  toast,
  onDismiss,
}: {
  readonly toast: ToastRecord;
  readonly onDismiss: (id: number) => void;
}) {
  const [paused, setPaused] = useState(false);
  const [actionDone, setActionDone] = useState(false);
  const style = VARIANT_STYLES[toast.variant];

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => {
      onDismiss(toast.id);
    }, toast.durationMs);
    return () => window.clearTimeout(timer);
  }, [paused, toast.durationMs, toast.id, onDismiss]);

  async function handleActionClick() {
    if (!toast.action) return;
    if (toast.action.copyText && typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(toast.action.copyText).catch(() => undefined);
    }
    await toast.action.onClick?.();
    setActionDone(true);
  }

  return (
    <motion.div
      layout
      role="status"
      initial={{ opacity: 0, y: 14, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.96 }}
      transition={{ type: "spring", stiffness: 420, damping: 32 }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`pointer-events-auto relative w-full max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border p-3.5 shadow-xl backdrop-blur-md sm:w-96 ${style.border}`}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${style.iconWrap}`}
        >
          <ToastIcon variant={toast.variant} />
        </span>

        <div className="min-w-0 flex-1">
          <p className={`text-sm font-semibold leading-snug ${style.title}`}>
            {toast.title}
          </p>
          {toast.description ? (
            <p className="mt-0.5 break-words text-xs leading-relaxed text-slate-600">
              {toast.description}
            </p>
          ) : null}

          {toast.action ? (
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleActionClick()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-950"
              >
                {actionDone ? (
                  <>
                    <CheckIcon className="h-3.5 w-3.5 text-emerald-700" />
                    <span>{toast.action.copiedLabel ?? "Copied"}</span>
                  </>
                ) : (
                  <>
                    {toast.action.copyText ? (
                      <CopyIcon className="h-3.5 w-3.5 text-slate-600" />
                    ) : null}
                    <span>{toast.action.label}</span>
                  </>
                )}
              </button>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={() => onDismiss(toast.id)}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <XIcon className="h-4 w-4" />
        </button>
      </div>

      {!paused ? (
        <motion.div
          aria-hidden="true"
          initial={{ scaleX: 1 }}
          animate={{ scaleX: 0 }}
          transition={{ duration: toast.durationMs / 1000, ease: "linear" }}
          className={`absolute inset-x-0 bottom-0 h-0.5 origin-left ${style.bar}`}
        />
      ) : null}
    </motion.div>
  );
}

export function ToastProvider({ children }: { readonly children: ReactNode }) {
  const [toasts, setToasts] = useState<readonly ToastRecord[]>([]);
  const nextIdRef = useRef(1);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback((options: ToastOptions): number => {
    const id = nextIdRef.current++;
    const record: ToastRecord = {
      id,
      variant: options.variant ?? "success",
      title: options.title,
      description: options.description,
      durationMs: options.durationMs ?? 5200,
      action: options.action,
    };
    setToasts((prev) => [...prev.slice(-3), record]);
    return id;
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast, dismissToast }}>
      {children}
      <div
        role="region"
        aria-label="Notifications"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 top-3 z-50 flex flex-col items-center gap-2.5 sm:inset-x-auto sm:top-auto sm:bottom-5 sm:right-5 sm:items-end"
      >
        <AnimatePresence mode="popLayout">
          {toasts.map((toast) => (
            <ToastCard key={toast.id} toast={toast} onDismiss={dismissToast} />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}
