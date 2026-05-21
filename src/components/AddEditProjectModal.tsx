import { useEffect, useState } from "react";
import type { IdeKind, Project, ProjectCommand } from "../lib/types";
import { Modal } from "./Modal";
import { FolderIcon, PlusIcon, TrashIcon } from "./Icon";
import { detectProject, newId, pickFolder } from "../lib/api";
import { basename, ideLabel, stackLabel } from "../lib/format";

interface AddEditProjectModalProps {
  open: boolean;
  initial?: Project;
  onClose: () => void;
  onSave: (project: Project) => void;
}

interface FormState {
  name: string;
  path: string;
  ide: IdeKind;
  customIdeTemplate: string;
  commands: ProjectCommand[];
  detectedStack: Project["detectedStack"];
}

const EMPTY_FORM: FormState = {
  name: "",
  path: "",
  ide: "vscode",
  customIdeTemplate: "",
  commands: [],
  detectedStack: "unknown",
};

export function AddEditProjectModal({
  open,
  initial,
  onClose,
  onSave,
}: AddEditProjectModalProps) {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [detecting, setDetecting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initial) {
      setForm({
        name: initial.name,
        path: initial.path,
        ide: initial.ide,
        customIdeTemplate: initial.customIdeTemplate ?? "",
        commands: initial.commands.map((c) => ({ ...c })),
        detectedStack: initial.detectedStack,
      });
    } else {
      setForm(EMPTY_FORM);
    }
  }, [open, initial]);

  const onPickFolder = async () => {
    const picked = await pickFolder();
    if (!picked) return;
    setDetecting(true);
    try {
      const detection = await detectProject(picked);
      const cmds: ProjectCommand[] = await Promise.all(
        detection.suggestedCommands.map(async (s) => ({
          id: await newId(),
          label: s.label,
          shell: s.shell,
          cwd: s.cwd ?? null,
          lastRunAt: null,
        })),
      );
      setForm((prev) => ({
        ...prev,
        path: picked,
        name: prev.name || basename(picked),
        ide: detection.suggestedIde ?? prev.ide,
        detectedStack: detection.stack,
        commands: cmds,
      }));
    } catch (e) {
      setError(String(e));
    } finally {
      setDetecting(false);
    }
  };

  const addCommand = async () => {
    const id = await newId();
    setForm((prev) => ({
      ...prev,
      commands: [
        ...prev.commands,
        { id, label: "", shell: "", cwd: null, lastRunAt: null },
      ],
    }));
  };

  const updateCommand = (id: string, patch: Partial<ProjectCommand>) => {
    setForm((prev) => ({
      ...prev,
      commands: prev.commands.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const removeCommand = (id: string) => {
    setForm((prev) => ({
      ...prev,
      commands: prev.commands.filter((c) => c.id !== id),
    }));
  };

  const submit = async () => {
    if (!form.name.trim()) return setError("Name is required");
    if (!form.path.trim()) return setError("Folder path is required");
    if (form.ide === "custom" && !form.customIdeTemplate.trim()) {
      return setError("Custom IDE template is required (e.g. `myeditor {path}`)");
    }
    const id = initial?.id ?? (await newId());
    onSave({
      id,
      name: form.name.trim(),
      path: form.path.trim(),
      detectedStack: form.detectedStack,
      ide: form.ide,
      customIdeTemplate:
        form.ide === "custom" ? form.customIdeTemplate.trim() : null,
      commands: form.commands.map((c) => ({
        ...c,
        label: c.label.trim(),
        shell: c.shell.trim(),
        cwd: c.cwd?.trim() || null,
      })),
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? "Edit Project" : "Add Project"}
      size="lg"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-sm rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            className="px-3 py-1.5 text-sm rounded bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            {initial ? "Save changes" : "Add project"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {error && (
          <div className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded px-3 py-2">
            {error}
          </div>
        )}

        <Field label="Folder">
          <div className="flex gap-2">
            <input
              type="text"
              value={form.path}
              onChange={(e) => setForm((p) => ({ ...p, path: e.target.value }))}
              placeholder="C:\path\to\project"
              className={inputClass}
            />
            <button
              type="button"
              onClick={onPickFolder}
              disabled={detecting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
            >
              <FolderIcon size={14} />
              {detecting ? "Detecting..." : "Browse"}
            </button>
          </div>
          {form.detectedStack !== "unknown" && (
            <p className="text-xs text-zinc-500 mt-1">
              Detected: {stackLabel(form.detectedStack)}
            </p>
          )}
        </Field>

        <Field label="Name">
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            className={inputClass}
            placeholder="My Project"
          />
        </Field>

        <Field label="IDE">
          <div className="flex gap-2">
            {(["vscode", "pycharm", "custom"] as IdeKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setForm((p) => ({ ...p, ide: k }))}
                className={`px-3 py-1.5 text-sm rounded border ${
                  form.ide === k
                    ? "bg-indigo-600 border-indigo-600 text-white"
                    : "border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                }`}
              >
                {ideLabel(k)}
              </button>
            ))}
          </div>
          {form.ide === "custom" && (
            <input
              type="text"
              value={form.customIdeTemplate}
              onChange={(e) =>
                setForm((p) => ({ ...p, customIdeTemplate: e.target.value }))
              }
              placeholder="myeditor {path}"
              className={`${inputClass} mt-2 font-mono`}
            />
          )}
        </Field>

        <Field
          label="Commands"
          action={
            <button
              type="button"
              onClick={addCommand}
              className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <PlusIcon size={12} /> Add
            </button>
          }
        >
          {form.commands.length === 0 && (
            <p className="text-xs text-zinc-500 italic">No commands yet.</p>
          )}
          <div className="space-y-2">
            {form.commands.map((c) => (
              <div
                key={c.id}
                className="p-2 rounded border border-zinc-200 dark:border-zinc-800 space-y-2"
              >
                <div className="grid grid-cols-12 gap-2 items-start">
                  <input
                    className={`${inputClass} col-span-3`}
                    placeholder="Label"
                    value={c.label}
                    onChange={(e) => updateCommand(c.id, { label: e.target.value })}
                  />
                  <input
                    className={`${inputClass} col-span-6 font-mono text-xs`}
                    placeholder="Shell command"
                    value={c.shell}
                    onChange={(e) => updateCommand(c.id, { shell: e.target.value })}
                  />
                  <input
                    className={`${inputClass} col-span-2 font-mono text-xs`}
                    placeholder="cwd (rel)"
                    value={c.cwd ?? ""}
                    onChange={(e) => updateCommand(c.id, { cwd: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() => removeCommand(c.id)}
                    className="col-span-1 p-2 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 hover:text-red-600"
                    title="Remove"
                  >
                    <TrashIcon size={14} />
                  </button>
                </div>
                <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={!!c.runInExternalTerminal}
                    onChange={(e) =>
                      updateCommand(c.id, {
                        runInExternalTerminal: e.target.checked,
                      })
                    }
                    className="rounded border-zinc-300 dark:border-zinc-600 text-indigo-600 focus:ring-indigo-500"
                  />
                  Run in external terminal (no live logs, no Stop button)
                </label>
              </div>
            ))}
          </div>
        </Field>
      </div>
    </Modal>
  );
}

const inputClass =
  "w-full px-2.5 py-1.5 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent";

function Field({
  label,
  action,
  children,
}: {
  label: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-xs font-medium uppercase tracking-wide text-zinc-500">
          {label}
        </label>
        {action}
      </div>
      {children}
    </div>
  );
}
