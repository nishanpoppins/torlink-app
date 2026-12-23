// torlink — Tauri backend.
// Owns the real torrent engine (librqbit over TCP/uTP/DHT, like a desktop
// client) and exposes a small command API to the terminal-feel UI.
// Tauri uses the OS webview (WKWebView / WebView2 / Android WebView),
// so the whole app is only a few MB.
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use librqbit::api::TorrentIdOrHash;
#[cfg(target_os = "android")]
use librqbit::DhtSessionConfig;
use librqbit::{
    AddTorrent, AddTorrentOptions, CreateTorrentOptions, ManagedTorrent, Session,
    SessionOptions,
    SessionPersistenceConfig,
};

type ManagedTorrentHandle = Arc<ManagedTorrent>;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;
use tokio::sync::OnceCell;

const TRACKERS: [&str; 10] = [
    "udp://tracker.opentrackr.org:1337/announce",
    "udp://open.stealth.si:80/announce",
    "udp://tracker.torrent.eu.org:451/announce",
    "udp://exodus.desync.com:6969/announce",
    "udp://tracker.openbittorrent.com:6969/announce",
    "udp://opentracker.i2p.rocks:6969/announce",
    "https://tracker.opentrackr.org:1337/announce",
    "https://tracker.tamersunion.org:443/announce",
    "http://tracker.opentrackr.org:1337/announce",
    "http://tracker.openbittorrent.com:80/announce",
];

pub struct AppState {
    session: OnceCell<Arc<Session>>,
    download_dir: PathBuf,
    session_dir: PathBuf,
    stream_port: std::sync::Mutex<Option<u16>>,
}

impl AppState {
    async fn session(&self) -> Result<Arc<Session>, String> {
        self.session
            .get_or_try_init(|| async {
                std::fs::create_dir_all(&self.download_dir).map_err(|e| e.to_string())?;
                std::fs::create_dir_all(&self.session_dir).map_err(|e| e.to_string())?;
                let opts = SessionOptions {
                    // Remember torrents across restarts; fastresume skips re-checking.
                    persistence: Some(SessionPersistenceConfig::Json {
                        folder: Some(self.session_dir.clone()),
                    }),
                    fastresume: true,
                    trackers: TRACKERS.iter().filter_map(|t| t.parse().ok()).collect(),
                    peer_limit: Some(200),
                    // Android has no project directory for DHT persistence
                    // ("cannot determine project directory for com.rqbit.dht"),
                    // so run DHT without persistence there.
                    #[cfg(target_os = "android")]
                    dht: Some(DhtSessionConfig { persistence: None, ..Default::default() }),
                    // Android: LSD multicast + IPv6 interface probing can
                    // crash the native engine when a magnet is added.
                    #[cfg(target_os = "android")]
                    disable_local_service_discovery: true,
                    #[cfg(target_os = "android")]
                    ipv4_only: true,
                    ..Default::default()
                };
                Session::new_with_opts(self.download_dir.clone(), opts)
                    .await
                    .map_err(|e| format!("{e:#}"))
            })
            .await
            .cloned()
    }
}

// ---- state pushed to the UI ----
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct FileState {
    name: String,
    path: String,
    length: u64,
    progress: f64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct TorrentState {
    info_hash: String,
    name: String,
    #[serde(rename = "magnetURI")]
    magnet_uri: String,
    progress: f64,
    downloaded: u64,
    uploaded: u64,
    length: u64,
    download_speed: f64,
    upload_speed: f64,
    num_peers: u32,
    time_remaining: Option<u64>, // ms
    done: bool,
    paused: bool,
    seeding: bool,
    path: String,
    files: Vec<FileState>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct AppSnapshot {
    torrents: Vec<TorrentState>,
    download_speed: f64,
    upload_speed: f64,
    download_dir: String,
}

fn magnet_uri(handle: &ManagedTorrentHandle) -> String {
    let mut uri = format!("magnet:?xt=urn:btih:{}", handle.info_hash().as_string());
    if let Some(name) = handle.name() {
        uri.push_str(&format!("&dn={}", urlencoding(&name)));
    }
    for tr in TRACKERS {
        uri.push_str(&format!("&tr={}", urlencoding(tr)));
    }
    uri
}

fn urlencoding(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char)
            }
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

fn serialize(handle: &ManagedTorrentHandle) -> TorrentState {
    let stats = handle.stats();
    let paused = handle.is_paused();
    let (download_speed, upload_speed, num_peers, time_remaining) = match &stats.live {
        Some(live) => (
            live.download_speed.mbps * 1024.0 * 1024.0,
            live.upload_speed.mbps * 1024.0 * 1024.0,
            live.snapshot.peer_stats.live,
            {
                let speed = live.download_speed.mbps * 1024.0 * 1024.0;
                if speed > 0.0 && stats.total_bytes > stats.progress_bytes {
                    Some(
                        ((stats.total_bytes - stats.progress_bytes) as f64 / speed * 1000.0)
                            as u64,
                    )
                } else {
                    None
                }
            },
        ),
        None => (0.0, 0.0, 0, None),
    };
    let files = handle
        .with_metadata(|m| {
            m.file_infos
                .iter()
                .enumerate()
                .map(|(i, fi)| FileState {
                    name: fi
                        .relative_filename
                        .file_name()
                        .map(|n| n.to_string_lossy().into_owned())
                        .unwrap_or_else(|| fi.relative_filename.to_string_lossy().into_owned()),
                    path: fi.relative_filename.to_string_lossy().into_owned(),
                    length: fi.len,
                    progress: if fi.len == 0 {
                        1.0
                    } else {
                        stats
                            .file_progress
                            .get(i)
                            .map(|have| *have as f64 / fi.len as f64)
                            .unwrap_or(0.0)
                    },
                })
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();
    TorrentState {
        info_hash: handle.info_hash().as_string(),
        name: handle.name().unwrap_or_else(|| "Fetching details…".into()),
        magnet_uri: magnet_uri(handle),
        progress: if stats.total_bytes == 0 {
            0.0
        } else {
            stats.progress_bytes as f64 / stats.total_bytes as f64
        },
        downloaded: stats.progress_bytes,
        uploaded: stats.uploaded_bytes,
        length: stats.total_bytes,
        download_speed,
        upload_speed,
        num_peers,
        time_remaining,
        done: stats.finished,
        paused,
        seeding: stats.finished && !paused,
        path: handle.output_folder().to_string_lossy().into_owned(),
        files,
    }
}

async fn snapshot(state: &AppState) -> Result<AppSnapshot, String> {
    let session = state.session().await?;
    let torrents: Vec<TorrentState> = session.with_torrents(|it| {
        it.map(|(_, handle)| serialize(handle)).collect()
    });
    Ok(AppSnapshot {
        download_speed: torrents.iter().map(|t| t.download_speed).sum(),
        upload_speed: torrents.iter().map(|t| t.upload_speed).sum(),
        torrents,
        download_dir: state.download_dir.to_string_lossy().into_owned(),
    })
}

fn add_options() -> AddTorrentOptions {
    AddTorrentOptions {
        overwrite: true, // resume/seed files already on disk
        ..Default::default()
    }
}

async fn add(state: &AppState, add: AddTorrent<'_>) -> Result<TorrentState, String> {
    let session = state.session().await?;
    let handle = session
        .add_torrent(add, Some(add_options()))
        .await
        .map_err(|e| format!("{e:#}"))?
        .into_handle()
        .ok_or_else(|| "could not add torrent".to_string())?;
    Ok(serialize(&handle))
}

fn normalize_magnet(input: &str) -> Option<String> {
    let s = input.trim();
    if s.to_lowercase().starts_with("magnet:?") {
        let mut m = s.to_string();
        for tr in TRACKERS {
            if !m.contains(&urlencoding(tr)) {
                m.push_str(&format!("&tr={}", urlencoding(tr)));
            }
        }
        return Some(m);
    }
    let is_hex = s.len() == 40 && s.chars().all(|c| c.is_ascii_hexdigit());
    let is_base32 = s.len() == 32
        && s.chars()
            .all(|c| c.is_ascii_alphanumeric() && !"0189".contains(c));
    if is_hex || is_base32 {
        let tr: String = TRACKERS
            .iter()
            .map(|t| format!("&tr={}", urlencoding(t)))
            .collect();
        return Some(format!("magnet:?xt=urn:btih:{s}{tr}"));
    }
    None
}

fn find(session: &Session, info_hash: &str) -> Result<ManagedTorrentHandle, String> {
    let id = TorrentIdOrHash::parse(info_hash).map_err(|e| format!("{e:#}"))?;
    session
        .get(id)
        .ok_or_else(|| "torrent not found".to_string())
}

// ---- commands used by the UI ----
#[tauri::command]
async fn add_magnet(state: State<'_, AppState>, input: String) -> Result<TorrentState, String> {
    let magnet = normalize_magnet(&input)
        .ok_or_else(|| "That does not look like a magnet link or infohash.".to_string())?;
    add(&state, AddTorrent::from_url(magnet)).await
}

#[tauri::command]
async fn add_torrent_url(state: State<'_, AppState>, url: String) -> Result<TorrentState, String> {
    if !url.starts_with("https://") {
        return Err("Only https torrent links are supported.".into());
    }
    add(&state, AddTorrent::from_url(url)).await
}

#[tauri::command]
async fn add_torrent_paths(
    state: State<'_, AppState>,
    paths: Vec<String>,
) -> Result<Vec<TorrentState>, String> {
    let mut out = Vec::new();
    for p in paths {
        if p.to_lowercase().ends_with(".torrent") {
            let bytes = std::fs::read(&p).map_err(|e| format!("{p}: {e}"))?;
            out.push(add(&state, AddTorrent::from_bytes(bytes)).await?);
        }
    }
    Ok(out)
}

#[tauri::command]
async fn open_torrent_dialog(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<TorrentState>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Open .torrent files")
        .add_filter("Torrent files", &["torrent"])
        .blocking_pick_files();
    let Some(files) = picked else {
        return Ok(Vec::new());
    };
    let paths: Vec<String> = files
        .into_iter()
        .filter_map(|f| f.into_path().ok())
        .map(|p| p.to_string_lossy().into_owned())
        .collect();
    add_torrent_paths(state, paths).await
}

#[tauri::command]
async fn seed_dialog(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<TorrentState>, String> {
    let picked = app
        .dialog()
        .file()
        .set_title("Choose files to share")
        .blocking_pick_files();
    let Some(files) = picked else {
        return Ok(None);
    };
    let paths: Vec<PathBuf> = files.into_iter().filter_map(|f| f.into_path().ok()).collect();
    if paths.is_empty() {
        return Ok(None);
    }
    // librqbit creates a torrent from one file or folder. For several files,
    // copy them into a shared folder under ~/Downloads/torlink first.
    let target: PathBuf = if paths.len() == 1 {
        paths[0].clone()
    } else {
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let folder = state.download_dir.join(format!("shared-{stamp}"));
        std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
        for p in &paths {
            if let Some(name) = p.file_name() {
                std::fs::copy(p, folder.join(name)).map_err(|e| e.to_string())?;
            }
        }
        folder
    };
    let session = state.session().await?;
    let (_result, handle) = session
        .create_and_serve_torrent(
            &target,
            CreateTorrentOptions {
                name: None,
                trackers: TRACKERS.iter().map(|t| t.to_string()).collect(),
                piece_length: None,
            },
        )
        .await
        .map_err(|e| format!("{e:#}"))?;
    Ok(Some(serialize(&handle)))
}

#[tauri::command]
async fn pause(state: State<'_, AppState>, info_hash: String) -> Result<(), String> {
    let session = state.session().await?;
    let handle = find(&session, &info_hash)?;
    session.pause(&handle).await.map_err(|e| format!("{e:#}"))
}

#[tauri::command]
async fn resume(state: State<'_, AppState>, info_hash: String) -> Result<(), String> {
    let session = state.session().await?;
    let handle = find(&session, &info_hash)?;
    session.unpause(&handle).await.map_err(|e| format!("{e:#}"))
}

#[tauri::command]
async fn remove(
    state: State<'_, AppState>,
    info_hash: String,
    delete_files: bool,
) -> Result<(), String> {
    let session = state.session().await?;
    let id = TorrentIdOrHash::parse(&info_hash).map_err(|e| format!("{e:#}"))?;
    session
        .delete(id, delete_files)
        .await
        .map_err(|e| format!("{e:#}"))
}

#[tauri::command]
fn reveal(state: State<'_, AppState>, file_path: Option<String>) {
    let target = file_path
        .map(PathBuf::from)
        .filter(|p| p.exists())
        .unwrap_or_else(|| state.download_dir.clone());
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open")
            .arg("-R")
            .arg(&target)
            .spawn();
    }
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("explorer")
            .arg(format!("/select,{}", target.display()))
            .spawn();
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        let _ = target;
    }
}

#[tauri::command]
fn open_downloads(#[allow(unused_variables)] state: State<'_, AppState>) {
    #[cfg(target_os = "macos")]
    {
        let _ = std::fs::create_dir_all(&state.download_dir);
        let _ = std::process::Command::new("open")
            .arg(&state.download_dir)
            .spawn();
    }
    #[cfg(target_os = "windows")]
    {
        let _ = std::fs::create_dir_all(&state.download_dir);
        let _ = std::process::Command::new("explorer")
            .arg(&state.download_dir)
            .spawn();
    }
    // Android/other: no file-manager reveal; downloads live in app storage.
}

#[tauri::command]
fn copy(text: String) {
    #[cfg(target_os = "macos")]
    {
        use std::io::Write;
        if let Ok(mut child) = std::process::Command::new("pbcopy")
            .stdin(std::process::Stdio::piped())
            .spawn()
        {
            if let Some(stdin) = child.stdin.as_mut() {
                let _ = stdin.write_all(text.as_bytes());
            }
            let _ = child.wait();
        }
    }
    #[cfg(target_os = "windows")]
    {
        use std::io::Write;
        if let Ok(mut child) = std::process::Command::new("clip")
            .stdin(std::process::Stdio::piped())
            .spawn()
        {
            if let Some(stdin) = child.stdin.as_mut() {
                let _ = stdin.write_all(text.as_bytes());
            }
            let _ = child.wait();
        }
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        let _ = text;
    }
}

#[tauri::command]
async fn get_state(state: State<'_, AppState>) -> Result<AppSnapshot, String> {
    snapshot(&state).await
}


// ---- video streaming while downloading (all platforms) ----
// Local HTTP range server backed by librqbit FileStream, which
// prioritises the pieces the player needs next.
async fn ensure_stream_server(state: &AppState) -> Result<u16, String> {
    if let Some(port) = *state.stream_port.lock().unwrap() { return Ok(port); }
    let session = state.session().await?;
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    *state.stream_port.lock().unwrap() = Some(port);
    tokio::spawn(async move {
        loop {
            let Ok((mut sock, _)) = listener.accept().await else { break };
            let session = session.clone();
            tokio::spawn(async move {
                use tokio::io::{AsyncReadExt, AsyncSeekExt, AsyncWriteExt};
                let mut buf = vec![0u8; 8192];
                let Ok(n) = sock.read(&mut buf).await else { return };
                let req = String::from_utf8_lossy(&buf[..n]).into_owned();
                // GET /stream/<infohash>/<file_id>
                let path = req.split_whitespace().nth(1).unwrap_or("").to_string();
                let parts: Vec<&str> = path.trim_start_matches('/').split('/').collect();
                if parts.len() < 3 || parts[0] != "stream" { return; }
                let Ok(handle) = find(&session, parts[1]) else { return };
                let Ok(file_id) = parts[2].parse::<usize>() else { return };
                let meta = handle.with_metadata(|m| {
                    m.file_infos.get(file_id).map(|fi| (fi.len, fi.relative_filename.to_string_lossy().into_owned()))
                }).ok().flatten();
                let Some((len, name)) = meta else { return };
                let mime = if name.to_lowercase().ends_with(".webm") { "video/webm" }
                    else if name.to_lowercase().ends_with(".mov") { "video/quicktime" }
                    else { "video/mp4" };
                let range = req.lines().find_map(|l| {
                    let l = l.to_lowercase();
                    l.strip_prefix("range: bytes=").map(|r| r.trim().to_string())
                });
                let (start, end) = match &range {
                    Some(r) => {
                        let (a, b) = r.split_once('-').unwrap_or((r.as_str(), ""));
                        (a.parse::<u64>().unwrap_or(0),
                         b.parse::<u64>().map(|v| v + 1).unwrap_or(len).min(len))
                    }
                    None => (0, len),
                };
                let Ok(mut stream) = handle.clone().stream(file_id).await else { return };
                if stream.seek(std::io::SeekFrom::Start(start)).await.is_err() { return; }
                let status = if range.is_some() { "206 Partial Content" } else { "200 OK" };
                let mut head = format!("HTTP/1.1 {status}\r\nContent-Type: {mime}\r\nAccept-Ranges: bytes\r\nContent-Length: {}\r\n", end - start);
                if range.is_some() {
                    head += &format!("Content-Range: bytes {}-{}/{}\r\n", start, end.saturating_sub(1), len);
                }
                head += "Connection: close\r\n\r\n";
                if sock.write_all(head.as_bytes()).await.is_err() { return; }
                let mut remaining = end - start;
                let mut chunk = vec![0u8; 65536];
                while remaining > 0 {
                    let want = remaining.min(chunk.len() as u64) as usize;
                    match stream.read(&mut chunk[..want]).await {
                        Ok(0) => break,
                        Ok(m) => {
                            if sock.write_all(&chunk[..m]).await.is_err() { break; }
                            remaining -= m as u64;
                        }
                        Err(_) => break,
                    }
                }
            });
        }
    });
    Ok(port)
}

#[tauri::command]
async fn play_video(state: State<'_, AppState>, info_hash: String, file_id: usize) -> Result<String, String> {
    let port = ensure_stream_server(&state).await?;
    Ok(format!("http://127.0.0.1:{port}/stream/{info_hash}/{file_id}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Log panics to a file instead of silently dying (Android debugging).
    std::panic::set_hook(Box::new(|info| {
        let msg = format!("{info}\n");
        for dir in [
            "/storage/emulated/0/Android/data/com.nishanpoppins.torlinkmac/files",
            "/tmp",
        ] {
            let _ = std::fs::create_dir_all(dir);
            if std::fs::write(format!("{dir}/torlink-crash.log"), &msg).is_ok() {
                break;
            }
        }
    }));
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            // Desktop: ~/Downloads/torlink. Android has no shared Downloads
            // dir via this API, so fall back to the app sandbox (app_data).
            // Android: shared Download dir is not writable without
            // permission and crashes file init — always use app sandbox.
            #[cfg(target_os = "android")]
            let download_dir = {
                // App-specific external storage: writable with NO permission
                // and visible in file managers (Android/data/<id>/files).
                let ext = PathBuf::from(
                    "/storage/emulated/0/Android/data/com.nishanpoppins.torlinkmac/files/torlink",
                );
                if std::fs::create_dir_all(&ext).is_ok() {
                    ext
                } else {
                    app.path()
                        .app_data_dir()
                        .unwrap_or_else(|_| PathBuf::from("torlink-downloads"))
                        .join("torlink")
                }
            };
            #[cfg(not(target_os = "android"))]
            let download_dir = app
                .path()
                .download_dir()
                .unwrap_or_else(|_| {
                    app.path()
                        .app_data_dir()
                        .unwrap_or_else(|_| PathBuf::from("torlink-downloads"))
                })
                .join("torlink");
            let session_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| download_dir.clone())
                .join("session");
            app.manage(AppState {
                session: OnceCell::new(),
                download_dir,
                session_dir,
            stream_port: std::sync::Mutex::new(None),
            });
            // Push live state to the UI once a second (progress, speeds, peers).
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                // Warm up the session so persisted torrents resume on launch.
                if let Some(state) = handle.try_state::<AppState>() {
                    let _ = state.session().await;
                }
                loop {
                    tokio::time::sleep(Duration::from_secs(1)).await;
                    if let Some(state) = handle.try_state::<AppState>() {
                        if let Ok(snap) = snapshot(&state).await {
                            let _ = handle.emit("state", snap);
                        }
                    }
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            add_magnet,
            add_torrent_url,
            add_torrent_paths,
            open_torrent_dialog,
            seed_dialog,
            play_video,
            pause,
            resume,
            remove,
            reveal,
            open_downloads,
            copy,
            get_state,
        ])
        .run(tauri::generate_context!())
        .expect("error while running torlink");
}

// Keep Path referenced on non-macOS builds too.
#[allow(dead_code)]
fn _unused(_: &Path) {}
