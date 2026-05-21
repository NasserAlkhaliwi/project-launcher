use std::path::{Path, PathBuf};
use std::process::Command;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

const CONFIG_FILE_NAME: &str = "config.json";
const CONFIG_SCHEMA_VERSION: u32 = 1;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DetectedStack {
    Node,
    Python,
    Mixed,
    Unknown,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum IdeKind {
    Vscode,
    Pycharm,
    Custom,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TerminalKind {
    Wt,
    Cmd,
    Powershell,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Theme {
    Dark,
    Light,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectCommand {
    pub id: String,
    pub label: String,
    pub shell: String,
    #[serde(default)]
    pub cwd: Option<String>,
    #[serde(default)]
    pub last_run_at: Option<i64>,
    #[serde(default)]
    pub run_in_external_terminal: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    pub name: String,
    pub path: String,
    pub detected_stack: DetectedStack,
    pub ide: IdeKind,
    #[serde(default)]
    pub custom_ide_template: Option<String>,
    pub commands: Vec<ProjectCommand>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    #[serde(default)]
    pub vscode_path: Option<String>,
    #[serde(default)]
    pub pycharm_path: Option<String>,
    #[serde(default)]
    pub custom_ide_template: Option<String>,
    pub default_terminal: TerminalKind,
    pub theme: Theme,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            vscode_path: None,
            pycharm_path: None,
            custom_ide_template: None,
            default_terminal: TerminalKind::Cmd,
            theme: Theme::Dark,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub version: u32,
    #[serde(default)]
    pub projects: Vec<Project>,
    #[serde(default)]
    pub settings: Settings,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            version: CONFIG_SCHEMA_VERSION,
            projects: Vec::new(),
            settings: Settings::default(),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SuggestedCommand {
    pub label: String,
    pub shell: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cwd: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectionResult {
    pub stack: DetectedStack,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub suggested_ide: Option<IdeKind>,
    pub suggested_commands: Vec<SuggestedCommand>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AutodiscoverResult {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub vscode_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pycharm_path: Option<String>,
    pub wt_available: bool,
}

fn config_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn config_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(config_dir(app)?.join(CONFIG_FILE_NAME))
}

#[tauri::command]
pub fn load_config(app: AppHandle) -> Result<AppConfig, String> {
    let path = config_path(&app)?;
    if !path.exists() {
        let cfg = AppConfig::default();
        write_config(&path, &cfg)?;
        return Ok(cfg);
    }
    let raw = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let cfg: AppConfig = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    Ok(cfg)
}

#[tauri::command]
pub fn save_config(app: AppHandle, config: AppConfig) -> Result<(), String> {
    let path = config_path(&app)?;
    write_config(&path, &config)
}

#[tauri::command]
pub fn get_config_path(app: AppHandle) -> Result<String, String> {
    Ok(config_path(&app)?.to_string_lossy().into_owned())
}

fn write_config(path: &Path, cfg: &AppConfig) -> Result<(), String> {
    let pretty = serde_json::to_string_pretty(cfg).map_err(|e| e.to_string())?;
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, pretty).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, path).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn new_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

#[tauri::command]
pub fn detect_project(path: String) -> Result<DetectionResult, String> {
    let root = PathBuf::from(&path);
    if !root.is_dir() {
        return Err(format!("Not a directory: {}", path));
    }
    Ok(detect_at(&root, None))
}

fn detect_at(root: &Path, prefix: Option<&str>) -> DetectionResult {
    let has_pkg = root.join("package.json").is_file();
    let has_reqs = root.join("requirements.txt").is_file();
    let has_pyproj = root.join("pyproject.toml").is_file();
    let has_py_files = has_python_source_files(root);
    let has_python = has_reqs || has_pyproj || has_py_files;
    let has_frontend = root.join("frontend").is_dir();
    let has_backend = root.join("backend").is_dir();
    let has_vscode = root.join(".vscode").is_dir();
    let has_idea = root.join(".idea").is_dir();

    let suggested_ide = if has_vscode {
        Some(IdeKind::Vscode)
    } else if has_idea {
        Some(IdeKind::Pycharm)
    } else if has_python && !has_pkg {
        Some(IdeKind::Pycharm)
    } else {
        None
    };

    if has_frontend && has_backend && prefix.is_none() {
        let mut commands = Vec::new();
        let front = detect_at(&root.join("frontend"), Some("frontend"));
        let back = detect_at(&root.join("backend"), Some("backend"));
        commands.extend(front.suggested_commands);
        commands.extend(back.suggested_commands);
        return DetectionResult {
            stack: DetectedStack::Mixed,
            suggested_ide,
            suggested_commands: commands,
        };
    }

    let stack = if has_pkg && has_python {
        DetectedStack::Mixed
    } else if has_pkg {
        DetectedStack::Node
    } else if has_python {
        DetectedStack::Python
    } else {
        DetectedStack::Unknown
    };

    let mut commands = Vec::new();
    if has_pkg {
        commands.extend(node_scripts(&root.join("package.json"), prefix));
    }
    if has_python {
        commands.extend(python_entrypoints(root, prefix));
    }

    DetectionResult {
        stack,
        suggested_ide,
        suggested_commands: commands,
    }
}

fn has_python_source_files(root: &Path) -> bool {
    let entries = match std::fs::read_dir(root) {
        Ok(e) => e,
        Err(_) => return false,
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_file()
            && path.extension().and_then(|e| e.to_str()) == Some("py")
        {
            return true;
        }
    }
    false
}

fn node_scripts(package_json_path: &Path, prefix: Option<&str>) -> Vec<SuggestedCommand> {
    const PREFERRED: &[&str] = &["dev", "start", "build", "test"];
    let raw = match std::fs::read_to_string(package_json_path) {
        Ok(s) => s,
        Err(_) => return Vec::new(),
    };
    let json: serde_json::Value = match serde_json::from_str(&raw) {
        Ok(v) => v,
        Err(_) => return Vec::new(),
    };
    let scripts = match json.get("scripts").and_then(|v| v.as_object()) {
        Some(s) => s,
        None => return Vec::new(),
    };
    PREFERRED
        .iter()
        .filter(|name| scripts.contains_key(**name))
        .map(|name| SuggestedCommand {
            label: prefix
                .map(|p| format!("{} {}", p, name))
                .unwrap_or_else(|| name.to_string()),
            shell: format!("npm run {}", name),
            cwd: prefix.map(|p| p.to_string()),
        })
        .collect()
}

fn python_entrypoints(root: &Path, prefix: Option<&str>) -> Vec<SuggestedCommand> {
    let candidates: &[(&str, &str)] = &[
        ("manage.py", "python manage.py runserver"),
        ("bot.py", "python bot.py"),
        ("main.py", "python main.py"),
        ("app.py", "python app.py"),
        ("run.py", "python run.py"),
        ("server.py", "python server.py"),
        ("start.py", "python start.py"),
    ];
    let python_bin = pick_python_bin(root);
    candidates
        .iter()
        .filter(|(f, _)| root.join(f).is_file())
        .map(|(_, cmd)| SuggestedCommand {
            label: prefix.map(|p| p.to_string()).unwrap_or_else(|| "Run".to_string()),
            shell: cmd.replacen("python", python_bin, 1),
            cwd: prefix.map(|p| p.to_string()),
        })
        .take(1)
        .collect()
}

fn pick_python_bin(root: &Path) -> &'static str {
    if root.join(".venv/Scripts/python.exe").is_file() {
        ".venv\\Scripts\\python.exe"
    } else if root.join("venv/Scripts/python.exe").is_file() {
        "venv\\Scripts\\python.exe"
    } else {
        "python"
    }
}

#[tauri::command]
pub fn open_in_ide(
    ide: IdeKind,
    project_path: String,
    vscode_path: Option<String>,
    pycharm_path: Option<String>,
    custom_template: Option<String>,
) -> Result<(), String> {
    let project = PathBuf::from(&project_path);
    if !project.exists() {
        return Err(format!("Project path does not exist: {}", project_path));
    }
    match ide {
        IdeKind::Vscode => {
            let bin = vscode_path.unwrap_or_else(|| "code".to_string());
            spawn_detached(&bin, &[project_path.clone()], None)
                .map_err(|e| format!("Failed to launch VS Code ({}): {}. Set the VS Code path in Settings.", bin, e))
        }
        IdeKind::Pycharm => {
            let bin = pycharm_path.unwrap_or_else(|| "pycharm64".to_string());
            spawn_detached(&bin, &[project_path.clone()], None)
                .map_err(|e| format!("Failed to launch PyCharm ({}): {}. Set the PyCharm path in Settings.", bin, e))
        }
        IdeKind::Custom => {
            let template = custom_template.ok_or_else(|| "Custom IDE template is not set".to_string())?;
            let rendered = template.replace("{path}", &project_path);
            run_via_cmd(&rendered)
                .map_err(|e| format!("Failed to run custom IDE command: {}", e))
        }
    }
}

fn spawn_detached(program: &str, args: &[String], cwd: Option<&Path>) -> std::io::Result<()> {
    let mut cmd = Command::new(program);
    cmd.args(args);
    if let Some(c) = cwd {
        cmd.current_dir(c);
    }
    cmd.spawn()?;
    Ok(())
}

fn run_via_cmd(command_line: &str) -> std::io::Result<()> {
    Command::new("cmd").args(["/c", command_line]).spawn()?;
    Ok(())
}

#[tauri::command]
pub fn run_command(
    shell: String,
    project_path: String,
    cwd_rel: Option<String>,
    terminal: TerminalKind,
) -> Result<(), String> {
    let project = PathBuf::from(&project_path);
    if !project.exists() {
        return Err(format!("Project path does not exist: {}", project_path));
    }
    let cwd = match cwd_rel.as_deref() {
        Some(rel) if !rel.trim().is_empty() => project.join(rel),
        _ => project,
    };
    if !cwd.exists() {
        return Err(format!("Working directory does not exist: {}", cwd.display()));
    }
    spawn_terminal(&terminal, &cwd, &shell)
        .map_err(|e| format!("Failed to spawn terminal: {}", e))
}

fn spawn_terminal(terminal: &TerminalKind, cwd: &Path, shell_cmd: &str) -> std::io::Result<()> {
    match terminal {
        TerminalKind::Wt => {
            Command::new("wt")
                .args(["-w", "0", "nt", "-d"])
                .arg(cwd)
                .args(["cmd", "/k", shell_cmd])
                .spawn()?;
        }
        TerminalKind::Cmd => {
            Command::new("cmd")
                .current_dir(cwd)
                .args(["/c", "start", "Project Launcher", "cmd", "/k", shell_cmd])
                .spawn()?;
        }
        TerminalKind::Powershell => {
            Command::new("cmd")
                .current_dir(cwd)
                .args([
                    "/c",
                    "start",
                    "Project Launcher",
                    "powershell",
                    "-NoExit",
                    "-Command",
                    shell_cmd,
                ])
                .spawn()?;
        }
    }
    Ok(())
}

#[tauri::command]
pub fn open_in_explorer(path: String) -> Result<(), String> {
    let p = PathBuf::from(&path);
    if !p.exists() {
        return Err(format!("Path does not exist: {}", path));
    }
    let arg = if p.is_file() {
        format!("/select,{}", p.display())
    } else {
        p.display().to_string()
    };
    Command::new("explorer")
        .arg(arg)
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn autodiscover_ides() -> AutodiscoverResult {
    AutodiscoverResult {
        vscode_path: find_vscode(),
        pycharm_path: find_pycharm(),
        wt_available: has_executable("wt.exe"),
    }
}

fn has_executable(name: &str) -> bool {
    Command::new("where")
        .arg(name)
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

fn find_vscode() -> Option<String> {
    let local_app_data = std::env::var("LOCALAPPDATA").ok();
    let program_files = std::env::var("ProgramFiles").ok();
    let program_files_x86 = std::env::var("ProgramFiles(x86)").ok();

    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Some(lad) = local_app_data {
        candidates.push(PathBuf::from(&lad).join("Programs/Microsoft VS Code/bin/code.cmd"));
        candidates.push(PathBuf::from(&lad).join("Programs/Microsoft VS Code/Code.exe"));
    }
    if let Some(pf) = program_files {
        candidates.push(PathBuf::from(&pf).join("Microsoft VS Code/bin/code.cmd"));
        candidates.push(PathBuf::from(&pf).join("Microsoft VS Code/Code.exe"));
    }
    if let Some(pf86) = program_files_x86 {
        candidates.push(PathBuf::from(&pf86).join("Microsoft VS Code/bin/code.cmd"));
        candidates.push(PathBuf::from(&pf86).join("Microsoft VS Code/Code.exe"));
    }

    for c in candidates {
        if c.is_file() {
            return Some(c.to_string_lossy().into_owned());
        }
    }
    if has_executable("code.cmd") || has_executable("code.exe") {
        return Some("code".to_string());
    }
    None
}

fn find_pycharm() -> Option<String> {
    let mut roots: Vec<PathBuf> = Vec::new();
    if let Ok(pf) = std::env::var("ProgramFiles") {
        roots.push(PathBuf::from(pf).join("JetBrains"));
    }
    if let Ok(pf86) = std::env::var("ProgramFiles(x86)") {
        roots.push(PathBuf::from(pf86).join("JetBrains"));
    }
    if let Ok(lad) = std::env::var("LOCALAPPDATA") {
        roots.push(PathBuf::from(&lad).join("Programs"));
        roots.push(PathBuf::from(&lad).join("JetBrains/Toolbox/apps"));
    }
    roots.push(PathBuf::from(r"E:\Grad Project"));

    let patterns: &[&str] = &[
        "PyCharm*/bin/pycharm64.exe",
        "**/PyCharm*/bin/pycharm64.exe",
        "**/PyCharm*/ch-*/**/bin/pycharm64.exe",
    ];

    let mut best: Option<(PathBuf, std::time::SystemTime)> = None;
    for root in &roots {
        if !root.exists() {
            continue;
        }
        for pat in patterns {
            let glob_pat = format!("{}/{}", root.display(), pat);
            let entries = match glob::glob(&glob_pat) {
                Ok(it) => it,
                Err(_) => continue,
            };
            for entry in entries.flatten() {
                if !entry.is_file() {
                    continue;
                }
                let mtime = entry
                    .metadata()
                    .and_then(|m| m.modified())
                    .unwrap_or(std::time::UNIX_EPOCH);
                match &best {
                    None => best = Some((entry, mtime)),
                    Some((_, t)) if mtime > *t => best = Some((entry, mtime)),
                    _ => {}
                }
            }
        }
    }
    best.map(|(p, _)| p.to_string_lossy().into_owned())
}
