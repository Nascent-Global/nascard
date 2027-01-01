use std::{
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
};

use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;

use super::{epoch_millis, is_hidden, Entry, LibraryError, Result, Root, Stamp, DECK_FILE};

pub fn pick_folder(app: &AppHandle) -> Result<Option<(String, String)>> {
    let Some(picked) = app.dialog().file().blocking_pick_folder() else {
        return Ok(None);
    };
    let path = picked.into_path().map_err(|_| LibraryError::Other)?;
    let path = path.canonicalize()?;
    // Stored as text, so a folder name that is not valid Unicode cannot be found again
    let location = path.to_str().ok_or(LibraryError::Other)?.to_owned();
    let name = path
        .file_name()
        .map_or_else(|| location.clone(), |name| name.to_string_lossy().into_owned());
    Ok(Some((name, location)))
}

/// Follows links first, so a link inside the root cannot lead out of it
fn resolve(root: &str, parts: &[&str]) -> Result<PathBuf> {
    let root = Path::new(root).canonicalize()?;
    let mut path = root.clone();
    path.extend(parts);
    let path = path.canonicalize()?;
    if path.starts_with(&root) {
        Ok(path)
    } else {
        Err(LibraryError::NoAccess)
    }
}

pub fn list(_app: &AppHandle, root: &str, parts: &[&str]) -> Result<Vec<Entry>> {
    list_dir(root, parts)
}

fn list_dir(root: &str, parts: &[&str]) -> Result<Vec<Entry>> {
    let mut entries = Vec::new();
    for item in fs::read_dir(resolve(root, parts)?)? {
        let Ok(name) = item?.file_name().into_string() else {
            continue;
        };
        if is_hidden(&name) {
            continue;
        }
        // Skips broken links and links that lead out of the root
        let mut entry_parts = parts.to_vec();
        entry_parts.push(&name);
        let Ok(meta) = resolve(root, &entry_parts).and_then(|path| Ok(fs::metadata(path)?)) else {
            continue;
        };
        entries.push(Entry {
            is_dir: meta.is_dir(),
            size: if meta.is_dir() { 0 } else { meta.len() },
            modified: meta.modified().ok().and_then(epoch_millis),
            name,
        });
    }
    Ok(entries)
}

pub fn open(_app: &AppHandle, root: &str, parts: &[&str]) -> Result<fs::File> {
    let path = resolve(root, parts)?;
    // Opening a pipe could block forever
    if !fs::metadata(&path)?.is_file() {
        return Err(LibraryError::NotFound);
    }
    Ok(fs::File::open(path)?)
}

pub fn read(_app: &AppHandle, root: &str, parts: &[&str], limit: u64) -> Result<Vec<u8>> {
    read_file(root, parts, limit)
}

fn read_file(root: &str, parts: &[&str], limit: u64) -> Result<Vec<u8>> {
    let path = resolve(root, parts)?;
    let meta = fs::metadata(&path)?;
    // Pipes and devices could block forever
    if !meta.is_file() {
        return Err(LibraryError::NotFound);
    }
    if meta.len() > limit {
        return Err(LibraryError::TooLarge);
    }
    let mut bytes = Vec::with_capacity(meta.len() as usize);
    // The file may still be growing
    fs::File::open(path)?.take(limit + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 > limit {
        return Err(LibraryError::TooLarge);
    }
    Ok(bytes)
}

pub fn deck_stamp(_app: &AppHandle, root: &str, parts: &[&str]) -> Result<Option<Stamp>> {
    stamp(&resolve(root, parts)?.join(DECK_FILE))
}

fn stamp(file: &Path) -> Result<Option<Stamp>> {
    // A link could lead out of the root, so it is never followed
    match fs::symlink_metadata(file) {
        Ok(meta) if meta.is_file() => Ok(Some(Stamp {
            size: meta.len(),
            modified: meta.modified().ok().and_then(epoch_millis),
        })),
        Ok(_) => Err(LibraryError::Other),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(err) => Err(err.into()),
    }
}

pub fn write_deck(
    _app: &AppHandle,
    root: &str,
    parts: &[&str],
    expected: Option<&Stamp>,
    bytes: &[u8],
) -> Result<Stamp> {
    write_file(root, parts, expected, bytes)
}

/// Writes to a second file first, so a crash cannot leave half a deck behind
fn write_file(
    root: &str,
    parts: &[&str],
    expected: Option<&Stamp>,
    bytes: &[u8],
) -> Result<Stamp> {
    let dir = resolve(root, parts)?;
    let file = dir.join(DECK_FILE);
    let draft = dir.join(format!(".{DECK_FILE}.tmp"));
    // Left behind by a crash
    let _ = fs::remove_file(&draft);

    let write = || -> Result<Stamp> {
        let mut out = fs::OpenOptions::new().write(true).create_new(true).open(&draft)?;
        out.write_all(bytes)?;
        out.sync_all()?;
        drop(out);
        // As late as possible, as another program may be syncing this folder
        if stamp(&file)?.as_ref() != expected {
            return Err(LibraryError::Changed);
        }
        fs::rename(&draft, &file)?;
        stamp(&file)?.ok_or(LibraryError::Changed)
    };
    let result = write();
    if result.is_err() {
        let _ = fs::remove_file(&draft);
    }
    result
}

pub fn open_external(_app: &AppHandle, root: &str, parts: &[&str]) -> Result<()> {
    let path = resolve(root, parts)?;
    tauri_plugin_opener::open_path(path, None::<&str>).map_err(|_| LibraryError::Other)
}

pub fn label(root: &Root) -> String {
    root.location.clone()
}

pub fn release(_app: &AppHandle, _location: &str) {}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> (tempfile::TempDir, String) {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path().join("7th sem");
        fs::create_dir_all(root.join("Distributed System/Lab")).unwrap();
        fs::write(root.join("Distributed System/syllabus v1.pdf"), b"%PDF").unwrap();
        fs::write(root.join(".hidden"), b"x").unwrap();
        fs::write(dir.path().join("secret.txt"), b"secret").unwrap();
        let root = root.to_str().unwrap().to_owned();
        (dir, root)
    }

    fn names(entries: Vec<Entry>) -> Vec<String> {
        let mut names: Vec<_> = entries.into_iter().map(|e| e.name).collect();
        names.sort();
        names
    }

    #[test]
    fn lists_and_reads_names_with_spaces() {
        let (_dir, root) = sample();
        assert_eq!(names(list_dir(&root, &[]).unwrap()), ["Distributed System"]);

        let entries = list_dir(&root, &["Distributed System"]).unwrap();
        let file = entries.iter().find(|e| !e.is_dir).unwrap();
        assert_eq!((file.name.as_str(), file.size), ("syllabus v1.pdf", 4));
        assert!(file.modified.is_some());
        assert_eq!(
            read_file(&root, &["Distributed System", "syllabus v1.pdf"], 10).unwrap(),
            b"%PDF"
        );
    }

    #[test]
    fn reports_missing_folders_and_large_files() {
        let (_dir, root) = sample();
        assert_eq!(list_dir(&root, &["gone"]), Err(LibraryError::NotFound));
        assert_eq!(list_dir("/no/such/root", &[]), Err(LibraryError::NotFound));
        assert_eq!(read_file(&root, &["Distributed System"], 10), Err(LibraryError::NotFound));
        assert_eq!(
            read_file(&root, &["Distributed System", "syllabus v1.pdf"], 3),
            Err(LibraryError::TooLarge)
        );
    }

    #[test]
    fn writes_the_deck_file_only_over_the_version_that_was_read() {
        let (_dir, root) = sample();
        let parts = ["Distributed System"];
        let folder = Path::new(&root).join(parts[0]);
        let file = folder.join(DECK_FILE);
        assert_eq!(stamp(&file), Ok(None));

        let first = write_file(&root, &parts, None, b"one").unwrap();
        assert_eq!(stamp(&file), Ok(Some(first.clone())));
        assert_eq!(write_file(&root, &parts, None, b"two"), Err(LibraryError::Changed));

        fs::write(&file, b"from another device").unwrap();
        assert_eq!(write_file(&root, &parts, Some(&first), b"two"), Err(LibraryError::Changed));
        assert_eq!(fs::read(&file).unwrap(), b"from another device");

        let current = stamp(&file).unwrap();
        write_file(&root, &parts, current.as_ref(), b"two").unwrap();
        assert_eq!(fs::read(&file).unwrap(), b"two");

        // Neither the deck nor a draft shows up between the course files
        assert_eq!(names(list_dir(&root, &parts).unwrap()), ["Lab", "syllabus v1.pdf"]);
        let drafts = fs::read_dir(&folder).unwrap().flatten();
        assert_eq!(drafts.filter(|e| e.path().extension() == Some("tmp".as_ref())).count(), 0);
        assert_eq!(write_file(&root, &["gone"], None, b"x"), Err(LibraryError::NotFound));
    }

    #[cfg(unix)]
    #[test]
    fn reports_a_folder_that_cannot_be_written() {
        use std::os::unix::fs::PermissionsExt;
        let (_dir, root) = sample();
        let folder = Path::new(&root).join("Distributed System");
        fs::set_permissions(&folder, fs::Permissions::from_mode(0o555)).unwrap();
        let result = write_file(&root, &["Distributed System"], None, b"x");
        fs::set_permissions(&folder, fs::Permissions::from_mode(0o755)).unwrap();
        assert_eq!(result, Err(LibraryError::NoAccess));
    }

    #[cfg(unix)]
    #[test]
    fn never_writes_through_a_link() {
        let (dir, root) = sample();
        let secret = dir.path().join("secret.txt");
        std::os::unix::fs::symlink(&secret, Path::new(&root).join(DECK_FILE)).unwrap();
        assert_eq!(write_file(&root, &[], None, b"x"), Err(LibraryError::Other));
        assert_eq!(fs::read(secret).unwrap(), b"secret");
    }

    #[cfg(unix)]
    #[test]
    fn does_not_follow_links_out_of_the_root() {
        use std::os::unix::fs::symlink;
        let (dir, root) = sample();
        symlink(dir.path(), Path::new(&root).join("out")).unwrap();
        symlink(Path::new(&root).join("Distributed System"), Path::new(&root).join("in")).unwrap();
        symlink("/no/such/file", Path::new(&root).join("broken")).unwrap();

        assert_eq!(names(list_dir(&root, &[]).unwrap()), ["Distributed System", "in"]);
        assert_eq!(list_dir(&root, &["out"]), Err(LibraryError::NoAccess));
        assert_eq!(read_file(&root, &["out", "secret.txt"], 10), Err(LibraryError::NoAccess));
        assert!(read_file(&root, &["in", "syllabus v1.pdf"], 10).is_ok());
    }
}
