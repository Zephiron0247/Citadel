//! One member. It keeps its secrets in its own folder and never sends them anywhere.
use crate::mail::*;
use crate::show;
use chacha20poly1305::{aead::{Aead, Payload}, ChaCha20Poly1305, KeyInit};
use ml_kem::{kem::{Decapsulate, Encapsulate}, EncodedSizeUser, KemCore, MlKem768};
use rand::rngs::OsRng;
use serde_json::{json, Value};
use sha3::{digest::{ExtendableOutput, Update, XofReader}, Shake256};
use std::{fs, io::Write, thread, time};
use threshold_ml_dsa::{
    coordinator, dkg::*, error::Error, nonce::NonceGuard, params::get_threshold_params,
    poly::PolyVecL, poly::PolyVecK, rss::ThresholdPrivateKey, sign, verify,
};

type Secret = <MlKem768 as KemCore>::DecapsulationKey;
type Public = <MlKem768 as KemCore>::EncapsulationKey;

// ---- protection against reusing a signing session (saved on disk) ----
struct DiskGuard(std::path::PathBuf);

impl NonceGuard for DiskGuard {
    fn reserve(&mut self, key_id: &[u8; 32], session: &[u8; 32]) -> Result<u64, Error> {
        let line = format!("{} {}", hex(key_id), hex(session));
        let used = fs::read_to_string(&self.0).unwrap_or_default();
        if used.lines().any(|l| l == line) {
            return Err(Error::SessionReplay);
        }
        let mut file = fs::OpenOptions::new().create(true).append(true).open(&self.0).map_err(|_| Error::SessionReplay)?;
        writeln!(file, "{line}").and_then(|_| file.sync_all()).map_err(|_| Error::SessionReplay)?;
        Ok(used.lines().count() as u64)
    }
}

// ---- turning the maths objects into bytes and back ----
pub fn unpack_reveal(bytes: &[u8], slots: usize) -> Vec<PolyVecK> {
    let size = sign::pack_w_single_size();
    (0..slots).filter(|k| (k + 1) * size <= bytes.len()).map(|k| sign::unpack_w_single(&bytes[k * size..(k + 1) * size])).collect()
}
fn pack_responses(z: &[PolyVecL]) -> Vec<u8> {
    z.iter().flat_map(|v| v.polys.iter()).flat_map(|p| p.coeffs.iter()).flat_map(|c| c.to_le_bytes()).collect()
}
pub fn unpack_responses(bytes: &[u8]) -> Result<Vec<PolyVecL>, String> {
    let size = 4 * 256 * 4; // 4 polynomials x 256 numbers x 4 bytes
    if bytes.is_empty() || bytes.len() % size != 0 {
        return Err("bad response size".into());
    }
    Ok(bytes.chunks(size).map(|chunk| {
        let mut v = PolyVecL::zero();
        for (poly, part) in v.polys.iter_mut().zip(chunk.chunks(256 * 4)) {
            for (c, b) in poly.coeffs.iter_mut().zip(part.chunks(4)) {
                *c = i32::from_le_bytes(b.try_into().unwrap());
            }
        }
        v
    }).collect())
}

pub fn receipt_message(payload: &str, tier: u64, members: &Value) -> [u8; 32] {
    sha256(format!("citadel-receipt|{payload}|{tier}|{members}").as_bytes())
}

// ---- private letters between members: post-quantum encryption (ML-KEM) ----
fn seal(to: &Public, context: &str, data: &[u8]) -> Result<String, String> {
    let (capsule, shared) = to.encapsulate(&mut OsRng).map_err(err)?;
    let cipher = ChaCha20Poly1305::new_from_slice(&shared).map_err(err)?;
    // A fresh key every time, so a fixed nonce is safe.
    let locked = cipher.encrypt(&Default::default(), Payload { msg: data, aad: context.as_bytes() }).map_err(err)?;
    Ok(format!("{}.{}", hex(&capsule), hex(&locked)))
}
fn unseal(secret: &Secret, context: &str, sealed: &str) -> Result<Vec<u8>, String> {
    let (capsule, locked) = sealed.split_once('.').ok_or("bad letter")?;
    let capsule = unhex(capsule)?.as_slice().try_into().map_err(|_| "bad capsule")?;
    let shared = secret.decapsulate(&capsule).map_err(err)?;
    let cipher = ChaCha20Poly1305::new_from_slice(&shared).map_err(err)?;
    cipher.decrypt(&Default::default(), Payload { msg: &unhex(locked)?, aad: context.as_bytes() }).map_err(err)
}

// ---- creating a key set together: no computer ever has a whole key ----
fn bytes32(v: &Value) -> Result<[u8; 32], String> {
    unhex(v.as_str().ok_or("missing value")?)?.try_into().map_err(|_| "wrong length".to_string())
}
fn pairs(v: &Value) -> Result<Vec<(u8, [u8; 32])>, String> {
    v.as_array().ok_or("missing list")?.iter().map(|p| Ok((p[0].as_u64().ok_or("bad mask")? as u8, bytes32(&p[1])?))).collect()
}
fn pairs_json(list: &[(u8, [u8; 32])]) -> Value {
    json!(list.iter().map(|(m, h)| json!([m, hex(h)])).collect::<Vec<_>>())
}

fn group_key(request: &Request, set: &str, me: u8, name: &str, need: u8) -> Result<String, String> {
    let all = |tag: &str| -> Result<Vec<Value>, String> { (0..3).map(|m| request.get(set, m, &format!("{name}.{tag}"))).collect() };
    let send = |tag: &str, body: Value| request.send(set, me, &format!("{name}.{tag}"), &body);
    let people: Vec<u8> = (0..3).map(|m| member_key(set, m)).collect::<Result<Vec<_>, _>>()?.concat();
    let context = sha256(&[people, format!("{}|{name}", request.id).into_bytes()].concat());
    let secret_bytes = unhex(&read(&private(me, set).join("kem.sk"))?)?;
    let secret = Secret::from_bytes(&secret_bytes.as_slice().try_into().map_err(|_| "bad kem key")?);

    let (party, r0) = DkgParty::start(DkgConfig { t: need, n: 3, me, context }, &mut OsRng).map_err(err)?;
    send("r0", json!({"commit": hex(&r0.coin_commit), "keys": pairs_json(&r0.key_commits)}))?;
    let r0s = all("r0")?.iter().enumerate()
        .map(|(m, v)| Ok(DkgRound0Msg { from: m as u8, coin_commit: bytes32(&v["commit"])?, key_commits: pairs(&v["keys"])? }))
        .collect::<Result<Vec<_>, String>>()?;

    let (party, coin, seeds) = party.round1(&r0s).map_err(err)?;
    let mut letters = Vec::new();
    for seed in &seeds {
        let to = unhex(&read(&public(set).join(format!("member-{}.kem", seed.to())))?)?;
        let to_key = Public::from_bytes(&to.as_slice().try_into().map_err(|_| "bad kem key")?);
        letters.push(json!({"to": seed.to(), "sealed": seal(&to_key, &request.id, &seed.to_bytes())?}));
    }
    send("r1", json!({"sid": hex(&coin.sid), "coin": hex(&coin.coin), "letters": letters}))?;
    let r1s = all("r1")?;
    let coins = r1s.iter().enumerate()
        .map(|(m, v)| Ok(DkgCoinMsg { from: m as u8, sid: bytes32(&v["sid"])?, coin: bytes32(&v["coin"])? }))
        .collect::<Result<Vec<_>, String>>()?;
    let mut mine = Vec::new();
    for (from, v) in r1s.iter().enumerate() {
        for letter in v["letters"].as_array().ok_or("no letters")? {
            if letter["to"].as_u64() == Some(me as u64) {
                let seed = DkgSeedMsg::from_bytes(&unseal(&secret, &request.id, text(letter, "sealed")?)?).map_err(err)?;
                if seed.from() as usize != from {
                    return Err("a letter lied about its sender".into());
                }
                mine.push(seed);
            }
        }
    }

    let (party, commit) = party.round2(&coins, mine, &mut OsRng).map_err(err)?;
    send("r2", json!({"sid": hex(&commit.sid), "commits": pairs_json(&commit.commits)}))?;
    let commits = all("r2")?.iter().enumerate()
        .map(|(m, v)| Ok(DkgCommitMsg { from: m as u8, sid: bytes32(&v["sid"])?, commits: pairs(&v["commits"])? }))
        .collect::<Result<Vec<_>, String>>()?;

    let (party, reveal) = party.round3(&commits).map_err(err)?;
    let parts: Vec<Value> = reveal.t_parts.iter().map(|(m, t)| json!([m, hex(t)])).collect();
    send("r3", json!({"sid": hex(&reveal.sid), "parts": parts}))?;
    let reveals = all("r3")?.iter().enumerate()
        .map(|(m, v)| {
            let t_parts = v["parts"].as_array().ok_or("no parts")?.iter()
                .map(|p| Ok((p[0].as_u64().ok_or("bad mask")? as u8, unhex(p[1].as_str().ok_or("bad part")?)?)))
                .collect::<Result<Vec<_>, String>>()?;
            Ok(DkgRevealMsg { from: m as u8, sid: bytes32(&v["sid"])?, t_parts })
        })
        .collect::<Result<Vec<_>, String>>()?;

    let (party, confirm) = party.round4(&reveals).map_err(err)?;
    send("r4", json!({"digest": hex(&confirm.digest)}))?;
    let confirms = all("r4")?.iter().enumerate()
        .map(|(m, v)| Ok(DkgConfirmMsg { from: m as u8, digest: bytes32(&v["digest"])? }))
        .collect::<Result<Vec<_>, String>>()?;

    let (pk, share) = party.finalize(&confirms).map_err(err)?;
    write(&private(me, set).join(format!("{name}.share")), &hex(&share.to_bytes().map_err(err)?))?; // SECRET
    write(&public(set).join(name).join("public_key.hex"), &hex(&pk))?;
    Ok(hex(&sha256(&pk)))
}

fn keygen(request: &Request, set: &str, me: u8) -> Result<(), String> {
    let mine = private(me, set);
    if mine.exists() {
        return Err(format!("I already have keys for '{set}'"));
    }
    // My own identity: a signing key and a letter-box key. Only the public halves are shared.
    let (pk, sk) = verify::keygen(&random());
    let (kem_secret, kem_public) = MlKem768::generate(&mut OsRng);
    write(&mine.join("member.sk"), &hex(&sk))?;
    write(&mine.join("kem.sk"), &hex(&kem_secret.as_bytes()))?;
    write(&public(set).join(format!("member-{me}.kem")), &hex(&kem_public.as_bytes()))?;
    write(&public(set).join(format!("member-{me}.hex")), &hex(&pk))?;
    for other in 0..3 {
        request.wait(&public(set).join(format!("member-{other}.kem")), other)?;
        request.wait(&public(set).join(format!("member-{other}.hex")), other)?;
    }
    let spend = group_key(request, set, me, "spend", 2)?;
    let full = group_key(request, set, me, "full", 3)?;
    request.send(set, me, "done", &json!({"spend": spend, "full": full}))?;
    println!("Member {me}: my pieces for '{set}' are saved. I never saw anyone else's.");
    Ok(())
}

// Show the person what is being asked. --auto is only for demos and tests.
fn agree(me: u8, what: &str, auto: bool) -> bool {
    println!("\n=== Member {me}: approval needed ===\n{what}");
    if auto {
        println!("(approved automatically)");
        return true;
    }
    print!("Approve? type yes or no: ");
    let _ = std::io::stdout().flush();
    let mut answer = String::new();
    std::io::stdin().read_line(&mut answer).is_ok() && answer.trim().eq_ignore_ascii_case("yes")
}

fn group_sign(request: &Request, q: &Value, me: u8, auto: bool) -> Result<(), String> {
    let set = text(q, "set")?;
    let tier = q["tier"].as_u64().ok_or("no tier")? as u8;
    let members: Vec<u8> = q["members"].as_array().ok_or("no members")?.iter().map(|m| m.as_u64().unwrap_or(9) as u8).collect();
    if !members.contains(&me) {
        return Ok(()); // not asked
    }
    if members.len() != tier as usize || !members.windows(2).all(|w| w[0] < w[1]) || members.iter().any(|&m| m > 2) {
        return Err("bad member list".into());
    }
    let preimage = unhex(text(q, "preimage")?)?;
    let description = show::approval(&preimage)?;
    if !agree(me, &format!("{description}\nSigners: {members:?} (needs {tier} of 3)"), auto) {
        return Err("I did not approve".into());
    }
    let payload = sha256(&preimage); // worked out by me, never taken on trust
    let name = if tier == 2 { "spend" } else { "full" };
    let share = ThresholdPrivateKey::from_bytes(&unhex(&read(&private(me, set).join(format!("{name}.share")))?)?).map_err(err)?;
    let pk = unhex(&read(&public(set).join(name).join("public_key.hex"))?)?;
    let mut tr = [0u8; 64];
    let mut shake = Shake256::default();
    shake.update(&pk);
    shake.finalize_xof().read(&mut tr);
    let params = get_threshold_params(tier, 3).ok_or("unsupported tier")?;
    let slots = params.k_reps as usize;
    let act = members.iter().fold(0u8, |a, m| a | 1 << m);
    let mut guard = DiskGuard(private(me, set).join("used-sessions"));

    for attempt in 0..100 {
        // Wait for the next attempt, or for word that we are finished.
        let next = request.dir.join(format!("attempt{attempt}.json"));
        let done = request.dir.join("done.json");
        while !next.exists() && !done.exists() {
            thread::sleep(time::Duration::from_millis(50));
        }
        if done.exists() {
            break;
        }
        let session = bytes32(&serde_json::from_str::<Value>(&read(&next)?).map_err(err)?["session"])?;
        let send = |tag: &str, body: Value| request.send(set, me, &format!("a{attempt}.{tag}"), &body);
        let all = |tag: &str, field: &str| -> Result<Vec<Vec<u8>>, String> {
            members.iter().map(|&m| unhex(text(&request.get(set, m, &format!("a{attempt}.{tag}"))?, field)?)).collect()
        };

        // Round 1: commit. Round 2: reveal. Round 3: answer.
        let (hash, state1) = sign::round1(&share, &params, act, &payload, &session, &mut OsRng, &mut guard).map_err(err)?;
        send("r1", json!({"hash": hex(&hash)}))?;
        let hashes: Vec<[u8; 32]> = all("r1", "hash")?.into_iter().map(|h| h.try_into().map_err(|_| "bad hash".to_string())).collect::<Result<_, _>>()?;
        let (reveal, state2) = sign::round2(&share, act, &payload, &session, &hashes, &hash, state1, &params).map_err(err)?;
        send("r2", json!({"reveal": hex(&reveal)}))?;
        let reveals = all("r2", "reveal")?;
        let checked = sign::verify_all_round2_reveals(&tr, &members, act, &payload, &session, &reveals, &hashes, slots).map_err(err)?;
        let w = coordinator::aggregate_commitments(&reveals.iter().map(|r| unpack_reveal(r, slots)).collect::<Vec<_>>(), slots).map_err(err)?;
        let z = sign::round3(&share, &w, state2, &params, checked).map_err(err)?;
        send("r3", json!({"z": hex(&pack_responses(&z))}))?;
    }

    // My signed receipt: proof that I approved exactly this.
    let done: Value = serde_json::from_str(&read(&request.dir.join("done.json"))?).map_err(err)?;
    if done["ok"] == true {
        let secret = unhex(&read(&private(me, set).join("member.sk"))?)?;
        let message = receipt_message(&hex(&payload), tier as u64, &q["members"]);
        let signature = verify::sign_standard(&message, &secret, &random()).map_err(err)?;
        let receipt = json!({"set": set, "member": me, "tier": tier, "members": q["members"], "payload": hex(&payload), "signature": hex(&signature)});
        write(&root().join("receipts").join(format!("{}-m{me}.json", request.id)), &receipt.to_string())?;
        println!("Member {me}: done. Receipt saved.");
    }
    Ok(())
}

fn handle(request: &Request, me: u8, auto: bool) -> Result<(), String> {
    let q: Value = serde_json::from_str(&read(&request.dir.join("request.json"))?).map_err(err)?;
    let set = text(&q, "set")?.to_string();
    if set.is_empty() || !set.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') || set == "private" {
        return Err("bad key set name".into());
    }
    match text(&q, "kind")? {
        "keygen" => keygen(request, &set, me),
        "sign" => group_sign(request, &q, me, auto),
        "member" if q["member"].as_u64() == Some(me as u64) => {
            let (action, vault) = (text(&q, "action")?, text(&q, "vault")?);
            let nonce = q["nonce"].as_u64().ok_or("no counter")?;
            if action != "freeze" && action != "veto" {
                return Err("unknown action".into());
            }
            let message = show::member_message(vault, action, nonce)?;
            if !agree(me, &format!("ACTION   {action}\nCONTRACT {vault}"), auto) {
                return Err("I did not approve".into());
            }
            let secret = unhex(&read(&private(me, &set).join("member.sk"))?)?;
            let signature = verify::sign_standard(&message, &secret, &random()).map_err(err)?;
            request.send(&set, me, "signature", &json!({"signature": hex(&signature)}))
        }
        "ping" => request.send(&set, me, "pong", &json!({"challenge": q["challenge"]})),
        _ => Ok(()),
    }
}

pub fn run(me: u8, auto: bool) -> Result<(), String> {
    if me > 2 {
        return Err("member must be 0, 1 or 2".into());
    }
    let inbox = root().join("mail");
    fs::create_dir_all(&inbox).map_err(err)?;
    let started = time::SystemTime::now();
    println!("Member {me} is waiting for requests. Press Ctrl+C to stop.");
    loop {
        for entry in fs::read_dir(&inbox).map_err(err)?.flatten() {
            let request = Request::at(entry.path());
            let seen = request.dir.join(format!("m{me}.seen"));
            // Skip anything finished, already handled, or left over from before I started.
            let fresh = fs::metadata(request.dir.join("request.json")).and_then(|m| m.modified()).is_ok_and(|t| t + time::Duration::from_secs(5) > started);
            if !fresh || seen.exists() || request.dir.join("done.json").exists() {
                continue;
            }
            let _ = fs::write(&seen, "");
            if let Err(e) = handle(&request, me, auto) {
                println!("Member {me}: refused. {e}");
                let _ = fs::write(request.dir.join(format!("m{me}.no")), &e);
            }
        }
        thread::sleep(time::Duration::from_millis(100));
    }
}
