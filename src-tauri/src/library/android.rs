use std::io::Read;

use tauri::AppHandle;
use tauri_plugin_android_fs::{AndroidFsExt, Entry as AndroidEntry, FsUri};

use super::{epoch_millis, is_hidden, Entry, LibraryError, Result, Root, Stamp, DECK_FILE};

/// The plugin has no error kinds. In practice a folder or file is gone, or access was taken away.
fn missing<E: std::fmt::Display>(err: E) -> LibraryError {
    eprintln!("Android file access failed: {err}");
    LibraryError::NotFound
}

fn other<E: std::fmt::Display>(err: E) -> LibraryError {
    eprintln!("Android file access failed: {err}");
    LibraryError::Other
}

pub fn pick_folder(app: &AppHandle) -> Result<Option<(String, String)>> {
    let api = app.android_fs();
    let Some(uri) = api.picker().pick_dir(None, false).map_err(other)? else {
        return Ok(None);
    };
    // Without this, access ends when the app is closed
    api.picker().persist_uri_permission(&uri).map_err(other)?;
    let name = api.get_name(&uri).map_err(other)?;
    Ok(Some((name, uri.to_json_string().map_err(other)?)))
}

fn dir_uri(app: &AppHandle, root: &str, parts: &[&str]) -> Result<FsUri> {
    let root = FsUri::from_json_str(root).map_err(other)?;
    if parts.is_empty() {
        return Ok(root);
    }
    app.android_fs().resolve_dir_uri(&root, parts.join("/")).map_err(missing)
}

fn file_uri(app: &AppHandle, root: &str, parts: &[&str]) -> Result<FsUri> {
    let root = FsUri::from_json_str(root).map_err(other)?;
    app.android_fs().resolve_file_uri(&root, parts.join("/")).map_err(missing)
}

pub fn list(app: &AppHandle, root: &str, parts: &[&str]) -> Result<Vec<Entry>> {
    let uri = dir_uri(app, root, parts)?;
    let entries = app.android_fs().read_dir(&uri).map_err(missing)?;
    Ok(entries
        .into_iter()
        .map(|entry| match entry {
            AndroidEntry::File { name, len, last_modified, .. } => {
                Entry { name, is_dir: false, size: len, modified: epoch_millis(last_modified) }
            }
            AndroidEntry::Dir { name, last_modified, .. } => {
                Entry { name, is_dir: true, size: 0, modified: epoch_millis(last_modified) }
            }
        })
        .filter(|entry| !is_hidden(&entry.name))
        .collect())
}

pub fn open(app: &AppHandle, root: &str, parts: &[&str]) -> Result<std::fs::File> {
    let uri = file_uri(app, root, parts)?;
    app.android_fs().open_file_readable(&uri).map_err(missing)
}

pub fn read(app: &AppHandle, root: &str, parts: &[&str], limit: u64) -> Result<Vec<u8>> {
    let file = open(app, root, parts)?;
    let mut bytes = Vec::new();
    file.take(limit + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 > limit {
        return Err(LibraryError::TooLarge);
    }
    Ok(bytes)
}

/// Looks in the listing, which tells a folder without a deck from a folder that is gone
pub fn deck_stamp(app: &AppHandle, root: &str, parts: &[&str]) -> Result<Option<Stamp>> {
    let uri = dir_uri(app, root, parts)?;
    let entries = app.android_fs().read_dir(&uri).map_err(missing)?;
    Ok(entries.into_iter().find_map(|entry| match entry {
        AndroidEntry::File { name, len, last_modified, .. } if name == DECK_FILE => {
            Some(Stamp { size: len, modified: epoch_millis(last_modified) })
        }
        _ => None,
    }))
}

/// Android cannot replace a file in one step. A crash can leave a broken file behind, which the
/// app then reports; the cards themselves are safe in its own database.
pub fn write_deck(
    app: &AppHandle,
    root: &str,
    parts: &[&str],
    expected: Option<&Stamp>,
    bytes: &[u8],
) -> Result<Stamp> {
    fn denied<E: std::fmt::Display>(err: E) -> LibraryError {
        eprintln!("Android deck file could not be written: {err}");
        LibraryError::NoAccess
    }

    let current = deck_stamp(app, root, parts)?;
    if current.as_ref() != expected {
        return Err(LibraryError::Changed);
    }
    let api = app.android_fs();
    let dir = dir_uri(app, root, parts)?;
    let uri = match current {
        Some(_) => api.resolve_file_uri(&dir, DECK_FILE).map_err(missing)?,
        // The type decides the extension, and this one leaves the name as it is
        None => api
            .create_new_file(&dir, DECK_FILE, Some("application/octet-stream"))
            .map_err(denied)?,
    };
    api.write(&uri, bytes).map_err(denied)?;
    deck_stamp(app, root, parts)?.ok_or(LibraryError::Changed)
}

pub fn open_external(app: &AppHandle, root: &str, parts: &[&str]) -> Result<()> {
    let uri = file_uri(app, root, parts)?;
    app.android_fs().opener().open_file(&uri).map_err(other)
}

pub fn label(root: &Root) -> String {
    root.name.clone()
}

pub fn release(app: &AppHandle, location: &str) {
    if let Ok(uri) = FsUri::from_json_str(location) {
        let _ = app.android_fs().picker().release_persisted_uri_permission(&uri);
    }
}
