extern crate std;
use super::*;

fn hex(text: &str) -> std::vec::Vec<u8> {
    let t = text.trim();
    (0..t.len()).step_by(2).map(|i| u8::from_str_radix(&t[i..i + 2], 16).unwrap()).collect()
}

macro_rules! data {
    ($mode:literal, $file:literal) => {
        hex(include_str!(concat!("../../data/", $mode, "/", $file)))
    };
}

type Files = (std::vec::Vec<u8>, std::vec::Vec<u8>, std::vec::Vec<u8>); // key, message, signature

fn standard() -> Files {
    (data!("standard", "public_key.hex"), data!("standard", "message.hex"), data!("standard", "signature.hex"))
}

fn advanced() -> Files {
    (data!("advanced", "public_key.hex"), data!("advanced", "message.hex"), data!("advanced", "signature.hex"))
}

fn setup<'a>(env: &Env, files: Files) -> (VerifyClient<'a>, Bytes, [u8; 2420]) {
    let pk: [u8; 1312] = files.0.try_into().unwrap();
    let sig: [u8; 2420] = files.2.try_into().unwrap();
    let id = env.register(Verify, (BytesN::from_array(env, &pk),));
    (VerifyClient::new(env, &id), Bytes::from_slice(env, &files.1), sig)
}

#[test]
fn both_modes_are_accepted() {
    for files in [standard(), advanced()] {
        let env = Env::default();
        let (client, msg, sig) = setup(&env, files);
        assert!(client.verify(&msg, &BytesN::from_array(&env, &sig)));
    }
}

#[test]
#[should_panic]
fn changed_message_is_rejected() {
    let env = Env::default();
    let (client, mut msg, sig) = setup(&env, standard());
    msg.push_back(1);
    client.verify(&msg, &BytesN::from_array(&env, &sig));
}

#[test]
#[should_panic]
fn another_groups_signature_is_rejected() {
    let env = Env::default();
    let (client, msg, _) = setup(&env, standard());
    let other: [u8; 2420] = advanced().2.try_into().unwrap();
    client.verify(&msg, &BytesN::from_array(&env, &other));
}
