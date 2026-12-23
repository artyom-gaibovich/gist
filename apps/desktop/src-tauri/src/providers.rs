use crate::{Data, media::STORAGE, store};
use rusqlite::Connection;
use security_framework::{
    item::{ItemClass, ItemSearchOptions},
    passwords::{delete_generic_password, set_generic_password},
};
use serde::Serialize;

const KEYCHAIN: &str = "Allow access to macOS Keychain and try again.";
const NOT_FOUND: i32 = -25300; // errSecItemNotFound
const UNKNOWN: &str = "Select a provider from the list.";

#[derive(Serialize)]
pub struct Profile {
    pub name: String,
    pub model: String,
    pub output_limit: u32,
    pub url: &'static str,
    pub configured: bool,
    active: bool,
    providers: Vec<String>,
}

pub fn endpoint(name: &str) -> Result<&'static str, &'static str> {
    match name {
        "AITUNNEL" => Ok("https://api.aitunnel.ru/v1"),
        "OpenAI" => Ok("https://api.openai.com/v1"),
        "Anthropic" => Ok("https://api.anthropic.com/v1"),
        _ => Err(UNKNOWN),
    }
}

pub struct Keychain(String);

impl Keychain {
    pub fn for_app(app: &tauri::AppHandle) -> Self {
        Self(format!("{}.providers", app.config().identifier))
    }

    fn has(&self, name: &str) -> Result<bool, &'static str> {
        // Check metadata only. Read the secret only when sending a request.
        match ItemSearchOptions::new()
            .class(ItemClass::generic_password())
            .service(&self.0)
            .account(name)
            .load_attributes(true)
            .search()
        {
            Ok(items) => Ok(!items.is_empty()),
            Err(e) if e.code() == NOT_FOUND => Ok(false),
            Err(_) => Err(KEYCHAIN),
        }
    }

    pub fn secret(&self, name: &str) -> Result<Vec<u8>, &'static str> {
        endpoint(name)?;
        security_framework::passwords::get_generic_password(&self.0, name).map_err(|e| {
            if e.code() == NOT_FOUND {
                "Add an API key in Provider settings."
            } else {
                KEYCHAIN
            }
        })
    }

    fn remove(&self, name: &str) -> Result<(), &'static str> {
        endpoint(name)?;
        match delete_generic_password(&self.0, name) {
            Ok(()) => Ok(()),
            Err(e) if e.code() == NOT_FOUND => Ok(()),
            Err(_) => Err(KEYCHAIN),
        }
    }
}

pub fn read(
    db: &Connection,
    keys: &Keychain,
    name: Option<String>,
) -> Result<Profile, &'static str> {
    let selected: String = db
        .query_row("SELECT provider FROM preferences WHERE id=1", [], |r| {
            r.get(0)
        })
        .map_err(|_| STORAGE)?;
    let name = name.unwrap_or_else(|| selected.clone());
    let url = endpoint(&name)?;
    let (model, output_limit) = db
        .query_row("SELECT model,output_limit FROM providers WHERE name=?1", [&name], |r| {
            Ok((r.get(0)?, r.get(1)?))
        })
        .map_err(|_| STORAGE)?;
    let providers = db
        .prepare("SELECT name FROM providers ORDER BY rowid")
        .map_err(|_| STORAGE)?
        .query_map([], |r| r.get(0))
        .map_err(|_| STORAGE)?
        .collect::<rusqlite::Result<_>>()
        .map_err(|_| STORAGE)?;
    Ok(Profile {
        configured: keys.has(&name)?,
        active: name == selected,
        name,
        model,
        output_limit,
        url,
        providers,
    })
}

pub fn valid_model(model: &str) -> bool {
    !model.is_empty()
        && model.len() <= 200
        && !model.to_ascii_lowercase().starts_with("sk-")
        && model
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"-_.:/".contains(&c))
}

#[derive(serde::Deserialize)]
pub struct Edit {
    name: String,
    url: String,
    model: String,
    key: String,
    output_limit: u32,
}

fn save(db: &mut Connection, keys: &Keychain, edit: Edit) -> Result<Profile, &'static str> {
    if edit.url.trim().trim_end_matches('/') != endpoint(&edit.name)? {
        return Err("Check the API endpoint for the selected provider.");
    }
    let model = edit.model.trim();
    let key = edit.key.trim();
    if !valid_model(model) || model == key {
        return Err("Enter a model ID from the provider catalog without spaces.");
    }
    if edit.output_limit == 0 {
        return Err("Enter a positive output token limit.");
    }
    if !edit.key.is_empty() {
        if key.is_empty() || !key.bytes().all(|c| c.is_ascii_graphic()) {
            return Err("Enter an API key without spaces.");
        }
        set_generic_password(&keys.0, &edit.name, key.as_bytes()).map_err(|_| KEYCHAIN)?;
    }
    let tx = db.transaction().map_err(|_| STORAGE)?;
    tx.execute(
        "UPDATE providers SET model=?1,output_limit=?2 WHERE name=?3",
        rusqlite::params![model, edit.output_limit, edit.name],
    )
    .map_err(|_| STORAGE)?;
    tx.execute(
        "UPDATE preferences SET provider=?1 WHERE id=1",
        [&edit.name],
    )
    .map_err(|_| STORAGE)?;
    tx.commit().map_err(|_| STORAGE)?;
    read(db, keys, Some(edit.name))
}

#[tauri::command]
pub async fn profile(
    app: tauri::AppHandle,
    data: tauri::State<'_, Data>,
    name: Option<String>,
) -> Result<Profile, &'static str> {
    let db = store::open(&data.0.join("library.sqlite")).map_err(|_| STORAGE)?;
    read(&db, &Keychain::for_app(&app), name)
}

#[tauri::command]
pub async fn save_profile(
    app: tauri::AppHandle,
    data: tauri::State<'_, Data>,
    edit: Edit,
) -> Result<Profile, &'static str> {
    let mut db = store::open(&data.0.join("library.sqlite")).map_err(|_| STORAGE)?;
    save(&mut db, &Keychain::for_app(&app), edit)
}

#[tauri::command]
pub async fn remove_key(app: tauri::AppHandle, name: String) -> Result<(), &'static str> {
    Keychain::for_app(&app).remove(&name)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn edit(name: &str, model: &str, key: &str) -> Edit {
        Edit {
            name: name.into(),
            url: endpoint(name).unwrap().into(),
            model: model.into(),
            key: key.into(),
            output_limit: 16384,
        }
    }

    #[test]
    fn rejects_wrong_destination_and_invalid_input() {
        let mut db = store::open(std::path::Path::new(":memory:")).unwrap();
        let keys = Keychain(uuid::Uuid::new_v4().to_string());
        let mut wrong = edit("AITUNNEL", "deepseek", "secret");
        wrong.url.push_str("@example.org");
        for input in [
            wrong,
            edit("OpenAI", " ", "secret"),
            edit("OpenAI", "sk-leak", ""),
            edit("OpenAI", "model", "bad\nsecret"),
        ] {
            assert!(save(&mut db, &keys, input).is_err_and(|e| !e.contains("secret")));
        }
    }

    #[test]
    #[ignore = "Creates and removes temporary macOS Keychain entries"]
    fn keychain_profiles() {
        use security_framework::passwords::get_generic_password;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("library.sqlite");
        let mut db = store::open(&path).unwrap();
        let keys = Keychain(format!("com.reeltext.test.{}", uuid::Uuid::new_v4()));
        let mut responses = String::new();
        for input in [
            edit("AITUNNEL", "my-deepseek", "rt-test-old"),
            edit("AITUNNEL", "my-deepseek", "rt-test-new"),
            edit("Anthropic", "other", "rt-test-second"),
        ] {
            let profile = save(&mut db, &keys, input).unwrap();
            assert!(profile.configured && profile.active);
            responses.push_str(&serde_json::to_string(&profile).unwrap());
        }
        drop(db);
        let db = store::open(&path).unwrap();
        assert_eq!(read(&db, &keys, None).unwrap().name, "Anthropic");
        let first = read(&db, &keys, Some("AITUNNEL".into())).unwrap();
        assert_eq!(first.model, "my-deepseek");
        assert!(first.configured && !first.active);
        assert!(get_generic_password(&keys.0, "AITUNNEL").unwrap() == b"rt-test-new");
        keys.remove("AITUNNEL").unwrap();
        assert!(!keys.has("AITUNNEL").unwrap());
        assert!(get_generic_password(&keys.0, "Anthropic").unwrap() == b"rt-test-second");
        keys.remove("Anthropic").unwrap();
        assert!(!responses.contains("rt-test-"));
        assert!(
            !std::fs::read(path)
                .unwrap()
                .windows(8)
                .any(|s| s == b"rt-test-")
        );
    }
}

#[cfg(test)]
pub fn probe_keys() -> Keychain {
    Keychain("com.reeltext.desktop.providers".into())
}
