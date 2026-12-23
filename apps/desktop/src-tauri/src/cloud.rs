//! Native HTTP boundary. Neither command accepts prompts, speech, keys or URLs.
use crate::{
    Data,
    media::STORAGE,
    providers::{self, Keychain, valid_model},
    store,
};
use reqwest::{
    blocking::{Client, Request},
    header::HeaderValue,
};
use serde_json::{Value, json};
use std::time::Duration;

type Result<T> = std::result::Result<T, &'static str>;
const AUTH: &str =
    "HTTP 401 · The provider rejected the API key. Check that the key is correct and active.";
const FORBIDDEN: &str =
    "HTTP 403 · Access denied. Check the key status, allowed models, and IP restrictions.";
const LIMIT: &str = "Request limit reached. Check your quota or try again later.";
const TIMEOUT: &str = "The request timed out. Check your connection.";
const NETWORK: &str = "Could not connect to the provider. Check your internet connection.";
const EMPTY: &str = "The provider returned an empty or invalid response.";
const CONTEXT: &str =
    "The input exceeds the context window. Select a model with a larger context window.";
const MODEL: &str = "Check the selected profile and model ID in Settings.";
const REJECTED: &str = "The provider rejected the request. Check the model and settings.";
const TEST_PROMPT: &str = "Reply with only the word OK.";

fn transport(e: reqwest::Error) -> &'static str {
    if e.is_timeout() { TIMEOUT } else { NETWORK }
}

fn client(timeout: Duration) -> Result<Client> {
    Client::builder()
        .user_agent(concat!("Gist/", env!("CARGO_PKG_VERSION")))
        .redirect(reqwest::redirect::Policy::none())
        .retry(reqwest::retry::never())
        .timeout(timeout)
        .build()
        .map_err(transport)
}

fn response(client: &Client, request: Request) -> Result<Value> {
    let reply = client.execute(request).map_err(transport)?;
    let status = reply.status().as_u16();
    match status {
        401 => return Err(AUTH),
        403 => {
            // Only return fixed messages, never the body or a remote error string.
            let data = reply.json::<Value>().unwrap_or_default();
            let reason = data["error"].to_string().to_lowercase();
            return Err(
                if reason.contains("management") || reason.contains("управлен") {
                    "HTTP 403 · Use an API key with generation access."
                } else if reason.contains("whitelist")
                    || reason.contains("ip address")
                    || reason.contains("ip-адрес")
                {
                    "HTTP 403 · Check the IP addresses allowed for this key."
                } else if reason.contains("paused") || reason.contains("пауз") {
                    "HTTP 403 · Reactivate the key with your provider."
                } else if reason.contains("model")
                    && (reason.contains("not allowed") || reason.contains("не разреш"))
                {
                    "HTTP 403 · Allow this model in the key settings."
                } else if reason.contains("provider_error") {
                    "HTTP 403 · The model provider rejected the request. Check model access."
                } else {
                    FORBIDDEN
                },
            );
        }
        402 => return Err("Check the balance and budget for this key with your provider."),
        404 => return Err(MODEL),
        408 | 504 => return Err(TIMEOUT),
        413 => return Err(CONTEXT),
        429 => return Err(LIMIT),
        500..=599 => return Err("The provider is temporarily unavailable. Try again later."),
        200..=299 | 400 | 422 => (),
        _ => return Err(REJECTED),
    }
    let bytes = reply.bytes().map_err(transport)?;
    let data: Value = serde_json::from_slice(&bytes).unwrap_or_default();
    if status >= 400 || data.get("error").is_some_and(|e| !e.is_null()) {
        // Never propagate provider messages. They may echo a credential or the input.
        let error = data["error"].to_string().to_lowercase();
        if [
            "context_length",
            "context window",
            "maximum context",
            "too many tokens",
            "prompt is too long",
            "input is too long",
            "context limit",
            "context_window",
        ]
        .iter()
        .any(|s| error.contains(s))
        {
            return Err(CONTEXT);
        }
        return Err(REJECTED);
    }
    Ok(data)
}

struct Adapter<'a> {
    base: &'a str,
    model: &'a str,
    anthropic: bool,
    auth: HeaderValue,
}

impl<'a> Adapter<'a> {
    fn new(name: &str, model: &'a str, key: &[u8]) -> Result<Self> {
        let base = providers::endpoint(name)?;
        if !valid_model(model) {
            return Err(MODEL);
        }
        if key.is_empty() || !key.iter().all(u8::is_ascii_graphic) {
            return Err(AUTH);
        }
        let anthropic = name == "Anthropic";
        let mut auth = if anthropic {
            HeaderValue::from_bytes(key)
        } else {
            HeaderValue::from_bytes(&[b"Bearer ".as_slice(), key].concat())
        }
        .map_err(|_| AUTH)?;
        auth.set_sensitive(true);
        Ok(Self {
            base,
            model,
            anthropic,
            auth,
        })
    }

    fn authenticated(&self, request: reqwest::blocking::RequestBuilder) -> Result<Request> {
        let builder = if self.anthropic {
            request
                .header("x-api-key", self.auth.clone())
                .header("anthropic-version", "2023-06-01")
        } else {
            request.header("authorization", self.auth.clone())
        };
        builder.build().map_err(|_| REJECTED)
    }

    fn models(&self, client: &Client) -> Result<Vec<String>> {
        let request = self.catalog_request(client)?;
        let reply = response(client, request)?;
        let mut ids: Vec<_> = reply["data"]
            .as_array()
            .ok_or(EMPTY)?
            .iter()
            .filter_map(|row| row["id"].as_str())
            .filter(|id| valid_model(id))
            .map(String::from)
            .collect();
        if ids.is_empty() {
            return Err(EMPTY);
        }
        ids.sort();
        ids.dedup();
        Ok(ids)
    }

    fn catalog_request(&self, client: &Client) -> Result<Request> {
        self.authenticated(client.get(format!("{}/models", self.base)))
    }

    // Only the chosen text goes in the user role, separate from trusted instructions.
    fn completion(
        &self,
        client: &Client,
        template: &str,
        instruction: &str,
        transcript: &str,
        limit: u32,
    ) -> Result<Request> {
        if template.trim().is_empty() || transcript.trim().is_empty() {
            return Err("Enter a prompt and select a transcript.");
        }
        let mut system = template.to_owned();
        if !instruction.trim().is_empty() {
            system.push_str("\n\n");
            system.push_str(instruction);
        }
        let user = json!({"role":"user","content":transcript});
        let (path, body) = if self.anthropic {
            (
                "messages",
                json!({"model":self.model,"system":system,"messages":[user],"max_tokens":limit}),
            )
        } else {
            let mut body =
                json!({"model":self.model,"messages":[{"role":"system","content":system},user]});
            let field = if self.base == "https://api.openai.com/v1" {
                "max_completion_tokens"
            } else {
                "max_tokens"
            };
            body[field] = limit.into();
            ("chat/completions", body)
        };
        self.authenticated(client.post(format!("{}/{path}", self.base)).json(&body))
    }

    fn text(&self, data: Value) -> Result<String> {
        let choice = &data["choices"][0];
        let stop = if self.anthropic {
            &data["stop_reason"]
        } else {
            &choice["finish_reason"]
        };
        match stop.as_str() {
            Some("model_context_window_exceeded") => return Err(CONTEXT),
            Some("length" | "max_tokens") => {
                return Err("The response reached the output token limit. Increase it in Provider settings and retry.");
            }
            Some("refusal" | "content_filter") => return Err(REJECTED),
            _ => (),
        }
        let text = if self.anthropic {
            data["content"]
                .as_array()
                .ok_or(EMPTY)?
                .iter()
                .filter(|item| item["type"] == "text")
                .filter_map(|item| item["text"].as_str())
                .collect::<Vec<_>>()
                .join("\n")
        } else {
            choice["message"]["content"]
                .as_str()
                .ok_or(EMPTY)?
                .to_string()
        };
        if text.trim().is_empty() {
            return Err(EMPTY);
        }
        Ok(text)
    }
}

async fn checked<T: Send + 'static>(
    app: tauri::AppHandle,
    data: tauri::State<'_, Data>,
    name: String,
    model: String,
    run: impl FnOnce(Adapter, u32) -> Result<T> + Send + 'static,
) -> Result<T> {
    let path = data.0.join("library.sqlite");
    tauri::async_runtime::spawn_blocking(move || {
        let keys = Keychain::for_app(&app);
        let db = store::open(&path).map_err(|_| STORAGE)?;
        let selected = providers::read(&db, &keys, None)?;
        if selected.name != name || selected.model != model {
            return Err(MODEL);
        }
        run(
            Adapter::new(&name, &model, &keys.secret(&name)?)?,
            selected.output_limit,
        )
    })
    .await
    .map_err(|_| NETWORK)?
}

#[tauri::command]
pub async fn check_connection(
    app: tauri::AppHandle,
    data: tauri::State<'_, Data>,
    name: String,
    model: String,
) -> Result<Vec<String>> {
    checked(app, data, name, model, |adapter, _| {
        adapter.models(&client(Duration::from_secs(20))?)
    })
    .await
}

#[tauri::command]
pub async fn test_model(
    app: tauri::AppHandle,
    data: tauri::State<'_, Data>,
    name: String,
    model: String,
) -> Result<()> {
    checked(app, data, name, model, |adapter, limit| {
        let client = client(Duration::from_secs(60))?;
        adapter.check_access(&client)?;
        let request = adapter.completion(&client, TEST_PROMPT, "", "OK", limit)?;
        adapter.text(response(&client, request)?)?;
        Ok(())
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        io::{Read, Write},
        net::TcpListener,
        thread,
    };

    #[test]
    fn only_selected_destination_secret_and_text() {
        let c = client(Duration::from_secs(2)).unwrap();
        for (name, url, path) in [
            ("AITUNNEL", "https://api.aitunnel.ru/v1", "chat/completions"),
            ("OpenAI", "https://api.openai.com/v1", "chat/completions"),
            ("Anthropic", "https://api.anthropic.com/v1", "messages"),
        ] {
            let a = Adapter::new(name, "my-model", b"fake-private").unwrap();
            let check = a.catalog_request(&c).unwrap();
            assert_eq!(check.method(), "GET");
            assert_eq!(check.url().as_str(), format!("{url}/models"));
            assert!(check.body().is_none());
            assert!(a.completion(&c, "template", "", "  ", 100).is_err());
            let req = a
                .completion(&c, "template", "extra", "только речь", 100)
                .unwrap();
            assert_eq!(req.url().as_str(), format!("{url}/{path}"));
            assert_eq!(req.method(), "POST");
            for r in [&check, &req] {
                assert!(!format!("{r:?}").contains("fake-private"));
                if name == "Anthropic" {
                    assert_eq!(r.headers()["x-api-key"], "fake-private");
                    assert_eq!(r.headers()["anthropic-version"], "2023-06-01");
                    assert!(!r.headers().contains_key("authorization"));
                } else {
                    assert_eq!(r.headers()["authorization"], "Bearer fake-private");
                    assert!(!r.headers().contains_key("x-api-key"));
                }
            }
            let body: Value =
                serde_json::from_slice(req.body().unwrap().as_bytes().unwrap()).unwrap();
            let user = json!({"role":"user","content":"только речь"});
            let expected = if name == "Anthropic" {
                json!({"model":"my-model","system":"template\n\nextra","messages":[user],"max_tokens":100})
            } else {
                let field = if name == "OpenAI" {
                    "max_completion_tokens"
                } else {
                    "max_tokens"
                };
                json!({"model":"my-model","messages":[{"role":"system","content":"template\n\nextra"},user],(field):100})
            };
            assert_eq!(body, expected);
            assert_eq!(a.text(json!({})), Err(EMPTY));
            assert_eq!(a.text(json!({"choices":[{"message":{"content":" "}}],"content":[{"type":"text","text":" "}]})),Err(EMPTY));
        }
    }

    #[test]
    fn parse_only_final_text() {
        let chat = Adapter::new("AITUNNEL", "model", b"fake").unwrap();
        let claude = Adapter::new("Anthropic", "model", b"fake").unwrap();
        assert_eq!(
            chat.text(json!({"choices":[{"message":{"content":"OK","reasoning_content":"skip"}}]}))
                .unwrap(),
            "OK"
        );
        assert_eq!(claude.text(json!({"content":[{"type":"thinking","text":"skip"},{"type":"text","text":"A"},{"type":"text","text":"B"}]})).unwrap(),"A\nB");
        assert_eq!(
            claude.text(json!({"stop_reason":"model_context_window_exceeded"})),
            Err(CONTEXT)
        );
    }

    #[test]
    fn mock_catalog_errors_and_timeout() {
        for (status, body, expected) in [
            (
                200,
                r#"{"data":[{"id":"model"}]}"#,
                Ok(vec!["model".to_string()]),
            ),
            (200, r#"{"data":[]}"#, Err(EMPTY)),
            (200, "", Err(EMPTY)),
            (401, "echoed key", Err(AUTH)),
            (403, "", Err(FORBIDDEN)),
            (429, "", Err(LIMIT)),
            (
                400,
                r#"{"error":{"code":"context_length_exceeded"}}"#,
                Err(CONTEXT),
            ),
            (
                400,
                r#"{"error":{"message":"prompt is too long: private text"}}"#,
                Err(CONTEXT),
            ),
            (413, "", Err(CONTEXT)),
            (302, "", Err(REJECTED)),
            (0, "", Err(TIMEOUT)),
        ] {
            let server = TcpListener::bind("127.0.0.1:0").unwrap();
            let address = server.local_addr().unwrap();
            let worker = thread::spawn(move || {
                let (mut socket, _) = server.accept().unwrap();
                let mut buf = [0; 4096];
                let size = socket.read(&mut buf).unwrap();
                assert!(buf[..size].starts_with(b"GET /models "));
                if status == 0 {
                    thread::sleep(Duration::from_millis(300));
                    return;
                }
                write!(socket,"HTTP/1.1 {status} mock\r\nContent-Length: {}\r\nConnection: close\r\nLocation: /other\r\n\r\n{body}",body.len()).unwrap();
            });
            let c = client(Duration::from_millis(if status == 0 { 100 } else { 2000 })).unwrap();
            let mut a = Adapter::new("AITUNNEL", "model", b"fake").unwrap();
            let base = format!("http://{address}");
            a.base = &base;
            assert_eq!(a.models(&c), expected);
            worker.join().unwrap();
        }
    }
}

impl Adapter<'_> {
    fn check_access(&self, http: &Client) -> Result<()> {
        if self.base != providers::endpoint("AITUNNEL")? {
            return Ok(());
        }
        let request = self.authenticated(http.get(format!("{}/aitunnel/key", self.base)))?;
        let data = response(http, request)?;
        match &data["allowed_models"] {
            Value::Array(models) if !models.iter().any(|id| id == self.model) => Err(
                "The AITUNNEL key limits model access. Add the selected model ID to the key's allowed list.",
            ),
            Value::Array(_) | Value::Null if data.get("allowed_models").is_some() => Ok(()),
            _ => Err("Could not check the models allowed for the AITUNNEL key."),
        }
    }
}

#[test]
#[ignore = "Checks app Keychain and AITUNNEL key restrictions without generating"]
fn aitunnel_access() -> Result<()> {
    let key = providers::probe_keys().secret("AITUNNEL")?;
    let adapter = Adapter::new("AITUNNEL", "deepseek-v4.1-flash", &key)?;
    adapter.check_access(&client(Duration::from_secs(20))?)
}

pub fn generate(keys: &Keychain, note: &crate::notes::Snapshot, speech: &str) -> Result<String> {
    let key = keys.secret(&note.provider)?;
    let adapter = Adapter::new(&note.provider, &note.model, &key)?;
    let http = client(Duration::from_secs(180))?;
    adapter.check_access(&http)?;
    let request = adapter.completion(
        &http, &note.body, &note.instruction, speech, note.output_limit,
    )?;
    let text = adapter.text(response(&http, request)?)?;
    if text.as_bytes().windows(key.len()).any(|part| part == key) {
        return Err(REJECTED);
    }
    Ok(text)
}

#[cfg(test)]
pub fn mock_completion(note: &crate::notes::Snapshot, speech: &str, key: &[u8]) -> Result<String> {
    use std::{
        io::{Read, Write},
        net::TcpListener,
    };
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let base = format!("http://{}", listener.local_addr().unwrap());
    let worker = std::thread::spawn(move || {
        let (mut socket, _) = listener.accept().unwrap();
        let mut buf = [0; 4096];
        let len = socket.read(&mut buf).unwrap();
        let request = String::from_utf8_lossy(&buf[..len]).to_ascii_lowercase();
        assert!(request.starts_with("post /chat/completions "));
        let (status, body) = if request.contains("authorization: bearer corrected\r\n") {
            (200, r#"{"choices":[{"message":{"content":"saved"}}]}"#)
        } else {
            (401, "")
        };
        write!(
            socket,
            "HTTP/1.1 {status} mock\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
            body.len()
        )
        .unwrap();
    });
    let http = client(Duration::from_secs(3))?;
    let mut adapter = Adapter::new(&note.provider, &note.model, key)?;
    adapter.base = &base;
    let request = adapter.completion(
        &http, &note.body, &note.instruction, speech, note.output_limit,
    )?;
    let result = response(&http, request).and_then(|r| adapter.text(r));
    worker.join().unwrap();
    result
}
