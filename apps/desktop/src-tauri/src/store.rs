use rusqlite::{Connection, Result, params};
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

pub fn open(path: &Path) -> Result<Connection> {
    let mut db = Connection::open(path)?;
    db.execute_batch("PRAGMA foreign_keys=ON")?;
    let tx = db.transaction()?;
    match tx.query_row("PRAGMA user_version", [], |row| row.get::<_, i64>(0))? {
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
        1 => (),
        _ => return Err(rusqlite::Error::InvalidQuery),
    }
    tx.commit()?;
    Ok(db)
}

pub fn start(db: &Connection, name: &str, course: &str, tags: &[String]) -> Result<String> {
    let id = Uuid::new_v4().to_string();
    db.execute(
        "INSERT INTO jobs(id,name,course,tags,stage,status)
                VALUES (?1,?2,?3,?4,'prepare','running')",
        params![id, name, course, serde_json::json!(tags).to_string()],
    )?;
    Ok(id)
}

pub fn recognizing(db: &Connection, id: &str) -> Result<()> {
    db.execute(
        "UPDATE jobs SET stage='recognize' WHERE id=?1 AND status='running'",
        [id],
    )?;
    Ok(())
}

pub fn fail(db: &Connection, id: &str, error: &str) -> Result<()> {
    db.execute(
        "UPDATE jobs SET status='failed', error=?2 WHERE id=?1 AND status='running'",
        [id, error],
    )?;
    Ok(())
}

pub fn complete(db: &mut Connection, id: &str, language: &str, speech: &[Segment]) -> Result<()> {
    let tx = db.transaction()?;
    if speech.is_empty() || tx.execute(
        "UPDATE jobs SET status='complete' WHERE id=?1 AND stage='recognize' AND status='running'", [id]
    )? != 1 {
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
    tx.commit()
}

pub fn library(db: &Connection) -> Result<Vec<Record>> {
    db.prepare(
        "SELECT r.id,j.name,j.course,j.tags,r.language,r.created
                FROM records r JOIN jobs j ON j.id=r.id ORDER BY r.created DESC,r.rowid DESC",
    )?
    .query_map([], |row| {
        Ok(Record {
            id: row.get(0)?,
            name: row.get(1)?,
            course: row.get(2)?,
            tags: serde_json::from_str(&row.get::<_, String>(3)?).unwrap_or_default(),
            language: row.get(4)?,
            created: row.get(5)?,
        })
    })?
    .collect()
}

pub fn transcript(db: &Connection, id: &str) -> Result<String> {
    let mut query = db.prepare(
        "SELECT position,start_ms,end_ms,text FROM segments
                                WHERE record_id=?1 ORDER BY position",
    )?;
    let mut rows = query.query([id])?;
    let mut words = Vec::new();
    let mut previous = 0;
    while let Some(row) = rows.next()? {
        let start: i64 = row.get(1)?;
        let end: i64 = row.get(2)?;
        let text: String = row.get(3)?;
        if row.get::<_, usize>(0)? != words.len()
            || start < previous
            || end <= start
            || text.trim().is_empty()
        {
            return Ok(String::new());
        }
        words.push(text);
        previous = end;
    }
    Ok(words.join(" "))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unreadable_or_incomplete_rows_never_return_partial_text() -> Result<()> {
        let db = open(Path::new(":memory:"))?;
        let id = start(&db, "test.wav", "TEST", &[])?;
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
        let id = start(&db, "речь.wav", "ИТ", &["тег".into()])?;
        recognizing(&db, &id)?;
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
        assert!(complete(&mut db, &id, "ru", &segments).is_err());
        assert!(library(&db)?.is_empty());
        assert_eq!(transcript(&db, &id)?, "");
        assert_eq!(
            db.query_row("SELECT status FROM jobs", [], |row| row.get::<_, String>(0))?,
            "running"
        );
        segments[1].offsets.to = 20;
        complete(&mut db, &id, "ru", &segments)?;
        assert!(complete(&mut db, &id, "ru", &segments).is_err());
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
        db.execute_batch("PRAGMA user_version=2")?;
        assert!(open(&path).is_err());
        Ok(())
    }
}
