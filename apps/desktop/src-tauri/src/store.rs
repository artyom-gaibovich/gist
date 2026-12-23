use crate::{media::Source, model::Model};
use rusqlite::{Connection, OptionalExtension, Result, Row, params};
use serde::{Deserialize, Serialize};
use std::path::Path;
use uuid::Uuid;

#[derive(Deserialize)]
pub struct Segment {
    pub offsets: Offsets,
    pub text: String,
}

#[derive(Deserialize)]
pub struct Offsets {
    pub from: i64,
    pub to: i64,
}

#[derive(Serialize)]
pub struct Record {
    pub id: String,
    pub name: String,
    pub course: String,
    pub tags: Vec<String>,
    pub language: String,
    pub created: i64,
}

pub(crate) const FACTORY: [(&str, &str, &str); 3] = [
    (
        "summary",
        "Summary",
        "Summarize the recording, including key takeaways and examples. Use only information from the transcript.",
    ),
    (
        "lecture",
        "Lecture notes",
        "Organize the material by topic. Explain key concepts and include examples from the recording.",
    ),
    (
        "actions",
        "Action plan",
        "List practical steps and explain how to verify the result of each one.",
    ),
];
pub(crate) const GUIDANCE: &str = " Use Markdown when helpful. Use fenced code blocks with a language tag for code. Delimit inline math with \\( and \\) and display math with \\[ and \\].";

fn upgrade_prompts(db: &Connection) -> Result<()> {
    db.execute_batch(
        "CREATE TABLE IF NOT EXISTS data_migrations (
        name TEXT PRIMARY KEY, changed TEXT NOT NULL CHECK(json_valid(changed))
    ) STRICT;",
    )?;
    if db.query_row(
        "SELECT EXISTS(SELECT 1 FROM data_migrations WHERE name='markdown-v1')",
        [],
        |row| row.get::<_, bool>(0),
    )? {
        return Ok(());
    }
    let mut ids = Vec::new();
    for (id, name, body) in FACTORY {
        if db.execute("UPDATE prompts SET body=?4 WHERE id=?1 AND name=?2 COLLATE BINARY AND body=?3 COLLATE BINARY",
            params![id,name,body,format!("{body}{GUIDANCE}")])?==1 {ids.push(id);}
    }
    db.execute(
        "INSERT INTO data_migrations VALUES('markdown-v1',?1)",
        [encode(&ids)?],
    )?;
    Ok(())
}

pub fn open(path: &Path) -> Result<Connection> {
    let mut db = Connection::open(path)?;
    db.execute_batch("PRAGMA foreign_keys=ON")?;
    let tx = db.transaction()?;
    let version = tx.query_row("PRAGMA user_version", [], |row| row.get::<_, i64>(0))?;
    match version {
        0 => tx.execute_batch(
            "CREATE TABLE jobs (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, course TEXT NOT NULL, tags TEXT NOT NULL,
                stage TEXT NOT NULL, status TEXT NOT NULL, error TEXT,
                created INTEGER NOT NULL DEFAULT (unixepoch())
            ) STRICT;
            CREATE TABLE records (
                id TEXT PRIMARY KEY REFERENCES jobs(id), language TEXT NOT NULL,
                created INTEGER NOT NULL DEFAULT (unixepoch())
            ) STRICT;
            CREATE TABLE segments (
                record_id TEXT NOT NULL REFERENCES records(id) ON DELETE CASCADE,
                position INTEGER NOT NULL, start_ms INTEGER NOT NULL CHECK(start_ms >= 0),
                end_ms INTEGER NOT NULL CHECK(end_ms > start_ms), text TEXT NOT NULL,
                PRIMARY KEY(record_id, position)
            ) STRICT;
            PRAGMA user_version=1;",
        )?,
        1..=5 => (),
        _ => return Err(rusqlite::Error::InvalidQuery),
    }
    if version < 2 {
        tx.execute_batch(
            "ALTER TABLE jobs ADD COLUMN source TEXT;
            ALTER TABLE jobs ADD COLUMN model TEXT NOT NULL DEFAULT 'small';
            ALTER TABLE jobs ADD COLUMN attempt INTEGER NOT NULL DEFAULT 1;
            CREATE INDEX jobs_status ON jobs(status);
            PRAGMA user_version=2;",
        )?;
    }
    if version < 3 {
        tx.execute_batch(
            "CREATE TABLE providers (
                name TEXT PRIMARY KEY, model TEXT NOT NULL CHECK(length(trim(model)) > 0)
            ) STRICT;
            INSERT INTO providers VALUES ('AITUNNEL','deepseek-v4-pro'),
                ('OpenAI','gpt-4.1-mini'), ('Anthropic','claude-sonnet-4-5');
            CREATE TABLE preferences (
                id INTEGER PRIMARY KEY CHECK(id=1), provider TEXT NOT NULL REFERENCES providers(name)
            ) STRICT;
            INSERT INTO preferences VALUES (1,'AITUNNEL');
            PRAGMA user_version=3;",
        )?;
    }
    if version < 4 {
        tx.execute_batch(
            "CREATE TABLE prompts (
                id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL CHECK(length(trim(name))>0),
                body TEXT NOT NULL CHECK(length(trim(body))>0)
            ) STRICT;
            INSERT INTO prompts VALUES
                ('summary','Summary','Summarize the recording, including key takeaways and examples. Use only information from the transcript.'),
                ('lecture','Lecture notes','Organize the material by topic. Explain key concepts and include examples from the recording.'),
                ('actions','Action plan','List practical steps and explain how to verify the result of each one.');
            CREATE TABLE default_prompt (
                id INTEGER PRIMARY KEY CHECK(id=1), prompt TEXT NOT NULL REFERENCES prompts(id)
            ) STRICT;
            INSERT INTO default_prompt VALUES (1,'summary');
            PRAGMA user_version=4;",
        )?;
    }
    if version < 5 {
        tx.execute_batch(
            "ALTER TABLE providers ADD COLUMN output_limit INTEGER NOT NULL DEFAULT 16384
                CHECK(output_limit BETWEEN 1 AND 4294967295);
            PRAGMA user_version=5;",
        )?;
    }
    // Additive extension for existing v4 libraries. A pending request has no output.
    tx.execute_batch(
        "CREATE TABLE IF NOT EXISTS notes (
        job TEXT PRIMARY KEY REFERENCES jobs(id),
        record TEXT REFERENCES records(id) ON DELETE SET NULL,
        standalone INTEGER NOT NULL,
        snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),
        body TEXT CHECK(length(trim(body))>0),
        created INTEGER
    ) STRICT;
    CREATE INDEX IF NOT EXISTS notes_record ON notes(record);",
    )?;
    upgrade_prompts(&tx)?;
    tx.commit()?;
    Ok(db)
}

#[derive(Serialize)]
pub struct Job {
    id: String,
    name: String,
    course: String,
    tags: Vec<String>,
    model: String,
    stage: String,
    status: String,
    error: Option<String>,
    kind: String,
    missing: bool,
    record: Option<String>,
    note: Option<String>,
    destination: Option<String>,
    standalone: bool,
    attempt: i64,
    created: i64,
}

pub struct Work {
    pub id: String,
    pub source: Source,
    pub model: Model,
    pub attempt: i64,
}

fn encode<T: Serialize>(value: &T) -> Result<String> {
    serde_json::to_string(value).map_err(|_| rusqlite::Error::InvalidQuery)
}

fn decode<T: serde::de::DeserializeOwned>(s: String) -> Result<T> {
    serde_json::from_str(&s).map_err(|_| rusqlite::Error::InvalidQuery)
}

#[cfg(test)]
pub fn jobs(db: &Connection) -> Result<Vec<Job>> {
    db.prepare(&format!("{JOB_QUERY} ORDER BY j.rowid DESC"))?
        .query_map([], |row| read_job(row).map(JobSource::resolve))?
        .collect()
}

const JOB_QUERY: &str =
    "SELECT j.id,j.name,j.course,j.tags,j.model,j.stage,j.status,j.error,j.source,j.attempt,j.created,r.id,
            json_extract(snapshot,'$.provider') || ' · ' || json_extract(snapshot,'$.model'),
            coalesce(n.standalone,0), CASE WHEN n.body IS NOT NULL THEN n.job END
     FROM jobs j LEFT JOIN notes n ON n.job=j.id
     LEFT JOIN records r ON r.id=CASE WHEN n.job IS NULL THEN j.id ELSE n.record END";

pub struct JobSource {
    job: Job,
    source: Option<Source>,
}

impl JobSource {
    pub fn resolve(mut self) -> Job {
        let (kind, missing) = match self.source {
            Some(Source::Youtube(_)) => ("youtube", false),
            Some(Source::Mic(path)) => ("mic", !path.is_file()),
            Some(Source::File(path)) => ("file", !path.is_file()),
            None => ("file", true),
        };
        self.job.kind = kind.into();
        self.job.missing = missing;
        self.job
    }
}

fn read_job(row: &Row<'_>) -> Result<JobSource> {
    let source = row.get::<_, Option<String>>(8)?.map(decode).transpose()?;
    Ok(JobSource {
        source,
        job: Job {
            id: row.get(0)?,
            name: row.get(1)?,
            course: row.get(2)?,
            tags: decode(row.get(3)?).unwrap_or_default(),
            model: row.get(4)?,
            stage: row.get(5)?,
            status: row.get(6)?,
            error: row.get(7)?,
            kind: String::new(),
            missing: false,
            attempt: row.get(9)?,
            created: row.get(10)?,
            record: row.get(11)?,
            destination: row.get(12)?,
            standalone: row.get(13)?,
            note: row.get(14)?,
        },
    })
}

pub fn job_sources(db: &Connection, ids: &[String]) -> Result<Vec<JobSource>> {
    let mut statement = db.prepare(&format!("{JOB_QUERY} WHERE j.id=?1"))?;
    ids.iter()
        .map(|id| statement.query_row([id], read_job))
        .collect()
}

fn first_step(source: &Source) -> &'static str {
    if matches!(source, Source::Youtube(_)) {
        "retrieve"
    } else {
        "prepare"
    }
}

pub fn enqueue(
    db: &mut Connection,
    sources: &[Source],
    course: &str,
    tags: &[String],
    model: Model,
    note: Option<&crate::notes::Snapshot>,
) -> Result<()> {
    let tx = db.transaction()?;
    for source in sources {
        let id = Uuid::new_v4().to_string();
        tx.execute(
            "INSERT INTO jobs(id,name,course,tags,stage,status,source,model)
            VALUES (?1,CASE WHEN json_type(?6,'$.mic') IS NOT NULL
              THEN ?2 || strftime(' · %d.%m.%Y %H:%M:%S','now','localtime') ELSE ?2 END,
              ?3,?4,?5,'queued',?6,json_extract(?7,'$'))",
            params![
                id,
                source.name(),
                course,
                encode(&tags)?,
                first_step(source),
                encode(source)?,
                encode(&model)?
            ],
        )?;
        if let Some(snapshot) = note {
            snapshot.save(&tx, &id, None)?;
        }
    }
    tx.commit()
}

pub fn recover(db: &Connection) -> Result<()> {
    db.execute(
        "UPDATE jobs SET status='interrupted',error='Processing was interrupted. Retry the job.'
        WHERE status='running'",
        [],
    )?;
    Ok(())
}

pub fn claim(db: &Connection) -> Result<Option<Work>> {
    use rusqlite::OptionalExtension;
    db.query_row(
        "UPDATE jobs SET status='running' WHERE rowid=(
        SELECT rowid FROM jobs WHERE status='queued' AND stage!='generate' ORDER BY rowid LIMIT 1)
        RETURNING id,source,json_quote(model),attempt",
        [],
        |row| {
            Ok(Work {
                id: row.get(0)?,
                source: decode(row.get(1)?)?,
                model: decode(row.get(2)?)?,
                attempt: row.get(3)?,
            })
        },
    )
    .optional()
}

pub fn retry(
    db: &Connection,
    id: &str,
    attempt: i64,
    source: Option<&Source>,
    model: Model,
) -> Result<bool> {
    let encoded = source.map(encode).transpose()?;
    Ok(db.execute("UPDATE jobs SET status='queued',error=NULL,attempt=attempt+1,
        name=coalesce(?4,name),source=coalesce(?3,source),model=json_extract(?5,'$'),
        stage=CASE WHEN json_type(coalesce(?3,source),'$.youtube') IS NULL THEN 'prepare' ELSE 'retrieve' END
        WHERE id=?1 AND attempt=?2 AND stage!='generate' AND status IN ('failed','interrupted') AND coalesce(?3,source) IS NOT NULL",
        params![id,attempt,encoded,source.map(Source::name),encode(&model)?])?==1)
}

pub fn stage(db: &Connection, work: &Work, step: &str, name: Option<&str>) -> Result<()> {
    if db.execute(
        "UPDATE jobs SET stage=?3,name=coalesce(?4,name)
        WHERE id=?1 AND attempt=?2 AND status='running'",
        params![work.id, work.attempt, step, name],
    )? != 1
    {
        return Err(rusqlite::Error::InvalidQuery);
    }
    Ok(())
}

pub fn fail(db: &Connection, work: &Work, error: &str) -> Result<()> {
    db.execute(
        "UPDATE jobs SET status='failed',error=?3 WHERE id=?1 AND attempt=?2 AND status='running'",
        params![work.id, work.attempt, error],
    )?;
    Ok(())
}

pub fn complete(
    db: &mut Connection,
    work: &Work,
    language: &str,
    speech: &[Segment],
) -> Result<()> {
    let id = &work.id;
    let tx = db.transaction()?;
    if speech.is_empty()
        || tx.execute(
            "UPDATE jobs SET status='complete',
            source=CASE WHEN json_type(source,'$.youtube') IS NOT NULL THEN source ELSE NULL END
         WHERE id=?1 AND attempt=?2 AND stage='recognize' AND status='running'",
            params![id, work.attempt],
        )? != 1
    {
        return Err(rusqlite::Error::InvalidQuery);
    }
    tx.execute(
        "INSERT INTO records(id,language) VALUES (?1,?2)",
        [id, language],
    )?;
    let mut previous = 0;
    for (position, segment) in speech.iter().enumerate() {
        let Offsets { from, to } = segment.offsets;
        let text = segment.text.trim();
        if from < previous || text.is_empty() {
            return Err(rusqlite::Error::InvalidQuery);
        }
        tx.execute(
            "INSERT INTO segments VALUES (?1,?2,?3,?4,?5)",
            params![id, position, from, to, text],
        )?;
        previous = to;
    }
    if tx.execute("UPDATE notes SET record=?1 WHERE job=?1", [id])? == 1 {
        tx.execute(
            "UPDATE jobs SET status='queued',stage='generate' WHERE id=?1",
            [id],
        )?;
    }
    tx.commit()
}

#[cfg(test)]
pub fn library(db: &Connection) -> Result<Vec<Record>> {
    db.prepare(&format!(
        "{RECORD_QUERY} ORDER BY r.created DESC,r.rowid DESC"
    ))?
    .query_map([], read_record)?
    .collect()
}

const RECORD_QUERY: &str = "SELECT r.id,j.name,j.course,j.tags,r.language,r.created
                            FROM records r JOIN jobs j ON j.id=r.id";

fn read_record(row: &Row<'_>) -> Result<Record> {
    Ok(Record {
        id: row.get(0)?,
        name: row.get(1)?,
        course: row.get(2)?,
        tags: decode(row.get(3)?).unwrap_or_default(),
        language: row.get(4)?,
        created: row.get(5)?,
    })
}

pub fn record(db: &Connection, id: &str) -> Result<Option<Record>> {
    db.query_row(&format!("{RECORD_QUERY} WHERE r.id=?1"), [id], read_record)
        .optional()
}

pub fn transcript(db: &Connection, id: &str) -> Result<String> {
    let mut words = Vec::new();
    if read_segments(db, id, |text| words.push(text))? {
        Ok(words.join(" "))
    } else {
        Ok(String::new())
    }
}

pub fn usable_transcript(db: &Connection, id: &str) -> Result<bool> {
    read_segments(db, id, |_| {})
}

fn read_segments(db: &Connection, id: &str, mut accept: impl FnMut(String)) -> Result<bool> {
    let mut query = db.prepare(
        "SELECT position,start_ms,end_ms,text FROM segments
                                WHERE record_id=?1 ORDER BY position",
    )?;
    let mut rows = query.query([id])?;
    let mut position = 0;
    let mut previous = 0;
    while let Some(row) = rows.next()? {
        let start: i64 = row.get(1)?;
        let end: i64 = row.get(2)?;
        let text: String = row.get(3)?;
        if row.get::<_, usize>(0)? != position
            || start < previous
            || end <= start
            || text.trim().is_empty()
        {
            return Ok(false);
        }
        accept(text);
        position += 1;
        previous = end;
    }
    Ok(position > 0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn existing_v4_library_survives_reopen_and_rollback() -> Result<()> {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("library.sqlite");
        let mut db = open(&path)?;
        db.execute_batch(
            r#"INSERT INTO jobs(id,name,course,tags,stage,status,created,attempt) VALUES
                ('combined','Lecture','CS-201','["seminar"]','generate','complete',100,2),
                ('standalone','Lecture','CS-201','[]','generate','interrupted',110,3),
                ('waiting','Field recording','CS-202','[]','prepare','queued',120,1);
             INSERT INTO records VALUES('combined','ru',101);
             INSERT INTO segments VALUES('combined',0,0,500,'Привет'),('combined',1,500,700,'archive');
             INSERT INTO prompts VALUES('custom','Seminar','Use the original language.');
             UPDATE default_prompt SET prompt='custom';
             UPDATE preferences SET provider='OpenAI';
             INSERT INTO notes VALUES
                ('combined','combined',0,'{"provider":"OpenAI","model":"m","name":"Original","body":"Frozen prompt","instruction":"Include examples"}','Saved note',105),
                ('standalone','combined',1,'{"provider":"OpenAI","model":"m","name":"Seminar","body":"Use the original language.","instruction":""}',NULL,NULL);"#,
        )?;
        let snapshot = |db: &Connection| -> Result<Vec<Vec<Vec<rusqlite::types::Value>>>> {
            [
                "jobs",
                "records",
                "segments",
                "prompts",
                "default_prompt",
                "providers",
                "preferences",
                "notes",
            ]
            .into_iter()
            .map(|table| {
                let mut query = db.prepare(&format!("SELECT * FROM {table} ORDER BY rowid"))?;
                let columns = query.column_count();
                query
                    .query_map([], |row| {
                        (0..columns).map(|column| row.get(column)).collect()
                    })?
                    .collect()
            })
            .collect()
        };
        let original = snapshot(&db)?;
        {
            let tx = db.transaction()?;
            tx.execute("UPDATE notes SET body='temporary' WHERE job='combined'", [])?;
            assert!(tx.execute("UPDATE segments SET end_ms=-1", []).is_err());
        }
        db.execute_batch("ALTER TABLE providers DROP COLUMN output_limit; PRAGMA user_version=4;")?;
        drop(db);
        for _ in 0..2 {
            let db = open(&path)?;
            assert_eq!(snapshot(&db)?, original);
            assert_eq!(
                db.query_row("PRAGMA user_version", [], |row| row.get::<_, i64>(0))?,
                5
            );
        }
        Ok(())
    }

    #[test]
    fn upgrade_v2_preserves_transcript_and_pending_queue() -> Result<()> {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("library.sqlite");
        let mut db = open(&path)?;
        // Recreate the stage 3 schema on an isolated database.
        db.execute_batch(
            "DROP TABLE default_prompt;
             DROP TABLE prompts;
             DROP TABLE preferences;
             DROP TABLE providers;
             PRAGMA user_version=2;",
        )?;
        enqueue(
            &mut db,
            &[
                Source::File("first.wav".into()),
                Source::File("next.wav".into()),
            ],
            "QA",
            &["tag".into()],
            Model::Medium,
            None,
        )?;
        let work = claim(&db)?.unwrap();
        stage(&db, &work, "recognize", None)?;
        complete(
            &mut db,
            &work,
            "en",
            &[Segment {
                offsets: Offsets { from: 0, to: 500 },
                text: "Hello".into(),
            }],
        )?;
        drop(db);

        let db = open(&path)?;
        assert_eq!(transcript(&db, &work.id)?, "Hello");
        assert_eq!(library(&db)?[0].course, "QA");
        let next = claim(&db)?.unwrap();
        assert!(matches!(next.model, Model::Medium));
        assert_ne!(next.id, work.id);
        assert_eq!(
            db.query_row("SELECT prompt FROM default_prompt", [], |r| r
                .get::<_, String>(0))?,
            "summary"
        );
        assert_eq!(
            db.query_row("SELECT provider FROM preferences", [], |r| r
                .get::<_, String>(0))?,
            "AITUNNEL"
        );
        Ok(())
    }

    #[test]
    fn unreadable_or_incomplete_rows_never_return_partial_text() -> Result<()> {
        let mut db = open(Path::new(":memory:"))?;
        enqueue(
            &mut db,
            &[Source::File("test.wav".into())],
            "TEST",
            &[],
            Model::Small,
            None,
        )?;
        let id = claim(&db)?.unwrap().id;
        db.execute("INSERT INTO records(id,language) VALUES (?1,'en')", [&id])?;
        assert!(transcript(&db, &id)?.is_empty());
        db.execute("INSERT INTO segments VALUES (?1,1,100,200,'second')", [&id])?;
        assert!(transcript(&db, &id)?.is_empty());
        db.execute("INSERT INTO segments VALUES (?1,0,0,100,'first')", [&id])?;
        assert_eq!(transcript(&db, &id)?, "first second");
        db.execute("UPDATE segments SET text=' ' WHERE position=1", [])?;
        assert!(transcript(&db, &id)?.is_empty());
        Ok(())
    }

    #[test]
    fn migrate_rollback_reopen_and_reject_downgrade() -> Result<()> {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("library.sqlite");
        let mut db = open(&path)?;
        enqueue(
            &mut db,
            &[Source::File("речь.wav".into())],
            "ИТ",
            &["тег".into()],
            Model::Small,
            None,
        )?;
        let work = claim(&db)?.unwrap();
        let id = work.id.clone();
        stage(&db, &work, "recognize", None)?;
        let mut segments = [
            Segment {
                offsets: Offsets { from: 0, to: 10 },
                text: " Один".into(),
            },
            Segment {
                offsets: Offsets { from: 10, to: 10 },
                text: " два ".into(),
            },
        ];
        assert!(complete(&mut db, &work, "ru", &segments).is_err());
        assert!(library(&db)?.is_empty());
        assert_eq!(transcript(&db, &id)?, "");
        assert_eq!(
            db.query_row("SELECT status FROM jobs", [], |row| row.get::<_, String>(0))?,
            "running"
        );
        segments[1].offsets.to = 20;
        complete(&mut db, &work, "ru", &segments)?;
        assert!(complete(&mut db, &work, "ru", &segments).is_err());
        drop(db);
        let db = open(&path)?;
        let rows = library(&db)?;
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].tags, ["тег"]);
        assert_eq!(rows[0].language, "ru");
        assert_eq!(transcript(&db, &id)?, "Один два");
        assert_eq!(
            db.query_row("SELECT status FROM jobs", [], |row| row.get::<_, String>(0))?,
            "complete"
        );
        db.execute_batch("PRAGMA user_version=999")?;
        assert!(open(&path).is_err());
        Ok(())
    }

    #[test]
    fn interrupted_batch_rejects_stale_results_and_duplicate_retry() -> Result<()> {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("library.sqlite");
        let mut db = open(&path)?;
        let inputs = [
            Source::File("missing.m4a".into()),
            Source::Youtube("https://youtu.be/jNQXAC9IVRw".into()),
        ];
        enqueue(&mut db, &inputs, "ИТ", &["тег".into()], Model::Small, None)?;
        let first = claim(&db)?.unwrap();
        stage(&db, &first, "recognize", None)?;
        drop(db);
        let mut db = open(&path)?;
        recover(&db)?;
        let rows = jobs(&db)?;
        assert_eq!(rows.len(), 2);
        assert!(rows[1].missing);
        assert_eq!(rows[1].status, "interrupted");
        assert_eq!(rows[0].status, "queued");
        let second = claim(&db)?.unwrap();
        assert_ne!(first.id, second.id);
        fail(&db, &second, "network")?;
        assert!(retry(
            &db,
            &first.id,
            1,
            Some(&Source::File("new.m4a".into())),
            Model::Medium
        )?);
        assert!(!retry(&db, &first.id, 1, None, Model::Small)?);
        let next = claim(&db)?.unwrap();
        assert!(matches!(next.model, Model::Medium));
        stage(&db, &next, "recognize", None)?;
        let speech = [Segment {
            offsets: Offsets { from: 0, to: 10 },
            text: "Привет".into(),
        }];
        assert!(complete(&mut db, &first, "ru", &speech).is_err());
        fail(&db, &first, "stale")?;
        complete(&mut db, &next, "ru", &speech)?;
        assert_eq!(transcript(&db, &first.id)?, "Привет");
        assert!(!retry(&db, &next.id, 2, None, Model::Small)?);
        assert!(retry(&db, &second.id, 1, None, Model::Small)?);
        assert_eq!(jobs(&db)?[0].stage, "retrieve");
        Ok(())
    }
}
