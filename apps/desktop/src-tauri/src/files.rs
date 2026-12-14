//! 勉強マップのフォルダの中の Markdown を読み書きする（Tauri に頼らない部分。テストはここで書く）

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde::Serialize;

/// 1 ファイルの大きさの上限。これより大きいものはマップとして読まない
const MAX_BYTES: u64 = 2 * 1024 * 1024;

#[derive(Debug, Serialize, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MapFile {
    pub name: String,
    pub path: String,
    pub text: String,
    pub modified_ms: u64,
}

/// フォルダの直下の `.md` だけを、名前の順に読む
pub fn list(folder: &Path) -> Result<Vec<MapFile>, String> {
    let entries = fs::read_dir(folder).map_err(|e| format!("フォルダを読めません: {e}"))?;
    let mut maps = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        let Some(name) = path.file_name().and_then(|n| n.to_str()).map(str::to_owned) else { continue };
        if check_name(&name).is_err() {
            continue;
        }
        let Ok(meta) = entry.metadata() else { continue };
        if !meta.is_file() || meta.len() > MAX_BYTES {
            continue;
        }
        let Ok(text) = fs::read_to_string(&path) else { continue };
        let modified_ms = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map_or(0, |d| d.as_millis() as u64);
        maps.push(MapFile { name, path: path.to_string_lossy().into_owned(), text, modified_ms });
    }
    maps.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(maps)
}

/// ファイル名だけを受け付ける（フォルダの外を指せないようにする）
pub fn check_name(name: &str) -> Result<(), String> {
    let ok = name.ends_with(".md")
        && name.len() > 3
        && !name.starts_with('.')
        && !name.contains(['/', '\\', '\0'])
        && name != ".."
        && Path::new(name).components().count() == 1;
    if ok {
        Ok(())
    } else {
        Err(format!("ファイル名が使えません: {name}"))
    }
}

/// 書き込む。expected が Some なら、今の中身がそれと同じときだけ書く（ほかのエディタの変更を上書きしない）。
/// None なら新しく作る（同じ名前があれば失敗する）
pub fn write(folder: &Path, name: &str, expected: Option<&str>, content: &str) -> Result<PathBuf, String> {
    check_name(name)?;
    let path = folder.join(name);
    match expected {
        Some(expected) => {
            let current = fs::read_to_string(&path).map_err(|e| format!("{name} を読めません: {e}"))?;
            if current != expected {
                return Err("ほかのアプリでファイルが変わりました。読み直してからもう一度試してください".into());
            }
        }
        None => {
            if path.exists() {
                return Err(format!("{name} はもうあります"));
            }
        }
    }
    // 途中で止まっても元のファイルが壊れないよう、別のファイルに書いてから置き換える
    let tmp = folder.join(format!(".{name}.readtree-tmp"));
    let result = (|| {
        let mut f = fs::File::create(&tmp)?;
        f.write_all(content.as_bytes())?;
        f.sync_all()?;
        fs::rename(&tmp, &path)
    })();
    if let Err(e) = result {
        let _ = fs::remove_file(&tmp);
        return Err(format!("{name} を書けません: {e}"));
    }
    Ok(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_only_markdown_in_name_order() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("b.md"), "## b").unwrap();
        fs::write(dir.path().join("a.md"), "## a").unwrap();
        fs::write(dir.path().join("memo.txt"), "x").unwrap();
        fs::write(dir.path().join(".hidden.md"), "x").unwrap();
        fs::create_dir(dir.path().join("sub.md")).unwrap();
        let names: Vec<_> = list(dir.path()).unwrap().into_iter().map(|m| m.name).collect();
        assert_eq!(names, ["a.md", "b.md"]);
    }

    #[test]
    fn rejects_names_outside_the_folder() {
        for bad in ["../x.md", "a/b.md", ".x.md", "x.txt", ".md", "a\\b.md"] {
            assert!(check_name(bad).is_err(), "{bad}");
        }
        assert!(check_name("ハードウェア.md").is_ok());
    }

    #[test]
    fn writes_only_when_unchanged() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("a.md"), "old").unwrap();
        assert!(write(dir.path(), "a.md", Some("other"), "new").is_err());
        assert_eq!(fs::read_to_string(dir.path().join("a.md")).unwrap(), "old");
        write(dir.path(), "a.md", Some("old"), "new").unwrap();
        assert_eq!(fs::read_to_string(dir.path().join("a.md")).unwrap(), "new");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1, "一時ファイルが残らない");
    }

    #[test]
    fn creates_but_never_overwrites() {
        let dir = tempfile::tempdir().unwrap();
        write(dir.path(), "n.md", None, "x").unwrap();
        assert!(write(dir.path(), "n.md", None, "y").is_err());
        assert_eq!(fs::read_to_string(dir.path().join("n.md")).unwrap(), "x");
    }
}
