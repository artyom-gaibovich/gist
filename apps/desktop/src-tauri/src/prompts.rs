use crate::{Data, media::STORAGE, store};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Serialize)]
pub struct Prompt {
    id: String,
    name: String,
    body: String,
    primary: bool,
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "lowercase")]
pub enum Change {
    Save {
        id: Option<String>,
        name: String,
        body: String,
    },
    Default {
        id: String,
    },
    Delete {
        id: String,
    },
}

fn list(db: &Connection) -> rusqlite::Result<Vec<Prompt>> {
    db.prepare(
        "SELECT p.id,p.name,p.body,p.id=d.prompt
         FROM prompts p CROSS JOIN default_prompt d ORDER BY p.rowid",
    )?
    .query_map([], |r| {
        Ok(Prompt {
            id: r.get(0)?,
            name: r.get(1)?,
            body: r.get(2)?,
            primary: r.get(3)?,
        })
    })?
    .collect()
}

fn change(db: &mut Connection, edit: Change) -> Result<Vec<Prompt>, &'static str> {
    let tx = db.transaction().map_err(|_| STORAGE)?;
    let changed =
        match edit {
            Change::Save { id, name, body } => {
                let name = name.trim();
                let body = body.trim();
                if name.is_empty() || body.is_empty() {
                    return Err("Enter a title and instructions for the model.");
                }
                if list(&tx).map_err(|_| STORAGE)?.iter().any(|p| {
                    p.name.to_lowercase() == name.to_lowercase() && Some(&p.id) != id.as_ref()
                }) {
                    return Err("A prompt already uses this title. Enter another title.");
                }
                match id {
                    Some(id) => tx.execute(
                        "UPDATE prompts SET name=?1,body=?2 WHERE id=?3",
                        [name, body, &id],
                    ),
                    None => tx.execute(
                        "INSERT INTO prompts(name,body,id) VALUES (?1,?2,?3)",
                        [name, body, &Uuid::new_v4().to_string()],
                    ),
                }
            }
            Change::Default { id } => {
                tx.execute("UPDATE default_prompt SET prompt=?1 WHERE id=1", [id])
            }
            Change::Delete { id } => {
                if tx
                    .query_row(
                        "SELECT prompt=?1 FROM default_prompt WHERE id=1",
                        [&id],
                        |r| r.get::<_, bool>(0),
                    )
                    .map_err(|_| STORAGE)?
                {
                    return Err("Set another prompt as the default first.");
                }
                tx.execute("DELETE FROM prompts WHERE id=?1", [id])
            }
        }
        .map_err(|_| STORAGE)?;
    if changed != 1 {
        return Err("Prompt unavailable. Reopen Settings.");
    }
    let items = list(&tx).map_err(|_| STORAGE)?;
    tx.commit().map_err(|_| STORAGE)?;
    Ok(items)
}

#[tauri::command]
pub fn prompts(data: tauri::State<'_, Data>) -> Result<Vec<Prompt>, &'static str> {
    store::open(&data.0.join("library.sqlite"))
        .and_then(|db| list(&db))
        .map_err(|_| STORAGE)
}

#[tauri::command]
pub fn change_prompt(
    data: tauri::State<'_, Data>,
    edit: Change,
) -> Result<Vec<Prompt>, &'static str> {
    let mut db = store::open(&data.0.join("library.sqlite")).map_err(|_| STORAGE)?;
    change(&mut db, edit)
}

#[test]
fn keep_one_default_after_edits_and_reopen() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("library.sqlite");
    let mut db = store::open(&path).unwrap();
    let save = |name: &str, body: &str| Change::Save {
        id: None,
        name: name.into(),
        body: body.into(),
    };
    assert_eq!(
        list(&db).unwrap().iter().find(|p| p.primary).unwrap().id,
        "summary"
    );
    for edit in [
        save(" \t", "a"),
        save("title", "\n "),
        save(" action plan ", "a"),
        Change::Delete {
            id: "summary".into(),
        },
        Change::Default {
            id: "missing".into(),
        },
    ] {
        assert!(change(&mut db, edit).is_err());
    }
    let items = change(&mut db, save(" Пример ", " Текст ")).unwrap();
    let id = items.last().unwrap().id.clone();
    change(&mut db, Change::Default { id: id.clone() }).unwrap();
    change(
        &mut db,
        Change::Delete {
            id: "summary".into(),
        },
    )
    .unwrap();
    change(
        &mut db,
        Change::Save {
            id: Some(id.clone()),
            name: "Новое".into(),
            body: "Правка".into(),
        },
    )
    .unwrap();
    drop(db);
    let db = store::open(&path).unwrap();
    let items = list(&db).unwrap();
    assert_eq!(items.len(), 3);
    let defaults: Vec<_> = items.iter().filter(|p| p.primary).collect();
    assert_eq!(defaults.len(), 1);
    assert_eq!(defaults[0].id, id);
    assert_eq!(defaults[0].body, "Правка");
}
