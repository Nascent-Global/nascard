mod library;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        // The dialog plugin grants the fs plugin access to the path the user picks, and only that
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init());

    #[cfg(target_os = "android")]
    let builder = builder.plugin(tauri_plugin_android_fs::init());

    builder
        .manage(library::RootsLock::default())
        .invoke_handler(tauri::generate_handler![
            library::library_pick_folder,
            library::library_list,
            library::library_read,
            library::library_file_stamp,
            library::library_read_part,
            library::library_deck_stamp,
            library::library_write_deck,
            library::library_open_external,
            library::library_roots,
            library::library_forget,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Nascard");
}
