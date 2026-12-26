use crate::media::STORAGE;
use std::{
    path::{Path, PathBuf},
    process::{Command, Stdio},
};
use tauri::{Manager, Url};

const INVALID: &str = "Paste a link to a single YouTube video.";
const FETCH: &str = "Could not retrieve the video. Check your connection and confirm the video is available on YouTube, then try again.";
const SIGN_IN: &str = "YouTube asked for human verification. Open the video in your browser and complete any checks. Gist downloads without signing in. Try again later or use a local file.";
const RATE_LIMIT: &str =
    "YouTube limited requests from your network (HTTP 429). Pause other downloads and wait before trying again.";
const TIMEOUT: &str = "YouTube took too long to respond. Check your connection and try again.";

fn fetch_error(stderr: &[u8]) -> &'static str {
    let diagnostics = String::from_utf8_lossy(stderr);
    // A sign-in challenge can follow a 429 warning. Show the more specific cause.
    if diagnostics.contains("Sign in to confirm you’re not a bot")
        || diagnostics.contains("Sign in to confirm you're not a bot")
    {
        SIGN_IN
    } else if diagnostics.contains("HTTP Error 429:") {
        RATE_LIMIT
    } else if diagnostics.contains("Read timed out") || diagnostics.contains("Connection timed out")
    {
        TIMEOUT
    } else {
        FETCH
    }
}

pub fn canonical(value: &str) -> Result<String, &'static str> {
    let url = Url::parse(value.trim()).map_err(|_| INVALID)?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err(INVALID);
    }
    let path = url.path().trim_end_matches('/');
    let id = match url.host_str() {
        Some("youtu.be") => path.strip_prefix('/').map(str::to_owned),
        Some("www.youtube.com" | "youtube.com" | "m.youtube.com" | "music.youtube.com") => {
            if path == "/watch" {
                url.query_pairs()
                    .find(|(k, _)| k == "v")
                    .map(|(_, v)| v.into_owned())
            } else {
                ["/shorts/", "/live/", "/embed/"]
                    .iter()
                    .find_map(|prefix| path.strip_prefix(prefix))
                    .map(str::to_owned)
            }
        }
        _ => None,
    }
    .ok_or(INVALID)?;
    if id.len() != 11
        || !id
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-')
    {
        return Err(INVALID);
    }
    Ok(format!("https://www.youtube.com/watch?v={id}"))
}

pub enum Format {
    Speech,
    Mp3,
    Video(u16),
}

pub fn fetch(
    helpers: &Path,
    dir: &Path,
    url: &str,
    format: Format,
) -> Result<(String, PathBuf), &'static str> {
    let mut cmd = Command::new(helpers.join("yt-dlp"));
    cmd.current_dir(dir)
        .stdin(Stdio::null())
        .stderr(Stdio::piped())
        .env("PATH", "/usr/bin:/bin:/usr/sbin:/sbin")
        .env("DENO_DIR", dir.join("deno"))
        .args([
            "--ignore-config",
            "--no-plugin-dirs",
            "--no-playlist",
            "--no-cache-dir",
            "--no-js-runtimes",
            "--js-runtimes",
        ])
        .arg(format!("deno:{}", helpers.join("deno").display()))
        .arg("--ffmpeg-location")
        .arg(helpers)
        .args([
            "--socket-timeout",
            "15",
            "--retries",
            "2",
            "--fragment-retries",
            "2",
            "--retry-sleep",
            "http:exp=2:8",
            "--retry-sleep",
            "extractor:exp=2:8",
            "--no-progress",
            "--no-simulate",
            "--print",
            "after_move:%(title)j",
            "--print",
            "after_move:%(filepath)j",
            "-o",
            "source.%(ext)s",
        ]);
    match format {
        Format::Speech => {
            cmd.args(["-f", "ba/b"]);
        }
        Format::Mp3 => {
            cmd.args(["-f", "ba/b", "-x", "--audio-format", "mp3"]);
        }
        Format::Video(height) => {
            let cap = match height {
                0 => String::new(),
                360 | 480 | 720 | 1080 => format!("[height<={height}]"),
                _ => return Err("Select a video quality."),
            };
            cmd.args(["--merge-output-format", "mp4", "--remux-video", "mp4", "-f"])
                .arg(format!(
                    "bv{cap}[ext=mp4]+ba[ext=m4a]/b{cap}[ext=mp4]/bv{cap}+ba/b{cap}"
                ));
        }
    }
    let output = cmd
        .arg("--")
        .arg(canonical(url)?)
        .output()
        .map_err(|_| "Download helper missing. Reinstall Gist.")?;
    if !output.status.success() {
        return Err(fetch_error(&output.stderr));
    }
    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut lines = stdout.lines();
    let title: String = serde_json::from_str(lines.next().ok_or(FETCH)?).map_err(|_| FETCH)?;
    let path: PathBuf = serde_json::from_str(lines.next().ok_or(FETCH)?).map_err(|_| FETCH)?;
    let path = path.canonicalize().map_err(|_| FETCH)?;
    if path.parent() != Some(dir.canonicalize().map_err(|_| FETCH)?.as_path()) || !path.is_file() {
        return Err(FETCH);
    }
    Ok((title, path))
}

#[tauri::command]
pub async fn download_video(
    app: tauri::AppHandle,
    url: String,
    height: Option<u16>,
) -> Result<Option<String>, &'static str> {
    let url = canonical(&url)?;
    let helpers = app
        .path()
        .resource_dir()
        .map_err(|_| STORAGE)?
        .join("helpers");
    let ext = if height.is_some() { "mp4" } else { "mp3" };
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_file_name(format!("YouTube.{ext}"))
        .add_filter("Format", &[ext])
        .save_file()
        .await
    else {
        return Ok(None);
    };
    let target = file.path().to_owned();
    let scratch = app
        .path()
        .app_data_dir()
        .map_err(|_| STORAGE)?
        .join("scratch");
    tauri::async_runtime::spawn_blocking(move || {
        let dir = tempfile::tempdir_in(scratch).map_err(|_| STORAGE)?;
        let (_, path) = fetch(
            &helpers,
            dir.path(),
            &url,
            height.map_or(Format::Mp3, Format::Video),
        )?;
        let mut staged = tempfile::NamedTempFile::new_in(target.parent().ok_or(STORAGE)?)
            .map_err(|_| STORAGE)?;
        std::io::copy(
            &mut std::fs::File::open(path).map_err(|_| STORAGE)?,
            &mut staged,
        )
        .map_err(|_| STORAGE)?;
        staged
            .persist(&target)
            .map_err(|_| "Could not save the file. Select another folder.")?;
        Ok(Some(target.display().to_string()))
    })
    .await
    .map_err(|_| FETCH)?
}

#[test]
fn youtube_restrictions_are_reported_without_exposing_helper_output() {
    let limited = "WARNING: [youtube] hirsr-9K-Y0: Unable to download webpage: HTTP Error 429: Too Many Requests";
    let challenge = "ERROR: [youtube] hirsr-9K-Y0: Sign in to confirm you’re not a bot. Use --cookies-from-browser";
    assert_eq!(
        fetch_error(format!("{limited}\n{challenge}").as_bytes()),
        SIGN_IN
    );
    assert_eq!(fetch_error(limited.as_bytes()), RATE_LIMIT);
    assert_eq!(
        fetch_error(b"ERROR: HTTP Error 429: Too Many Requests"),
        RATE_LIMIT
    );
    assert_eq!(fetch_error(b"ERROR: private details"), FETCH);
    assert_eq!(fetch_error(b"ERROR: Read timed out."), TIMEOUT);
}

#[test]
fn one_video_only() {
    let expected = "https://www.youtube.com/watch?v=jNQXAC9IVRw";
    for url in [
        "https://youtu.be/jNQXAC9IVRw?t=2",
        "https://youtube.com/shorts/jNQXAC9IVRw",
        "https://www.youtube.com/watch?v=jNQXAC9IVRw&list=test",
    ] {
        assert_eq!(canonical(url).unwrap(), expected);
    }
    for url in [
        "https://youtube.com/playlist?list=x",
        "file:///tmp/test",
        "https://youtu.be.example.org/jNQXAC9IVRw",
        "https://youtube.com/watch?v=a/b",
    ] {
        assert!(canonical(url).is_err());
    }
}

#[test]
#[ignore = "Downloads a public fixture from YouTube using bundled helpers"]
fn live_downloads() {
    let helpers = Path::new(env!("CARGO_MANIFEST_DIR")).join("helpers");
    for (mode, ext) in [(Format::Mp3, "mp3"), (Format::Video(360), "mp4")] {
        let dir = tempfile::tempdir().unwrap();
        let (_, file) = fetch(&helpers, dir.path(), "https://youtu.be/jNQXAC9IVRw", mode).unwrap();
        assert_eq!(file.extension().unwrap(), ext);
        let probe = Command::new(helpers.join("ffprobe"))
            .args(["-v", "error", "-show_entries", "stream=codec_type"])
            .arg(file)
            .output()
            .unwrap();
        assert!(probe.status.success());
        let streams = String::from_utf8_lossy(&probe.stdout);
        assert!(streams.contains("audio"));
        assert_eq!(streams.contains("video"), ext == "mp4");
    }
}
