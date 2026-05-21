import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { LogLine, Project } from "../lib/types";
import { Modal } from "./Modal";
import {
  clearCommandLogs,
  getCommandLogs,
  onCommandLog,
} from "../lib/api";

interface LogsModalProps {
  open: boolean;
  project: Project | null;
  initialCommandId?: string;
  runningIds: Set<string>;
  erroredIds: Set<string>;
  onClose: () => void;
  onAcknowledgeError: (commandId: string) => void;
}

const AT_BOTTOM_THRESHOLD = 40;

export function LogsModal({
  open,
  project,
  initialCommandId,
  runningIds,
  erroredIds,
  onClose,
  onAcknowledgeError,
}: LogsModalProps) {
  const managedCommands = (project?.commands ?? []).filter(
    (c) => !c.runInExternalTerminal,
  );
  const externalCommands = (project?.commands ?? []).filter(
    (c) => c.runInExternalTerminal,
  );

  const [activeId, setActiveId] = useState<string | null>(null);
  const [logs, setLogs] = useState<Record<string, LogLine[]>>({});
  const [autoScroll, setAutoScroll] = useState(true);
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !project) return;
    const first =
      (initialCommandId &&
        project.commands.find((c) => c.id === initialCommandId)?.id) ||
      managedCommands[0]?.id ||
      project.commands[0]?.id ||
      null;
    setActiveId(first);
    setLogs({});
  }, [open, project?.id, initialCommandId]);

  useEffect(() => {
    if (!open || !activeId) return;
    if (erroredIds.has(activeId)) onAcknowledgeError(activeId);
  }, [open, activeId, erroredIds, onAcknowledgeError]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      for (const cmd of managedCommands) {
        try {
          const initial = await getCommandLogs(cmd.id);
          if (cancelled) return;
          setLogs((prev) => ({ ...prev, [cmd.id]: initial }));
        } catch {
          /* ignore */
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, project?.id]);

  useEffect(() => {
    if (!open) return;
    let unlisten: (() => void) | null = null;
    onCommandLog((evt) => {
      setLogs((prev) => {
        const list = prev[evt.commandId] ?? [];
        const next = [
          ...list,
          { line: evt.line, stream: evt.stream, ts: evt.ts },
        ];
        if (next.length > 600) next.splice(0, next.length - 600);
        return { ...prev, [evt.commandId]: next };
      });
    })
      .then((u) => {
        if (!open) {
          u();
        } else {
          unlisten = u;
        }
      })
      .catch(() => {});
    return () => {
      if (unlisten) unlisten();
    };
  }, [open]);

  const checkScrollPos = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const atBottom =
      el.scrollHeight - el.scrollTop - el.clientHeight < AT_BOTTOM_THRESHOLD;
    setAutoScroll(atBottom);
  }, []);

  const activeLogs = activeId ? logs[activeId] ?? [] : [];

  useLayoutEffect(() => {
    if (!autoScroll) return;
    const el = scrollerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [activeLogs, autoScroll, activeId]);

  const onClear = async () => {
    if (!activeId) return;
    await clearCommandLogs(activeId).catch(() => {});
    setLogs((prev) => ({ ...prev, [activeId]: [] }));
  };

  const onCopy = async () => {
    if (!activeId) return;
    const text = activeLogs.map((l) => l.line).join("\n");
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* ignore */
    }
  };

  const switchTab = (id: string) => {
    setActiveId(id);
    setAutoScroll(true);
  };

  const activeCommand = project?.commands.find((c) => c.id === activeId);
  const isExternal = !!activeCommand?.runInExternalTerminal;
  const isRunning = !!activeId && runningIds.has(activeId);
  const pythonHint =
    !isExternal &&
    activeCommand?.shell.includes("python") &&
    !activeCommand.shell.includes(" -u ");

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={project ? `Logs · ${project.name}` : "Logs"}
      size="lg"
      footer={
        <div className="flex items-center justify-between w-full gap-2">
          <div className="text-xs text-zinc-500">
            {!isExternal && (
              <>
                {autoScroll ? (
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Auto-scrolling
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAutoScroll(true);
                      const el = scrollerRef.current;
                      if (el) el.scrollTop = el.scrollHeight;
                    }}
                    className="text-amber-600 dark:text-amber-400 underline hover:no-underline"
                  >
                    Auto-scroll paused — jump to bottom
                  </button>
                )}
                {isRunning && (
                  <span className="ml-3 inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Running
                  </span>
                )}
              </>
            )}
          </div>
          <div className="flex gap-2">
            {!isExternal && (
              <>
                <button
                  type="button"
                  onClick={onCopy}
                  className="px-3 py-1.5 text-sm rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  Copy all
                </button>
                <button
                  type="button"
                  onClick={onClear}
                  className="px-3 py-1.5 text-sm rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  Clear
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-sm rounded bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              Close
            </button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col h-[60vh] -mx-1">
        <div className="flex flex-wrap gap-1 px-1 pb-3 border-b border-zinc-200 dark:border-zinc-800">
          {(project?.commands ?? []).map((c) => {
            const running = runningIds.has(c.id);
            const errored = erroredIds.has(c.id);
            const active = c.id === activeId;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => switchTab(c.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded ${
                  active
                    ? "bg-indigo-600 text-white"
                    : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                }`}
              >
                {c.runInExternalTerminal ? (
                  <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                ) : running ? (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                ) : errored ? (
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-zinc-400/50" />
                )}
                <span className="truncate max-w-[160px]">{c.label || c.shell}</span>
              </button>
            );
          })}
          {project?.commands.length === 0 && (
            <span className="text-xs text-zinc-500 italic px-1 py-1">
              No commands.
            </span>
          )}
        </div>

        {pythonHint && (
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 px-1 pt-2 italic">
            Tip: if output looks delayed, run Python with{" "}
            <code className="font-mono">-u</code> to disable buffering.
          </div>
        )}

        {isExternal ? (
          <div className="flex-1 flex items-center justify-center text-sm text-zinc-500 italic px-4">
            This command runs in an external terminal — output isn't captured.
          </div>
        ) : (
          <div
            ref={scrollerRef}
            onScroll={checkScrollPos}
            className="flex-1 mt-2 overflow-y-auto bg-zinc-950 text-zinc-100 rounded-md px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all"
          >
            {activeLogs.length === 0 ? (
              <div className="text-zinc-500 italic">
                {isRunning
                  ? "Waiting for output..."
                  : "No output yet. Start the command to see logs."}
              </div>
            ) : (
              activeLogs.map((l, i) => (
                <div
                  key={i}
                  className={
                    l.stream === "stderr"
                      ? "text-amber-300"
                      : "text-zinc-100"
                  }
                >
                  {l.line || " "}
                </div>
              ))
            )}
          </div>
        )}

        {externalCommands.length > 0 && managedCommands.length > 0 && (
          <div className="text-[11px] text-zinc-500 italic mt-2 px-1">
            {externalCommands.length} command
            {externalCommands.length === 1 ? "" : "s"} in external terminal — no
            output captured.
          </div>
        )}
      </div>
    </Modal>
  );
}
