use std::ffi::{CString, c_char};
use tauri::Url;

fn destination(input: &str) -> Option<Url> {
    let (_, rest) = input.split_once("://")?;
    let host = rest.split(['/', '?', '#']).next()?;
    if host.is_empty()
        || host.contains('@')
        || input
            .chars()
            .any(|c| c.is_control() || c.is_whitespace() || c == '\\')
        || input.match_indices('%').any(|(i, _)| {
            !input
                .as_bytes()
                .get(i + 1..i + 3)
                .is_some_and(|s| s.iter().all(u8::is_ascii_hexdigit))
        })
    {
        return None;
    }
    let url = Url::parse(input).ok()?;
    (matches!(url.scheme(), "http" | "https")
        && url.host().is_some()
        && url.username().is_empty()
        && url.password().is_none())
    .then_some(url)
}

unsafe extern "C" {
    fn gist_open_web_url(url: *const c_char) -> bool;
}

#[tauri::command]
pub fn open_note_link(window: tauri::WebviewWindow, url: String) -> Result<(), &'static str> {
    if window.label() != "main" {
        return Err("Invalid window.");
    }
    let target = destination(&url).ok_or("Invalid web address.")?;
    let value = CString::new(target.as_str()).map_err(|_| "Invalid web address.")?;
    // The synchronous AppKit call consumes the validated string before it returns.
    unsafe { gist_open_web_url(value.as_ptr()) }
        .then_some(())
        .ok_or("Could not open the browser.")
}

#[test]
fn web_links() {
    let cases: Vec<(String, bool)> =
        serde_json::from_str(include_str!("../../tests/urls.json")).unwrap();
    for (url, valid) in cases {
        assert_eq!(destination(&url).is_some(), valid, "{url}");
    }
}
