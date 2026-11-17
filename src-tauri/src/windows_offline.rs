//! Request filtering for this app's WebView only, not the WebView2 runtime or OS.
use tauri::Manager;
use webview2_com::{
    Microsoft::Web::WebView2::Win32::COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
    WebResourceRequestedEventHandler, take_pwstr,
};
use windows::core::{PWSTR, w};

fn allowed_resource(uri: &str) -> bool {
    let Ok(url) = tauri::Url::parse(uri) else {
        return false;
    };
    if !url.username().is_empty() || url.password().is_some() {
        return false;
    }
    (url.scheme() == "http"
        && url.port().is_none()
        && matches!(url.host_str(), Some("tauri.localhost" | "ipc.localhost")))
        || (cfg!(dev)
            && url.scheme() == "http"
            && url.host_str() == Some("127.0.0.1")
            && url.port() == Some(1420))
}

fn filter_requests(view: tauri::webview::PlatformWebview) -> windows::core::Result<()> {
    // SAFETY: Tauri calls with_webview on the UI thread. COM handles stay on that
    // thread; WebView2 owns the handler until the window closes. Uri transfers a
    // CoTaskMem-allocated string, which take_pwstr reads and frees exactly once.
    unsafe {
        let core = view.controller().CoreWebView2()?;
        let response = view.environment().CreateWebResourceResponse(
            None,
            403,
            w!("Application is offline"),
            w!("Content-Length: 0"),
        )?;
        let handler = WebResourceRequestedEventHandler::create(Box::new(move |_, args| {
            if let Some(args) = args {
                let request = args.Request()?;
                let mut uri = PWSTR::null();
                request.Uri(&mut uri)?;
                if !allowed_resource(&take_pwstr(uri)) {
                    args.SetResponse(&response)?;
                }
            }
            Ok(())
        }));
        let mut token = 0;
        core.add_WebResourceRequested(&handler, &mut token)?;
        core.AddWebResourceRequestedFilter(w!("http://*"), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL)?;
        core.AddWebResourceRequestedFilter(w!("https://*"), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL)?;
    }
    Ok(())
}

pub fn install(window: &tauri::WebviewWindow) -> tauri::Result<()> {
    let app = window.app_handle().clone();
    window.with_webview(move |view| {
        if let Err(error) = filter_requests(view) {
            eprintln!("Cannot enforce the application offline policy: {error}");
            app.exit(1);
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_local_assets_and_ipc_pass_the_request_filter() {
        assert!(allowed_resource("http://tauri.localhost/assets/app.js"));
        assert!(allowed_resource("http://ipc.localhost/midi_inputs"));
        for uri in [
            "https://example.com/",
            "http://tauri.localhost.evil.test/",
            "http://user@ipc.localhost/",
            "http://tauri.localhost:1420/",
            "http://127.0.0.1:1421/",
            "file:///C:/Windows/",
            "invalid",
        ] {
            assert!(!allowed_resource(uri), "{uri}");
        }
        assert_eq!(
            allowed_resource("http://127.0.0.1:1420/src/main.ts"),
            cfg!(dev)
        );
    }
}
