use crate::{
    Data,
    media::STORAGE,
    providers::{self, Keychain},
    queue::Queue,
    store,
};
use rusqlite::{Connection, OptionalExtension, Result, Row, params};
use serde::{Deserialize, Serialize};

const UNAVAILABLE: &str = "Transcript unavailable. Select another transcript.";

#[derive(Serialize, Deserialize)]
pub struct Snapshot {
    pub provider: String,
    pub model: String,
    #[serde(default = "legacy_output_limit")]
    pub output_limit: u32,
    pub name: String,
    pub body: String,
    pub instruction: String,
}

fn legacy_output_limit() -> u32 {
    4096
}

impl Snapshot {
    pub fn validate(
        &self,
        db: &Connection,
        keys: &Keychain,
    ) -> std::result::Result<(), &'static str> {
        let profile = providers::read(db, keys, None)?;
        if !profile.configured {
            return Err("Add an API key in Provider settings.");
        }
        if profile.name != self.provider
            || profile.model != self.model
            || profile.output_limit != self.output_limit
            || !providers::valid_model(&self.model)
            || !db
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM prompts WHERE name=?1 AND body=?2)",
                    params![self.name, self.body],
                    |r| r.get::<_, bool>(0),
                )
                .map_err(|_| STORAGE)?
        {
            return Err("Settings changed. Reopen the form and check the options.");
        }
        Ok(())
    }

    pub fn save(&self, db: &Connection, id: &str, record: Option<&str>) -> Result<()> {
        db.execute(
            "INSERT INTO notes(job,record,snapshot,standalone) VALUES(?1,?2,?3,?2 IS NOT NULL)",
            params![
                id,
                record,
                serde_json::to_string(self).map_err(|_| rusqlite::Error::InvalidQuery)?
            ],
        )?;
        Ok(())
    }
}

fn submit(db: &mut Connection, record: &str, note: &Snapshot) -> Result<()> {
    let tx = db.transaction()?;
    if store::transcript(&tx, record)?.trim().is_empty() {
        return Err(rusqlite::Error::InvalidQuery);
    }
    let id = uuid::Uuid::new_v4().to_string();
    tx.execute(
        "INSERT INTO jobs(id,name,course,tags,status,stage)
        SELECT ?1,name,course,tags,'queued','generate' FROM jobs WHERE id=?2",
        params![id, record],
    )?;
    note.save(&tx, &id, Some(record))?;
    tx.commit()
}

#[tauri::command]
pub fn create_note(
    app: tauri::AppHandle,
    data: tauri::State<'_, Data>,
    queue: tauri::State<'_, Queue>,
    id: String,
    note: Snapshot,
) -> std::result::Result<(), &'static str> {
    let mut db = store::open(&data.0.join("library.sqlite")).map_err(|_| STORAGE)?;
    note.validate(&db, &Keychain::for_app(&app))?;
    submit(&mut db, &id, &note).map_err(|e| {
        if matches!(e, rusqlite::Error::InvalidQuery) {
            UNAVAILABLE
        } else {
            STORAGE
        }
    })?;
    queue.wake.send(()).map_err(|_| STORAGE)
}

#[derive(Serialize)]
pub struct Note {
    id: String,
    record: Option<String>,
    title: String,
    snapshot: Snapshot,
    pub(crate) body: String,
    pub(crate) document: Option<crate::document::Document>,
    created: i64,
}

#[cfg(test)]
fn list(db: &Connection) -> Result<Vec<Note>> {
    db.prepare(&format!(
        "{NOTE_QUERY} ORDER BY n.created DESC,n.rowid DESC"
    ))?
    .query_map([], read_note)?
    .collect()
}

const NOTE_QUERY: &str = "SELECT n.job,r.id,j.name,n.snapshot,n.body,n.created FROM notes n
    JOIN jobs j ON j.id=n.job LEFT JOIN records r ON r.id=n.record WHERE n.body IS NOT NULL";

fn read_note(row: &Row<'_>) -> Result<Note> {
    Ok(Note {
        id: row.get(0)?,
        record: row.get(1)?,
        title: row.get(2)?,
        snapshot: serde_json::from_str(&row.get::<_, String>(3)?)
            .map_err(|_| rusqlite::Error::InvalidQuery)?,
        body: row.get(4)?,
        document: None,
        created: row.get(5)?,
    })
}

pub fn detail(db: &Connection, id: &str) -> Result<Option<Note>> {
    db.query_row(&format!("{NOTE_QUERY} AND n.job=?1"), [id], read_note)
        .optional()
}

pub struct Attempt {
    id: String,
    attempt: i64,
}

pub fn claim(db: &Connection) -> Result<Option<Attempt>> {
    db.query_row(
        "UPDATE jobs SET status='running' WHERE rowid=(
        SELECT rowid FROM jobs WHERE status='queued' AND stage='generate' ORDER BY rowid LIMIT 1)
        RETURNING id,attempt",
        [],
        |r| {
            Ok(Attempt {
                id: r.get(0)?,
                attempt: r.get(1)?,
            })
        },
    )
    .optional()
}

pub fn process(
    db: &mut Connection,
    work: &Attempt,
    send: impl FnOnce(&Snapshot, &str) -> std::result::Result<String, &'static str>,
) -> Result<()> {
    let (record,json): (Option<String>,String) = db.query_row(
        "SELECT record,snapshot FROM notes JOIN jobs ON job=id WHERE job=?1 AND attempt=?2 AND status='running'",
        params![work.id,work.attempt], |r| Ok((r.get(0)?,r.get(1)?)))?;
    let result = (|| {
        let id = record.as_deref().ok_or(UNAVAILABLE)?;
        let text = store::transcript(db, id).map_err(|_| UNAVAILABLE)?;
        if text.trim().is_empty() {
            return Err(UNAVAILABLE);
        }
        let snapshot = serde_json::from_str(&json).map_err(|_| STORAGE)?;
        let body = send(&snapshot, &text)?;
        if body.trim().is_empty() {
            return Err("The provider returned an empty response.");
        }
        Ok(body)
    })();
    let tx = db.transaction()?;
    let changed = tx.execute(
        "UPDATE jobs SET status='complete',error=NULL
        WHERE id=?1 AND attempt=?2 AND status='running' AND stage='generate'",
        params![work.id, work.attempt],
    )?;
    if changed == 0 {
        return Ok(());
    }
    let error = match result {
        Ok(body) if tx.execute("UPDATE notes SET body=?1,created=unixepoch()
            WHERE job=?2 AND record=?3 AND body IS NULL AND EXISTS(SELECT 1 FROM records WHERE id=?3)",
            params![body,work.id,record])? == 1 => None,
        Ok(_) => Some(UNAVAILABLE),
        Err(error) => Some(error),
    };
    if let Some(error) = error {
        tx.execute(
            "UPDATE jobs SET status='failed',error=?1 WHERE id=?2",
            params![error, work.id],
        )?;
    }
    tx.commit()
}

fn retry(db: &Connection, id: &str, attempt: i64) -> Result<bool> {
    let tx = db.unchecked_transaction()?;
    let changed = tx.execute("UPDATE jobs SET status='queued',error=NULL,attempt=attempt+1
        WHERE id=?1 AND attempt=?2 AND stage='generate' AND status IN ('failed','interrupted')
        AND EXISTS(SELECT 1 FROM notes n JOIN records r ON n.record=r.id WHERE n.job=?1 AND n.body IS NULL)",
        params![id,attempt])? == 1;
    if changed {
        tx.execute("UPDATE notes SET snapshot=json_set(snapshot,'$.output_limit',
            (SELECT output_limit FROM providers WHERE name=json_extract(notes.snapshot,'$.provider')))
            WHERE job=?1 AND EXISTS(SELECT 1 FROM providers WHERE name=json_extract(notes.snapshot,'$.provider'))",
            [id])?;
    }
    tx.commit()?;
    Ok(changed)
}

#[tauri::command]
pub fn retry_note(
    data: tauri::State<'_, Data>,
    queue: tauri::State<'_, Queue>,
    id: String,
    attempt: i64,
) -> std::result::Result<(), &'static str> {
    let db = store::open(&data.0.join("library.sqlite")).map_err(|_| STORAGE)?;
    if !retry(&db, &id, attempt).map_err(|_| STORAGE)? {
        return Err("The job changed or its source was deleted.");
    }
    queue.wake.send(()).map_err(|_| STORAGE)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn example() -> Snapshot {
        Snapshot {
            provider: "AITUNNEL".into(),
            model: "deepseek-v4.1-flash".into(),
            output_limit: 16384,
            name: "Example".into(),
            body: "Summarize".into(),
            instruction: "In English".into(),
        }
    }
    fn seed(db: &Connection) {
        db.execute_batch("INSERT INTO jobs(id,name,course,tags,status,stage) VALUES('a','title','test','[]','complete','recognize');
            INSERT INTO records(id,language) VALUES('a','en');
            INSERT INTO segments VALUES('a',0,0,20,'Example speech');").unwrap();
    }
    #[test]
    fn snapshots_survive_restart_and_deletion() -> Result<()> {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("db");
        let mut db = store::open(&path)?;
        seed(&db);
        assert!(submit(&mut db, "missing", &example()).is_err());
        db.execute(
            "INSERT INTO prompts VALUES('example','Example','Summarize')",
            [],
        )?;
        for _ in 0..3 {
            submit(&mut db, "a", &example())?;
        }
        db.execute("UPDATE prompts SET body='Changed' WHERE id='example'", [])?;
        for output in ["first", "second", "  "] {
            let job = claim(&db)?.unwrap();
            process(&mut db, &job, |s, t| {
                assert_eq!(t, "Example speech");
                assert_eq!(s.body, "Summarize");
                Ok(output.into())
            })?;
        }
        drop(db);
        let db = store::open(&path)?;
        let saved = list(&db)?;
        assert_eq!(saved.len(), 2);
        assert_eq!(saved[0].body, "second");
        assert_eq!(saved[1].snapshot.instruction, "In English");
        assert_eq!(saved[0].record.as_deref(), Some("a"));
        db.execute("DELETE FROM records WHERE id='a'", [])?;
        let detached = list(&db)?;
        assert!(
            detached
                .iter()
                .all(|n| n.record.is_none() && n.title == "title")
        );
        assert_eq!(detached[1].body, "first");
        Ok(())
    }
    #[test]
    fn only_opt_in_after_speech_commit() -> Result<()> {
        use crate::{
            media::Source,
            model::Model,
            store::{Offsets, Segment},
        };
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("db");
        let mut db = store::open(&path)?;
        let worker = store::open(&path)?;
        let inputs = [
            Source::File("1.wav".into()),
            Source::Mic("2.m4a".into()),
            Source::Youtube("video".into()),
        ];
        for combined in [false, true] {
            store::enqueue(
                &mut db,
                &inputs,
                "course",
                &[],
                Model::Small,
                combined.then_some(&example()),
            )?;
            for i in 0..3 {
                let work = store::claim(&db)?.unwrap();
                assert!(claim(&worker)?.is_none());
                store::stage(&db, &work, "recognize", None)?;
                assert!(store::complete(&mut db, &work, "en", &[]).is_err());
                assert!(claim(&worker)?.is_none());
                store::complete(
                    &mut db,
                    &work,
                    "en",
                    &[Segment {
                        offsets: Offsets { from: 0, to: 10 },
                        text: "speech".into(),
                    }],
                )?;
                let next = claim(&worker)?;
                assert_eq!(next.is_some(), combined);
                if let Some(job) = next {
                    assert_eq!(job.id, work.id);
                    process(&mut db, &job, |s, t| {
                        assert_eq!(s.provider, "AITUNNEL");
                        assert_eq!(s.body, example().body);
                        assert_eq!(s.instruction, example().instruction);
                        assert_eq!(t, "speech");
                        if i == 0 {
                            Err("offline")
                        } else {
                            Ok("ok".into())
                        }
                    })?;
                }
            }
        }
        assert_eq!(store::library(&db)?.len(), 6);
        assert_eq!(list(&db)?.len(), 2);
        Ok(())
    }
    #[test]
    #[ignore = "Real Keychain and one billable AITUNNEL request with synthetic speech only"]
    fn aitunnel_synthetic_note() -> Result<()> {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("db");
        let mut db = store::open(&path)?;
        seed(&db);
        submit(&mut db, "a", &example())?;
        let work = claim(&db)?.unwrap();
        let keys = providers::probe_keys();
        process(&mut db, &work, |note, text| {
            assert_eq!(text, "Example speech");
            crate::cloud::generate(&keys, note, text)
        })?;
        let error: Option<String> =
            db.query_row("SELECT error FROM jobs WHERE id=?1", [work.id], |r| {
                r.get(0)
            })?;
        if let Some(message) = error {
            panic!("{message}");
        }
        drop(db);
        let reopened = store::open(&path)?;
        let saved = list(&reopened)?;
        assert_eq!(saved.len(), 1);
        assert_eq!(saved[0].record.as_deref(), Some("a"));
        assert_eq!(saved[0].snapshot.model, example().model);
        assert!(!saved[0].body.trim().is_empty());
        // Optional fixture for reopening the real response in an isolated app.
        if std::env::var_os("REELTEXT_KEEP_SYNTHETIC_DB").is_some() {
            println!("Synthetic database: {}", dir.keep().join("db").display());
        }
        Ok(())
    }

    #[test]
    fn corrected_key_reuses_checkpoint() -> Result<()> {
        let mut db = store::open(std::path::Path::new(":memory:"))?;
        seed(&db);
        submit(&mut db, "a", &example())?;
        let first = claim(&db)?.unwrap();
        process(&mut db, &first, |n, t| {
            crate::cloud::mock_completion(n, t, b"rejected")
        })?;
        let jobs = serde_json::to_value(store::jobs(&db)?).unwrap();
        assert!(jobs[0]["error"].as_str().unwrap().contains("401"));
        assert_eq!(jobs[0]["record"], "a");
        assert!(jobs[0]["standalone"].as_bool().unwrap());
        db.execute("UPDATE providers SET output_limit=32768 WHERE name='AITUNNEL'", [])?;
        assert!(retry(&db, &first.id, 1)?);
        assert!(store::claim(&db)?.is_none());
        let next = claim(&db)?.unwrap();
        process(&mut db, &next, |n, t| {
            assert_eq!(n.output_limit, 32768);
            crate::cloud::mock_completion(n, t, b"corrected")
        })?;
        assert_eq!(list(&db)?[0].body, "saved");
        assert_eq!(list(&db)?[0].snapshot.output_limit, 32768);
        Ok(())
    }

    #[test]
    fn concurrent_retry_and_late_reply_after_restart() -> Result<()> {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("db");
        let mut db = store::open(&path)?;
        seed(&db);
        submit(&mut db, "a", &example())?;
        let first = claim(&db)?.unwrap();
        process(&mut db, &first, |_, _| Err("HTTP 401"))?;
        let barrier = std::sync::Barrier::new(2);
        let clicked = || {
            let conn = store::open(&path).unwrap();
            barrier.wait();
            retry(&conn, &first.id, 1).unwrap()
        };
        std::thread::scope(|s| {
            let a = s.spawn(clicked);
            let b = s.spawn(clicked);
            assert_ne!(a.join().unwrap(), b.join().unwrap());
        });
        let second = claim(&db)?.unwrap();
        assert_eq!(second.attempt, 2);
        process(&mut db, &second, |_, _| {
            let other = store::open(&path).unwrap();
            store::recover(&other).unwrap();
            assert!(claim(&other).unwrap().is_none());
            assert!(retry(&other, &second.id, 2).unwrap());
            Ok("late".into())
        })?;
        assert!(list(&db)?.is_empty());
        assert!(store::claim(&db)?.is_none());
        let next = claim(&db)?.unwrap();
        process(&mut db, &next, |_, text| {
            assert_eq!(text, "Example speech");
            Ok("correct".into())
        })?;
        assert!(!retry(&db, &first.id, 3)?);
        assert!(claim(&db)?.is_none());
        assert_eq!(list(&db)?.len(), 1);
        assert_eq!(list(&db)?[0].body, "correct");
        submit(&mut db, "a", &example())?;
        let last = claim(&db)?.unwrap();
        process(&mut db, &last, |_, _| {
            store::open(&path)
                .unwrap()
                .execute("DELETE FROM records", [])
                .unwrap();
            Ok("deleted".into())
        })?;
        assert_eq!(list(&db)?.len(), 1);
        assert!(!retry(&db, &last.id, 1)?);
        Ok(())
    }

    #[test]
    #[ignore = "Uses packaged helpers, installed small and synthetic fixtures under REELTEXT_FIXTURES"]
    fn offline_recovery() -> Result<()> {
        use crate::{
            media::{Pipeline, Source},
            model::Model,
        };
        use std::{fs, path::PathBuf};
        let fixtures = PathBuf::from(std::env::var_os("REELTEXT_FIXTURES").unwrap());
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("db");
        let pipeline = Pipeline {
            data: dir.path().into(),
            helpers: PathBuf::from(std::env::var_os("REELTEXT_HELPERS").unwrap()),
        };
        fs::create_dir(dir.path().join("scratch")).unwrap();
        std::os::unix::fs::symlink(
            PathBuf::from(std::env::var_os("HOME").unwrap())
                .join("Library/Application Support/com.reeltext.desktop/ggml-small.bin"),
            dir.path().join(Model::Small.file()),
        )
        .unwrap();
        let mut db = store::open(&path)?;
        for (file, lang) in [("en.m4a", "en"), ("silence.wav", ""), ("ru.m4a", "ru")] {
            let input = dir.path().join(file);
            fs::copy(fixtures.join(file), &input).unwrap();
            store::enqueue(
                &mut db,
                &[Source::File(input.clone())],
                "QA",
                &[],
                Model::Small,
                None,
            )?;
            let work = store::claim(&db)?.unwrap();
            pipeline.process(&mut db, &work, || {})?;
            fs::remove_file(input).unwrap();
            assert!(claim(&db)?.is_none());
            let text = store::transcript(&db, &work.id)?;
            if lang.is_empty() {
                assert!(text.is_empty());
                continue;
            }
            assert!(!text.is_empty());
            assert_eq!(store::library(&db)?[0].language, lang);
            let count: i64 = db.query_row(
                "SELECT count(*) FROM segments WHERE record_id=?1",
                [work.id],
                |r| r.get(0),
            )?;
            println!("{lang} {count} segments");
        }
        assert_eq!(store::library(&db)?.len(), 2);
        let record = &store::library(&db)?[0].id;
        let original = store::transcript(&db, record)?;
        let media = dir.path().join("combined.m4a");
        fs::copy(fixtures.join("ru.m4a"), &media).unwrap();
        store::enqueue(
            &mut db,
            &[Source::File(media.clone())],
            "QA",
            &[],
            Model::Small,
            Some(&example()),
        )?;
        let work = store::claim(&db)?.unwrap();
        pipeline.process(&mut db, &work, || {})?;
        assert_eq!(store::transcript(&db, &work.id)?, original);
        let first = claim(&db)?.unwrap();
        process(&mut db, &first, |_, _| Err("HTTP 401"))?;
        fs::remove_file(media).unwrap();
        drop(db);
        let mut db = store::open(&path)?;
        store::recover(&db)?;
        assert!(retry(&db, &first.id, 1)?);
        assert!(store::claim(&db)?.is_none());
        let next = claim(&db)?.unwrap();
        process(&mut db, &next, |_, text| {
            assert_eq!(text, original);
            Ok("summary".into())
        })?;
        let saved = list(&db)?;
        assert_eq!(saved.len(), 1);
        assert_eq!(saved[0].record.as_deref(), Some(work.id.as_str()));
        assert_eq!(store::library(&db)?.len(), 3);
        Ok(())
    }
}
