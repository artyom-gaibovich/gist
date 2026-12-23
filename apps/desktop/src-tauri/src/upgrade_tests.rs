use crate::store::{FACTORY, GUIDANCE, open};
use rusqlite::{Connection, Result, types::Value};
use std::path::Path;

fn frozen(path: &Path, notes: bool) -> Result<Connection> {
    let db = Connection::open(path)?;
    db.execute_batch(include_str!("fixtures/v4.sql"))?;
    if !notes {
        db.execute_batch("DROP TABLE notes;")?;
    }
    Ok(db)
}

fn snapshot(db: &Connection) -> Result<Vec<Vec<Vec<Value>>>> {
    [
        "jobs",
        "records",
        "segments",
        "prompts",
        "default_prompt",
        "preferences",
        "providers",
        "notes",
    ]
    .into_iter()
    .map(|name| {
        if !db.table_exists(None, name)? {
            return Ok(Vec::new());
        }
        let mut stmt = db.prepare(&format!("SELECT * FROM {name} ORDER BY rowid"))?;
        let n = stmt.column_count();
        stmt.query_map([], |row| (0..n).map(|i| row.get(i)).collect())?
            .collect()
    })
    .collect()
}

#[test]
fn previous_libraries() -> Result<()> {
    for notes in [false, true] {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("v4.db");
        let mut db = frozen(&path, notes)?;
        let mut original = snapshot(&db)?;
        for row in &mut original[6] { row.push(Value::Integer(16384)); }
        for row in &mut original[3][..3] {
            if let Value::Text(ref mut text) = row[2] {
                text.push_str(GUIDANCE);
            }
        }
        {
            let tx = db.transaction()?;
            tx.execute("DELETE FROM segments", [])?;
            tx.execute("UPDATE prompts SET body='temporary'", [])?;
            tx.rollback()?;
        }
        drop(db);
        for _ in 0..2 {
            let db = open(&path)?;
            assert_eq!(snapshot(&db)?, original);
            assert!(db.table_exists(None, "notes")?);
        }
    }
    Ok(())
}

fn marker(db: &Connection) -> Result<Vec<String>> {
    let ids: String = db.query_row(
        "SELECT changed FROM data_migrations WHERE name='markdown-v1'",
        [],
        |row| row.get(0),
    )?;
    Ok(serde_json::from_str(&ids).unwrap())
}

#[test]
fn exact_matches_only_once() -> Result<()> {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("v4.db");
    let db = frozen(&path, true)?;
    db.execute_batch(
        "UPDATE prompts SET id='other' WHERE id='actions';
        UPDATE prompts SET name='lecture notes' WHERE id='lecture';
        UPDATE prompts SET body=body||' ' WHERE id='summary';",
    )?;
    let mut expected = snapshot(&db)?;
    for row in &mut expected[6] { row.push(Value::Integer(16384)); }
    drop(db);
    let db = open(&path)?;
    assert!(marker(&db)?.is_empty());
    assert_eq!(snapshot(&db)?, expected);
    db.execute_batch(
        "UPDATE prompts SET body=rtrim(body) WHERE id='summary';
        DELETE FROM prompts WHERE id='lecture';",
    )?;
    let later = snapshot(&db)?;
    drop(db);
    assert_eq!(snapshot(&open(&path)?)?, later);
    Ok(())
}

#[test]
fn rollback_and_retry() -> Result<()> {
    for (table, action) in [
        ("prompts", "UPDATE ON prompts WHEN old.id='lecture'"),
        ("data_migrations", "INSERT ON data_migrations"),
    ] {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("failed.db");
        let db = frozen(&path, true)?;
        db.execute_batch("DELETE FROM prompts WHERE id='actions'; CREATE TABLE data_migrations(name TEXT PRIMARY KEY,changed TEXT NOT NULL) STRICT;")?;
        db.execute_batch(&format!(
            "CREATE TRIGGER fail BEFORE {action} BEGIN SELECT RAISE(ABORT,'stop'); END;"
        ))?;
        let initial = snapshot(&db)?;
        assert!(open(&path).is_err(), "{table}");
        assert_eq!(snapshot(&db)?, initial);
        assert!(marker(&db).is_err());
        db.execute_batch("DROP TRIGGER fail;")?;
        let db = open(&path)?;
        assert_eq!(marker(&db)?, ["summary", "lecture"]);
        db.execute_batch("UPDATE prompts SET body='After upgrade' WHERE id='lecture'")?;
        // Simulate a corrective rollback on the disposable copy.
        for id in marker(&db)? {
            let (_, name, body) = FACTORY.iter().find(|t| t.0 == id).unwrap();
            db.execute(
                "UPDATE prompts SET body=?1 WHERE id=?2 AND name=?3 AND body=?4",
                rusqlite::params![body, id, name, format!("{body}{GUIDANCE}")],
            )?;
        }
        let mut expected = initial;
        for row in &mut expected[6] { row.push(Value::Integer(16384)); }
        expected[3][1][2] = Value::Text("After upgrade".into());
        for _ in 0..2 {
            assert_eq!(snapshot(&open(&path)?)?, expected);
        }
    }
    Ok(())
}

#[test]
fn fresh_and_legacy_seeds() -> Result<()> {
    for legacy in [true, false] {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("test.db");
        if legacy {
            frozen(&path, true)?.execute_batch(
                "DROP TABLE default_prompt; DROP TABLE prompts; PRAGMA user_version=3;",
            )?;
        }
        let db = open(&path)?;
        assert_eq!(marker(&db)?, ["summary", "lecture", "actions"]);
        for (id, name, body) in FACTORY {
            let actual: String = db.query_row(
                "SELECT body FROM prompts WHERE id=?1 AND name=?2",
                [id, name],
                |row| row.get(0),
            )?;
            assert_eq!(actual, format!("{body}{GUIDANCE}"));
        }
    }
    Ok(())
}
