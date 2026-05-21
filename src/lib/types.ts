export type DetectedStack = "node" | "python" | "mixed" | "unknown";
export type IdeKind = "vscode" | "pycharm" | "custom";
export type TerminalKind = "wt" | "cmd" | "powershell";
export type Theme = "dark" | "light";

export interface ProjectCommand {
  id: string;
  label: string;
  shell: string;
  cwd?: string | null;
  lastRunAt?: number | null;
  runInExternalTerminal?: boolean;
}

export type LogStream = "stdout" | "stderr";

export interface LogLine {
  line: string;
  stream: LogStream;
  ts: number;
}

export interface CommandLogEvent {
  commandId: string;
  line: string;
  stream: LogStream;
  ts: number;
}

export interface CommandExitedEvent {
  commandId: string;
  code: number | null;
  intentional: boolean;
}

export interface Project {
  id: string;
  name: string;
  path: string;
  detectedStack: DetectedStack;
  ide: IdeKind;
  customIdeTemplate?: string | null;
  commands: ProjectCommand[];
}

export interface Settings {
  vscodePath?: string | null;
  pycharmPath?: string | null;
  customIdeTemplate?: string | null;
  defaultTerminal: TerminalKind;
  theme: Theme;
}

export interface AppConfig {
  version: number;
  projects: Project[];
  settings: Settings;
}

export interface SuggestedCommand {
  label: string;
  shell: string;
  cwd?: string | null;
}

export interface DetectionResult {
  stack: DetectedStack;
  suggestedIde?: IdeKind | null;
  suggestedCommands: SuggestedCommand[];
}

export interface AutodiscoverResult {
  vscodePath?: string | null;
  pycharmPath?: string | null;
  wtAvailable: boolean;
}
