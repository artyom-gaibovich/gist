use crate::{
    Data, cloud,
    media::{Pipeline, STORAGE, Source},
    model::Model,
    notes,
    providers::Keychain,
    store, youtube,
};
use std::{fs, path::Path, sync::mpsc};
use tauri::{Emitter, Manager};

pub struct Queue {
    pub wake: mpsc::Sender<()>,
    _lock: fs::File,
}

fn clean(data: &Path, db: &rusqlite::Connection) -> Result<(), Box<dyn std::error::Error>> {
    let scratch = data.join("scratch");
    fs::create_dir_all(&scratch)?;
    for item in fs::read_dir(scratch)? {
        let item = item?;
        if item.file_name().to_string_lossy().starts_with(".tmp") && item.file_type()?.is_dir() {
            fs::remove_dir_all(item.path())?;
        }
    }
    let captures = data.join("recordings");
    fs::create_dir_all(&captures)?;
    for item in fs::read_dir(captures)? {
        let path = item?.path();
        if path.extension().is_some_and(|ext| ext == "m4a")
            && path
                .file_stem()
                .and_then(|s| s.to_str())
                .is_some_and(|s| uuid::Uuid::parse_str(s).is_ok())
            && !db.query_row(
                "SELECT EXISTS(SELECT 1 FROM jobs WHERE status IN ('queued','interrupted')
                AND json_extract(source,'$.mic')=?1)",
                [path.to_string_lossy()],
                |r| r.get::<_, bool>(0),
            )?
        {
            fs::remove_file(path)?;
        }
    }
    Ok(())
}

pub fn start(app: &tauri::App, data: &Path) -> Result<(), Box<dyn std::error::Error>> {
    let lock = fs::File::create(data.join("queue.lock"))?;
    fs2::FileExt::try_lock_exclusive(&lock)?;
    let mut db = store::open(&data.join("library.sqlite"))?;
    store::recover(&db)?;
    clean(data, &db)?;
    let pipeline = Pipeline {
        data: data.to_owned(),
        helpers: app.path().resource_dir()?.join("helpers"),
    };
    let (wake, rx) = mpsc::channel();
    wake.send(())?;
    app.manage(Queue { wake, _lock: lock });
    let handle = app.handle().clone();
    std::thread::Builder::new()
        .name("recognition".into())
        .spawn(move || {
            let notify = || {
                let _ = handle.emit("jobs-changed", ());
            };
            let keys = Keychain::for_app(&handle);
            // SQLite owns the queue. Notifications merely wake the single consumer.
            while rx.recv().is_ok() {
                loop {
                    match notes::claim(&db) {
                        Ok(Some(work)) => {
                            notify();
                            if notes::process(&mut db, &work, |note, text| {
                                cloud::generate(&keys, note, text)
                            })
                            .is_err()
                            {
                                let _ = handle.emit("queue-error", STORAGE);
                                break;
                            }
                            notify();
                            continue;
                        }
                        Err(_) => {
                            let _ = handle.emit("queue-error", STORAGE);
                            break;
                        }
                        Ok(None) => (),
                    }
                    match store::claim(&db) {
                        Ok(Some(work)) => {
                            notify();
                            if pipeline.process(&mut db, &work, notify).is_err() {
                                let _ = handle.emit("queue-error", STORAGE);
                                break;
                            }
                            notify();
                        }
                        Ok(None) => break,
                        Err(_) => {
                            let _ = handle.emit("queue-error", STORAGE);
                            break;
                        }
                    }
                }
            }
        })?;
    Ok(())
}

#[tauri::command]
pub fn jobs(data: tauri::State<'_, Data>) -> Result<Vec<store::Job>, &'static str> {
    store::open(&data.0.join("library.sqlite"))
        .and_then(|db| store::jobs(&db))
        .map_err(|_| STORAGE)
}

fn check(source: &mut Source, data: &Path) -> Result<(), &'static str> {
    match source {
        Source::Youtube(url) => *url = youtube::canonical(url)?,
        Source::Mic(path)
            if path.parent() != Some(data.join("recordings").as_path())
                || path
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .is_none_or(|s| uuid::Uuid::parse_str(s).is_err()) =>
        {
            return Err("Record the audio again.");
        }
        _ => (),
    }
    Ok(())
}

#[tauri::command]
pub fn enqueue(
    app: tauri::AppHandle,
    note: Option<notes::Snapshot>,
    data: tauri::State<'_, Data>,
    queue: tauri::State<'_, Queue>,
    mut sources: Vec<Source>,
    course: String,
    tags: Vec<String>,
    model: Model,
) -> Result<(), &'static str> {
    let tags: Vec<_> = tags
        .iter()
        .map(|t| t.trim().to_owned())
        .filter(|t| !t.is_empty())
        .collect();
    if sources.is_empty() || course.trim().is_empty() || tags.is_empty() {
        return Err("Select a source and enter a course and at least one tag.");
    }
    for source in &mut sources {
        check(source, &data.0)?;
    }
    let mut db = store::open(&data.0.join("library.sqlite")).map_err(|_| STORAGE)?;
    if let Some(snapshot) = &note {
        snapshot.validate(&db, &Keychain::for_app(&app))?;
    }
    store::enqueue(
        &mut db,
        &sources,
        course.trim(),
        &tags,
        model,
        note.as_ref(),
    )
    .map_err(|_| STORAGE)?;
    queue.wake.send(()).map_err(|_| STORAGE)
}

#[tauri::command]
pub fn retry_job(
    data: tauri::State<'_, Data>,
    queue: tauri::State<'_, Queue>,
    id: String,
    attempt: i64,
    mut replacement: Option<Source>,
    model: Model,
) -> Result<(), &'static str> {
    if let Some(source) = &mut replacement {
        check(source, &data.0)?;
    }
    let db = store::open(&data.0.join("library.sqlite")).map_err(|_| STORAGE)?;
    if !store::retry(&db, &id, attempt, replacement.as_ref(), model).map_err(|_| STORAGE)? {
        return Err("The job changed. Check its current status.");
    }
    queue.wake.send(()).map_err(|_| STORAGE)
}
