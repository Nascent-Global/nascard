//! Access to the folders a user has picked. Everything is read-only, except for one file per
//! folder: the deck file, whose name is fixed here.
//!
//! The web side never sends a real path. It names a picked folder (a "root") by id and adds a
//! relative path, which is checked here. Roots are kept in `library-roots.json`.

use std::{
    fs,
    io::{Read, Seek, SeekFrom},
    path::PathBuf,
    sync::Mutex,
};

use serde::{Deserialize, Serialize};
use tauri::{
    ipc::{InvokeBody, Request, Response},
    AppHandle, Manager, State,
};

#[cfg(target_os = "android")]
#[path = "android.rs"]
mod platform;
#[cfg(not(target_os = "android"))]
#[path = "desktop.rs"]
mod platform;

/// Nothing larger is loaded into the app, whatever limit the web side asks for
const MAX_READ_BYTES: u64 = 300 * 1024 * 1024;

/// PDFs are read in parts, and a part is never larger than this
const MAX_PART_BYTES: u64 = 16 * 1024 * 1024;

/// The deck of a folder. Not listed with the other files, and the only one that is ever written.
const DECK_FILE: &str = "nascard.sqlite";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum LibraryError {
    NotFound,
    NoAccess,
    TooLarge,
    /// The file is not the one the web side has seen before
    Changed,
    Other,
}

impl From<std::io::Error> for LibraryError {
    fn from(err: std::io::Error) -> Self {
        match err.kind() {
            std::io::ErrorKind::NotFound | std::io::ErrorKind::NotADirectory => Self::NotFound,
            std::io::ErrorKind::PermissionDenied | std::io::ErrorKind::ReadOnlyFilesystem => {
                Self::NoAccess
            }
            _ => Self::Other,
        }
    }
}

type Result<T> = std::result::Result<T, LibraryError>;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Root {
    id: String,
    name: String,
    /// A path on desktop, a document URI on Android
    location: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    name: String,
    is_dir: bool,
    size: u64,
    /// Epoch milliseconds
    modified: Option<u64>,
}

/// Tells one version of a file from another
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Stamp {
    size: u64,
    /// Epoch milliseconds
    modified: Option<u64>,
}

/// Comes in a header, because the message itself is the content of the file
#[derive(Debug, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WriteTarget {
    root_id: String,
    path: String,
    expected: Option<Stamp>,
}

#[derive(Debug, Serialize)]
pub struct PickedFolder {
    id: String,
    name: String,
    subfolders: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct RootInfo {
    id: String,
    /// For display only
    label: String,
}

/// Keeps two commands from changing the file with the roots at the same time
#[derive(Default)]
pub struct RootsLock(Mutex<()>);

fn epoch_millis(time: std::time::SystemTime) -> Option<u64> {
    let since = time.duration_since(std::time::UNIX_EPOCH).ok()?;
    u64::try_from(since.as_millis()).ok()
}

fn is_hidden(name: &str) -> bool {
    name.starts_with('.') || name == DECK_FILE
}

/// Splits `Lab/notes.pdf` into its parts. Refuses anything that could point outside the root.
fn split_relative(path: &str) -> Result<Vec<&str>> {
    if path.is_empty() {
        return Ok(Vec::new());
    }
    path.split('/')
        .map(|part| {
            let windows_special = cfg!(windows) && part.contains(['\\', ':']);
            if part.is_empty() || part == "." || part == ".." || windows_special {
                Err(LibraryError::NotFound)
            } else {
                Ok(part)
            }
        })
        .collect()
}

fn roots_file(app: &AppHandle) -> Result<PathBuf> {
    let dir = app.path().app_config_dir().map_err(|_| LibraryError::Other)?;
    fs::create_dir_all(&dir)?;
    Ok(dir.join("library-roots.json"))
}

fn load_roots(app: &AppHandle) -> Result<Vec<Root>> {
    match fs::read(roots_file(app)?) {
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(|_| LibraryError::Other),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(Vec::new()),
        Err(err) => Err(err.into()),
    }
}

/// Writes to a second file first, so a crash cannot leave half a list behind
fn save_roots(app: &AppHandle, roots: &[Root]) -> Result<()> {
    let file = roots_file(app)?;
    let draft = file.with_extension("json.tmp");
    let json = serde_json::to_vec_pretty(roots).map_err(|_| LibraryError::Other)?;
    fs::write(&draft, json)?;
    fs::rename(draft, file)?;
    Ok(())
}

fn find_root(app: &AppHandle, id: &str) -> Result<Root> {
    load_roots(app)?
        .into_iter()
        .find(|root| root.id == id)
        .ok_or(LibraryError::NotFound)
}

fn new_root_id(roots: &[Root]) -> String {
    let mut stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_nanos());
    loop {
        let id = format!("{stamp:x}");
        if roots.iter().all(|root| root.id != id) {
            return id;
        }
        stamp += 1;
    }
}

/// Returns None when the user closes the picker. Picking a folder again returns the same root.
#[tauri::command(async)]
pub fn library_pick_folder(
    app: AppHandle,
    lock: State<'_, RootsLock>,
) -> Result<Option<PickedFolder>> {
    let Some((name, location)) = platform::pick_folder(&app)? else {
        return Ok(None);
    };

    let _guard = lock.0.lock().map_err(|_| LibraryError::Other)?;
    let mut roots = load_roots(&app)?;
    let root = match roots.iter().find(|root| root.location == location) {
        Some(root) => root.clone(),
        None => {
            let root = Root { id: new_root_id(&roots), name, location };
            roots.push(root.clone());
            save_roots(&app, &roots)?;
            root
        }
    };

    let subfolders = platform::list(&app, &root.location, &[])?
        .into_iter()
        .filter(|entry| entry.is_dir)
        .map(|entry| entry.name)
        .collect();
    Ok(Some(PickedFolder { id: root.id, name: root.name, subfolders }))
}

#[tauri::command(async)]
pub fn library_list(app: AppHandle, root_id: String, path: String) -> Result<Vec<Entry>> {
    let root = find_root(&app, &root_id)?;
    platform::list(&app, &root.location, &split_relative(&path)?)
}

#[tauri::command(async)]
pub fn library_read(
    app: AppHandle,
    root_id: String,
    path: String,
    max_bytes: u64,
) -> Result<Response> {
    let root = find_root(&app, &root_id)?;
    let limit = max_bytes.min(MAX_READ_BYTES);
    platform::read(&app, &root.location, &split_relative(&path)?, limit).map(Response::new)
}

/// The version of a file, to read parts of it with `library_read_part`
#[tauri::command(async)]
pub fn library_file_stamp(app: AppHandle, root_id: String, path: String) -> Result<Stamp> {
    let root = find_root(&app, &root_id)?;
    file_stamp(&platform::open(&app, &root.location, &split_relative(&path)?)?)
}

/// Reads the bytes from `start` up to `end`. Parts of two versions do not fit together, so this
/// fails when the file changed.
#[tauri::command(async)]
pub fn library_read_part(
    app: AppHandle,
    root_id: String,
    path: String,
    expected: Stamp,
    start: u64,
    end: u64,
) -> Result<Response> {
    let root = find_root(&app, &root_id)?;
    let file = platform::open(&app, &root.location, &split_relative(&path)?)?;
    read_part(file, &expected, start, end).map(Response::new)
}

fn file_stamp(file: &fs::File) -> Result<Stamp> {
    let meta = file.metadata()?;
    // On Android some apps hand out a stream, which has no size and cannot be read in parts
    if !meta.is_file() {
        return Err(LibraryError::Other);
    }
    Ok(Stamp { size: meta.len(), modified: meta.modified().ok().and_then(epoch_millis) })
}

fn read_part(mut file: fs::File, expected: &Stamp, start: u64, end: u64) -> Result<Vec<u8>> {
    if file_stamp(&file)? != *expected {
        return Err(LibraryError::Changed);
    }
    let len = end.checked_sub(start).ok_or(LibraryError::Other)?;
    if end > expected.size || len > MAX_PART_BYTES {
        return Err(LibraryError::Other);
    }
    file.seek(SeekFrom::Start(start))?;
    let mut bytes = vec![0; usize::try_from(len).map_err(|_| LibraryError::Other)?];
    file.read_exact(&mut bytes).map_err(|_| LibraryError::Changed)?;
    Ok(bytes)
}

/// Returns None when the folder has no deck file yet, and an error when the folder is gone.
#[tauri::command(async)]
pub fn library_deck_stamp(app: AppHandle, root_id: String, path: String) -> Result<Option<Stamp>> {
    let root = find_root(&app, &root_id)?;
    platform::deck_stamp(&app, &root.location, &split_relative(&path)?)
}

/// Android sends bytes as a JSON list of numbers
fn body_bytes(body: &InvokeBody) -> Result<Vec<u8>> {
    match body {
        InvokeBody::Raw(bytes) => Ok(bytes.clone()),
        InvokeBody::Json(json) => Vec::deserialize(json).map_err(|_| LibraryError::Other),
    }
}

/// Writes the deck file, unless it changed since the web side has read it.
#[tauri::command(async)]
pub fn library_write_deck(app: AppHandle, request: Request<'_>) -> Result<Stamp> {
    let header = request.headers().get("target").ok_or(LibraryError::Other)?;
    let target: WriteTarget =
        serde_json::from_slice(header.as_bytes()).map_err(|_| LibraryError::Other)?;
    let bytes = body_bytes(request.body())?;
    // An empty file would only look like a damaged one later
    if bytes.is_empty() {
        return Err(LibraryError::Other);
    }
    let root = find_root(&app, &target.root_id)?;
    let parts = split_relative(&target.path)?;
    platform::write_deck(&app, &root.location, &parts, target.expected.as_ref(), &bytes)
}

#[tauri::command(async)]
pub fn library_open_external(app: AppHandle, root_id: String, path: String) -> Result<()> {
    let root = find_root(&app, &root_id)?;
    platform::open_external(&app, &root.location, &split_relative(&path)?)
}

#[tauri::command(async)]
pub fn library_roots(app: AppHandle) -> Result<Vec<RootInfo>> {
    Ok(load_roots(&app)?
        .into_iter()
        .map(|root| RootInfo { label: platform::label(&root), id: root.id })
        .collect())
}

/// Forgets a picked folder. Its files are not touched.
#[tauri::command(async)]
pub fn library_forget(app: AppHandle, lock: State<'_, RootsLock>, root_id: String) -> Result<()> {
    let _guard = lock.0.lock().map_err(|_| LibraryError::Other)?;
    let (gone, kept): (Vec<_>, Vec<_>) =
        load_roots(&app)?.into_iter().partition(|root| root.id == root_id);
    save_roots(&app, &kept)?;
    for root in gone {
        platform::release(&app, &root.location);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn splits_relative_paths() {
        assert_eq!(split_relative("").unwrap(), Vec::<&str>::new());
        assert_eq!(
            split_relative("Distributed System/Lab 1/a b.pdf").unwrap(),
            ["Distributed System", "Lab 1", "a b.pdf"]
        );
    }

    #[test]
    fn refuses_paths_that_could_leave_the_root() {
        for path in ["..", "../x", "a/../../x", "/etc/passwd", "a//b", "./a", "a/"] {
            assert_eq!(split_relative(path), Err(LibraryError::NotFound), "{path}");
        }
    }

    #[test]
    fn errors_reach_the_web_side_as_codes() {
        assert_eq!(serde_json::to_string(&LibraryError::NoAccess).unwrap(), "\"no_access\"");
    }

    #[test]
    fn reads_the_header_and_body_of_a_write() {
        // Names that are not ASCII arrive escaped
        let header = r#"{"rootId":"r1","path":"7th/\u0905\ud83d\ude00","expected":{"size":4,"modified":null}}"#;
        assert_eq!(
            serde_json::from_str::<WriteTarget>(header).unwrap(),
            WriteTarget {
                root_id: "r1".into(),
                path: "7th/अ😀".into(),
                expected: Some(Stamp { size: 4, modified: None }),
            }
        );
        assert_eq!(body_bytes(&InvokeBody::Raw(vec![1, 255])).unwrap(), [1, 255]);
        assert_eq!(body_bytes(&InvokeBody::Json(serde_json::json!([1, 255]))).unwrap(), [1, 255]);
        assert!(body_bytes(&InvokeBody::Json(serde_json::json!({"a": 1}))).is_err());
    }

    #[test]
    fn reads_parts_of_a_file() {
        let path = std::env::temp_dir().join(format!("nascard-part-{}", std::process::id()));
        fs::write(&path, b"0123456789").unwrap();
        let open = || fs::File::open(&path).unwrap();
        let stamp = file_stamp(&open()).unwrap();
        assert_eq!(stamp.size, 10);
        assert_eq!(read_part(open(), &stamp, 2, 5).unwrap(), b"234");
        assert_eq!(read_part(open(), &stamp, 8, 10).unwrap(), b"89");
        assert_eq!(read_part(open(), &stamp, 8, 11), Err(LibraryError::Other));
        assert_eq!(read_part(open(), &stamp, 5, 2), Err(LibraryError::Other));

        fs::write(&path, b"another version").unwrap();
        assert_eq!(read_part(open(), &stamp, 2, 5), Err(LibraryError::Changed));
        fs::remove_file(path).unwrap();
    }

    #[test]
    fn root_ids_are_unique() {
        let mut roots = Vec::new();
        for _ in 0..50 {
            let id = new_root_id(&roots);
            assert!(roots.iter().all(|root: &Root| root.id != id));
            roots.push(Root { id, name: String::new(), location: String::new() });
        }
    }
}
