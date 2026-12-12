mod media;
mod model;
mod store;

use model::Model;
use std::path::PathBuf;
use tauri::{Manager, ipc::Channel};

struct Data(PathBuf);

#[tauri::command]
async fn model_status(
    model: Model,
    data: tauri::State<'_, Data>,
) -> Result<&'static str, &'static str> {
    let path = data.0.clone();
    tauri::async_runtime::spawn_blocking(move || model.status(&path))
        .await
        .map_err(|_| "Не удалось проверить модель.")
}

#[tauri::command]
async fn install_model(
    model: Model,
    data: tauri::State<'_, Data>,
    progress: Channel<u64>,
) -> Result<(), &'static str> {
    let path = data.0.clone();
    tauri::async_runtime::spawn_blocking(move || {
        model::install(model, &path, |value| {
            let _ = progress.send(value);
        })
    })
    .await
    .map_err(|_| "Не удалось установить модель.")?
}

#[tauri::command]
async fn pick_files() -> Result<Vec<PathBuf>, String> {
    let paths = rfd::AsyncFileDialog::new()
        .add_filter("Аудио и видео", media::EXTENSIONS)
        .pick_files()
        .await
        .unwrap_or_default()
        .into_iter()
        .map(|file| file.path().to_owned())
        .collect();
    check_files(paths)
}

#[tauri::command]
fn check_files(paths: Vec<PathBuf>) -> Result<Vec<PathBuf>, String> {
    media::validate(&paths)?;
    Ok(paths)
}

#[tauri::command]
async fn transcribe(
    app: tauri::AppHandle,
    data: tauri::State<'_, Data>,
    path: PathBuf,
    course: String,
    tags: Vec<String>,
    model: Model,
    progress: Channel<&'static str>,
) -> Result<String, String> {
    let pipeline = media::Pipeline {
        data: data.0.clone(),
        helpers: app
            .path()
            .resource_dir()
            .map_err(|_| "Переустановите приложение.")?
            .join("helpers"),
        model,
        progress,
    };
    tauri::async_runtime::spawn_blocking(move || pipeline.process(path, course, tags))
        .await
        .map_err(|_| "Обработка прервалась. Попробуйте ещё раз.")?
}

#[tauri::command]
fn library(data: tauri::State<'_, Data>) -> Result<Vec<store::Record>, &'static str> {
    store::open(&data.0.join("library.sqlite"))
        .and_then(|db| store::library(&db))
        .map_err(|_| media::STORAGE)
}

#[tauri::command]
fn transcript(data: tauri::State<'_, Data>, id: String) -> Result<String, &'static str> {
    store::open(&data.0.join("library.sqlite"))
        .and_then(|db| store::transcript(&db, &id))
        .map_err(|_| media::STORAGE)
}

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let path = app.path().app_data_dir()?;
            std::fs::create_dir_all(&path)?;
            app.manage(Data(path));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            model_status,
            install_model,
            pick_files,
            check_files,
            transcribe,
            library,
            transcript
        ])
        .run(tauri::generate_context!())
        .expect("Не удалось запустить ReelText");
}
