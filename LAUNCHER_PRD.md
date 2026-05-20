# Project Launcher — PRD

## What I'm building
A personal desktop app that acts as a central launcher for all my coding projects, regardless of which IDE or stack they use. One window, project cards, click to open in the right IDE or run frontend/backend services.

## Stack (non-negotiable)
- **Framework:** Tauri 2.x (Rust backend + web frontend)
- **Frontend:** React + TypeScript + Vite
- **Styling:** Tailwind CSS
- **State:** React hooks (no Redux — keep it light)
- **Config storage:** JSON file in the OS app-data directory (use Tauri's `path` API)
- **Target OS:** Windows (primary), but don't write anything Windows-only — use Tauri's cross-platform APIs

## Core features (MVP — must all work)

### 1. Project list
- Main view shows a grid of project cards
- Each card displays: project name, path, detected stack (Python / Node / mixed), assigned IDE
- Cards have action buttons: **Open in IDE**, **Run** (dropdown if multiple commands), **Edit**, **Delete**

### 2. Add a project
- "+" button opens a modal
- Fields: name, folder path (with native folder picker via Tauri dialog API), IDE choice (VS Code / PyCharm / Custom), commands list
- Each command has: label, shell command, working directory (relative to project root, optional)
- Save persists to the config JSON

### 3. Auto-detect (best effort, not required for save)
- When a folder is picked, scan its contents:
  - `package.json` present → suggest Node, parse `scripts` and pre-fill commands
  - `requirements.txt` or `pyproject.toml` → suggest Python
  - Both `frontend/` and `backend/` subfolders → mark as multi-service, pre-fill two commands
  - `.vscode/` → suggest VS Code as IDE
  - `.idea/` → suggest PyCharm as IDE
- Detection only fills the form — user can override everything

### 4. Open in IDE
- VS Code: spawn `code <path>`
- PyCharm: spawn `pycharm64 <path>` (Windows) — make the command configurable in settings since the binary name varies
- Custom: user-defined command template with `{path}` placeholder

### 5. Run commands
- Clicking a Run button spawns the command in a **new terminal window** (Windows: `cmd /k` or `wt` if Windows Terminal is available — detect and prefer `wt`)
- Working directory = project path + command's relative cwd
- Multiple commands on one project run in separate terminal windows (so frontend and backend each get their own)
- Show a small "last run X minutes ago" indicator on the card

### 6. Settings
- Gear icon → settings modal
- Editable: IDE binary paths (VS Code, PyCharm), default terminal (cmd / wt / powershell), config file location (read-only display)

## Non-functional requirements
- App launches in under 1 second on a normal Windows machine
- System tray icon — clicking it shows/hides the window
- Remembers window size and position between launches
- Dark mode by default, light mode toggle in settings
- No telemetry, no network calls except for checking for updates (skip update check for MVP)

## Out of scope for MVP (do NOT build)
- Embedded terminal inside the app (use external terminals)
- Git status indicators on cards
- Process management (killing running services from the app)
- Cloud sync of project list
- Mobile / web version

## File structure I want
project-launcher/
├── src/                    # React frontend
│   ├── components/
│   ├── lib/                # config IO, detection logic
│   └── App.tsx
├── src-tauri/              # Rust backend
│   ├── src/
│   │   ├── main.rs
│   │   └── commands.rs     # Tauri commands exposed to frontend
│   └── tauri.conf.json
├── package.json
└── README.md

## Code quality
- TypeScript strict mode on
- All Tauri commands typed on both sides
- Components stay under 200 lines — split if larger
- No `any` types
- Comments only where the *why* isn't obvious from the code