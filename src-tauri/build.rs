fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "midi_inputs",
            "midi_connect",
            "midi_disconnect",
            "open_about_link",
        ]),
    ))
    .expect("Tauri build configuration");
}
