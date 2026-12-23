use crate::{Data, media::STORAGE, notes, store};
use rusqlite::{
    Connection, OpenFlags, OptionalExtension, Result, Row, functions::FunctionFlags, params,
};
use serde::{Deserialize, Serialize};

const ACTIVE: &str = "status IN ('queued','running')";
const RECORDS: &str = "records r JOIN jobs j ON j.id=r.id";
const RECORD_SUMMARY: &str =
    "SELECT r.id,j.name,j.course,r.created FROM records r JOIN jobs j ON j.id=r.id WHERE r.id=?1";

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
enum Order {
    #[default]
    Newest,
    Oldest,
}

#[derive(Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
enum Scope {
    Transcripts {
        #[serde(default)]
        courses: Vec<String>,
        #[serde(default)]
        order: Order,
    },
    Notes {
        #[serde(default)]
        courses: Vec<String>,
        #[serde(default)]
        order: Order,
    },
    Jobs {
        #[serde(default)]
        active: bool,
    },
    LinkedNotes {
        record_id: String,
    },
}

#[derive(Clone, Copy, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
enum Entity {
    Transcript,
    Note,
    Job,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Anchor {
    kind: Entity,
    id: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Request {
    scope: Scope,
    page: u32,
    size: u32,
    anchor: Option<Anchor>,
}

struct Query {
    table: &'static str,
    base: &'static str,
    matching: &'static str,
    order: &'static str,
    id: &'static str,
    parent: Option<String>,
    filter: Option<String>,
    term: Option<String>,
}

fn course_filter(mut codes: Vec<String>) -> Result<Option<String>> {
    codes.sort_unstable();
    codes.dedup();
    if codes.is_empty() {
        return Ok(None);
    }
    serde_json::to_string(&codes)
        .map(Some)
        .map_err(|_| rusqlite::Error::InvalidQuery)
}

impl Query {
    fn records(courses: Vec<String>, order: Order, term: Option<String>) -> Result<Self> {
        Ok(Self {
            table: RECORDS,
            base: "?1 IS NULL",
            matching: "?2 IS NULL OR j.course IN (SELECT value FROM json_each(?2))",
            order: match order {
                Order::Newest => "r.created DESC,r.rowid DESC",
                Order::Oldest => "r.created ASC,r.rowid ASC",
            },
            id: "r.id",
            parent: None,
            filter: course_filter(courses)?,
            term,
        })
    }

    fn notes(parent: Option<String>, courses: Vec<String>, order: Order) -> Result<Self> {
        // Unrestricted pages only need the course joins for the visible summaries.
        let (table, matching) = if courses.is_empty() {
            ("notes n", "?2 IS NULL")
        } else {
            (
                notes::COMPLETED,
                "n.course IN (SELECT value FROM json_each(?2))",
            )
        };
        Ok(Self {
            table,
            base: "n.body IS NOT NULL AND (?1 IS NULL OR n.record=?1)",
            matching,
            order: if parent.is_some() {
                "n.created DESC,n.rowid DESC"
            } else {
                match order {
                    Order::Newest => "n.created DESC,n.job DESC",
                    Order::Oldest => "n.created ASC,n.job ASC",
                }
            },
            id: "n.job",
            parent,
            filter: course_filter(courses)?,
            term: None,
        })
    }

    fn jobs(active: bool) -> Self {
        Self {
            table: "jobs",
            base: "?1 IS NULL",
            matching: "?2 IS NULL OR status IN ('queued','running')",
            order: "rowid DESC",
            id: "id",
            parent: None,
            term: None,
            filter: active.then(|| "active".into()),
        }
    }

    fn ids(
        &self,
        db: &Connection,
        mut page: u32,
        size: u32,
        anchor: Option<&Anchor>,
    ) -> Result<Page<String>> {
        let Self {
            table,
            base,
            matching,
            order,
            id,
            parent,
            filter,
            term,
        } = self;
        let collection_total: u32 = db.query_row(
            &format!("SELECT count(*) FROM {table} WHERE {base}"),
            [parent],
            |r| r.get(0),
        )?;
        let search = if term.is_some() {
            "instr(unicode_lower(j.name),?3)>0 OR instr(unicode_lower(j.course),?3)>0"
        } else {
            "?3 IS NULL"
        };
        let eligible = format!("{base} AND ({matching}) AND ({search})");
        let matching_total = if filter.is_none() && term.is_none() {
            collection_total
        } else {
            db.query_row(
                &format!("SELECT count(*) FROM {table} WHERE {eligible}"),
                params![parent, filter, term],
                |r| r.get(0),
            )?
        };
        let page_count = matching_total.div_ceil(size);
        if page_count == 0 {
            return Ok(Page {
                rows: vec![],
                collection_total,
                matching_total,
                page: None,
                page_count,
                size,
                range: None,
            });
        }
        if let Some(anchor) = anchor {
            let rank: Option<u32> = db
                .query_row(
                    &format!(
                        "SELECT position FROM (
                    SELECT {id} AS key, row_number() OVER (ORDER BY {order})-1 AS position
                    FROM {table} WHERE {eligible}) WHERE key=?4"
                    ),
                    params![parent, filter, term, anchor.id],
                    |r| r.get(0),
                )
                .optional()?;
            if let Some(rank) = rank {
                page = rank / size + 1;
            }
        }
        let page = page.min(page_count);
        let offset = (page - 1) * size;
        let mut statement = db.prepare(&format!(
            "SELECT {id} FROM {table} WHERE {eligible} ORDER BY {order} LIMIT ?4 OFFSET ?5",
        ))?;
        let rows: Vec<String> = statement
            .query_map(params![parent, filter, term, size, offset], |r| r.get(0))?
            .collect::<Result<_>>()?;
        let end = offset + u32::try_from(rows.len()).map_err(|_| rusqlite::Error::InvalidQuery)?;
        Ok(Page {
            rows,
            collection_total,
            matching_total,
            page: Some(page),
            page_count,
            size,
            range: Some(Range {
                start: offset + 1,
                end,
            }),
        })
    }
}

#[derive(Serialize)]
struct Range {
    start: u32,
    end: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Page<T> {
    rows: Vec<T>,
    collection_total: u32,
    matching_total: u32,
    page: Option<u32>,
    page_count: u32,
    size: u32,
    range: Option<Range>,
}

impl<T> Page<T> {
    fn with_rows<U>(self, rows: Vec<U>) -> Page<U> {
        Page {
            rows,
            collection_total: self.collection_total,
            matching_total: self.matching_total,
            page: self.page,
            page_count: self.page_count,
            size: self.size,
            range: self.range,
        }
    }
}

#[derive(Serialize)]
pub struct RecordSummary {
    id: String,
    name: String,
    course: String,
    created: i64,
}

impl RecordSummary {
    fn read(row: &Row<'_>) -> Result<Self> {
        Ok(Self {
            id: row.get(0)?,
            name: row.get(1)?,
            course: row.get(2)?,
            created: row.get(3)?,
        })
    }
}

fn record_summaries(db: &Connection, ids: &[String]) -> Result<Vec<RecordSummary>> {
    let mut statement = db.prepare(RECORD_SUMMARY)?;
    ids.iter()
        .map(|id| statement.query_row([id], RecordSummary::read))
        .collect()
}

#[derive(Serialize)]
pub struct NoteSummary {
    #[serde(flatten)]
    identity: notes::Identity,
    prompt: String,
    provider: String,
    model: String,
    created: i64,
    preview: String,
}

fn note_summaries(db: &Connection, ids: &[String]) -> Result<Vec<NoteSummary>> {
    let mut statement = db.prepare(&format!(
        "SELECT {},json_extract(n.snapshot,'$.name'),
                json_extract(n.snapshot,'$.provider'),json_extract(n.snapshot,'$.model'),n.created,
                substr(n.body,1,8193)
         FROM {} WHERE n.job=?1",
        notes::identity_columns(db)?,
        notes::COMPLETED
    ))?;
    ids.iter()
        .map(|id| {
            statement.query_row([id], |r| {
                let preview = crate::document::excerpt(&r.get::<_, String>(9)?);
                Ok(NoteSummary {
                    identity: notes::Identity::read(r)?,
                    prompt: r.get(5)?,
                    provider: r.get(6)?,
                    model: r.get(7)?,
                    created: r.get(8)?,
                    preview,
                })
            })
        })
        .collect()
}

#[derive(Serialize)]
#[serde(untagged)]
pub enum CollectionPage {
    Transcripts(Page<RecordSummary>),
    Notes(Page<NoteSummary>),
    Jobs(Page<store::Job>),
}

fn read_page(db: &mut Connection, request: Request) -> Result<CollectionPage> {
    let Request {
        scope,
        page,
        size,
        anchor,
    } = request;
    let allowed = match scope {
        Scope::LinkedNotes { .. } => &[5, 10, 25][..],
        _ => &[10, 25, 50, 100],
    };
    if page == 0 || !allowed.contains(&size) {
        return Err(rusqlite::Error::InvalidQuery);
    }
    let (query, entity) = match scope {
        Scope::Transcripts { courses, order } => {
            (Query::records(courses, order, None)?, Entity::Transcript)
        }
        Scope::Notes { courses, order } => (Query::notes(None, courses, order)?, Entity::Note),
        Scope::LinkedNotes { record_id } => (
            Query::notes(Some(record_id), vec![], Order::Newest)?,
            Entity::Note,
        ),
        Scope::Jobs { active } => (Query::jobs(active), Entity::Job),
    };
    if anchor.as_ref().is_some_and(|anchor| anchor.kind != entity) {
        return Err(rusqlite::Error::InvalidQuery);
    }
    let tx = db.transaction()?;
    let ids = query.ids(&tx, page, size, anchor.as_ref())?;
    match entity {
        Entity::Transcript => {
            let rows = record_summaries(&tx, &ids.rows)?;
            Ok(CollectionPage::Transcripts(ids.with_rows(rows)))
        }
        Entity::Note => {
            let rows = note_summaries(&tx, &ids.rows)?;
            Ok(CollectionPage::Notes(ids.with_rows(rows)))
        }
        Entity::Job => {
            let rows = store::job_sources(&tx, &ids.rows)?;
            tx.commit()?;
            Ok(CollectionPage::Jobs(ids.with_rows(
                rows.into_iter().map(store::JobSource::resolve).collect(),
            )))
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceSummary {
    active_jobs: u32,
    courses: Vec<String>,
    note_courses: Vec<String>,
}

fn summary(db: &mut Connection) -> Result<WorkspaceSummary> {
    let tx = db.transaction()?;
    let active_jobs = tx.query_row(
        &format!("SELECT count(*) FROM jobs WHERE {ACTIVE}"),
        [],
        |r| r.get(0),
    )?;
    let courses = tx.prepare(&format!(
        "SELECT course FROM (
            SELECT j.course,r.created,r.rowid AS sequence,
                   row_number() OVER (PARTITION BY j.course ORDER BY r.created DESC,r.rowid DESC) AS position
            FROM {RECORDS}
         ) WHERE position=1 ORDER BY created DESC,sequence DESC",
    ))?.query_map([], |r| r.get(0))?.collect::<Result<_>>()?;
    let note_courses = tx
        .prepare(&format!(
            "SELECT course FROM (
            SELECT j.course,r.created FROM {RECORDS} WHERE trim(j.course)<>''
            UNION ALL
            SELECT n.course,n.created FROM {} WHERE n.course IS NOT NULL
         ) GROUP BY course ORDER BY max(created) DESC,course",
            notes::COMPLETED
        ))?
        .query_map([], |r| r.get(0))?
        .collect::<Result<_>>()?;
    Ok(WorkspaceSummary {
        note_courses,
        active_jobs,
        courses,
    })
}

#[derive(Serialize)]
pub struct TranscriptDetail {
    #[serde(flatten)]
    record: store::Record,
    text: String,
}

fn transcript(db: &mut Connection, id: &str) -> Result<Option<TranscriptDetail>> {
    let tx = db.transaction()?;
    let Some(record) = store::record(&tx, id)? else {
        return Ok(None);
    };
    Ok(Some(TranscriptDetail {
        record,
        text: store::transcript(&tx, id)?,
    }))
}

#[derive(Serialize)]
pub struct Source {
    #[serde(flatten)]
    record: RecordSummary,
    usable: bool,
}

fn source(db: &mut Connection, id: &str) -> Result<Option<Source>> {
    let tx = db.transaction()?;
    let Some(record) = tx
        .query_row(RECORD_SUMMARY, [id], RecordSummary::read)
        .optional()?
    else {
        return Ok(None);
    };
    Ok(Some(Source {
        record,
        usable: store::usable_transcript(&tx, id)?,
    }))
}

fn sources(
    db: &mut Connection,
    term: &str,
    page: u32,
    courses: Vec<String>,
) -> Result<Page<RecordSummary>> {
    if page == 0 {
        return Err(rusqlite::Error::InvalidQuery);
    }
    db.create_scalar_function(
        "unicode_lower",
        1,
        FunctionFlags::SQLITE_DETERMINISTIC,
        |context| Ok(context.get::<String>(0)?.to_lowercase()),
    )?;
    let query = Query::records(
        courses,
        Order::Newest,
        (!term.trim().is_empty()).then(|| term.trim().to_lowercase()),
    )?;
    let tx = db.transaction()?;
    let ids = query.ids(&tx, page, 25, None)?;
    let rows = record_summaries(&tx, &ids.rows)?;
    Ok(ids.with_rows(rows))
}

async fn local_read<T: Send + 'static>(
    data: tauri::State<'_, Data>,
    read: impl FnOnce(&mut Connection) -> Result<T> + Send + 'static,
) -> std::result::Result<T, &'static str> {
    let path = data.0.join("library.sqlite");
    tauri::async_runtime::spawn_blocking(move || {
        let mut db = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        read(&mut db)
    })
    .await
    .map_err(|_| STORAGE)?
    .map_err(|_| STORAGE)
}

#[tauri::command]
pub async fn collection_page(
    data: tauri::State<'_, Data>,
    request: Request,
) -> std::result::Result<CollectionPage, &'static str> {
    local_read(data, move |db| read_page(db, request)).await
}

#[tauri::command]
pub async fn workspace_summary(
    data: tauri::State<'_, Data>,
) -> std::result::Result<WorkspaceSummary, &'static str> {
    local_read(data, summary).await
}

#[tauri::command]
pub async fn transcript_detail(
    data: tauri::State<'_, Data>,
    id: String,
) -> std::result::Result<Option<TranscriptDetail>, &'static str> {
    local_read(data, move |db| transcript(db, &id)).await
}

#[tauri::command]
pub async fn note_detail(
    data: tauri::State<'_, Data>,
    id: String,
) -> std::result::Result<Option<notes::Note>, &'static str> {
    let Some(mut note) = local_read(data, move |db| notes::detail(db, &id)).await? else {
        return Ok(None);
    };
    let body = note.body.clone();
    note.document = tauri::async_runtime::spawn_blocking(move || crate::document::project(&body))
        .await
        .ok()
        .flatten();
    Ok(Some(note))
}

#[tauri::command]
pub async fn note_source(
    data: tauri::State<'_, Data>,
    id: String,
) -> std::result::Result<Option<Source>, &'static str> {
    local_read(data, move |db| source(db, &id)).await
}

#[tauri::command]
pub async fn note_sources_page(
    data: tauri::State<'_, Data>,
    term: String,
    page: u32,
    courses: Option<Vec<String>>,
) -> std::result::Result<Page<RecordSummary>, &'static str> {
    local_read(data, move |db| {
        sources(db, &term, page, courses.unwrap_or_default())
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn seed(db: &mut Connection, count: u32) -> Result<()> {
        let tx = db.transaction()?;
        for index in 1..=count {
            let id = format!("R{index:04}");
            let course = format!("CS-{:03}", (index - 1) % 120);
            tx.execute(
                "INSERT INTO jobs(id,name,course,tags,stage,status,created)
                 VALUES(?1,'Лекция 100%_ SQL',?2,'[]','recognize','complete',100)",
                params![id, course],
            )?;
            tx.execute("INSERT INTO records VALUES(?1,'ru',100)", [&id])?;
            tx.execute(
                "INSERT INTO segments VALUES(?1,0,0,100,'Текст лекции')",
                [&id],
            )?;
        }
        tx.commit()
    }

    fn transcripts(
        db: &mut Connection,
        page: u32,
        size: u32,
        courses: Vec<String>,
        order: Order,
        anchor: Option<Anchor>,
    ) -> Result<Page<RecordSummary>> {
        let CollectionPage::Transcripts(result) = read_page(
            db,
            Request {
                scope: Scope::Transcripts { courses, order },
                page,
                size,
                anchor,
            },
        )?
        else {
            unreachable!()
        };
        Ok(result)
    }

    #[test]
    fn bounds_ties_filters_and_size_anchor() -> Result<()> {
        let mut db = store::open(":memory:".as_ref())?;
        seed(&mut db, 1248)?;
        let first = transcripts(&mut db, 1, 25, vec![], Order::Newest, None)?;
        assert_eq!(first.rows[0].id, "R1248");
        assert_eq!(
            first.range.as_ref().map(|r| (r.start, r.end)),
            Some((1, 25))
        );
        let last = transcripts(&mut db, u32::MAX, 25, vec![], Order::Newest, None)?;
        assert_eq!(last.page, Some(50));
        assert_eq!(
            last.range.as_ref().map(|r| (r.start, r.end)),
            Some((1226, 1248))
        );
        let anchor = |id: &str| {
            Some(Anchor {
                kind: Entity::Transcript,
                id: id.into(),
            })
        };
        let changed = transcripts(&mut db, 1, 50, vec![], Order::Oldest, anchor("R0151"))?;
        assert_eq!(changed.page, Some(4));
        assert_eq!(changed.rows[0].id, "R0151");
        assert_eq!(
            transcripts(&mut db, 4, 50, vec![], Order::Oldest, anchor("gone"))?.page,
            Some(4)
        );
        let filtered = transcripts(&mut db, 1, 25, vec!["CS-118".into()], Order::Oldest, None)?;
        assert_eq!(filtered.matching_total, 10);
        assert!(filtered.rows.iter().all(|row| row.course == "CS-118"));
        let missing = transcripts(&mut db, 1, 25, vec!["cs-118".into()], Order::Oldest, None)?;
        assert_eq!(
            (
                missing.page,
                missing.matching_total,
                missing.collection_total
            ),
            (None, 0, 1248)
        );
        assert!(transcripts(&mut db, 0, 25, vec![], Order::Newest, None).is_err());
        assert!(transcripts(&mut db, 1, 5, vec![], Order::Newest, None).is_err());
        db.execute("DELETE FROM records WHERE id>'R0051'", [])?;
        for _ in 0..2 {
            let mut ids = Vec::new();
            for page in 1..=3 {
                ids.extend(
                    transcripts(&mut db, page, 25, vec![], Order::Oldest, None)?
                        .rows
                        .into_iter()
                        .map(|row| row.id),
                );
            }
            assert_eq!(
                ids,
                (1..=51).map(|i| format!("R{i:04}")).collect::<Vec<_>>()
            );
        }
        db.execute("DELETE FROM records WHERE id='R0051'", [])?;
        assert_eq!(
            transcripts(&mut db, 3, 25, vec![], Order::Newest, None)?.page,
            Some(2)
        );
        db.execute("DELETE FROM records", [])?;
        let empty = transcripts(&mut db, 2, 25, vec![], Order::Newest, None)?;
        assert_eq!((empty.page, empty.collection_total), (None, 0));
        Ok(())
    }

    #[test]
    fn read_transaction_stays_coherent_after_concurrent_commit() -> Result<()> {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("library.sqlite");
        let mut reader = store::open(&path)?;
        reader.execute_batch("PRAGMA journal_mode=WAL")?;
        seed(&mut reader, 51)?;
        let writer = store::open(&path)?;
        let snapshot = reader.transaction()?;
        assert_eq!(
            snapshot.query_row("SELECT count(*) FROM records", [], |row| row
                .get::<_, u32>(0))?,
            51
        );
        writer.execute("DELETE FROM records WHERE id='R0051'", [])?;
        let query = Query::records(vec![], Order::Oldest, None)?;
        let page = query.ids(&snapshot, 3, 25, None)?;
        assert_eq!(
            (page.page, page.matching_total, page.rows),
            (Some(3), 51, vec!["R0051".into()])
        );
        snapshot.commit()?;
        let page = transcripts(&mut reader, 3, 25, vec![], Order::Oldest, None)?;
        assert_eq!(
            (page.page, page.matching_total, page.rows.len()),
            (Some(2), 50, 25)
        );
        Ok(())
    }

    #[test]
    fn off_page_details_summary_and_picker_keep_identity() -> Result<()> {
        let mut db = store::open(":memory:".as_ref())?;
        seed(&mut db, 125)?;
        db.execute("UPDATE jobs SET status='running' WHERE id='R0002'", [])?;
        db.execute("UPDATE jobs SET status='queued' WHERE id='R0003'", [])?;
        let global = summary(&mut db)?;
        assert_eq!((global.active_jobs, global.courses.len()), (2, 120));
        let selected = sources(&mut db, "ЛЕКЦИЯ 100%_", 5, vec![])?;
        assert_eq!((selected.matching_total, selected.rows.len()), (125, 25));
        assert_eq!(selected.rows.last().unwrap().id, "R0001");
        assert_eq!(sources(&mut db, "100X", 1, vec![])?.matching_total, 0);
        assert!(source(&mut db, "R0001")?.unwrap().usable);
        assert!(source(&mut db, "missing")?.is_none());
        assert_eq!(transcript(&mut db, "R0001")?.unwrap().text, "Текст лекции");
        db.execute("DELETE FROM segments WHERE record_id='R0001'", [])?;
        assert!(!source(&mut db, "R0001")?.unwrap().usable);
        let snapshot = r#"{"provider":"OpenAI","model":"small","name":"Summary","body":"Saved prompt","instruction":""}"#;
        let body = "ё".repeat(300);
        db.execute(
            "INSERT INTO notes VALUES('R0001','R0001',0,?1,?2,100)",
            params![snapshot, body],
        )?;
        for index in 2..=13 {
            let id = format!("R{index:04}");
            db.execute(
                "INSERT INTO notes VALUES(?1,'R0001',1,?2,?3,100)",
                params![id, snapshot, body],
            )?;
        }
        let CollectionPage::Notes(linked) = read_page(
            &mut db,
            Request {
                scope: Scope::LinkedNotes {
                    record_id: "R0001".into(),
                },
                page: 3,
                size: 5,
                anchor: None,
            },
        )?
        else {
            unreachable!()
        };
        assert_eq!((linked.matching_total, linked.rows.len()), (13, 3));
        assert_eq!(linked.rows[2].identity.id, "R0001");
        assert_eq!(linked.rows[2].preview, "ё".repeat(110) + "…");
        let serialized = serde_json::to_value(&linked.rows[2]).unwrap();
        assert!(serialized.get("body").is_none() && serialized.get("snapshot").is_none());
        let detail = serde_json::to_value(notes::detail(&db, "R0001")?).unwrap();
        assert_eq!(detail["body"], body);
        assert_eq!(detail["snapshot"]["body"], "Saved prompt");
        let CollectionPage::Jobs(active) = read_page(
            &mut db,
            Request {
                scope: Scope::Jobs { active: true },
                page: 1,
                size: 25,
                anchor: None,
            },
        )?
        else {
            unreachable!()
        };
        assert_eq!((active.matching_total, active.collection_total), (2, 125));
        let CollectionPage::Jobs(tail) = read_page(
            &mut db,
            Request {
                scope: Scope::Jobs { active: false },
                page: 5,
                size: 25,
                anchor: None,
            },
        )?
        else {
            unreachable!()
        };
        let combined = serde_json::to_value(tail.rows.last()).unwrap();
        assert_eq!(
            (combined["record"].as_str(), combined["note"].as_str()),
            (Some("R0001"), Some("R0001"))
        );
        let CollectionPage::Notes(all) = read_page(
            &mut db,
            Request {
                scope: Scope::Notes {
                    courses: vec![],
                    order: Order::Newest,
                },
                page: 1,
                size: 25,
                anchor: None,
            },
        )?
        else {
            unreachable!()
        };
        assert_eq!(all.rows.last().unwrap().preview, linked.rows[2].preview);
        db.execute("DELETE FROM records WHERE id='R0001'", [])?;
        let missing = note_summaries(&db, &["R0001".into()])?;
        assert!(missing[0].identity.record.is_none());
        assert_eq!(missing[0].preview, linked.rows[2].preview);
        let orphan = serde_json::to_value(notes::detail(&db, "R0001")?).unwrap();
        assert!(orphan["record"].is_null());
        assert_eq!(orphan["body"], body);
        let oversized = "a".repeat(2 * 1024 * 1024 + 1);
        db.execute("UPDATE notes SET body=?1 WHERE job='R0001'", [&oversized])?;
        let note = notes::detail(&db, "R0001")?.unwrap();
        assert!(crate::document::project(&note.body).is_none());
        assert_eq!(note.body, oversized);
        Ok(())
    }
    fn note_page(
        db: &mut Connection,
        scope: serde_json::Value,
        page: u32,
        anchor: Option<Anchor>,
    ) -> Result<Page<NoteSummary>> {
        let request = Request {
            scope: serde_json::from_value(scope).unwrap(),
            page,
            size: 10,
            anchor,
        };
        let CollectionPage::Notes(result) = read_page(db, request)? else {
            unreachable!()
        };
        Ok(result)
    }

    const SNAP: &str = r#"{"provider":"OpenAI","model":"small","name":"Summary","body":"Explain","instruction":""}"#;

    #[test]
    fn retained_and_live_identity_for_both_title_contracts() -> Result<()> {
        let mut db = store::open(":memory:".as_ref())?;
        seed(&mut db, 2)?;
        for (job, course, record, body) in [
            ("older", "ARCH", None, Some("Preserved")),
            ("unknown", "  ", None, Some("Unknown")),
            ("standalone", "OLD", Some("R0001"), Some("Standalone")),
            ("pending", "OTHER", None, None),
        ] {
            db.execute("INSERT INTO jobs(id,name,course,tags,stage,status) VALUES(?1,'ARCH lecture',?2,'[]','generate',?3)",
                params![job,course,if body.is_some() {"complete"} else {"queued"}])?;
            db.execute(
                "INSERT INTO notes VALUES(?1,?2,1,?3,?4,100)",
                params![job, record, SNAP, body],
            )?;
        }
        db.execute(
            "INSERT INTO notes VALUES('R0001','R0001',0,?1,'Combined',100)",
            [SNAP],
        )?;
        let summary = summary(&mut db)?;
        assert_eq!(summary.active_jobs, 1);
        assert_eq!(summary.courses, ["CS-001", "CS-000"]);
        assert_eq!(summary.note_courses, ["ARCH", "CS-000", "CS-001"]);
        let all = note_page(&mut db, serde_json::json!({"kind":"notes"}), 1, None)?;
        assert_eq!(
            all.rows
                .iter()
                .map(|n| n.identity.id.as_str())
                .collect::<Vec<_>>(),
            ["unknown", "standalone", "older", "R0001"]
        );
        assert_eq!(all.rows[0].identity.course, None);
        assert_eq!(all.rows[1].identity.course.as_deref(), Some("CS-000"));
        assert_eq!(all.rows[1].identity.title, "Summary · ARCH lecture");
        assert_eq!(all.rows[1].identity.source_label, "Лекция 100%_ SQL");
        assert!(all.rows[2].identity.record.is_none());
        let archive = note_page(
            &mut db,
            serde_json::json!({"kind":"notes","courses":["ARCH"]}),
            1,
            None,
        )?;
        assert_eq!(
            (archive.matching_total, archive.rows[0].identity.id.as_str()),
            (1, "older")
        );
        for row in &all.rows {
            let detail = serde_json::to_value(notes::detail(&db, &row.identity.id)?).unwrap();
            let summary = serde_json::to_value(row).unwrap();
            for key in ["record", "course", "title", "sourceLabel", "created"] {
                assert_eq!(summary[key], detail[key]);
            }
        }
        // Model the rename contract on a disposable connection only.
        db.execute_batch(
            "ALTER TABLE notes ADD COLUMN title TEXT;
            ALTER TABLE notes ADD COLUMN source_label TEXT;
            ALTER TABLE records ADD COLUMN display_title TEXT;
            UPDATE notes SET title='Custom',source_label='Retained' WHERE job='standalone';
            UPDATE records SET display_title='Renamed' WHERE id='R0001'",
        )?;
        let row = note_summaries(&db, &["standalone".into()])?.remove(0);
        assert_eq!(row.identity.title, "Custom");
        assert_eq!(row.identity.source_label, "Renamed");
        db.execute("DELETE FROM records WHERE id='R0001'", [])?;
        let saved = serde_json::to_value(notes::detail(&db, "standalone")?).unwrap();
        assert_eq!(saved["title"], "Custom");
        assert_eq!(saved["sourceLabel"], "Retained");
        assert_eq!(saved["course"], "OLD");
        assert!(saved["record"].is_null());
        Ok(())
    }

    #[test]
    fn notes_page_after_course_and_time_order() -> Result<()> {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("notes.sqlite");
        let mut db = store::open(&path)?;
        db.execute_batch("PRAGMA journal_mode=WAL")?;
        seed(&mut db, 66)?;
        db.execute(
            "UPDATE jobs SET course=CASE rowid%3 WHEN 0 THEN 'C' WHEN 1 THEN 'A' ELSE 'B' END",
            [],
        )?;
        db.execute(
            "INSERT INTO notes SELECT id,id,0,?1,'## Saved',rowid/4 FROM jobs ORDER BY id DESC",
            [SNAP],
        )?;
        for order in ["oldest", "newest"] {
            let scope = serde_json::json!({"kind":"notes","courses":["B","A","A"],"order":order});
            let mut expected = (1..=66)
                .filter(|i| i % 3 != 0)
                .map(|i| format!("R{i:04}"))
                .collect::<Vec<_>>();
            if order == "newest" {
                expected.reverse();
            }
            for _ in 0..2 {
                let mut seen = vec![];
                for page in 1..=5 {
                    let result = note_page(&mut db, scope.clone(), page, None)?;
                    assert_eq!(
                        (
                            result.matching_total,
                            result.collection_total,
                            result.page_count
                        ),
                        (44, 66, 5)
                    );
                    let range = result.range.unwrap();
                    assert_eq!(
                        (range.start, range.end),
                        (page * 10 - 9, (page * 10).min(44))
                    );
                    seen.extend(result.rows.into_iter().map(|r| r.identity.id));
                }
                assert_eq!(seen, expected);
            }
            let anchor = |kind| {
                Some(Anchor {
                    kind,
                    id: expected[32].clone(),
                })
            };
            let request = Request {
                scope: serde_json::from_value(scope.clone()).unwrap(),
                page: 1,
                size: 25,
                anchor: anchor(Entity::Note),
            };
            let CollectionPage::Notes(resized) = read_page(&mut db, request)? else {
                unreachable!()
            };
            assert_eq!(resized.page, Some(2));
            assert_eq!(resized.rows[7].identity.id, expected[32]);
            assert!(note_page(&mut db, scope, 1, anchor(Entity::Transcript)).is_err());
        }
        let writer = store::open(&path)?;
        let tx = db.transaction()?;
        let query = Query::notes(None, vec!["A".into()], Order::Newest)?;
        let before = query.ids(&tx, 1, 10, None)?;
        writer.execute("UPDATE jobs SET course='C' WHERE course='A'", [])?;
        assert_eq!(query.ids(&tx, 1, 10, None)?.matching_total, 22);
        assert!(
            note_summaries(&tx, &before.rows)?
                .iter()
                .all(|n| n.identity.course.as_deref() == Some("A"))
        );
        tx.commit()?;
        assert_eq!(query.ids(&db, 1, 10, None)?.matching_total, 0);
        Ok(())
    }

    #[test]
    fn transcript_search_intersects_courses_before_paging() -> Result<()> {
        let mut db = store::open(":memory:".as_ref())?;
        seed(&mut db, 80)?;
        db.execute(
            "UPDATE jobs SET course=CASE rowid%2 WHEN 1 THEN 'BIO' ELSE 'BIO2' END",
            [],
        )?;
        let codes = || vec!["BIO".to_string()];
        for term in ["", "  ", "biO", "лекция 100%_"] {
            let page = sources(&mut db, term, 2, codes())?;
            assert_eq!(
                (page.collection_total, page.matching_total, page.rows.len()),
                (80, 40, 15)
            );
            assert!(page.rows.iter().all(|row| row.course == "BIO"));
            assert_eq!(page.rows.last().unwrap().id, "R0001");
        }
        assert_eq!(sources(&mut db, "bio2", 1, codes())?.matching_total, 0);
        Ok(())
    }
    #[test]
    fn browsing_and_cancel_leave_library_unchanged() -> Result<()> {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("library.sqlite");
        let fixture = std::env::var("GIST_COURSE_FIXTURE").ok();
        if let Some(size) = &fixture {
            assert!(matches!(size.as_str(), "small" | "medium" | "large"));
            let status = std::process::Command::new("python3")
                .arg(concat!(
                    env!("CARGO_MANIFEST_DIR"),
                    "/../tests/pagination-fixture.py"
                ))
                .arg(size)
                .arg(&path)
                .status()
                .unwrap();
            assert!(status.success());
        } else {
            let mut db = store::open(&path)?;
            seed(&mut db, 36)?;
            db.execute(
                "INSERT INTO notes SELECT id,id,0,?1,'# Original',100 FROM jobs",
                [SNAP],
            )?;
            db.execute_batch(
                "INSERT INTO prompts VALUES('review','Study guide','Explain');
                UPDATE default_prompt SET prompt='review';
                DELETE FROM records WHERE id='R0002'",
            )?;
        }
        // The fixture uses the historical schema. Establish the baseline after the
        // existing one-time prompt migration, before any browsing or cancellation.
        drop(store::open(&path)?);
        let before = std::fs::read(&path).unwrap();
        let mut timings = Vec::new();
        for _ in 0..3 {
            drop(store::open(&path)?);
            let mut db = Connection::open_with_flags(&path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
            let workspace = summary(&mut db)?;
            let codes = workspace.courses[..2].to_vec();
            let scope = serde_json::json!({"kind":"notes","courses":codes,"order":"oldest"});
            let first = note_page(&mut db, scope.clone(), 1, None)?;
            let row = &first.rows[0].identity;
            assert!(notes::detail(&db, &row.id)?.is_some());
            let choices = sources(&mut db, "", 1, codes)?;
            assert!(source(&mut db, &choices.rows[0].id)?.unwrap().usable);
            let _ = sources(&mut db, "Лекция 1", 1, vec![])?;
            if fixture.is_some() {
                let all = serde_json::json!({"kind":"notes"});
                let last = note_page(&mut db, all.clone(), 1, None)?.page_count;
                for page in [1, last.div_ceil(2), last] {
                    for pass in 0..6 {
                        let start = std::time::Instant::now();
                        let result = note_page(&mut db, all.clone(), page, None)?;
                        if pass > 0 {
                            timings.push(start.elapsed());
                        }
                        assert_eq!(result.rows.len(), 10);
                    }
                }
            }
            drop(db);
            // Includes schema, preferences, prompts, jobs, ordered speech and all note snapshots.
            assert!(std::fs::read(&path).unwrap() == before);
        }
        if !timings.is_empty() {
            timings.sort();
            eprintln!(
                "Notes page read p95 over {} warm samples: {:?}",
                timings.len(),
                timings[(timings.len() * 95).div_ceil(100) - 1]
            );
        }
        Ok(())
    }
}
