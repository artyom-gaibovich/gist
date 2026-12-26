use crate::store::{self, Segment};
use serde::Deserialize;
use std::{
    fs::File,
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    process::{Command, Stdio},
};

use crate::youtube;

#[derive(Deserialize, serde::Serialize, Clone)]
#[serde(rename_all = "lowercase")]
pub enum Source {
    File(PathBuf),
    Mic(PathBuf),
    Youtube(String),
}

impl Source {
    pub fn name(&self) -> String {
        match self {
            Self::File(path) => path
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned(),
            Self::Mic(_) => "Microphone recording".into(),
            Self::Youtube(url) => {
                format!("YouTube · {}", url.rsplit('=').next().unwrap_or_default())
            }
        }
    }
}

pub const EXTENSIONS: &[&str] = &["mp4", "m4a", "mp3", "mov", "ogg", "wav"];
const LIMIT: u64 = 20 * 1024 * 1024 * 1024;
const EMPTY: &str = "No speech detected. Check the volume or choose a recording with speech.";
const CONVERT: &str = "Could not read the audio track. Select another file with audio.";
const RECOGNIZE: &str = "Could not transcribe the audio. Try a different model or recording.";
pub const STORAGE: &str = "Could not open the library or save the recording. Check available disk space and the app version.";

#[derive(Deserialize)]
struct Output {
    result: Detection,
    transcription: Vec<Segment>,
}

#[derive(Deserialize)]
struct Detection {
    language: String,
}

fn validate_one(path: &Path) -> Result<(), &'static str> {
    let meta = path
        .metadata()
        .map_err(|_| "File unavailable. Select it again.")?;
    if meta.len() > LIMIT {
        return Err("The file exceeds 20 GiB. Select a smaller file.");
    }
    let ext = path.extension().unwrap_or_default().to_ascii_lowercase();
    if !path.is_absolute()
        || !meta.is_file()
        || meta.len() == 0
        || !EXTENSIONS.iter().any(|e| ext == *e)
    {
        return Err("The file is empty or uses an unsupported format.");
    }
    Ok(())
}

pub fn validate(paths: &[PathBuf]) -> Result<(), String> {
    let errors = paths
        .iter()
        .filter_map(|path| {
            let message = validate_one(path).err()?;
            let name = path.file_name().unwrap_or_default().to_string_lossy();
            Some(format!("{name} — {message}"))
        })
        .collect::<Vec<_>>();
    if errors.is_empty() {
        Ok(())
    } else {
        Err(errors.join("\n"))
    }
}

fn run(mut command: Command) -> bool {
    command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok_and(|status| status.success())
}

// FFmpeg -bitexact writes a 44-byte PCM header. Skip digital silence before
// Whisper can hallucinate subtitles. Do not shift timestamps by trimming audio.
fn has_audio(wav: &Path) -> std::io::Result<bool> {
    let mut file = File::open(wav)?;
    file.seek(SeekFrom::Start(44))?;
    let mut buf = [0; 16384];
    loop {
        let size = file.read(&mut buf)?;
        if size == 0 {
            return Ok(false);
        }
        if buf[..size].iter().any(|b| *b != 0) {
            return Ok(true);
        }
    }
}

pub struct Pipeline {
    pub data: PathBuf,
    pub helpers: PathBuf,
}

impl Pipeline {
    pub fn process(
        &self,
        db: &mut rusqlite::Connection,
        work: &store::Work,
        notify: impl Fn(),
    ) -> rusqlite::Result<()> {
        let result = self.recognize(db, work, notify).and_then(|output| {
            store::complete(db, work, &output.result.language, &output.transcription)
                .map_err(|_| STORAGE)
        });
        if let Err(message) = result {
            store::fail(db, work, message)?;
        }
        if let Source::Mic(path) = &work.source {
            if path.parent() == Some(self.data.join("recordings").as_path()) {
                let _ = std::fs::remove_file(path);
            }
        }
        Ok(())
    }

    fn recognize(
        &self,
        db: &rusqlite::Connection,
        work: &store::Work,
        notify: impl Fn(),
    ) -> Result<Output, &'static str> {
        let scratch = tempfile::tempdir_in(self.data.join("scratch")).map_err(|_| STORAGE)?;
        let path = match &work.source {
            Source::Youtube(url) => {
                let (title, path) =
                    youtube::fetch(&self.helpers, scratch.path(), url, youtube::Format::Speech)?;
                store::stage(db, work, "prepare", Some(&title)).map_err(|_| STORAGE)?;
                notify();
                path
            }
            Source::File(path) | Source::Mic(path) => {
                validate_one(path).map_err(|message| match &work.source {
                    Source::Mic(_) => "Record the audio again.",
                    _ => message,
                })?;
                path.clone()
            }
        };
        let wav = scratch.path().join("audio.wav");
        let mut ffmpeg = Command::new(self.helpers.join("ffmpeg"));
        ffmpeg
            .args([
                "-nostdin",
                "-v",
                "error",
                "-xerror",
                "-protocol_whitelist",
                "file",
                "-format_whitelist",
                "mov,mp4,m4a,3gp,3g2,mj2,mp3,ogg,wav,matroska,webm",
                "-i",
            ])
            .arg(path)
            .args([
                "-vn",
                "-ar",
                "16000",
                "-ac",
                "1",
                "-c:a",
                "pcm_s16le",
                "-bitexact",
            ])
            .arg(&wav);
        if !run(ffmpeg) {
            return Err(CONVERT);
        }
        store::stage(db, work, "recognize", None).map_err(|_| STORAGE)?;
        notify();
        if !has_audio(&wav).map_err(|_| CONVERT)? {
            return Err(EMPTY);
        }
        if work.model.status(&self.data) != "ready" {
            return Err("Check the selected model and download it again.");
        }
        let mut whisper = Command::new(self.helpers.join("whisper-cli"));
        whisper
            .current_dir(scratch.path())
            .arg("-m")
            .arg(self.data.join(work.model.file()))
            .args(["-f", "audio.wav", "-l", "auto", "-oj", "-of", "speech"]);
        if !run(whisper) {
            return Err(RECOGNIZE);
        }
        let json = File::open(scratch.path().join("speech.json")).map_err(|_| RECOGNIZE)?;
        let mut output: Output = serde_json::from_reader(json).map_err(|_| RECOGNIZE)?;
        output.prepare()?;
        Ok(output)
    }
}

impl Output {
    fn prepare(&mut self) -> Result<(), &'static str> {
        self.transcription.retain(|s| !s.text.trim().is_empty());
        if !self
            .transcription
            .iter()
            .any(|s| s.text.chars().any(char::is_alphanumeric))
        {
            return Err(EMPTY);
        }

        // Whisper can emit words at a single timestamp. Keep them with the
        // preceding segment, or the first timed segment at the start of a file.
        let mut timed: Vec<Segment> = Vec::with_capacity(self.transcription.len());
        let mut leading = String::new();
        let mut previous_end = 0;
        for mut segment in self.transcription.drain(..) {
            let offsets = &segment.offsets;
            if offsets.from < previous_end || offsets.to < offsets.from {
                return Err(RECOGNIZE);
            }
            previous_end = offsets.to;
            if offsets.from == offsets.to {
                let text = timed.last_mut().map_or(&mut leading, |s| &mut s.text);
                if !text.is_empty() {
                    text.push(' ');
                }
                text.push_str(segment.text.trim());
                continue;
            }
            if !leading.is_empty() {
                segment.text = format!("{leading} {}", segment.text.trim());
                leading.clear();
            }
            timed.push(segment);
        }
        if timed.is_empty() {
            return Err(RECOGNIZE);
        }
        self.transcription = timed;
        Ok(())
    }
}

#[test]
fn zero_duration_speech_survives_storage() -> rusqlite::Result<()> {
    let mut db = store::open(Path::new(":memory:"))?;
    store::enqueue(
        &mut db,
        &[Source::Youtube(
            "https://www.youtube.com/watch?v=LcvKd42DGQU".into(),
        )],
        "ML",
        &[],
        crate::model::Model::LargeV3Turbo,
        None,
    )?;
    let work = store::claim(&db)?.unwrap();
    store::stage(&db, &work, "recognize", None)?;
    let mut output: Output = serde_json::from_str(
        r#"{
        "result":{"language":"ru"},
        "transcription":[
            {"offsets":{"from":0,"to":0},"text":" Начало"},
            {"offsets":{"from":1683640,"to":1685640},"text":" Один"},
            {"offsets":{"from":1685640,"to":1685640},"text":" два "},
            {"offsets":{"from":1685640,"to":1686640},"text":" три"}
        ]
    }"#,
    )
    .unwrap();
    output.prepare().unwrap();
    store::complete(
        &mut db,
        &work,
        &output.result.language,
        &output.transcription,
    )?;
    assert_eq!(store::transcript(&db, &work.id)?, "Начало Один два три");
    assert_eq!(output.transcription.len(), 2);
    assert_eq!(output.transcription[0].offsets.to, 1685640);
    assert_eq!(output.transcription[1].offsets.from, 1685640);
    Ok(())
}

#[test]
fn extension_and_size_boundary() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("Lecture.M4A");
    let file = File::create(&path).unwrap();
    assert!(validate(std::slice::from_ref(&path)).is_err());
    file.set_len(LIMIT).unwrap();
    assert!(validate(std::slice::from_ref(&path)).is_ok());
    let other = dir.path().join("bad.txt");
    std::fs::write(&other, "bad").unwrap();
    assert!(validate(std::slice::from_ref(&other)).is_err());
    file.set_len(LIMIT + 1).unwrap();
    assert!(validate(&[other, path]).unwrap_err().contains("20 GiB"));
}
