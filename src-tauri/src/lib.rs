//! Desktop entry point for the shared practice interface and native MIDI input.

mod about;
mod midi;
mod navigation;
#[cfg(windows)]
mod windows_offline;

/// Starts the desktop runtime and its MIDI input commands.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(midi::MidiState::default())
        .setup(|app| {
            let config = app
                .config()
                .app
                .windows
                .first()
                .ok_or("Missing main window configuration")?;
            let window = tauri::WebviewWindowBuilder::from_config(app, config)?
                .on_navigation(navigation::allowed_navigation)
                .on_new_window(|_, _| tauri::webview::NewWindowResponse::Deny)
                .build()?;
            #[cfg(windows)]
            windows_offline::install(&window)?;
            #[cfg(not(windows))]
            let _ = window;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            midi::midi_inputs,
            midi::midi_connect,
            midi::midi_disconnect,
            about::open_about_link
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
