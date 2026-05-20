import { useEffect, useState } from "react";
import type { Settings, TerminalKind, Theme } from "../lib/types";
import { Modal } from "./Modal";
import { ExternalIcon, FolderIcon, MoonIcon, SunIcon } from "./Icon";
import { autodiscoverIdes, openInExplorer } from "../lib/api";

interface SettingsModalProps {
  open: boolean;
  settings: Settings;
  configPath: string;
  onClose: () => void;
  onSave: (settings: Settings) => void;
}

export function SettingsModal({
  open,
  settings,
  configPath,
  onClose,
  onSave,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<Settings>(settings);
  const [rediscovering, setRediscovering] = useState(false);

  useEffect(() => {
    if (open) setDraft(settings);
  }, [open, settings]);

  const rediscover = async () => {
    setRediscovering(true);
    try {
      const found = await autodiscoverIdes();
      setDraft((d) => ({
        ...d,
        vscodePath: found.vscodePath ?? d.vscodePath,
        pycharmPath: found.pycharmPath ?? d.pycharmPath,
      }));
    } finally {
      setRediscovering(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Settings"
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
            onClick={() => onSave(draft)}
            className="px-3 py-1.5 text-sm rounded bg-indigo-600 hover:bg-indigo-700 text-white"
          >
            Save
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <Section title="IDE binaries">
          <Field label="VS Code">
            <input
              type="text"
              value={draft.vscodePath ?? ""}
              onChange={(e) =>
                setDraft((d) => ({ ...d, vscodePath: e.target.value || null }))
              }
              placeholder="code  or  C:\Path\to\bin\code.cmd"
              className={`${inputClass} font-mono`}
            />
          </Field>
          <Field label="PyCharm">
            <input
              type="text"
              value={draft.pycharmPath ?? ""}
              onChange={(e) =>
                setDraft((d) => ({ ...d, pycharmPath: e.target.value || null }))
              }
              placeholder="pycharm64  or  C:\Path\to\bin\pycharm64.exe"
              className={`${inputClass} font-mono`}
            />
          </Field>
          <Field label="Default custom IDE template">
            <input
              type="text"
              value={draft.customIdeTemplate ?? ""}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  customIdeTemplate: e.target.value || null,
                }))
              }
              placeholder="myeditor {path}"
              className={`${inputClass} font-mono`}
            />
          </Field>
          <button
            type="button"
            onClick={rediscover}
            disabled={rediscovering}
            className="text-xs px-2.5 py-1 rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
          >
            {rediscovering ? "Scanning..." : "Auto-discover from disk"}
          </button>
        </Section>

        <Section title="Terminal">
          <Field label="Default terminal">
            <div className="flex gap-2">
              {(["wt", "cmd", "powershell"] as TerminalKind[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, defaultTerminal: t }))}
                  className={`px-3 py-1.5 text-sm rounded border ${
                    draft.defaultTerminal === t
                      ? "bg-indigo-600 border-indigo-600 text-white"
                      : "border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  {terminalLabel(t)}
                </button>
              ))}
            </div>
          </Field>
        </Section>

        <Section title="Appearance">
          <Field label="Theme">
            <div className="flex gap-2">
              {(["dark", "light"] as Theme[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, theme: t }))}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded border ${
                    draft.theme === t
                      ? "bg-indigo-600 border-indigo-600 text-white"
                      : "border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  }`}
                >
                  {t === "dark" ? <MoonIcon size={14} /> : <SunIcon size={14} />}
                  {t === "dark" ? "Dark" : "Light"}
                </button>
              ))}
            </div>
          </Field>
        </Section>

        <Section title="Config file">
          <div className="flex items-center gap-2">
            <input
              readOnly
              value={configPath}
              className={`${inputClass} font-mono text-xs`}
            />
            <button
              type="button"
              onClick={() => openInExplorer(configPath).catch(() => {})}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              title="Open containing folder"
            >
              <FolderIcon size={14} />
              Open
            </button>
            <a
              href={`file://${configPath}`}
              target="_blank"
              rel="noreferrer"
              className="hidden"
              aria-hidden
            >
              <ExternalIcon size={14} />
            </a>
          </div>
        </Section>
      </div>
    </Modal>
  );
}

function terminalLabel(t: TerminalKind): string {
  switch (t) {
    case "wt":
      return "Windows Terminal";
    case "cmd":
      return "cmd";
    case "powershell":
      return "PowerShell";
  }
}

const inputClass =
  "w-full px-2.5 py-1.5 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 mb-2">
        {title}
      </h3>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1 block">
        {label}
      </label>
      {children}
    </div>
  );
}
