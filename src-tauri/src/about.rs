use serde::Deserialize;

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AboutLink {
    Project,
    Tauri,
    Vue,
    Vexflow,
    Midir,
}

fn link_url(link: AboutLink) -> Result<String, String> {
    let key = match link {
        AboutLink::Project => "project",
        AboutLink::Tauri => "tauri",
        AboutLink::Vue => "vue",
        AboutLink::Vexflow => "vexflow",
        AboutLink::Midir => "midir",
    };
    let links: serde_json::Value =
        serde_json::from_str(include_str!("../../src/platform/about-links.json"))
            .map_err(|error| error.to_string())?;
    links[key]["url"]
        .as_str()
        .map(str::to_owned)
        .ok_or_else(|| "Missing bundled About link".to_owned())
}

// Accept only a bundled link ID. No general opener plugin or URL capability is exposed.
#[tauri::command]
pub async fn open_about_link(link: AboutLink) -> Result<(), String> {
    tauri_plugin_opener::open_url(link_url(link)?, None::<&str>).map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_bundled_link_ids_are_accepted() {
        for value in [
            "https://example.com",
            "file:///C:/Windows",
            "javascript:alert(1)",
            "../project",
            "PROJECT",
        ] {
            assert!(serde_json::from_value::<AboutLink>(serde_json::json!(value)).is_err());
        }
        assert!(
            serde_json::from_value::<AboutLink>(serde_json::json!({"url": "https://example.com"}))
                .is_err()
        );
        let links: serde_json::Value =
            serde_json::from_str(include_str!("../../src/platform/about-links.json")).unwrap();
        for id in links.as_object().unwrap().keys() {
            let link: AboutLink = serde_json::from_value(serde_json::json!(id)).unwrap();
            let url = tauri::Url::parse(&link_url(link).unwrap()).unwrap();
            assert_eq!(url.scheme(), "https");
            assert!(url.username().is_empty() && url.password().is_none());
            assert!(matches!(
                url.host_str(),
                Some("github.com" | "tauri.app" | "vuejs.org" | "www.vexflow.com")
            ));
        }
    }
}
