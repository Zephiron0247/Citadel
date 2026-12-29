//! Citadel signer (the three members still run inside one program; splitting them is next).
//!   setup  <set>                       make both group keys, member keys and the escape secret
//!   sign   <set> <2|3> <hex> <members> one group signature, e.g. members 0,2
//!   member <set> <0|1|2> <hex>         one member's own signature (freeze, veto)
use rand::{rngs::OsRng, RngCore};
use std::{env, fs};
use threshold_ml_dsa::{dkg, rss::ThresholdPrivateKey, sdk::ThresholdMlDsa44Sdk, verify};

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn unhex(text: &str) -> Vec<u8> {
    let t = text.trim();
    (0..t.len()).step_by(2).map(|i| u8::from_str_radix(&t[i..i + 2], 16).expect("bad hex")).collect()
}

fn random() -> [u8; 32] {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    bytes
}

// keys/<set>/ next to this program's source, so it works from any directory.
fn folder(set: &str) -> String {
    format!("{}/../keys/{set}", env!("CARGO_MANIFEST_DIR"))
}

// Makes one group key where `need` of 3 members must sign, and saves the pieces.
fn make_group(dir: &str, need: u8) {
    let (pk, keys, _) = dkg::simulate(need, 3, random(), &mut OsRng).expect("key setup failed");
    fs::create_dir_all(dir).unwrap();
    for (i, key) in keys.iter().enumerate() {
        fs::write(format!("{dir}/share-{i}.bin"), &key.to_bytes().unwrap()[..]).unwrap(); // SECRET
    }
    fs::write(format!("{dir}/public_key.hex"), hex(&pk)).unwrap();
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    match args.as_slice() {
        ["setup", set] => {
            let dir = folder(set);
            // Never overwrite keys: money in an old vault would be stuck.
            assert!(fs::metadata(&dir).is_err(), "keys already exist in {dir}");
            make_group(&format!("{dir}/spend"), 2);
            make_group(&format!("{dir}/full"), 3);
            for i in 0..3 {
                let (pk, sk) = verify::keygen(&random()); // this member's own key
                fs::write(format!("{dir}/member-{i}.sk"), &sk[..]).unwrap(); // SECRET
                fs::write(format!("{dir}/member-{i}.hex"), hex(&pk)).unwrap();
            }
            fs::write(format!("{dir}/escape.txt"), hex(&random())).unwrap(); // SECRET: keep offline
            println!("Created key set '{set}'");
        }
        ["sign", set, tier, payload, members] => {
            let name = match *tier {
                "2" => "spend",
                "3" => "full",
                _ => panic!("tier must be 2 or 3"),
            };
            let dir = format!("{}/{name}", folder(set));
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
                    eprintln!("Refused: {} member(s) cannot sign for tier {tier} ({e:?})", ids.len());
                    std::process::exit(1);
                }
            }
        }
        ["member", set, i, payload] => {
            let sk = fs::read(format!("{}/member-{i}.sk", folder(set))).expect("no such member");
            let sig = verify::sign_standard(&unhex(payload), &sk, &random()).expect("signing failed");
            println!("{}", hex(&sig));
        }
        _ => {
            eprintln!("usage: setup <set> | sign <set> <tier> <hex> <members> | member <set> <i> <hex>");
            std::process::exit(2);
        }
    }
}
