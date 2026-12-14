//! Readtree の Mac 版の殻。
//! 利用者が選んだフォルダ（既定は kura-note の「学習マップ」）の Markdown を読み書きし、変わったら画面に知らせる。
//! マップの中身の読み取りと書き換えは画面の側（src/lib/map.ts）でする。ここはファイルの出し入れだけ。

mod bookmark;
mod files;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use notify::{RecursiveMode, Watcher};
use tauri::{AppHandle, Emitter, Manager, State};

/// フォルダの中のファイルが変わったときに画面に送る
const MAPS_CHANGED_EVENT: &str = "maps-changed";
/// 選んだフォルダの許可を保存するファイル（アプリの設定のフォルダの中）
const BOOKMARK_FILE: &str = "folder.bookmark";

#[derive(Default)]
struct AppState {
    folder: Mutex<Option<PathBuf>>,
    watcher: Mutex<Option<notify::RecommendedWatcher>>,
}

fn bookmark_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| format!("設定のフォルダを作れません: {e}"))?;
    Ok(dir.join(BOOKMARK_FILE))
}

fn current(state: &State<'_, AppState>) -> Result<PathBuf, String> {
    state.folder.lock().map_err(|e| e.to_string())?.clone().ok_or_else(|| "フォルダがまだ選ばれていません".into())
}

/// フォルダを見張り、.md が変わったら画面に知らせる
fn watch(app: &AppHandle, state: &State<'_, AppState>, folder: &Path) -> Result<(), String> {
    let handle = app.clone();
    let mut watcher = notify::recommended_watcher(move |res: notify::Result<notify::Event>| {
        let Ok(event) = res else { return };
        let touches_map = event.paths.iter().any(|p| {
            let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("");
            name.ends_with(".md") && !name.starts_with('.')
        });
        if touches_map {
            let _ = handle.emit(MAPS_CHANGED_EVENT, ());
        }
    })
    .map_err(|e| format!("フォルダを見張れません: {e}"))?;
    watcher.watch(folder, RecursiveMode::NonRecursive).map_err(|e| format!("フォルダを見張れません: {e}"))?;
    *state.watcher.lock().map_err(|e| e.to_string())? = Some(watcher);
    Ok(())
}

fn open_folder(app: &AppHandle, state: &State<'_, AppState>, folder: PathBuf) -> Result<String, String> {
    if !folder.is_dir() {
        return Err(format!("フォルダが見つかりません: {}", folder.display()));
    }
    watch(app, state, &folder)?;
    let shown = folder.to_string_lossy().into_owned();
    *state.folder.lock().map_err(|e| e.to_string())? = Some(folder);
    Ok(shown)
}

/// 前回選んだフォルダ。まだ選んでいなければ None
#[tauri::command]
fn folder_get(app: AppHandle, state: State<'_, AppState>) -> Result<Option<String>, String> {
    if let Some(folder) = state.folder.lock().map_err(|e| e.to_string())?.clone() {
        return Ok(Some(folder.to_string_lossy().into_owned()));
    }
    let path = bookmark_path(&app)?;
    let Ok(data) = fs::read(&path) else { return Ok(None) };
    let (folder, refreshed) = bookmark::resolve(&data)?;
    if let Some(refreshed) = refreshed {
        let _ = fs::write(&path, refreshed);
    }
    open_folder(&app, &state, folder).map(Some)
}

/// ダイアログで選んだフォルダを使う（許可を保存する）
#[tauri::command]
fn folder_set(app: AppHandle, state: State<'_, AppState>, path: String) -> Result<String, String> {
    let folder = PathBuf::from(path);
    let data = bookmark::create(&folder)?;
    fs::write(bookmark_path(&app)?, data).map_err(|e| format!("フォルダの許可を保存できません: {e}"))?;
    open_folder(&app, &state, folder)
}

#[tauri::command]
fn maps_list(state: State<'_, AppState>) -> Result<Vec<files::MapFile>, String> {
    files::list(&current(&state)?)
}

/// expected が null なら新しく作る。文字列なら、今の中身がそれと同じときだけ書き換える
#[tauri::command]
fn map_write(state: State<'_, AppState>, name: String, expected: Option<String>, content: String) -> Result<String, String> {
    files::write(&current(&state)?, &name, expected.as_deref(), &content).map(|p| p.to_string_lossy().into_owned())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![folder_get, folder_set, maps_list, map_write])
        .run(tauri::generate_context!())
        .expect("アプリを起動できませんでした");
}
