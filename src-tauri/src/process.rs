use std::collections::{HashMap, VecDeque};
use std::io::{BufRead, BufReader, Read};
#[cfg(windows)]
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

use serde::Serialize;
use tauri::{AppHandle, Emitter, State};

const RING_BUFFER_MAX: usize = 500;
const MAX_LINE_BYTES: usize = 8192;

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum LogStream {
    Stdout,
    Stderr,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LogLine {
    pub line: String,
    pub stream: LogStream,
    pub ts: i64,
}

pub struct ManagedProcess {
    pub pid: u32,
    pub running: Arc<AtomicBool>,
    pub intentionally_stopped: Arc<AtomicBool>,
    pub buffer: Arc<Mutex<VecDeque<LogLine>>>,
}

#[derive(Default)]
pub struct ProcessRegistry {
    pub procs: Mutex<HashMap<String, ManagedProcess>>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct LogEvent {
    command_id: String,
    line: String,
    stream: LogStream,
    ts: i64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct ExitedEvent {
    command_id: String,
    code: Option<i32>,
    intentional: bool,
}

fn now_millis() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn truncate_line(s: String) -> String {
    if s.len() <= MAX_LINE_BYTES {
        s
    } else {
        let mut out = String::with_capacity(MAX_LINE_BYTES + 16);
        out.push_str(&s.chars().take(MAX_LINE_BYTES).collect::<String>());
        out.push_str(" …[truncated]");
        out
    }
}

fn push_log(buf: &Arc<Mutex<VecDeque<LogLine>>>, line: LogLine) {
    if let Ok(mut b) = buf.lock() {
        if b.len() >= RING_BUFFER_MAX {
            b.pop_front();
        }
        b.push_back(line);
    }
}

#[tauri::command]
pub fn start_command(
    app: AppHandle,
    registry: State<'_, ProcessRegistry>,
    command_id: String,
    shell: String,
    project_path: String,
    cwd_rel: Option<String>,
) -> Result<(), String> {
    if shell.trim().is_empty() {
        return Err("Command is empty".into());
    }

    {
        let procs = registry.procs.lock().map_err(|e| e.to_string())?;
        if let Some(existing) = procs.get(&command_id) {
            if existing.running.load(Ordering::Relaxed) {
                return Err("Command is already running".into());
            }
        }
    }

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

    #[cfg(windows)]
    let mut cmd = {
        let mut c = Command::new("cmd");
        c.args(["/c", &shell]);
        c
    };
    #[cfg(not(windows))]
    let mut cmd = {
        let mut c = Command::new("sh");
        c.args(["-c", &shell]);
        c
    };
    cmd.current_dir(&cwd)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .stdin(Stdio::null());

    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to spawn command: {}", e))?;
    let pid = child.id();
    let stdout = child.stdout.take().ok_or_else(|| "No stdout pipe".to_string())?;
    let stderr = child.stderr.take().ok_or_else(|| "No stderr pipe".to_string())?;

    let running = Arc::new(AtomicBool::new(true));
    let intentionally_stopped = Arc::new(AtomicBool::new(false));
    let buffer: Arc<Mutex<VecDeque<LogLine>>> =
        Arc::new(Mutex::new(VecDeque::with_capacity(RING_BUFFER_MAX)));

    {
        let mut procs = registry.procs.lock().map_err(|e| e.to_string())?;
        procs.insert(
            command_id.clone(),
            ManagedProcess {
                pid,
                running: running.clone(),
                intentionally_stopped: intentionally_stopped.clone(),
                buffer: buffer.clone(),
            },
        );
    }

    {
        let app_clone = app.clone();
        let buf = buffer.clone();
        let cid = command_id.clone();
        thread::spawn(move || stream_reader(stdout, LogStream::Stdout, app_clone, buf, cid));
    }
    {
        let app_clone = app.clone();
        let buf = buffer.clone();
        let cid = command_id.clone();
        thread::spawn(move || stream_reader(stderr, LogStream::Stderr, app_clone, buf, cid));
    }

    {
        let app_clone = app.clone();
        let cid = command_id.clone();
        let stopped_flag = intentionally_stopped.clone();
        let running_flag = running.clone();
        thread::spawn(move || {
            let exit = child.wait();
            running_flag.store(false, Ordering::Relaxed);
            let code = exit.ok().and_then(|s| s.code());
            let intentional = stopped_flag.load(Ordering::Relaxed);
            let _ = app_clone.emit(
                "command-exited",
                ExitedEvent {
                    command_id: cid,
                    code,
                    intentional,
                },
            );
        });
    }

    Ok(())
}

fn stream_reader<R: Read + Send + 'static>(
    src: R,
    stream: LogStream,
    app: AppHandle,
    buf: Arc<Mutex<VecDeque<LogLine>>>,
    command_id: String,
) {
    let reader = BufReader::new(src);
    for line in reader.lines() {
        let raw = match line {
            Ok(l) => l,
            Err(_) => break,
        };
        let ts = now_millis();
        let truncated = truncate_line(raw);
        push_log(
            &buf,
            LogLine {
                line: truncated.clone(),
                stream: stream.clone(),
                ts,
            },
        );
        let _ = app.emit(
            "command-log",
            LogEvent {
                command_id: command_id.clone(),
                line: truncated,
                stream: stream.clone(),
                ts,
            },
        );
    }
}

#[tauri::command]
pub fn stop_command(
    registry: State<'_, ProcessRegistry>,
    command_id: String,
) -> Result<(), String> {
    let pid = {
        let procs = registry.procs.lock().map_err(|e| e.to_string())?;
        let proc = procs
            .get(&command_id)
            .ok_or_else(|| "Command is not running".to_string())?;
        if !proc.running.load(Ordering::Relaxed) {
            return Err("Command is not running".into());
        }
        proc.intentionally_stopped.store(true, Ordering::Relaxed);
        proc.pid
    };

    #[cfg(windows)]
    {
        let status = Command::new("taskkill")
            .args(["/F", "/T", "/PID", &pid.to_string()])
            .status()
            .map_err(|e| format!("Failed to invoke taskkill: {}", e))?;
        if !status.success() {
            return Err(format!(
                "taskkill exited with code {:?}",
                status.code()
            ));
        }
    }
    #[cfg(not(windows))]
    {
        let _ = Command::new("kill")
            .args(["-TERM", &pid.to_string()])
            .status();
    }
    Ok(())
}

#[tauri::command]
pub fn get_running_state(registry: State<'_, ProcessRegistry>) -> Vec<String> {
    let procs = match registry.procs.lock() {
        Ok(p) => p,
        Err(_) => return Vec::new(),
    };
    procs
        .iter()
        .filter(|(_, p)| p.running.load(Ordering::Relaxed))
        .map(|(k, _)| k.clone())
        .collect()
}

#[tauri::command]
pub fn get_command_logs(
    registry: State<'_, ProcessRegistry>,
    command_id: String,
) -> Vec<LogLine> {
    let procs = match registry.procs.lock() {
        Ok(p) => p,
        Err(_) => return Vec::new(),
    };
    match procs.get(&command_id) {
        Some(p) => p
            .buffer
            .lock()
            .map(|b| b.iter().cloned().collect())
            .unwrap_or_default(),
        None => Vec::new(),
    }
}

#[tauri::command]
pub fn clear_command_logs(
    registry: State<'_, ProcessRegistry>,
    command_id: String,
) -> Result<(), String> {
    let procs = registry.procs.lock().map_err(|e| e.to_string())?;
    if let Some(p) = procs.get(&command_id) {
        if let Ok(mut b) = p.buffer.lock() {
            b.clear();
        }
    }
    Ok(())
}

