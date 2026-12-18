# Project Launcher

A Windows desktop app that keeps all of your local coding projects in one window. Each project gets a card: open it in your IDE, run its dev commands, watch their output, and stop them, without hunting through folders and terminals.

Built with **Tauri 2** (Rust backend) and **React + TypeScript** (frontend).

<!-- SCREENSHOT PLACEHOLDER: add a real screenshot of the main window, e.g. docs/screenshot.png, then replace this comment with:
![Project Launcher main window](docs/screenshot.png) -->

## Features

- **Project dashboard.** Projects appear as cards in a responsive grid. Each card shows the name, folder path, detected stack (Node, Python, Mixed or Unknown), assigned IDE, and when a command last ran.
- **Stack auto-detection.** When you pick a folder, the backend inspects it and pre-fills the form:
  - `package.json` marks the project as Node and suggests the `dev`, `start`, `build` and `test` scripts that exist.
  - `requirements.txt`, `pyproject.toml` or top-level `.py` files mark it as Python and suggest a run command for the first entry point found (`manage.py`, `bot.py`, `main.py`, `app.py`, `run.py`, `server.py`, `start.py`). A local `.venv` or `venv` interpreter is used when present.
  - `package.json` together with Python files in the same folder marks it as Mixed; `frontend/` and `backend/` subfolders also mark it as Mixed and detect each side separately.
  - `.vscode/` suggests VS Code; `.idea/` or a Python-only project suggests PyCharm.
  - Everything detected stays editable.
- **Open in IDE.** VS Code, PyCharm, or any editor through a custom command template with a `{path}` placeholder (set globally or per project).
- **IDE auto-discovery.** On first launch the app looks for VS Code and PyCharm in standard install locations (including JetBrains Toolbox) and checks whether Windows Terminal is installed. It can be re-run from Settings.
- **Two ways to run commands.** Each command has a label, a shell command and an optional working directory relative to the project root.
  - **Managed (default):** runs in the background with no console window. The card shows a running or error indicator, and you can stop the process tree from the app.
  - **External terminal:** opens a new Windows Terminal, cmd or PowerShell window in the right folder.
- **Live logs.** A logs window streams stdout and stderr of managed commands in real time, keeps the last 500 lines per command, and supports auto-scroll, clear, and copy-all. A notification appears when a command exits with a non-zero code.
- **Settings.** IDE executable paths, default custom IDE template, default terminal, dark or light theme, and the location of the config file with a button to open its folder.
- **Desktop integration.** System tray icon (click to show or hide; menu with Show, Hide and Quit), closing the window hides it to the tray, a single running instance, and window size and position remembered between launches.
- **Local-only storage.** All projects and settings are kept in one `config.json` in the OS app-config directory, written atomically through a temporary file. The app makes no network calls of its own.

## Tech stack

| Layer | Technology |
| --- | --- |
| Desktop shell | Tauri 2 (plugins: dialog, opener, window-state, single-instance; tray icon) |
| Backend | Rust (serde, serde_json, glob, uuid) |
| Frontend | React 19, TypeScript 5.8 (strict), Vite 7 |
| Styling | Tailwind CSS 3 (class-based dark mode) |
| Packaging | Windows MSI installer (WiX) |

## Architecture

```mermaid
flowchart LR
    subgraph UI["React frontend (src/)"]
        App["App.tsx<br/>state and modals"]
        API["lib/api.ts<br/>typed invoke() wrappers"]
        App --> API
    end

    subgraph Core["Rust backend (src-tauri/src/)"]
        Cmd["commands.rs<br/>config, detection,<br/>IDE launch, external terminals"]
        Proc["process.rs<br/>managed processes,<br/>log ring buffers"]
        Lib["lib.rs<br/>plugins, tray, window events"]
    end

    API -- "invoke()" --> Cmd
    API -- "invoke()" --> Proc
    Proc -- "events: command-log,<br/>command-exited" --> API
    Cmd --> Cfg[("config.json<br/>app-config dir")]
    Cmd --> Ext["VS Code / PyCharm /<br/>wt, cmd, PowerShell"]
    Proc --> Child["Child processes<br/>(stdout/stderr piped)"]
```

- The frontend never touches the file system or spawns processes directly. It calls typed Tauri commands defined in `src-tauri/src/commands.rs` and `src-tauri/src/process.rs`.
- Managed commands are tracked in a shared `ProcessRegistry`. Reader threads push each output line into a per-command buffer and emit a `command-log` event; a watcher thread emits `command-exited` with the exit code and whether the stop was intentional.
- Stopping a command on Windows runs `taskkill /F /T` so the whole process tree ends (for example a dev server started by `npm run dev`).

### Project layout

```text
src/
  App.tsx                 main view, state, command start/stop
  components/             ProjectCard, AddEditProjectModal, SettingsModal, LogsModal, ...
  lib/api.ts              typed wrappers around Tauri commands and events
  lib/types.ts            shared data types (mirrors the Rust structs)
src-tauri/
  src/lib.rs              app setup: plugins, tray, close-to-tray
  src/commands.rs         config I/O, stack detection, IDE and terminal launching
  src/process.rs          managed process lifecycle and log streaming
  tauri.conf.json         window, bundle and build configuration
  capabilities/           Tauri permission set for the main window
```

## Requirements

- Windows 10 or 11. Terminal launching, IDE discovery, `taskkill` and Explorer integration are Windows-specific.
- [Node.js](https://nodejs.org/) and npm.
- [Rust toolchain](https://www.rust-lang.org/tools/install) and the [Tauri 2 prerequisites for Windows](https://v2.tauri.app/start/prerequisites/) (Microsoft C++ Build Tools, WebView2).

## Getting started

```bash
git clone https://github.com/NasserAlkhaliwi/My-Project-Launcher.git
cd My-Project-Launcher
npm ci
```

Run the desktop app in development mode (starts Vite on port 1420 and the Tauri window):

```bash
npm run tauri dev
```

Build only the frontend (TypeScript check and Vite build to `dist/`):

```bash
npm run build
```

Build the Windows installer:

```bash
npm run tauri build
```

The MSI is written to `src-tauri/target/release/bundle/msi/`.

## Usage

1. Click **Add project**, then **Browse** to choose a folder. Detected stack, IDE and commands are filled in.
2. Adjust the name, IDE and commands. Tick the external-terminal option on a command if you want it in its own terminal window instead of the built-in log view.
3. On the card, use **Open in IDE**, **Run** (a menu when there are several commands), **Stop**, and the logs button.
4. Open **Settings** (gear icon) to set IDE paths, the default terminal and the theme.

Deleting a project only removes it from the launcher; the folder on disk is not touched.

## Project status

Version 1.0.0 (per `src-tauri/tauri.conf.json`). A personal tool, built and used on Windows. There are no automated tests yet.

Known limitations:

- Windows only in practice: external terminals, IDE discovery and process-tree stop rely on Windows tools.
- No update checking. The original design notes defer it beyond the first version.
- Managed command logs live in memory and are cleared when the app exits.

## Author

Nasser Alkhaliwi, [GitHub @NasserAlkhaliwi](https://github.com/NasserAlkhaliwi)
