import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import type {
  AppConfig,
  AutodiscoverResult,
  CommandExitedEvent,
  CommandLogEvent,
  DetectionResult,
  IdeKind,
  LogLine,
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

export async function startCommand(args: {
  commandId: string;
  shell: string;
  projectPath: string;
  cwdRel?: string | null;
}): Promise<void> {
  await invoke("start_command", {
    commandId: args.commandId,
    shell: args.shell,
    projectPath: args.projectPath,
    cwdRel: args.cwdRel ?? null,
  });
}

export async function stopCommand(commandId: string): Promise<void> {
  await invoke("stop_command", { commandId });
}

export async function getRunningState(): Promise<string[]> {
  return invoke<string[]>("get_running_state");
}

export async function getCommandLogs(commandId: string): Promise<LogLine[]> {
  return invoke<LogLine[]>("get_command_logs", { commandId });
}

export async function clearCommandLogs(commandId: string): Promise<void> {
  await invoke("clear_command_logs", { commandId });
}

export function onCommandLog(
  cb: (e: CommandLogEvent) => void,
): Promise<UnlistenFn> {
  return listen<CommandLogEvent>("command-log", (e) => cb(e.payload));
}

export function onCommandExited(
  cb: (e: CommandExitedEvent) => void,
): Promise<UnlistenFn> {
  return listen<CommandExitedEvent>("command-exited", (e) => cb(e.payload));
}
