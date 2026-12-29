use rand::rngs::OsRng;
use std::fs;
use threshold_ml_dsa::{dkg, sdk::ThresholdMlDsa44Sdk};

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

// Makes a group needing `needed` of 3, signs with each allowed set, saves one signature.
fn run(mode: &str, needed: u8, allowed: &[&[u8]]) {
    // Key setup where no step ever builds the whole secret key.
    // (All three still run in this one test program.)
    let (pk, keys, _) = dkg::simulate(needed, 3, [7u8; 32], &mut OsRng).expect("setup failed");
    let mut group = ThresholdMlDsa44Sdk::from_party_keys(pk, keys, 100).expect("bad keys");

    let message = format!("round two, {mode} mode: pay 10 to Bolt").into_bytes();
    let mut signature = None;
    for members in allowed {
        let sig = group.threshold_sign(members, &message, &mut OsRng).expect("signing failed");
        assert!(group.verify(&message, &sig));
        println!("{mode}: members {members:?} signed");
        signature = Some(sig);
    }
    // The library must refuse a group that is too small.
    let too_few = &allowed[0][..(needed - 1) as usize];
    assert!(group.threshold_sign(too_few, &message, &mut OsRng).is_err());

    let dir = format!("../data/{mode}");
    fs::create_dir_all(&dir).unwrap();
    fs::write(format!("{dir}/public_key.hex"), hex(&pk)).unwrap();
    fs::write(format!("{dir}/message.hex"), hex(&message)).unwrap();
    fs::write(format!("{dir}/signature.hex"), hex(&signature.unwrap())).unwrap();
}

fn main() {
    run("standard", 2, &[&[0, 1], &[0, 2], &[1, 2]]); // 2 of 3
    run("advanced", 3, &[&[0, 1, 2]]); // 3 of 3
    println!("Done. Files written to data/");
}
