//! Files and the "mailbox" the members use. Every member message is signed by its sender.
use rand::{rngs::OsRng, RngCore};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::{fs, thread, time};
use threshold_ml_dsa::verify;

pub const WAIT: u64 = 180; // seconds to wait for a member (includes time to read and approve)

pub fn err<E: std::fmt::Debug>(e: E) -> String {
    format!("{e:?}")
}
pub fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}
pub fn unhex(text: &str) -> Result<Vec<u8>, String> {
    let t = text.trim();
    if t.len() % 2 != 0 || !t.is_ascii() {
        return Err("bad hex".into());
    }
    (0..t.len()).step_by(2).map(|i| u8::from_str_radix(&t[i..i + 2], 16).map_err(err)).collect()
}
pub fn random() -> [u8; 32] {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    bytes
}
pub fn sha256(data: &[u8]) -> [u8; 32] {
    Sha256::digest(data).into()
}

// Project folder (one level above signer/), so commands work from anywhere.
pub fn root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap().to_path_buf()
}
pub fn public(set: &str) -> PathBuf {
    root().join("keys").join(set) // public keys (and the owner's escape secret)
}
pub fn private(member: u8, set: &str) -> PathBuf {
    root().join("keys").join("private").join(format!("m{member}")).join(set) // one member's SECRETS
}

pub fn read(path: &Path) -> Result<String, String> {
    fs::read_to_string(path).map_err(|e| format!("{}: {e}", path.display()))
}
// Write to a temporary file first, so a reader never sees half a message.
pub fn write(path: &Path, content: &str) -> Result<(), String> {
    fs::create_dir_all(path.parent().unwrap()).map_err(err)?;
    let temp = path.with_extension(format!("tmp{}", std::process::id()));
    fs::write(&temp, content).map_err(err)?;
    if let Err(e) = fs::rename(&temp, path) {
        // All three members save the same group public key; on Windows the slower one can be refused.
        let _ = fs::remove_file(&temp);
        if fs::read_to_string(path).ok().as_deref() != Some(content) {
            return Err(err(e));
        }
    }
    Ok(())
}
pub fn text<'a>(v: &'a Value, field: &str) -> Result<&'a str, String> {
    v[field].as_str().ok_or(format!("message has no '{field}'"))
}
pub fn member_key(set: &str, member: u8) -> Result<Vec<u8>, String> {
    unhex(&read(&public(set).join(format!("member-{member}.hex")))?)
}

fn envelope_hash(id: &str, name: &str, body: &str) -> [u8; 32] {
    sha256(format!("citadel-msg|{id}|{name}|{body}").as_bytes())
}

pub struct Request {
    pub id: String,
    pub dir: PathBuf,
    opener: bool, // true for the program that posted the request
}

// If the opener gives up for any reason, tell the members, so none waits forever.
impl Drop for Request {
    fn drop(&mut self) {
        if self.opener && !self.dir.join("done.json").exists() {
            self.finish(false);
        }
    }
}

impl Request {
    pub fn at(dir: PathBuf) -> Self {
        Request { id: dir.file_name().unwrap().to_string_lossy().into_owned(), dir, opener: false }
    }

    // Post a new request for the members.
    pub fn open(content: Value) -> Result<Self, String> {
        let now = time::SystemTime::now().duration_since(time::UNIX_EPOCH).map_err(err)?.as_millis();
        let mut request = Request::at(root().join("mail").join(format!("{now}-{}", &hex(&random())[..8])));
        request.opener = true;
        write(&request.dir.join("request.json"), &content.to_string())?;
        Ok(request)
    }

    // Plain note from whoever opened the request (no secrets in it).
    pub fn put(&self, name: &str, body: &Value) -> Result<(), String> {
        write(&self.dir.join(format!("{name}.json")), &body.to_string())
    }

    pub fn finish(&self, ok: bool) {
        let _ = self.put("done", &json!({ "ok": ok }));
    }

    // A member posts a message signed with its own key.
    pub fn send(&self, set: &str, me: u8, name: &str, body: &Value) -> Result<(), String> {
        let secret = unhex(&read(&private(me, set).join("member.sk"))?)?;
        let file = format!("m{me}.{name}");
        let body = body.to_string();
        let signature = verify::sign_standard(&envelope_hash(&self.id, &file, &body), &secret, &random()).map_err(err)?;
        write(&self.dir.join(format!("{file}.json")), &json!({"body": body, "signature": hex(&signature)}).to_string())
    }

    // Wait for a member's message and check it really came from that member.
    pub fn get(&self, set: &str, from: u8, name: &str) -> Result<Value, String> {
        let file = format!("m{from}.{name}");
        let path = self.dir.join(format!("{file}.json"));
        let envelope: Value = serde_json::from_str(&self.wait(&path, from)?).map_err(err)?;
        let (body, signature) = (text(&envelope, "body")?, unhex(text(&envelope, "signature")?)?);
        if !verify::verify(&signature, &envelope_hash(&self.id, &file, body), &member_key(set, from)?) {
            return Err(format!("forged message claiming to be from member {from}"));
        }
        serde_json::from_str(body).map_err(err)
    }

    pub fn wait(&self, path: &Path, from: u8) -> Result<String, String> {
        for _ in 0..WAIT * 20 {
            if let Ok(content) = fs::read_to_string(path) {
                return Ok(content);
            }
            // Name the member who really said no, not one who stopped because of it.
            if let Some(k) = (0..3).find(|k| fs::read_to_string(self.dir.join(format!("m{k}.no"))).is_ok_and(|r| r.contains("I did not approve"))) {
                return Err(format!("member {k} said no"));
            }
            if let Ok(reason) = fs::read_to_string(self.dir.join(format!("m{from}.no"))) {
                return Err(format!("member {from} refused: {reason}"));
            }
            thread::sleep(time::Duration::from_millis(50));
        }
        Err(format!("member {from} did not answer (is 'node {from}' running?)"))
    }
}
