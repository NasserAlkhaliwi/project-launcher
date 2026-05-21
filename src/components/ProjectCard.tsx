import { useEffect, useRef, useState } from "react";
import type { Project, ProjectCommand, Settings } from "../lib/types";
import {
  ChevronDownIcon,
  EditIcon,
  ExternalIcon,
  LogsIcon,
  PlayIcon,
  StopIcon,
  TerminalIcon,
  TrashIcon,
} from "./Icon";
import { formatRelativeTime, ideLabel, stackLabel } from "../lib/format";

interface ProjectCardProps {
  project: Project;
  settings: Settings;
  runningIds: Set<string>;
  erroredIds: Set<string>;
  onOpenIde: () => void;
  onStartCommand: (commandId: string) => void;
  onStopCommand: (commandId: string) => void;
  onOpenLogs: (commandId?: string) => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function ProjectCard({
  project,
  runningIds,
  erroredIds,
  onOpenIde,
  onStartCommand,
  onStopCommand,
  onOpenLogs,
  onEdit,
  onDelete,
}: ProjectCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [menuOpen]);

  const lastRunAt = project.commands.reduce<number | null>((acc, c) => {
    if (!c.lastRunAt) return acc;
    return acc == null || c.lastRunAt > acc ? c.lastRunAt : acc;
  }, null);
  const lastRunLabel = formatRelativeTime(lastRunAt);
  const hasCommands = project.commands.length > 0;
  const singleCommand = project.commands.length === 1;
  const anyManaged = project.commands.some((c) => !c.runInExternalTerminal);
  const anyErrored = project.commands.some((c) => erroredIds.has(c.id));
  const anyRunning = project.commands.some((c) => runningIds.has(c.id));

  return (
    <div className="group relative flex flex-col rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm hover:shadow-lg hover:border-indigo-300 dark:hover:border-indigo-700/60 transition-all duration-150 overflow-hidden">
      <div className={`absolute inset-x-0 top-0 h-1 ${stackAccent(project.detectedStack)}`} />

      <div className="flex items-start justify-between gap-3 p-5 pb-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-base text-zinc-900 dark:text-zinc-100 truncate">
              {project.name}
            </h3>
            {anyRunning && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse flex-shrink-0"
                title="A command is running"
              />
            )}
            {anyErrored && !anyRunning && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-red-500 flex-shrink-0"
                title="A command exited with an error"
              />
            )}
          </div>
          <p
            className="text-xs text-zinc-500 dark:text-zinc-500 truncate mt-1 font-mono"
            title={project.path}
          >
            {project.path}
          </p>
        </div>
        <div className="flex gap-0.5 flex-shrink-0">
          <IconButton onClick={onEdit} title="Edit project">
            <EditIcon size={14} />
          </IconButton>
          <IconButton onClick={onDelete} title="Delete project" danger>
            <TrashIcon size={14} />
          </IconButton>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 px-5 pb-4">
        <Badge variant="stack">{stackLabel(project.detectedStack)}</Badge>
        <Badge variant="ide">{ideLabel(project.ide)}</Badge>
        {lastRunLabel && (
          <span className="text-xs text-zinc-500 dark:text-zinc-400 ml-auto">
            ran {lastRunLabel}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 px-5 py-3 border-t border-zinc-100 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40">
        <button
          type="button"
          onClick={onOpenIde}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium rounded-md bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white transition-colors shadow-sm"
        >
          <ExternalIcon size={14} />
          Open in IDE
        </button>

        {hasCommands && singleCommand && (
          <SingleCommandButton
            cmd={project.commands[0]}
            running={runningIds.has(project.commands[0].id)}
            onStart={() => onStartCommand(project.commands[0].id)}
            onStop={() => onStopCommand(project.commands[0].id)}
          />
        )}

        {hasCommands && !singleCommand && (
          <div className="relative flex-1" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium rounded-md text-white transition-colors shadow-sm ${
                anyRunning
                  ? "bg-emerald-700 hover:bg-emerald-600"
                  : "bg-emerald-600 hover:bg-emerald-500"
              }`}
            >
              <PlayIcon size={14} />
              {anyRunning ? "Run / Stop" : "Run"}
              <ChevronDownIcon size={14} />
            </button>
            {menuOpen && (
              <div className="absolute right-0 bottom-full mb-1 w-72 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 shadow-xl z-20 py-1">
                {project.commands.map((c) => (
                  <CommandMenuItem
                    key={c.id}
                    cmd={c}
                    running={runningIds.has(c.id)}
                    errored={erroredIds.has(c.id)}
                    onStart={() => {
                      setMenuOpen(false);
                      onStartCommand(c.id);
                    }}
                    onStop={() => {
                      setMenuOpen(false);
                      onStopCommand(c.id);
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {hasCommands && anyManaged && (
          <button
            type="button"
            onClick={() => onOpenLogs()}
            title="View logs"
            className="inline-flex items-center justify-center px-2.5 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 transition-colors"
          >
            <LogsIcon size={14} />
          </button>
        )}

        {!hasCommands && (
          <span className="flex-1 text-center text-xs text-zinc-400 italic py-2">
            No commands
          </span>
        )}
      </div>
    </div>
  );
}

function SingleCommandButton({
  cmd,
  running,
  onStart,
  onStop,
}: {
  cmd: ProjectCommand;
  running: boolean;
  onStart: () => void;
  onStop: () => void;
}) {
  if (cmd.runInExternalTerminal) {
    return (
      <button
        type="button"
        onClick={onStart}
        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium rounded-md bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white transition-colors shadow-sm"
        title={`${cmd.shell} (external terminal)`}
      >
        <TerminalIcon size={14} />
        {truncate(cmd.label || "Run", 14)}
      </button>
    );
  }
  if (running) {
    return (
      <button
        type="button"
        onClick={onStop}
        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium rounded-md bg-red-600 hover:bg-red-500 active:bg-red-700 text-white transition-colors shadow-sm"
        title={`Stop: ${cmd.shell}`}
      >
        <StopIcon size={14} />
        Stop
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onStart}
      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium rounded-md bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white transition-colors shadow-sm"
      title={cmd.shell}
    >
      <PlayIcon size={14} />
      {truncate(cmd.label || "Run", 14)}
    </button>
  );
}

function CommandMenuItem({
  cmd,
  running,
  errored,
  onStart,
  onStop,
}: {
  cmd: ProjectCommand;
  running: boolean;
  errored: boolean;
  onStart: () => void;
  onStop: () => void;
}) {
  const isExternal = cmd.runInExternalTerminal;
  return (
    <button
      type="button"
      onClick={running ? onStop : onStart}
      className="w-full text-left px-3 py-2 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-700/60 flex items-start gap-2"
      title={cmd.shell}
    >
      <span className="mt-1 flex-shrink-0">
        {isExternal ? (
          <TerminalIcon size={12} />
        ) : running ? (
          <StopIcon size={12} className="text-red-500" />
        ) : (
          <PlayIcon size={12} className="text-emerald-500" />
        )}
      </span>
      <span className="flex-1 min-w-0">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-medium">{cmd.label || cmd.shell}</span>
          {running && (
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          )}
          {errored && !running && (
            <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
          )}
        </span>
        {cmd.label && (
          <span className="block text-xs text-zinc-500 truncate font-mono mt-0.5">
            {cmd.shell}
          </span>
        )}
      </span>
      <span className="text-xs text-zinc-500 flex-shrink-0">
        {isExternal ? "external" : running ? "Stop" : "Run"}
      </span>
    </button>
  );
}

function truncate(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function stackAccent(stack: string): string {
  switch (stack) {
    case "node":
      return "bg-emerald-500";
    case "python":
      return "bg-blue-500";
    case "mixed":
      return "bg-violet-500";
    default:
      return "bg-zinc-300 dark:bg-zinc-700";
  }
}

function IconButton({
  children,
  onClick,
  title,
  danger,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`p-1.5 rounded-md text-zinc-400 dark:text-zinc-500 opacity-60 group-hover:opacity-100 transition-opacity hover:bg-zinc-100 dark:hover:bg-zinc-800 ${
        danger
          ? "hover:text-red-600 dark:hover:text-red-400"
          : "hover:text-indigo-600 dark:hover:text-indigo-400"
      }`}
    >
      {children}
    </button>
  );
}

function Badge({
  children,
  variant,
}: {
  children: React.ReactNode;
  variant: "stack" | "ide";
}) {
  const classes =
    variant === "stack"
      ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
      : "bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-900/50";
  return (
    <span
      className={`inline-flex items-center text-xs font-medium px-2 py-0.5 rounded ${classes}`}
    >
      {children}
    </span>
  );
}
