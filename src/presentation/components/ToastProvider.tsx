"use client";

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  type ReactNode,
} from "react";
import { Toaster, toast as sonnerToast } from "sonner";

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

export interface ToastContextValue {
  readonly pushToast: (options: ToastOptions) => number;
  readonly dismissToast: (id: number) => void;
}

const NOOP_TOAST_CONTEXT: ToastContextValue = {
  pushToast: () => 0,
  dismissToast: () => undefined,
};

const ToastContext = createContext<ToastContextValue>(NOOP_TOAST_CONTEXT);

export function ToastProvider({ children }: { readonly children: ReactNode }) {
  const nextIdRef = useRef(1);
  const sonnerIdsRef = useRef<Map<number, string | number>>(new Map());

  const dismissToast = useCallback((id: number) => {
    const mappedId = sonnerIdsRef.current.get(id);
    if (mappedId !== undefined) {
      sonnerToast.dismiss(mappedId);
      sonnerIdsRef.current.delete(id);
      return;
    }
    sonnerToast.dismiss(id);
  }, []);

  const pushToast = useCallback((options: ToastOptions): number => {
    const numericId = nextIdRef.current++;
    const variant = options.variant ?? "success";
    const duration = options.durationMs ?? 5200;
    const actionOption = options.action
      ? {
          label: options.action.label,
          onClick: () => {
            const action = options.action;
            if (!action) return;
            void (async () => {
              if (
                action.copyText &&
                typeof navigator !== "undefined" &&
                navigator.clipboard
              ) {
                await navigator.clipboard
                  .writeText(action.copyText)
                  .catch(() => undefined);
              }
              await action.onClick?.();
              if (action.copiedLabel) {
                sonnerToast.success(action.copiedLabel, {
                  description: action.copyText,
                  duration: 2400,
                });
              }
            })();
          },
        }
      : undefined;

    const toastData = {
      description: options.description,
      duration,
      action: actionOption,
    };

    const sonnerId =
      variant === "error"
        ? sonnerToast.error(options.title, toastData)
        : variant === "warning"
          ? sonnerToast.warning(options.title, toastData)
          : variant === "info"
            ? sonnerToast.info(options.title, toastData)
            : sonnerToast.success(options.title, toastData);

    sonnerIdsRef.current.set(numericId, sonnerId);
    return numericId;
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast, dismissToast }}>
      {children}
      <Toaster
        position="bottom-right"
        richColors
        closeButton
        expand={false}
        toastOptions={{
          className:
            "font-sans rounded-xl border border-slate-200/90 shadow-lg backdrop-blur-md",
        }}
      />
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}
