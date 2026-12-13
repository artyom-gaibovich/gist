mod cloud;
mod notes;
mod prompts;
mod queue;
use queue::{enqueue, jobs, retry_job};
mod youtube;
use youtube::download_video;
mod microphone;
use microphone::{start_recording, stop_recording};
mod media;
mod model;
mod providers;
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
    // A bad entry in a batch must not prevent the other jobs from running.
    if paths.len() == 1 {
        media::validate(&paths)?;
    }
    Ok(paths)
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
            queue::start(app, &path)?;
            app.manage(Data(path));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            notes::create_note,
            notes::retry_note,
            notes::notes,
            prompts::prompts,
            prompts::change_prompt,
            cloud::check_connection,
            cloud::test_model,
            providers::profile,
            providers::save_profile,
            providers::remove_key,
            start_recording,
            stop_recording,
            model_status,
            install_model,
            download_video,
            pick_files,
            check_files,
            enqueue,
            jobs,
            retry_job,
            library,
            transcript
        ])
        .run(tauri::generate_context!())
        .expect("Не удалось запустить ReelText");
}
