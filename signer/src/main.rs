//! Citadel signer (step 1: one program; step 2 will split it into three).
//! setup <standard|advanced>                 make a key group and save it in keys/<mode>/
//! sign  <mode> <32-byte hex> <members 0,2>  print one signature from those members
use rand::rngs::OsRng;
use std::{env, fs};
use threshold_ml_dsa::{dkg, rss::ThresholdPrivateKey, sdk::ThresholdMlDsa44Sdk};

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn unhex(text: &str) -> Vec<u8> {
    let t = text.trim();
    (0..t.len()).step_by(2).map(|i| u8::from_str_radix(&t[i..i + 2], 16).expect("bad hex")).collect()
}

// Folder for one mode, next to this program's source (works from any directory).
fn folder(mode: &str) -> String {
    format!("{}/../keys/{mode}", env!("CARGO_MANIFEST_DIR"))
}

fn need(mode: &str) -> u8 {
    match mode {
        "standard" => 2, // 2 of 3
        "advanced" => 3, // 3 of 3
        _ => panic!("mode must be standard or advanced"),
    }
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    match args.as_slice() {
        ["setup", mode] => {
            let dir = folder(mode);
            // Never overwrite a key: the money in the old vault would be stuck.
            assert!(fs::metadata(format!("{dir}/public_key.hex")).is_err(), "keys already exist in {dir}");
            let mut context = [0u8; 32];
            rand::RngCore::fill_bytes(&mut OsRng, &mut context); // fresh session id
            let (pk, keys, _) = dkg::simulate(need(mode), 3, context, &mut OsRng).expect("setup failed");
            fs::create_dir_all(&dir).unwrap();
            for (i, key) in keys.iter().enumerate() {
                // SECRET: each file is one member's piece.
                fs::write(format!("{dir}/share-{i}.bin"), &key.to_bytes().unwrap()[..]).unwrap();
            }
            fs::write(format!("{dir}/public_key.hex"), hex(&pk)).unwrap();
            println!("Created {mode} keys in {dir}");
        }
        ["sign", mode, payload, members] => {
            let dir = folder(mode);
            let pk: [u8; 1312] = unhex(&fs::read_to_string(format!("{dir}/public_key.hex")).unwrap())
                .try_into()
                .expect("bad public key");
            let keys = (0..3)
                .map(|i| ThresholdPrivateKey::from_bytes(&fs::read(format!("{dir}/share-{i}.bin")).unwrap()).expect("bad share"))
                .collect();
            let mut group = ThresholdMlDsa44Sdk::from_party_keys(pk, keys, 100).expect("bad keys");
            let ids: Vec<u8> = members.split(',').map(|m| m.parse().expect("bad member")).collect();
            match group.threshold_sign(&ids, &unhex(payload), &mut OsRng) {
                Ok(sig) => println!("{}", hex(&sig)),
                Err(e) => {
                    eprintln!("Refused: {} member(s) cannot sign in {mode} mode ({e:?})", ids.len());
                    std::process::exit(1);
                }
            }
        }
        _ => {
            eprintln!("usage: setup <mode> | sign <mode> <hex> <members>");
            std::process::exit(2);
        }
    }
}
