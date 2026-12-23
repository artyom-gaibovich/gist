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

fn submit(db: &mut Connection, record: &str, note: &Snapshot, courses: &[String]) -> Result<()> {
    let tx = db.transaction()?;
    let course: Option<String> = tx
        .query_row(
            "SELECT j.course FROM records r JOIN jobs j ON j.id=r.id WHERE r.id=?1",
            [record],
            |row| row.get(0),
        )
        .optional()?;
    if !course.is_some_and(|code| courses.is_empty() || courses.contains(&code))
        || !store::usable_transcript(&tx, record)?
    {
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
    courses: Vec<String>,
) -> std::result::Result<(), &'static str> {
    let mut db = store::open(&data.0.join("library.sqlite")).map_err(|_| STORAGE)?;
    note.validate(&db, &Keychain::for_app(&app))?;
    submit(&mut db, &id, &note, &courses).map_err(|e| {
        if matches!(e, rusqlite::Error::InvalidQuery) {
            UNAVAILABLE
        } else {
            STORAGE
        }
    })?;
    queue.wake.send(()).map_err(|_| STORAGE)
}

// Read-only projection shared by membership, summaries and the reader. A lost
// record must not remove a completed note from the unfiltered collection.
pub(crate) const COMPLETED: &str = "(SELECT n.*,n.rowid AS sequence,r.id AS live_id,
    j.name AS original_name,live.name AS live_name,
    coalesce(nullif(trim(live.course),''),nullif(trim(j.course),'')) AS course
    FROM notes n JOIN jobs j ON j.id=n.job
    LEFT JOIN records r ON r.id=n.record LEFT JOIN jobs live ON live.id=r.id
    WHERE n.body IS NOT NULL) n";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Identity {
    pub id: String,
    pub record: Option<String>,
    pub title: String,
    pub source_label: String,
    pub course: Option<String>,
}

impl Identity {
    pub fn read(row: &Row<'_>) -> Result<Self> {
        Ok(Self {
            id: row.get(0)?,
            record: row.get(1)?,
            title: row.get(2)?,
            source_label: row.get(3)?,
            course: row.get(4)?,
        })
    }
}

// Use the independent title contract when available. Never persist a fallback.
pub(crate) fn identity_columns(db: &Connection) -> Result<String> {
    let title = if db.column_exists(None, "notes", "title")? {
        "n.title"
    } else {
        "NULL"
    };
    let retained = if db.column_exists(None, "notes", "source_label")? {
        "n.source_label"
    } else {
        "NULL"
    };
    let renamed = if db.column_exists(None, "records", "display_title")? {
        "(SELECT display_title FROM records WHERE id=n.live_id)"
    } else {
        "NULL"
    };
    Ok(format!(
        "n.job,n.live_id,
        coalesce({title},json_extract(n.snapshot,'$.name') || ' · ' || n.original_name),
        coalesce({renamed},n.live_name,{retained},n.original_name),n.course"
    ))
}

#[derive(Serialize)]
pub struct Note {
    #[serde(flatten)]
    identity: Identity,
    snapshot: Snapshot,
    pub(crate) body: String,
    pub(crate) document: Option<crate::document::Document>,
    created: i64,
}

fn note_query(db: &Connection) -> Result<String> {
    Ok(format!(
        "SELECT {},n.snapshot,n.body,n.created FROM {COMPLETED}",
        identity_columns(db)?
    ))
}

#[cfg(test)]
fn list(db: &Connection) -> Result<Vec<Note>> {
    db.prepare(&format!(
        "{} ORDER BY n.created DESC,n.sequence DESC",
        note_query(db)?
    ))?
    .query_map([], read_note)?
    .collect()
}

fn read_note(row: &Row<'_>) -> Result<Note> {
    Ok(Note {
        identity: Identity::read(row)?,
        snapshot: serde_json::from_str(&row.get::<_, String>(5)?)
            .map_err(|_| rusqlite::Error::InvalidQuery)?,
        body: row.get(6)?,
        document: None,
        created: row.get(7)?,
    })
}

pub fn detail(db: &Connection, id: &str) -> Result<Option<Note>> {
    db.query_row(
        &format!("{} WHERE n.job=?1", note_query(db)?),
        [id],
        read_note,
    )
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
        assert!(submit(&mut db, "missing", &example(), &[]).is_err());
        db.execute(
            "INSERT INTO prompts VALUES('example','Example','Summarize')",
            [],
        )?;
        for _ in 0..3 {
            submit(&mut db, "a", &example(), &[])?;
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
        assert_eq!(saved[0].identity.record.as_deref(), Some("a"));
        db.execute("DELETE FROM records WHERE id='a'", [])?;
        let detached = list(&db)?;
        assert!(
            detached
                .iter()
                .all(|n| n.identity.record.is_none() && n.identity.title == "Example · title")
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
        submit(&mut db, "a", &example(), &[])?;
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
        assert_eq!(saved[0].identity.record.as_deref(), Some("a"));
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
        submit(&mut db, "a", &example(), &[])?;
        let first = claim(&db)?.unwrap();
        process(&mut db, &first, |n, t| {
            crate::cloud::mock_completion(n, t, b"rejected")
        })?;
        let jobs = serde_json::to_value(store::jobs(&db)?).unwrap();
        assert!(jobs[0]["error"].as_str().unwrap().contains("401"));
        assert_eq!(jobs[0]["record"], "a");
        assert!(jobs[0]["standalone"].as_bool().unwrap());
        db.execute(
            "UPDATE providers SET output_limit=32768 WHERE name='AITUNNEL'",
            [],
        )?;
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
        submit(&mut db, "a", &example(), &[])?;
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
        submit(&mut db, "a", &example(), &[])?;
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
        assert_eq!(saved[0].identity.record.as_deref(), Some(work.id.as_str()));
        assert_eq!(store::library(&db)?.len(), 3);
        Ok(())
    }
    #[test]
    fn enqueue_validates_source_and_scope_before_waking_generation() -> Result<()> {
        let mut db = store::open(":memory:".as_ref())?;
        seed(&db);
        db.execute_batch("INSERT INTO jobs(id,name,course,tags,status,stage) VALUES('b','title','other','[]','complete','recognize');
            INSERT INTO records(id,language) VALUES('b','en');
            INSERT INTO segments VALUES('b',0,0,20,'Wrong speech');")?;
        let courses = ["test".to_string()];
        assert!(submit(&mut db, "b", &example(), &courses).is_err());
        assert!(submit(&mut db, "gone", &example(), &courses).is_err());
        db.execute("UPDATE segments SET text=' ' WHERE record_id='a'", [])?;
        assert!(submit(&mut db, "a", &example(), &courses).is_err());
        assert!(claim(&db)?.is_none());
        assert_eq!(
            db.query_row("SELECT count(*) FROM jobs", [], |row| row
                .get::<_, usize>(0))?,
            2
        );
        assert_eq!(
            db.query_row("SELECT count(*) FROM notes", [], |row| row
                .get::<_, usize>(0))?,
            0
        );
        db.execute(
            "UPDATE segments SET text='Selected speech' WHERE record_id='a'",
            [],
        )?;
        submit(&mut db, "a", &example(), &courses)?;
        let attempt = claim(&db)?.unwrap();
        process(&mut db, &attempt, |snapshot, text| {
            assert_eq!(text, "Selected speech");
            assert_eq!(snapshot.instruction, "In English");
            Ok("Complete".to_string())
        })?;
        let note = detail(&db, &attempt.id)?.unwrap();
        assert_eq!(note.identity.record.as_deref(), Some("a"));
        assert_eq!(note.identity.course.as_deref(), Some("test"));
        assert!(claim(&db)?.is_none());
        db.execute("DELETE FROM records WHERE id='a'", [])?;
        assert!(submit(&mut db, "a", &example(), &courses).is_err());
        assert!(claim(&db)?.is_none());
        Ok(())
    }
}
