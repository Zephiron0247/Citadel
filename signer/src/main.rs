//! Citadel signer. Each member runs as a SEPARATE program and holds only its own secrets.
//! They talk by leaving signed messages in the `mail/` folder.
//!
//!   node <0|1|2> [--auto]               run one member (--auto approves without asking)
//!   keygen <set>                        the three members create a new key set together
//!   sign <set> <2|3> <preimage> <0,2>   ask members to approve one payment
//!   member <set> <i> <freeze|veto> <vault> <nonce>   one member's own approval
//!   ping <set>                          check that every member is alive and genuine
//!   receipts <set>                      check who approved what
mod mail;
mod node;
mod show;

use mail::*;
use serde_json::{json, Value};
use std::fs;
use threshold_ml_dsa::{coordinator, params::get_threshold_params, verify};

// Ask every listed member for one group signature, then combine their answers.
fn sign(set: &str, tier: u8, preimage: &str, members: &[u8]) -> Result<String, String> {
    if members.len() != tier as usize || members.iter().any(|&m| m > 2) || !members.windows(2).all(|w| w[0] < w[1]) {
        return Err(format!("{} member(s) cannot sign for tier {tier}", members.len()));
    }
    let name = if tier == 2 { "spend" } else { "full" };
    let pk: [u8; 1312] = unhex(&read(&public(set).join(name).join("public_key.hex"))?)?.try_into().map_err(|_| "bad public key")?;
    let payload = sha256(&unhex(preimage)?);
    let params = get_threshold_params(tier, 3).ok_or("unsupported tier")?;
    let slots = params.k_reps as usize;
    let request = Request::open(json!({"kind":"sign","set":set,"tier":tier,"preimage":preimage,"members":members}))?;

    // A signing round can be rejected by the maths, so allow several fresh attempts.
    for attempt in 0..100 {
        request.put(&format!("attempt{attempt}"), &json!({"session": hex(&random())}))?;
        let (mut reveals, mut responses) = (Vec::new(), Vec::new());
        for &m in members {
            let answer = request.get(set, m, &format!("a{attempt}.r3"))?;
            let reveal = request.get(set, m, &format!("a{attempt}.r2"))?;
            reveals.push(node::unpack_reveal(&unhex(text(&reveal, "reveal")?)?, slots));
            responses.push(node::unpack_responses(&unhex(text(&answer, "z")?)?)?);
        }
        let w = coordinator::aggregate_commitments(&reveals, slots).map_err(err)?;
        let z = coordinator::aggregate_responses(&responses, slots).map_err(err)?;
        if let Ok(signature) = coordinator::combine(&pk, &payload, &w, &z, &params) {
            request.finish(true);
            return Ok(hex(&signature));
        }
    }
    request.finish(false);
    Err("no valid signature after 100 attempts".into())
}

fn keygen(set: &str) -> Result<(), String> {
    if public(set).exists() {
        return Err(format!("key set '{set}' already exists"));
    }
    let request = Request::open(json!({"kind":"keygen","set":set}))?;
    let mut seen: Option<Value> = None;
    for m in 0..3 {
        let done = request.get(set, m, "done")?;
        if seen.as_ref().is_some_and(|s| s != &done) {
            return Err("members disagree about the new keys".into());
        }
        seen = Some(done);
    }
    // The escape secret belongs to the vault owner, not to any member. Keep it offline.
    write(&public(set).join("escape.txt"), &hex(&random()))?;
    request.finish(true);
    println!("Created key set '{set}': three members, each holding only its own pieces");
    Ok(())
}

fn member(set: &str, i: u8, action: &str, vault: &str, nonce: u64) -> Result<String, String> {
    let request = Request::open(json!({"kind":"member","set":set,"member":i,"action":action,"vault":vault,"nonce":nonce}))?;
    let answer = request.get(set, i, "signature")?;
    request.finish(true);
    Ok(text(&answer, "signature")?.to_string())
}

// Every member signs a fresh random number with its own key.
fn ping(set: &str) -> Result<(), String> {
    let request = Request::open(json!({"kind":"ping","set":set,"challenge":hex(&random())}))?;
    for m in 0..3 {
        match request.get(set, m, "pong") {
            Ok(_) => println!("Member {m}: alive, key verified"),
            Err(e) => println!("Member {m}: NOT available ({e})"),
        }
    }
    request.finish(true);
    Ok(())
}

// Receipts are signed by the members, so anyone with the public keys can check them.
fn receipts(set: &str) -> Result<(), String> {
    let folder = root().join("receipts");
    let mut files: Vec<_> = fs::read_dir(&folder).map_err(|_| "no receipts yet")?.flatten().map(|e| e.path()).collect();
    files.sort();
    for file in files {
        let r: Value = serde_json::from_str(&read(&file)?).map_err(err)?;
        if text(&r, "set")? != set {
            continue;
        }
        let m = r["member"].as_u64().ok_or("bad receipt")? as u8;
        let message = node::receipt_message(text(&r, "payload")?, r["tier"].as_u64().unwrap_or(0), &r["members"]);
        let good = verify::verify(&unhex(text(&r, "signature")?)?, &message, &member_key(set, m)?);
        println!("{}  member {m} approved {}... ({} of 3, with {})", if good { "VALID  " } else { "INVALID" }, &text(&r, "payload")?[..16], r["tier"], r["members"]);
    }
    Ok(())
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    let number = |s: &str| s.parse::<u8>().map_err(err);
    let result = match args.as_slice() {
        ["node", i] => number(i).and_then(|i| node::run(i, false)),
        ["node", i, "--auto"] => number(i).and_then(|i| node::run(i, true)),
        ["keygen", set] => keygen(set),
        ["sign", set, tier, preimage, members] => number(tier)
            .and_then(|tier| {
                let list = members.split(',').map(number).collect::<Result<Vec<_>, _>>()?;
                sign(set, tier, preimage, &list)
            })
            .map(|s| println!("{s}")),
        ["member", set, i, action, vault, nonce] => number(i)
            .and_then(|i| member(set, i, action, vault, nonce.parse().map_err(err)?))
            .map(|s| println!("{s}")),
        ["ping", set] => ping(set),
        ["receipts", set] => receipts(set),
        _ => Err("commands: node | keygen | sign | member | ping | receipts".into()),
    };
    if let Err(e) = result {
        eprintln!("Refused: {e}");
        std::process::exit(1);
    }
}
