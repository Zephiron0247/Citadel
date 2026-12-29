extern crate std;
use super::*;
use rand::rngs::OsRng;
use soroban_sdk::{vec, IntoVal};
use threshold_ml_dsa::{dkg, sdk::ThresholdMlDsa44Sdk};

fn group(need: u8) -> ThresholdMlDsa44Sdk {
    let (pk, keys, _) = dkg::simulate(need, 3, [1u8; 32], &mut OsRng).unwrap();
    ThresholdMlDsa44Sdk::from_party_keys(pk, keys, 100).unwrap()
}

fn check(need: u8, members: &[u8]) {
    let env = Env::default();
    let mut g = group(need);
    let id = env.register(Vault, (BytesN::from_array(&env, g.pk()), need as u32));
    let payload = [7u8; 32];
    let sig = g.threshold_sign(members, &payload, &mut OsRng).unwrap();
    let call = |p: [u8; 32]| {
        env.try_invoke_contract_check_auth::<VaultError>(
            &id,
            &BytesN::from_array(&env, &p),
            BytesN::<2420>::from_array(&env, &sig).into_val(&env),
            &vec![&env],
        )
    };
    assert!(call(payload).is_ok(), "real approval must pass");
    assert!(call([8u8; 32]).is_err(), "approval must not work for something else");
}

#[test]
fn two_of_three() {
    check(2, &[0, 2]);
}

#[test]
fn three_of_three() {
    check(3, &[0, 1, 2]);
}

#[test]
#[should_panic]
fn rejects_bad_mode() {
    let env = Env::default();
    let g = group(2);
    env.register(Vault, (BytesN::from_array(&env, g.pk()), 1u32));
}

#[test]
fn rotate_needs_approval() {
    let env = Env::default();
    let (a, b) = (group(2), group(3));
    let id = env.register(Vault, (BytesN::from_array(&env, a.pk()), 2u32));
    let client = VaultClient::new(&env, &id);
    // Nobody approved, so the change is refused.
    assert!(client.try_rotate(&BytesN::from_array(&env, b.pk()), &3).is_err());
    assert_eq!(client.threshold(), 2);
}
