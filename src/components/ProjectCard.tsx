import { useEffect, useRef, useState } from "react";
import type { Project, Settings } from "../lib/types";
import {
  ChevronDownIcon,
  EditIcon,
  ExternalIcon,
  PlayIcon,
  TrashIcon,
} from "./Icon";
import { formatRelativeTime, ideLabel, stackLabel } from "../lib/format";

interface ProjectCardProps {
  project: Project;
  settings: Settings;
  onOpenIde: () => void;
  onRunCommand: (commandId: string) => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function ProjectCard({
  project,
  onOpenIde,
  onRunCommand,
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

  return (
    <div className="group relative flex flex-col rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm hover:shadow-lg hover:border-indigo-300 dark:hover:border-indigo-700/60 transition-all duration-150 overflow-hidden">
      <div className={`absolute inset-x-0 top-0 h-1 ${stackAccent(project.detectedStack)}`} />

      <div className="flex items-start justify-between gap-3 p-5 pb-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-base text-zinc-900 dark:text-zinc-100 truncate">
            {project.name}
          </h3>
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
          <button
            type="button"
            onClick={() => onRunCommand(project.commands[0].id)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium rounded-md bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white transition-colors shadow-sm"
            title={project.commands[0].shell}
          >
            <PlayIcon size={14} />
            {truncate(project.commands[0].label || "Run", 14)}
          </button>
        )}

        {hasCommands && !singleCommand && (
          <div className="relative flex-1" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium rounded-md bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white transition-colors shadow-sm"
            >
              <PlayIcon size={14} />
              Run
              <ChevronDownIcon size={14} />
            </button>
            {menuOpen && (
              <div className="absolute right-0 bottom-full mb-1 w-64 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 shadow-xl z-20 py-1">
                {project.commands.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onRunCommand(c.id);
                    }}
                    className="w-full text-left px-3 py-2 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-700/60"
                    title={c.shell}
                  >
                    <div className="truncate font-medium">{c.label || c.shell}</div>
                    {c.label && (
                      <div className="text-xs text-zinc-500 truncate font-mono mt-0.5">
                        {c.shell}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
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
