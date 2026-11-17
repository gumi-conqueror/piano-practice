use tauri::Url;

pub fn allowed_navigation(url: &Url) -> bool {
    if !url.username().is_empty() || url.password().is_some() || url.query().is_some() {
        return false;
    }
    let bundled = matches!(
        (url.scheme(), url.host_str(), url.port()),
        ("tauri", Some("localhost"), None) | ("http", Some("tauri.localhost"), None)
    );
    let development = cfg!(dev)
        && url.scheme() == "http"
        && url.host_str() == Some("127.0.0.1")
        && url.port() == Some(1420);
    (bundled || development) && matches!(url.path(), "/" | "/index.html")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn navigation_stays_in_the_application() {
        for url in [
            "tauri://localhost/",
            "http://tauri.localhost/index.html",
            "tauri://localhost/#",
        ] {
            assert!(allowed_navigation(&Url::parse(url).unwrap()), "{url}");
        }
        for url in [
            "https://github.com/gumi-conqueror/piano-practice",
            "http://tauri.localhost.evil.test/",
            "http://tauri.localhost:1234/",
            "http://user@tauri.localhost/",
            "http://tauri.localhost/other.html",
            "http://tauri.localhost/?url=https://example.com",
            "http://127.0.0.1:1421/",
            "file:///C:/Windows/",
            "javascript:alert(1)",
            "data:text/html,test",
        ] {
            assert!(!allowed_navigation(&Url::parse(url).unwrap()), "{url}");
        }
        assert_eq!(
            allowed_navigation(&Url::parse("http://127.0.0.1:1420/").unwrap()),
            cfg!(dev)
        );
    }
}
