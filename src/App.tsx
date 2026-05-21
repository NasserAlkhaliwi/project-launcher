import { useCallback, useEffect, useMemo, useState } from "react";
import type { AppConfig, Project, ProjectCommand } from "./lib/types";
import {
  autodiscoverIdes,
  getConfigPath,
  getRunningState,
  loadConfig,
  onCommandExited,
  openInIde,
  runCommand,
  saveConfig,
  startCommand,
  stopCommand,
} from "./lib/api";
import { ProjectCard } from "./components/ProjectCard";
import { AddEditProjectModal } from "./components/AddEditProjectModal";
import { SettingsModal } from "./components/SettingsModal";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { LogsModal } from "./components/LogsModal";
import { ToastStack, type ToastItem } from "./components/Toast";
import { GearIcon, PlusIcon } from "./components/Icon";

type ModalState =
  | { kind: "none" }
  | { kind: "add" }
  | { kind: "edit"; project: Project }
  | { kind: "settings" }
  | { kind: "confirmDelete"; project: Project }
  | { kind: "logs"; projectId: string; initialCommandId?: string };

function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [configPath, setConfigPath] = useState<string>("");
  const [modal, setModal] = useState<ModalState>({ kind: "none" });
  const [error, setError] = useState<string | null>(null);
  const [runningIds, setRunningIds] = useState<Set<string>>(new Set());
  const [erroredIds, setErroredIds] = useState<Set<string>>(new Set());
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const [cfg, cfgPath] = await Promise.all([loadConfig(), getConfigPath()]);
        setConfigPath(cfgPath);
        const isFirstLaunch =
          !cfg.settings.vscodePath &&
          !cfg.settings.pycharmPath &&
          cfg.projects.length === 0;
        if (isFirstLaunch) {
          const found = await autodiscoverIdes();
          const next: AppConfig = {
            ...cfg,
            settings: {
              ...cfg.settings,
              vscodePath: found.vscodePath ?? null,
              pycharmPath: found.pycharmPath ?? null,
              defaultTerminal: found.wtAvailable ? "wt" : "cmd",
            },
          };
          await saveConfig(next);
          setConfig(next);
        } else {
          setConfig(cfg);
        }
      } catch (e) {
        setError(`Failed to load config: ${String(e)}`);
      }
    })();
  }, []);

  useEffect(() => {
    if (!config) return;
    const root = document.documentElement;
    if (config.settings.theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
  }, [config?.settings.theme]);

  const pushToast = useCallback((message: string, tone: ToastItem["tone"] = "info") => {
    setToasts((prev) => [
      ...prev,
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, message, tone },
    ]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const findCommand = useCallback(
    (commandId: string): { project: Project; cmd: ProjectCommand } | null => {
      if (!config) return null;
      for (const p of config.projects) {
        const cmd = p.commands.find((c) => c.id === commandId);
        if (cmd) return { project: p, cmd };
      }
      return null;
    },
    [config],
  );

  useEffect(() => {
    let unlistenExited: (() => void) | null = null;
    (async () => {
      try {
        const ids = await getRunningState();
        setRunningIds(new Set(ids));
      } catch {
        /* ignore */
      }
      unlistenExited = await onCommandExited((evt) => {
        setRunningIds((prev) => {
          if (!prev.has(evt.commandId)) return prev;
          const next = new Set(prev);
          next.delete(evt.commandId);
          return next;
        });
        if (!evt.intentional && evt.code !== null && evt.code !== 0) {
          setErroredIds((prev) => new Set(prev).add(evt.commandId));
          const found = findCommandRef.current?.(evt.commandId);
          const label =
            found?.cmd.label?.trim() || found?.cmd.shell || evt.commandId;
          pushToast(`${label} exited with code ${evt.code}`, "error");
        }
      });
    })();
    return () => {
      if (unlistenExited) unlistenExited();
    };
  }, [pushToast]);

  const findCommandRef = useRefValue(findCommand);

  const updateConfig = useCallback(
    (mutator: (prev: AppConfig) => AppConfig) => {
      setConfig((prev) => {
        if (!prev) return prev;
        const next = mutator(prev);
        saveConfig(next).catch((e) => setError(`Failed to save: ${String(e)}`));
        return next;
      });
    },
    [],
  );

  const saveProject = useCallback(
    (project: Project) => {
      updateConfig((prev) => {
        const exists = prev.projects.some((p) => p.id === project.id);
        return {
          ...prev,
          projects: exists
            ? prev.projects.map((p) => (p.id === project.id ? project : p))
            : [...prev.projects, project],
        };
      });
      setModal({ kind: "none" });
    },
    [updateConfig],
  );

  const deleteProject = useCallback(
    (id: string) => {
      updateConfig((prev) => ({
        ...prev,
        projects: prev.projects.filter((p) => p.id !== id),
      }));
      setModal({ kind: "none" });
    },
    [updateConfig],
  );

  const handleOpenIde = useCallback(
    async (project: Project) => {
      if (!config) return;
      try {
        await openInIde({
          ide: project.ide,
          projectPath: project.path,
          settings: config.settings,
          projectCustomTemplate: project.customIdeTemplate,
        });
      } catch (e) {
        setError(String(e));
      }
    },
    [config],
  );

  const markRanNow = useCallback(
    (projectId: string, commandId: string) => {
      const now = Date.now();
      updateConfig((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id !== projectId
            ? p
            : {
                ...p,
                commands: p.commands.map<ProjectCommand>((c) =>
                  c.id === commandId ? { ...c, lastRunAt: now } : c,
                ),
              },
        ),
      }));
    },
    [updateConfig],
  );

  const acknowledgeError = useCallback((commandId: string) => {
    setErroredIds((prev) => {
      if (!prev.has(commandId)) return prev;
      const next = new Set(prev);
      next.delete(commandId);
      return next;
    });
  }, []);

  const handleStartCommand = useCallback(
    async (project: Project, commandId: string) => {
      if (!config) return;
      const cmd = project.commands.find((c) => c.id === commandId);
      if (!cmd) return;
      acknowledgeError(commandId);
      try {
        if (cmd.runInExternalTerminal) {
          await runCommand({
            shell: cmd.shell,
            projectPath: project.path,
            cwdRel: cmd.cwd,
            terminal: config.settings.defaultTerminal,
          });
        } else {
          await startCommand({
            commandId: cmd.id,
            shell: cmd.shell,
            projectPath: project.path,
            cwdRel: cmd.cwd,
          });
          setRunningIds((prev) => new Set(prev).add(cmd.id));
        }
        markRanNow(project.id, cmd.id);
      } catch (e) {
        setError(String(e));
      }
    },
    [config, acknowledgeError, markRanNow],
  );

  const handleStopCommand = useCallback(
    async (commandId: string) => {
      try {
        await stopCommand(commandId);
      } catch (e) {
        setError(String(e));
      }
    },
    [],
  );

  const editingProject = useMemo(
    () => (modal.kind === "edit" ? modal.project : undefined),
    [modal],
  );

  const logsProject = useMemo(() => {
    if (modal.kind !== "logs" || !config) return null;
    return config.projects.find((p) => p.id === modal.projectId) ?? null;
  }, [modal, config]);

  if (!config) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-100 dark:bg-zinc-950 text-zinc-500">
        {error ?? "Loading..."}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-100 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      <header className="sticky top-0 z-10 bg-white/80 dark:bg-zinc-900/80 backdrop-blur border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-6xl mx-auto px-6 py-3 flex items-center justify-between">
          <h1 className="text-base font-semibold">Project Launcher</h1>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setModal({ kind: "add" })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              <PlusIcon size={14} /> Add project
            </button>
            <button
              type="button"
              onClick={() => setModal({ kind: "settings" })}
              className="p-2 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500"
              title="Settings"
            >
              <GearIcon size={16} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-6">
        {error && (
          <div className="mb-4 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded px-3 py-2 flex justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-xs underline"
            >
              dismiss
            </button>
          </div>
        )}

        {config.projects.length === 0 ? (
          <EmptyState onAdd={() => setModal({ kind: "add" })} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {config.projects.map((p) => (
              <ProjectCard
                key={p.id}
                project={p}
                settings={config.settings}
                runningIds={runningIds}
                erroredIds={erroredIds}
                onOpenIde={() => handleOpenIde(p)}
                onStartCommand={(cid) => handleStartCommand(p, cid)}
                onStopCommand={(cid) => handleStopCommand(cid)}
                onOpenLogs={(cid) =>
                  setModal({ kind: "logs", projectId: p.id, initialCommandId: cid })
                }
                onEdit={() => setModal({ kind: "edit", project: p })}
                onDelete={() => setModal({ kind: "confirmDelete", project: p })}
              />
            ))}
          </div>
        )}
      </main>

      <AddEditProjectModal
        open={modal.kind === "add" || modal.kind === "edit"}
        initial={editingProject}
        onClose={() => setModal({ kind: "none" })}
        onSave={saveProject}
      />

      <SettingsModal
        open={modal.kind === "settings"}
        settings={config.settings}
        configPath={configPath}
        onClose={() => setModal({ kind: "none" })}
        onSave={(settings) => {
          updateConfig((prev) => ({ ...prev, settings }));
          setModal({ kind: "none" });
        }}
      />

      <ConfirmDialog
        open={modal.kind === "confirmDelete"}
        title="Delete project?"
        message={
          modal.kind === "confirmDelete"
            ? `"${modal.project.name}" will be removed from the launcher. The folder on disk is not touched.`
            : ""
        }
        confirmLabel="Delete"
        destructive
        onConfirm={() =>
          modal.kind === "confirmDelete" && deleteProject(modal.project.id)
        }
        onCancel={() => setModal({ kind: "none" })}
      />

      <LogsModal
        open={modal.kind === "logs"}
        project={logsProject}
        initialCommandId={
          modal.kind === "logs" ? modal.initialCommandId : undefined
        }
        runningIds={runningIds}
        erroredIds={erroredIds}
        onClose={() => setModal({ kind: "none" })}
        onAcknowledgeError={acknowledgeError}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

function useRefValue<T>(value: T): { current: T } {
  const [ref] = useState(() => ({ current: value }));
  ref.current = value;
  return ref;
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-24">
      <div className="w-14 h-14 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300 flex items-center justify-center mb-4">
        <PlusIcon size={24} />
      </div>
      <h2 className="text-lg font-semibold">No projects yet</h2>
      <p className="text-sm text-zinc-500 mt-1 mb-4">
        Add a project to launch its IDE and run commands.
      </p>
      <button
        type="button"
        onClick={onAdd}
        className="inline-flex items-center gap-1.5 px-4 py-2 text-sm rounded bg-indigo-600 hover:bg-indigo-700 text-white"
      >
        <PlusIcon size={14} /> Add your first project
      </button>
    </div>
  );
}

export default App;
