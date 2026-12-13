use crate::{Data, media::STORAGE, model::Model};
use std::{
    ffi::{CString, c_char},
    path::PathBuf,
    sync::Mutex,
};

static CAPTURE: Mutex<Option<PathBuf>> = Mutex::new(None);
unsafe extern "C" {
    fn reel_start(path: *const c_char) -> i32;
    fn reel_stop() -> i32;
}
const DEVICE: &str = "Запись не удалась. Проверьте устройство ввода и запишите речь заново.";
const ACCESS: &str = "Нет доступа к микрофону. Разрешите его в Системных настройках → Конфиденциальность и безопасность → Микрофон.";

#[tauri::command]
pub async fn start_recording(
    data: tauri::State<'_, Data>,
    course: String,
    tags: Vec<String>,
    model: Model,
) -> Result<(), &'static str> {
    if course.trim().is_empty() || tags.iter().all(|t| t.trim().is_empty()) {
        return Err("Укажите курс и хотя бы один тег.");
    }
    let dir = data.0.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let mut capture = CAPTURE.lock().map_err(|_| DEVICE)?;
        if capture.is_some() {
            return Err("Запись уже идёт.");
        }
        if model.status(&dir) != "ready" {
            return Err("Сначала скачайте модель.");
        }
        let folder = dir.join("recordings");
        std::fs::create_dir_all(&folder).map_err(|_| STORAGE)?;
        let path = folder.join(format!("{}.m4a", uuid::Uuid::new_v4()));
        let target = CString::new(path.as_os_str().as_encoded_bytes()).map_err(|_| STORAGE)?;
        // The native recorder copies the path before returning.
        match unsafe { reel_start(target.as_ptr()) } {
            0 => {
                *capture = Some(path);
                Ok(())
            }
            1 => Err(ACCESS),
            _ => {
                let _ = std::fs::remove_file(path);
                Err(DEVICE)
            }
        }
    })
    .await
    .map_err(|_| DEVICE)?
}

#[tauri::command]
pub async fn stop_recording(discard: bool) -> Result<Option<PathBuf>, &'static str> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut capture = CAPTURE.lock().map_err(|_| DEVICE)?;
        let path = capture.take().ok_or(DEVICE)?;
        // Stop finalizes the container and releases the device under the same lock.
        let recorded = unsafe { reel_stop() } != 0;
        if discard || !recorded {
            let _ = std::fs::remove_file(path);
            if discard {
                return Ok(None);
            }
            return Err(DEVICE);
        }
        Ok(Some(path))
    })
    .await
    .map_err(|_| DEVICE)?
}
