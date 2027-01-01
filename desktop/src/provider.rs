use crate::credentials::Credential;
use reqwest::Client;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{sync::Mutex, time::Duration};
use zeroize::Zeroizing;

const OPENAI: &str = "gpt-6-luna";
const CLAUDE: &str = "claude-haiku-5-5";
const SYSTEM: &str = include_str!("prompts/words.txt");

pub struct Account {
    key: Zeroizing<String>,
    id: String,
    model: &'static str,
}
pub type Vault = Mutex<Option<Account>>;

// Off the main thread, because a Linux keyring can wait for its unlock prompt.
#[tauri::command(async)]
pub fn configure(
    provider: String,
    key: String,
    vault: tauri::State<Vault>,
) -> Result<Value, &'static str> {
    let key = Zeroizing::new(key);
    let mut account = vault.lock().map_err(|_| "storage")?;
    *account = None;
    let model = match provider.as_str() {
        "local" => return Ok(Value::Null),
        "openai" => OPENAI,
        "anthropic" => CLAUDE,
        _ => return Err("provider"),
    };
    let entry = Credential::for_provider(&provider)?;
    let save = !key.is_empty();
    let key = if save {
        key
    } else {
        entry.read()?.ok_or("missing")?
    };
    if key.len() < 12
        || !key.starts_with("sk-")
        || !key.bytes().all(|c| c.is_ascii_graphic())
        || (model == OPENAI && key.starts_with("sk-ant-"))
        || (model == CLAUDE && !key.starts_with("sk-ant-"))
    {
        return Err("invalid");
    }
    if save {
        entry.save(&key)?;
    }
    let id = Sha256::digest(key.as_bytes())[..8]
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect::<String>();
    let info = json!({"id":id,"model":model});
    *account = Some(Account { key, id, model });
    Ok(info)
}

#[tauri::command(async)]
pub fn forget_key(provider: &str, vault: tauri::State<Vault>) -> Result<bool, &'static str> {
    let mut account = vault.lock().map_err(|_| "storage")?;
    Credential::for_provider(provider)?.remove()?;
    let active = account
        .as_ref()
        .is_some_and(|a| (a.model == OPENAI) == (provider == "openai"));
    if active {
        *account = None;
    }
    Ok(active)
}

#[derive(serde::Deserialize, serde::Serialize)]
struct Memory {
    recent: Vec<String>,
    summary: String,
    refresh: bool,
}

#[derive(serde::Deserialize, serde::Serialize)]
#[serde(deny_unknown_fields)]
struct Office {
    goal: String,
    criteria: String,
    progress: String,
    next: String,
    recent: Vec<String>,
    intent: String,
    source: String,
}

impl Office {
    // Match the WebView's string lengths, including supplementary characters.
    fn valid(&self, has_image: bool) -> bool {
        let expects_image = match self.source.as_str() {
            "text" | "voice" => false,
            "window" | "both" => true,
            _ => return false,
        };
        expects_image == has_image
            && matches!(
                self.intent.as_str(),
                "observe" | "question" | "review" | "phrase"
            )
            && [&self.goal, &self.criteria, &self.progress, &self.next]
                .iter()
                .all(|s| s.encode_utf16().count() <= 240)
            && self.recent.len() <= 3
            && self.recent.iter().all(|s| s.encode_utf16().count() <= 180)
    }
}

#[derive(serde::Deserialize, serde::Serialize)]
pub struct Stream {
    voices: Vec<String>,
    feature: bool,
    mood: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    memory: Option<Memory>,
    #[serde(skip_serializing_if = "Option::is_none")]
    office: Option<Office>,
}

// Keep the reusable prefix independent of the cast, the user's activity and the image.
const STREAM_SYSTEM: &str = include_str!("prompts/stream.txt");
const OFFICE_SYSTEM: &str = include_str!("prompts/office.txt");
const PROJECT_SYSTEM: &str = include_str!("prompts/project.txt");

fn payload(
    model: &str,
    text: &str,
    jpeg: Option<&str>,
    stream: Option<&Stream>,
    project: bool,
) -> Result<Value, &'static str> {
    if project && (stream.is_some() || jpeg.is_some()) {
        return Err("invalid");
    }
    let instructions = if project { PROJECT_SYSTEM } else { match stream {
        None => SYSTEM,
        Some(s) if s.mood == "office" => {
            if s.memory.is_some()
                || !s.voices.is_empty()
                || s.feature
                || !s.office.as_ref().is_some_and(|o| o.valid(jpeg.is_some()))
            {
                return Err("invalid");
            }
            OFFICE_SYSTEM
        }
        Some(s) if s.office.is_some() => return Err("invalid"),
        Some(_) => STREAM_SYSTEM,
    }};
    let context = stream.map(|s| {
        let mut data = json!(s);
        data["text"] = json!(text);
        data.to_string()
    });
    let text = context.as_deref().unwrap_or(text);
    let mut content = Vec::new();
    if !text.is_empty() {
        let kind = if model == OPENAI {
            "input_text"
        } else {
            "text"
        };
        content.push(json!({"type":kind,"text":text}));
    }
    Ok(if model == OPENAI {
        if let Some(data) = jpeg {
            content.push(
                json!({"type":"input_image","image_url":format!("data:image/jpeg;base64,{data}")}),
            );
        }
        json!({"model":model,"store":false,"reasoning":{"effort":"none"},"max_output_tokens":if project {2400} else {600},"instructions":instructions,
               "input":[{"role":"user","content":content}]})
    } else {
        if let Some(data) = jpeg {
            content.push(json!({"type":"image","source":{"type":"base64","media_type":"image/jpeg","data":data}}));
        }
        let system = if stream.is_some() {
            json!([{"type":"text","text":instructions,"cache_control":{"type":"ephemeral"}}])
        } else {
            json!(instructions)
        };
        json!({"model":model,"thinking":{"type":"disabled"},"max_tokens":if project {2400} else {600},"system":system,"messages":[{"role":"user","content":content}]})
    })
}

// USD per million tokens, standard service. See desktop/README.md.
fn usd(response: &Value) -> Option<f64> {
    let usage = &response["usage"];
    let input = usage["input_tokens"].as_u64()?;
    let output = usage["output_tokens"].as_u64()? as f64;
    let cost = match response["model"].as_str()? {
        OPENAI => {
            // Luna includes reads and default 30-minute writes in input_tokens.
            let details = &usage["input_tokens_details"];
            let cached = details["cached_tokens"].as_u64()?;
            let writes = details["cache_write_tokens"].as_u64().unwrap_or(0);
            let ordinary = input.checked_sub(cached)?.checked_sub(writes)?;
            let prompt = ordinary as f64 * 0.10 + cached as f64 * 0.01 + writes as f64 * 0.125;
            if input > 272_000 {
                prompt * 2.0 + output * 0.75
            } else {
                prompt + output * 0.50
            }
        }
        CLAUDE => {
            // Haiku reports reads and writes separately from ordinary input.
            let cached = usage["cache_read_input_tokens"].as_u64().unwrap_or(0);
            let writes = usage["cache_creation_input_tokens"].as_u64().unwrap_or(0);
            let creation = &usage["cache_creation"];
            let short = creation["ephemeral_5m_input_tokens"].as_u64().unwrap_or(0);
            let long = creation["ephemeral_1h_input_tokens"].as_u64().unwrap_or(0);
            if short.checked_add(long)? != writes {
                return None;
            }
            let total = input.checked_add(cached)?.checked_add(writes)?;
            let prompt = input as f64 * 0.10
                + cached as f64 * 0.01
                + short as f64 * 0.125
                + long as f64 * 0.20;
            (prompt + output * 0.50) * if total > 100_000 { 5.0 } else { 1.0 }
        }
        _ => return None,
    };
    Some(cost / 1_000_000.0)
}

fn reply(data: &Value) -> Option<&str> {
    let blocks = if let Some(items) = data["output"].as_array() {
        &items.iter().find(|item| item["type"] == "message")?["content"]
    } else {
        &data["content"]
    };
    blocks
        .as_array()?
        .iter()
        .find_map(|block| block["text"].as_str())
}

fn address(model: &str) -> String {
    let (origin, path) = if model == OPENAI {
        ("https://api.openai.com", "/v1/responses")
    } else {
        ("https://api.anthropic.com", "/v1/messages")
    };
    #[cfg(target_os = "linux")]
    if let Some(local) = std::env::var("LEXICON_TEST_API").ok().and_then(|v| loopback(&v)) {
        return local + path;
    }
    origin.to_owned() + path
}

// Tests drive the shipped binary against a simulated provider. Only a numeric
// port on this computer is accepted, so the key cannot be sent anywhere else.
#[cfg(target_os = "linux")]
fn loopback(value: &str) -> Option<String> {
    let port: u16 = value.strip_prefix("http://127.0.0.1:")?.parse().ok()?;
    Some(format!("http://127.0.0.1:{port}"))
}

async fn exchange(url: &str, model: &str, key: &str, body: &Value) -> Result<Value, &'static str> {
    let client = Client::builder()
        .timeout(Duration::from_secs(40))
        .redirect(reqwest::redirect::Policy::none())
        .retry(reqwest::retry::never())
        .build()
        .map_err(|_| "network")?;
    let request = if model == OPENAI {
        client.post(url).bearer_auth(key)
    } else {
        client
            .post(url)
            .header("anthropic-version", "2026-10-21")
            .header("x-api-key", key)
    };
    let response = request.json(body).send().await.map_err(|_| "network")?;
    if response.status().is_client_error() {
        return Err("rejected");
    }
    response
        .error_for_status()
        .map_err(|_| "network")?
        .json::<Value>()
        .await
        .map_err(|_| "network")
}

#[tauri::command]
pub async fn consult(
    id: String,
    text: String,
    jpeg: Option<String>,
    stream: Option<Stream>,
    project: Option<bool>,
    vault: tauri::State<'_, Vault>,
) -> Result<Value, &'static str> {
    if text.is_empty() && jpeg.is_none() {
        return Err("empty");
    }
    let (model, key) = {
        let guard = vault.lock().map_err(|_| "key")?;
        let a = guard.as_ref().filter(|a| a.id == id).ok_or("key")?;
        (a.model, a.key.clone())
    };
    let body = payload(model, &text, jpeg.as_deref(), stream.as_ref(), project.unwrap_or(false))?;
    let data = exchange(&address(model), model, &key, &body).await?;
    Ok(json!({"reply":reply(&data).unwrap_or(""),"usd":usd(&data)}))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn project_payload_has_own_prompt_and_output_budget() {
        for model in [OPENAI, CLAUDE] {
            let data = payload(model, "{\"project\":\"juego\",\"goal\":\"realismo\"}", None, None, true).unwrap();
            let prompt = if model == OPENAI { &data["instructions"] } else { &data["system"] };
            assert!(prompt.as_str().unwrap().contains("oclusión ambiental"));
            let budget = if model == OPENAI { &data["max_output_tokens"] } else { &data["max_tokens"] };
            assert_eq!(budget, 2400);
            assert!(payload(model, "texto", Some("imagen"), None, true).is_err());
        }
    }
    #[test]
    fn charges_include_cache_and_missing_usage_is_unknown() {
        let mut data = json!({"model":OPENAI,"usage":{"input_tokens":1000,"input_tokens_details":{"cached_tokens":200},"output_tokens":100}});
        assert_eq!(usd(&data), Some(0.000132));
        data["usage"]["input_tokens_details"]["cache_write_tokens"] = json!(400);
        assert_eq!(usd(&data), Some(0.000142));
        data["usage"]["input_tokens_details"]["cache_write_tokens"] = json!(900);
        assert_eq!(usd(&data), None);
        data["model"] = json!(CLAUDE);
        data["usage"]["cache_read_input_tokens"] = json!(100);
        assert_eq!(usd(&data), Some(0.000151));
        data["usage"]["cache_creation_input_tokens"] = json!(200);
        assert_eq!(usd(&data), None);
        data["usage"]["cache_creation"] =
            json!({"ephemeral_5m_input_tokens":100,"ephemeral_1h_input_tokens":100});
        assert_eq!(usd(&data), Some(0.0001835));
        data["usage"]["output_tokens"] = Value::Null;
        assert_eq!(usd(&data), None);
        assert_eq!(
            usd(&json!({"model":"other","usage":{"input_tokens":0,"output_tokens":9}})),
            None
        );
    }
    #[test]
    fn long_context_rates_start_above_the_threshold() {
        let mut data = json!({"model":CLAUDE,"usage":{"input_tokens":99900,"cache_read_input_tokens":100,"output_tokens":100}});
        assert_eq!(usd(&data), Some(0.010041));
        data["usage"]["input_tokens"] = json!(100000);
        assert_eq!(usd(&data), Some(0.050255));
        let mut data = json!({"model":OPENAI,"usage":{"input_tokens":272000,"input_tokens_details":{"cached_tokens":0},"output_tokens":100}});
        assert_eq!(usd(&data), Some(0.02725));
        data["usage"]["input_tokens"] = json!(273000);
        assert_eq!(usd(&data), Some(0.054675));
    }
    #[test]
    fn stateless_contracts_and_text_extraction() {
        let a = payload(OPENAI, "nuevo", None, None, false).unwrap();
        assert_eq!(a["model"], "gpt-6-luna");
        assert_eq!(a["reasoning"]["effort"], "none");
        assert_eq!(a["store"], false);
        assert_eq!(
            a["input"][0]["content"],
            json!([{"type":"input_text","text":"nuevo"}])
        );
        let b = payload(CLAUDE, "", Some("fake"), None, false).unwrap();
        assert_eq!(b["model"], "claude-haiku-5-5");
        assert_eq!(b["thinking"]["type"], "disabled");
        assert_eq!(b["messages"][0]["content"][0]["source"]["data"], "fake");
        assert_eq!(
            reply(
                &json!({"output":[{"type":"reasoning"},{"type":"message","content":[{"text":"ok"}]}]})
            ),
            Some("ok")
        );
        assert_eq!(reply(&json!({"content":[{"text":"ok"}]})), Some("ok"));
    }

    #[test]
    fn stream_uses_one_request_and_keeps_context_out_of_instructions() {
        let stream: Stream = serde_json::from_value(json!({
            "voices":["voz A","voz B"],"feature":false,"mood":"creative",
            "memory":{"recent":["nota uno","nota dos"],"summary":"resumen anterior","refresh":true}
        }))
        .unwrap();
        for (model, field) in [(OPENAI, "input"), (CLAUDE, "messages")] {
            let data = payload(model, "dato sintético", Some("fake"), Some(&stream), false).unwrap();
            let system = if model == OPENAI {
                &data["instructions"]
            } else {
                assert_eq!(data["system"][0]["cache_control"]["type"], "ephemeral");
                &data["system"][0]["text"]
            }
            .as_str()
            .unwrap();
            assert_eq!(system, STREAM_SYSTEM);
            assert!(system.contains("solo conversación"));
            assert!(system.contains("@alias") && system.contains(":gg:"));
            let content = data[field][0]["content"].as_array().unwrap();
            assert_eq!(content.len(), 2);
            let context: Value =
                serde_json::from_str(content[0]["text"].as_str().unwrap()).unwrap();
            assert_eq!(context["voices"], json!(["voz A", "voz B"]));
            assert_eq!(context["feature"], false);
            assert_eq!(context["mood"], "creative");
            assert_eq!(context["memory"], json!(stream.memory));
            assert_eq!(context["text"], "dato sintético");
            assert!(content[1].to_string().contains("fake"));
            assert!(!data[field].to_string().contains("cache_control"));
        }
    }

    #[test]
    fn stream_without_memory_only_sends_current_context() {
        let stream: Stream = serde_json::from_value(json!({
            "voices":["voz C"],"feature":true,"mood":"game"
        }))
        .unwrap();
        for (model, field) in [(OPENAI, "input"), (CLAUDE, "messages")] {
            let data = payload(model, "", Some("nueva"), Some(&stream), false).unwrap();
            let content = &data[field][0]["content"];
            let context: Value =
                serde_json::from_str(content[0]["text"].as_str().unwrap()).unwrap();
            assert!(context.get("memory").is_none());
            assert!(context.get("office").is_none());
            assert_eq!(context["mood"], "game");
            assert_eq!(context["feature"], true);
            assert!(content[1].to_string().contains("nueva"));
        }
    }

    #[test]
    fn office_isolated_context_and_matching_source() {
        let mut stream: Stream = serde_json::from_value(json!({
            "voices":[],"feature":false,"mood":"office",
            "office":{"goal":"meta sintética","criteria":"escribir sin voz","progress":"",
                      "next":"probar","recent":["una observación"],"intent":"review","source":"both"}
        }))
        .unwrap();
        for (model, field) in [(OPENAI, "input"), (CLAUDE, "messages")] {
            let data = payload(model, "mensaje de prueba", Some("fake"), Some(&stream), false).unwrap();
            let instructions = if model == OPENAI {
                &data["instructions"]
            } else {
                &data["system"][0]["text"]
            };
            assert_eq!(instructions, OFFICE_SYSTEM);
            assert!(OFFICE_SYSTEM.contains("office.intent"));
            assert!(!OFFICE_SYSTEM.contains("meta sintética"));
            let content = data[field][0]["content"].as_array().unwrap();
            let context: Value =
                serde_json::from_str(content[0]["text"].as_str().unwrap()).unwrap();
            assert_eq!(context["office"], json!(stream.office));
            assert_eq!(context["text"], "mensaje de prueba");
            assert!(context.get("memory").is_none());
            assert_eq!(content.len(), 2);
            assert!(payload(model, "mensaje", None, Some(&stream), false).is_err());
        }

        stream.office.as_mut().unwrap().source = "voice".into();
        let request = |s: &Stream| payload(OPENAI, "mensaje de voz", None, Some(s), false);
        assert!(request(&stream).is_ok());
        stream.memory = Some(Memory {
            summary: "otro ambiente".into(),
            recent: vec![],
            refresh: false,
        });
        assert!(request(&stream).is_err());
        stream.memory = None;
        stream.mood = "mix".into();
        assert!(request(&stream).is_err());
        stream.mood = "office".into();
        stream.office.as_mut().unwrap().intent = "send".into();
        assert!(request(&stream).is_err());
        stream.office.as_mut().unwrap().intent = "question".into();
        stream.office.as_mut().unwrap().recent = vec!["🙂".repeat(91)];
        assert!(request(&stream).is_err());
        stream.office = None;
        assert!(request(&stream).is_err());
    }

    // Answers one request over a real socket and returns what the client sent.
    fn server(status: &str, answer: &str) -> (String, std::thread::JoinHandle<(String, Value)>) {
        use std::io::{Read, Write};
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        let response = format!(
            "HTTP/1.1 {status}\r\nLocation: http://127.0.0.1:9/\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{answer}",
            answer.len()
        );
        let thread = std::thread::spawn(move || {
            let (mut socket, _) = listener.accept().unwrap();
            let mut data = Vec::new();
            let mut chunk = [0; 4096];
            loop {
                let size = socket.read(&mut chunk).unwrap();
                data.extend_from_slice(&chunk[..size]);
                let text = String::from_utf8_lossy(&data).into_owned();
                let Some((head, body)) = text.split_once("\r\n\r\n") else { continue };
                let head = head.to_lowercase();
                let length = head
                    .lines()
                    .find_map(|l| l.strip_prefix("content-length: "))
                    .unwrap()
                    .parse::<usize>()
                    .unwrap();
                if body.len() >= length {
                    socket.write_all(response.as_bytes()).unwrap();
                    return (head, serde_json::from_str(body).unwrap());
                }
            }
        });
        (url, thread)
    }

    fn send(url: &str, model: &str, body: &Value) -> Result<Value, &'static str> {
        tauri::async_runtime::block_on(exchange(url, model, "sk-synthetic", body))
    }

    #[test]
    fn sends_the_stream_request_and_reads_the_answer() {
        let stream: Stream =
            serde_json::from_value(json!({"voices":["voz A"],"feature":true,"mood":"mix"})).unwrap();
        for (model, path, auth, answer) in [
            (OPENAI, "/v1/responses", "authorization: bearer sk-synthetic",
             json!({"model":OPENAI,"output":[{"type":"message","content":[{"text":"ok"}]}],
                    "usage":{"input_tokens":1000,"input_tokens_details":{"cached_tokens":0},"output_tokens":100}})),
            (CLAUDE, "/v1/messages", "x-api-key: sk-synthetic",
             json!({"model":CLAUDE,"content":[{"type":"text","text":"ok"}],
                    "usage":{"input_tokens":1000,"output_tokens":100}})),
        ] {
            let body = payload(model, "proyecto nuevo", None, Some(&stream), false).unwrap();
            let (url, thread) = server("200 OK", &answer.to_string());
            let data = send(&(url + path), model, &body).unwrap();
            let (head, received) = thread.join().unwrap();
            assert!(head.starts_with(&format!("post {path} http/1.1")));
            assert!(head.contains(auth));
            assert_eq!(head.contains("anthropic-version: 2026-10-21"), model == CLAUDE);
            assert_eq!(received, body);
            assert_eq!(reply(&data), Some("ok"));
            assert_eq!(usd(&data), Some(0.00015));
        }
    }

    #[test]
    fn separates_rejections_from_answers_with_unknown_cost() {
        for (status, answer, expected) in [
            ("401 Unauthorized", "{}", "rejected"),
            ("429 Too Many Requests", "{}", "rejected"),
            ("302 Found", "<html>", "network"),
            ("529 Overloaded", "{}", "network"),
            ("200 OK", "not json", "network"),
        ] {
            let (url, thread) = server(status, answer);
            assert_eq!(send(&url, CLAUDE, &json!({})), Err(expected), "{status}");
            thread.join().unwrap();
        }
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn the_test_address_only_accepts_this_computer() {
        assert_eq!(loopback("http://127.0.0.1:8080"), Some("http://127.0.0.1:8080".into()));
        for value in ["", "http://127.0.0.1", "http://127.0.0.1:80@evil.test", "http://127.0.0.1:80/x",
                      "https://api.evil.test", "http://127.0.0.1.evil.test:80", "http://localhost:80"] {
            assert_eq!(loopback(value), None, "{value}");
        }
    }
}
