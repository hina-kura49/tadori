//! 選んだフォルダの許可を覚えておく。
//! App Store のアプリはサンドボックスの中で動き、利用者がダイアログで選んだフォルダにしか触れない。
//! その許可を次の起動でも使うため、macOS ではセキュリティスコープ付きのブックマークを保存する。
//! サンドボックスの外（開発中）でも同じ流れで動く。

use std::path::{Path, PathBuf};

#[cfg(target_os = "macos")]
pub fn create(folder: &Path) -> Result<Vec<u8>, String> {
    use objc2_foundation::{NSString, NSURLBookmarkCreationOptions, NSURL};
    let url = NSURL::fileURLWithPath_isDirectory(&NSString::from_str(&folder.to_string_lossy()), true);
    url.bookmarkDataWithOptions_includingResourceValuesForKeys_relativeToURL_error(
        NSURLBookmarkCreationOptions::WithSecurityScope,
        None,
        None,
    )
    .map(|d| d.to_vec())
    .map_err(|e| format!("フォルダの許可を保存できません: {}", e.localizedDescription()))
}

/// ブックマークからフォルダを開き、触れるようにする。古くなっていれば作り直したものも返す
#[cfg(target_os = "macos")]
pub fn resolve(data: &[u8]) -> Result<(PathBuf, Option<Vec<u8>>), String> {
    use objc2::runtime::Bool;
    use objc2_foundation::{NSData, NSURLBookmarkResolutionOptions, NSURL};
    let data = NSData::with_bytes(data);
    let mut stale = Bool::NO;
    // SAFETY: stale は有効な場所を指している
    let url = unsafe {
        NSURL::URLByResolvingBookmarkData_options_relativeToURL_bookmarkDataIsStale_error(
            &data,
            NSURLBookmarkResolutionOptions::WithSecurityScope,
            None,
            &mut stale,
        )
    }
    .map_err(|e| format!("保存したフォルダを開けません: {}", e.localizedDescription()))?;
    // SAFETY: 引数の無いメソッド。アプリが動いている間は触れたままにする（止める必要はない）
    unsafe { url.startAccessingSecurityScopedResource() };
    let path = url.path().map(|p| PathBuf::from(p.to_string())).ok_or("フォルダの場所が分かりません")?;
    let refreshed = if stale.as_bool() { create(&path).ok() } else { None };
    Ok((path, refreshed))
}

#[cfg(not(target_os = "macos"))]
pub fn create(folder: &Path) -> Result<Vec<u8>, String> {
    Ok(folder.to_string_lossy().as_bytes().to_vec())
}

#[cfg(not(target_os = "macos"))]
pub fn resolve(data: &[u8]) -> Result<(PathBuf, Option<Vec<u8>>), String> {
    Ok((PathBuf::from(String::from_utf8_lossy(data).into_owned()), None))
}
