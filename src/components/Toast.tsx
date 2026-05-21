import { useEffect } from "react";
import { XIcon } from "./Icon";

export interface ToastItem {
  id: string;
  message: string;
  tone?: "error" | "info";
}

interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <Toast key={t.id} item={t} onDismiss={() => onDismiss(t.id)} />
      ))}
    </div>
  );
}

function Toast({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: () => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, 6000);
    return () => window.clearTimeout(timer);
  }, [onDismiss]);

  const tone = item.tone ?? "info";
  const classes =
    tone === "error"
      ? "bg-red-50 dark:bg-red-950/80 border-red-200 dark:border-red-900 text-red-800 dark:text-red-200"
      : "bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200";

  return (
    <div
      className={`pointer-events-auto min-w-[260px] max-w-md rounded-lg border shadow-lg px-3 py-2.5 flex items-start gap-2 ${classes}`}
    >
      <div className="flex-1 text-sm leading-snug">{item.message}</div>
      <button
        type="button"
        onClick={onDismiss}
        className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 flex-shrink-0"
        aria-label="Dismiss"
      >
        <XIcon size={14} />
      </button>
    </div>
  );
}
