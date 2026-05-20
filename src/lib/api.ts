import { invoke } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import type {
  AppConfig,
  AutodiscoverResult,
  DetectionResult,
  IdeKind,
  Settings,
  TerminalKind,
} from "./types";

export async function loadConfig(): Promise<AppConfig> {
  return invoke<AppConfig>("load_config");
}

export async function saveConfig(config: AppConfig): Promise<void> {
  await invoke("save_config", { config });
}

export async function getConfigPath(): Promise<string> {
  return invoke<string>("get_config_path");
}

export async function newId(): Promise<string> {
  return invoke<string>("new_id");
}

export async function detectProject(path: string): Promise<DetectionResult> {
  return invoke<DetectionResult>("detect_project", { path });
}

export async function openInIde(args: {
  ide: IdeKind;
  projectPath: string;
  settings: Settings;
  projectCustomTemplate?: string | null;
}): Promise<void> {
  await invoke("open_in_ide", {
    ide: args.ide,
    projectPath: args.projectPath,
    vscodePath: args.settings.vscodePath ?? null,
    pycharmPath: args.settings.pycharmPath ?? null,
    customTemplate:
      args.projectCustomTemplate ?? args.settings.customIdeTemplate ?? null,
  });
}

export async function runCommand(args: {
  shell: string;
  projectPath: string;
  cwdRel?: string | null;
  terminal: TerminalKind;
}): Promise<void> {
  await invoke("run_command", {
    shell: args.shell,
    projectPath: args.projectPath,
    cwdRel: args.cwdRel ?? null,
    terminal: args.terminal,
  });
}

export async function openInExplorer(path: string): Promise<void> {
  await invoke("open_in_explorer", { path });
}

export async function autodiscoverIdes(): Promise<AutodiscoverResult> {
  return invoke<AutodiscoverResult>("autodiscover_ides");
}

export async function pickFolder(): Promise<string | null> {
  const result = await openDialog({ directory: true, multiple: false });
  if (Array.isArray(result)) return result[0] ?? null;
  return (result as string | null) ?? null;
}
