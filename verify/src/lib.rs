#![no_std]
use soroban_sdk::{contract, contractimpl, symbol_short, Bytes, BytesN, Env};

#[contract]
pub struct Verify; // Citadel vault: checks the group approval

#[contractimpl]
impl Verify {
    // Saves the group's single public key when the contract is deployed.
    pub fn __constructor(env: Env, public_key: BytesN<1312>) {
        env.storage().instance().set(&symbol_short!("pk"), &public_key);
    }

    // Stellar's own ML-DSA-44 check. A bad approval makes the whole call fail.
    pub fn verify(env: Env, message: Bytes, signature: BytesN<2420>) -> bool {
        let pk: BytesN<1312> = env.storage().instance().get(&symbol_short!("pk")).unwrap();
        env.crypto().ml_dsa_44_verify(&pk, &message, &signature, &Bytes::new(&env));
        true
    }
}

#[cfg(test)]
mod test;
