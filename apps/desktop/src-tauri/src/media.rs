use crate::{
    model::Model,
    store::{self, Segment},
};
use serde::Deserialize;
use std::{
    fs::File,
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    process::{Command, Stdio},
};
use tauri::ipc::Channel;

pub const EXTENSIONS: &[&str] = &["mp4", "m4a", "mp3", "mov", "ogg", "wav"];
const LIMIT: u64 = 20 * 1024 * 1024 * 1024;
const EMPTY: &str = "Речь не найдена. Проверьте громкость или выберите запись с речью.";
const CONVERT: &str = "Не удалось прочитать аудиодорожку. Выберите другой файл со звуком.";
const RECOGNIZE: &str = "Не удалось распознать речь. Попробуйте другую модель или запись.";
pub const STORAGE: &str = "Не удалось открыть библиотеку или сохранить запись. Проверьте место на диске и версию приложения.";

#[derive(Deserialize)]
struct Output {
    result: Detection,
    transcription: Vec<Segment>,
}

#[derive(Deserialize)]
struct Detection {
    language: String,
}

pub fn validate(paths: &[PathBuf]) -> Result<(), String> {
    let mut invalid = Vec::new();
    let mut large = Vec::new();
    for path in paths {
        let name = path.file_name().unwrap_or_default().to_string_lossy();
        let meta = path
            .metadata()
            .map_err(|_| format!("Выберите файл «{name}» заново."))?;
        let ext = path.extension().unwrap_or_default().to_ascii_lowercase();
        if meta.len() > LIMIT {
            large.push(name.into_owned());
        } else if !path.is_absolute()
            || !meta.is_file()
            || meta.len() == 0
            || !EXTENSIONS.iter().any(|e| ext == *e)
        {
            invalid.push(name.into_owned());
        }
    }
    if !large.is_empty() {
        return Err(format!(
            "Размер превышает 20 ГиБ. Выберите файлы поменьше вместо {}",
            large.join(", ")
        ));
    }
    if !invalid.is_empty() {
        return Err(format!(
            "Файл пуст или формат не поддерживается — {}",
            invalid.join(", ")
        ));
    }
    Ok(())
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
    pub model: Model,
    pub progress: Channel<&'static str>,
}

impl Pipeline {
    pub fn process(
        &self,
        path: PathBuf,
        course: String,
        tags: Vec<String>,
    ) -> Result<String, String> {
        validate(std::slice::from_ref(&path))?;
        let course = course.trim();
        let tags: Vec<_> = tags
            .iter()
            .map(|t| t.trim().to_owned())
            .filter(|s| !s.is_empty())
            .collect();
        if course.is_empty() || tags.is_empty() {
            return Err("Укажите курс и хотя бы один тег.".into());
        }
        let name = path.file_name().unwrap_or_default().to_string_lossy();
        let mut db = store::open(&self.data.join("library.sqlite")).map_err(|_| STORAGE)?;
        let id = store::start(&db, &name, course, &tags).map_err(|_| STORAGE)?;
        let result = self.recognize(&db, &id, &path).and_then(|output| {
            let _ = self.progress.send("Сохраняем текст");
            store::complete(&mut db, &id, &output.result.language, &output.transcription)
                .map_err(|_| STORAGE)
        });
        if let Err(message) = result {
            store::fail(&db, &id, message).map_err(|_| STORAGE)?;
            return Err(message.into());
        }
        Ok(id)
    }

    fn recognize(
        &self,
        db: &rusqlite::Connection,
        id: &str,
        path: &Path,
    ) -> Result<Output, &'static str> {
        let scratch = tempfile::Builder::new()
            .prefix("reeltext-")
            .tempdir()
            .map_err(|_| STORAGE)?;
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
                "mov,mp4,m4a,3gp,3g2,mj2,mp3,ogg,wav",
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
        store::recognizing(db, id).map_err(|_| STORAGE)?;
        let _ = self.progress.send("Распознаём речь");
        if !has_audio(&wav).map_err(|_| CONVERT)? {
            return Err(EMPTY);
        }
        if self.model.status(&self.data) != "ready" {
            return Err("Проверьте выбранную модель и скачайте её заново.");
        }
        let mut whisper = Command::new(self.helpers.join("whisper-cli"));
        whisper
            .current_dir(scratch.path())
            .arg("-m")
            .arg(self.data.join(self.model.file()))
            .args(["-f", "audio.wav", "-l", "auto", "-oj", "-of", "speech"]);
        if !run(whisper) {
            return Err(RECOGNIZE);
        }
        let json = File::open(scratch.path().join("speech.json")).map_err(|_| RECOGNIZE)?;
        let mut output: Output = serde_json::from_reader(json).map_err(|_| RECOGNIZE)?;
        output.transcription.retain(|s| !s.text.trim().is_empty());
        if !output
            .transcription
            .iter()
            .any(|s| s.text.chars().any(char::is_alphanumeric))
        {
            return Err(EMPTY);
        }
        Ok(output)
    }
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
    assert!(validate(&[other, path]).unwrap_err().contains("20 ГиБ"));
}
