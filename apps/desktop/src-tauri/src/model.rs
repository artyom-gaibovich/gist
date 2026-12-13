use sha2::{Digest, Sha256};
use std::{fs::File, io::Read, path::Path, process::Command, thread, time::Duration};
use tempfile::NamedTempFile;

#[derive(Clone, Copy, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Model {
    Small,
    Medium,
    LargeV3Turbo,
    LargeV3,
}

impl Model {
    pub fn file(self) -> &'static str {
        match self {
            Self::Small => "ggml-small.bin",
            Self::Medium => "ggml-medium.bin",
            Self::LargeV3Turbo => "ggml-large-v3-turbo.bin",
            Self::LargeV3 => "ggml-large-v3.bin",
        }
    }

    fn manifest(self) -> Manifest {
        // Sizes and SHA-256 from the ggml Git LFS pointers in ggerganov/whisper.cpp.
        match self {
            Self::Small => Manifest {
                bytes: 487_601_967,
                sha256: "1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b",
            },
            Self::Medium => Manifest {
                bytes: 1_533_763_059,
                sha256: "6c14d5adee5f86394037b4e4e8b59f1673b6cee10e3cf0b11bbdbee79c156208",
            },
            Self::LargeV3Turbo => Manifest {
                bytes: 1_624_555_275,
                sha256: "1fc70f774d38eb169993ac391eea357ef47c88757ef72ee5943879b7e8e2bc69",
            },
            Self::LargeV3 => Manifest {
                bytes: 3_095_033_483,
                sha256: "64d182b440b98d5203c4f9bd541544d84c605196c4f7b845dfa11fb23594d1e2",
            },
        }
    }

    pub fn status(self, dir: &Path) -> &'static str {
        self.manifest().status(&dir.join(self.file()))
    }
}

const NETWORK: &str =
    "Загрузка прервалась. Проверьте подключение к интернету и повторите установку.";
const DISK: &str = "Не удалось записать модель. Проверьте свободное место и повторите установку.";

struct Manifest {
    bytes: u64,
    sha256: &'static str,
}

impl Manifest {
    fn verify(&self, path: &Path) -> std::io::Result<bool> {
        let mut file = File::open(path)?;
        if file.metadata()?.len() != self.bytes {
            return Ok(false);
        }
        let mut hash = Sha256::new();
        let mut buffer = vec![0; 128 * 1024];
        loop {
            let count = file.read(&mut buffer)?;
            if count == 0 {
                break;
            }
            hash.update(&buffer[..count]);
        }
        let hex: String = hash.finalize().iter().map(|b| format!("{b:02x}")).collect();
        Ok(hex == self.sha256)
    }

    fn status(&self, path: &Path) -> &'static str {
        match self.verify(path) {
            Ok(true) => "ready",
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => "missing",
            _ => "corrupt",
        }
    }

    fn activate(&self, staged: NamedTempFile, path: &Path) -> Result<(), &'static str> {
        if !self.verify(staged.path()).map_err(|_| DISK)? {
            return Err("Модель не прошла проверку. Скачайте её заново.");
        }
        staged.as_file().sync_all().map_err(|_| DISK)?;
        staged.persist(path).map_err(|_| DISK)?;
        Ok(())
    }
}

pub fn install(model: Model, dir: &Path, progress: impl Fn(u64)) -> Result<(), &'static str> {
    let path = dir.join(model.file());
    let manifest = model.manifest();
    let url = format!(
        "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/{}",
        model.file()
    );
    if fs2::available_space(dir).map_err(|_| DISK)? < manifest.bytes {
        return Err("Недостаточно места. Освободите место на диске и повторите установку.");
    }
    let staged = NamedTempFile::new_in(dir).map_err(|_| DISK)?;
    let mut download = Command::new("/usr/bin/curl")
        .args([
            "-q",
            "--fail",
            "--silent",
            "--location",
            "--proto",
            "=https",
            "--connect-timeout",
            "20",
            "--speed-time",
            "60",
            "--speed-limit",
            "1",
            "--max-filesize",
            &manifest.bytes.to_string(),
            &url,
        ])
        .stdout(staged.as_file().try_clone().map_err(|_| DISK)?)
        .spawn()
        .map_err(|_| NETWORK)?;
    loop {
        if let Some(exit) = download.try_wait().map_err(|_| NETWORK)? {
            if exit.code() == Some(23) {
                return Err(DISK);
            }
            if !exit.success() {
                return Err(NETWORK);
            }
            break;
        }
        if let Ok(meta) = staged.as_file().metadata() {
            progress(meta.len() * 100 / manifest.bytes);
        }
        thread::sleep(Duration::from_millis(300));
    }
    progress(100);
    manifest.activate(staged, &path)
}

#[test]
fn missing_corrupt_ready_and_failed_replacement() {
    let manifest = Manifest {
        bytes: 3,
        sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    };
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("model");
    let stage = |bytes| {
        let file = NamedTempFile::new_in(dir.path()).unwrap();
        std::fs::write(file.path(), bytes).unwrap();
        file
    };
    assert_eq!(manifest.status(&path), "missing");
    std::fs::write(&path, "bad").unwrap();
    assert_eq!(manifest.status(&path), "corrupt");
    manifest.activate(stage("abc"), &path).unwrap();
    assert_eq!(manifest.status(&path), "ready");
    for invalid in ["ab", "bad"] {
        assert!(manifest.activate(stage(invalid), &path).is_err());
        assert_eq!(std::fs::read(&path).unwrap(), b"abc");
    }
    assert_eq!(dir.path().read_dir().unwrap().count(), 1);
}
