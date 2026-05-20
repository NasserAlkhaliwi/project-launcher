import { useCallback, useEffect, useMemo, useState } from "react";
import type { AppConfig, Project, ProjectCommand } from "./lib/types";
import {
  autodiscoverIdes,
  getConfigPath,
  loadConfig,
  openInIde,
  runCommand,
  saveConfig,
} from "./lib/api";
import { ProjectCard } from "./components/ProjectCard";
import { AddEditProjectModal } from "./components/AddEditProjectModal";
import { SettingsModal } from "./components/SettingsModal";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { GearIcon, PlusIcon } from "./components/Icon";

type ModalState =
  | { kind: "none" }
  | { kind: "add" }
  | { kind: "edit"; project: Project }
  | { kind: "settings" }
  | { kind: "confirmDelete"; project: Project };

function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [configPath, setConfigPath] = useState<string>("");
  const [modal, setModal] = useState<ModalState>({ kind: "none" });
  const [error, setError] = useState<string | null>(null);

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

  const handleRunCommand = useCallback(
    async (project: Project, commandId: string) => {
      if (!config) return;
      const cmd = project.commands.find((c) => c.id === commandId);
      if (!cmd) return;
      try {
        await runCommand({
          shell: cmd.shell,
          projectPath: project.path,
          cwdRel: cmd.cwd,
          terminal: config.settings.defaultTerminal,
        });
        const now = Date.now();
        updateConfig((prev) => ({
          ...prev,
          projects: prev.projects.map((p) =>
            p.id !== project.id
              ? p
              : {
                  ...p,
                  commands: p.commands.map<ProjectCommand>((c) =>
                    c.id === commandId ? { ...c, lastRunAt: now } : c,
                  ),
                },
          ),
        }));
      } catch (e) {
        setError(String(e));
      }
    },
    [config, updateConfig],
  );

  const editingProject = useMemo(
    () => (modal.kind === "edit" ? modal.project : undefined),
    [modal],
  );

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
                onOpenIde={() => handleOpenIde(p)}
                onRunCommand={(cid) => handleRunCommand(p, cid)}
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
    </div>
  );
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
