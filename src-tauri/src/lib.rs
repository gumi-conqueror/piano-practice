//! Desktop shell: the shared Web frontend plus native MIDI input.

mod midi;

use tauri::{Runtime, Url, plugin::TauriPlugin};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Opens `target="_blank"` links (the About link) in the system browser.
        .plugin(tauri_plugin_opener::init())
        .plugin(stay_in_app())
        .manage(midi::MidiConnection::default())
        .invoke_handler(tauri::generate_handler![
            midi::midi_inputs,
            midi::midi_connect,
            midi::midi_disconnect
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

/// The app is offline: the window never navigates away from its bundled pages.
fn stay_in_app<R: Runtime>() -> TauriPlugin<R> {
    tauri::plugin::Builder::new("stay-in-app")
        .on_navigation(|_, url| is_app_url(url))
        .build()
}

fn is_app_url(url: &Url) -> bool {
    let host = url.host_str();
    match url.scheme() {
        "tauri" => host == Some("localhost"),
        // Windows serves bundled pages from tauri.localhost; `tauri dev` uses the Vite server.
        "http" => {
            (host == Some("tauri.localhost") && url.port().is_none())
                || (cfg!(dev) && host == Some("127.0.0.1") && url.port() == Some(1420))
        }
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::is_app_url;
    use tauri::Url;

    #[test]
    fn navigation_stays_on_bundled_or_dev_pages() {
        let allowed = |url: &str| is_app_url(&Url::parse(url).unwrap());
        assert!(allowed("tauri://localhost/"));
        assert!(allowed("http://tauri.localhost/index.html"));
        assert_eq!(allowed("http://127.0.0.1:1420/"), cfg!(dev));
        for url in [
            "https://github.com/gumi-conqueror/piano-practice",
            "http://tauri.localhost.example.com/",
            "http://tauri.localhost:8080/",
            "http://127.0.0.1:8080/",
            "file:///C:/Windows/",
            "data:text/html,x",
        ] {
            assert!(!allowed(url), "{url}");
        }
    }
}
