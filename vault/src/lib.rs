#![no_std]
//! Citadel vault: an account that only moves money with the group's one ML-DSA-44 signature.
use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contracterror, contractimpl, symbol_short,
    crypto::Hash,
    Bytes, BytesN, Env, Symbol, Vec,
};

const PK: Symbol = symbol_short!("pk"); // the group's public key
const NEED: Symbol = symbol_short!("need"); // how many of 3 must sign (2 or 3)

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum VaultError {
    BadThreshold = 1, // only 2-of-3 or 3-of-3 are allowed
}

#[contract]
pub struct Vault;

#[contractimpl]
impl Vault {
    /// Runs once at deploy: store the group key and the mode.
    pub fn __constructor(env: Env, public_key: BytesN<1312>, threshold: u32) -> Result<(), VaultError> {
        Self::save(&env, public_key, threshold)
    }

    /// Move the vault to a new key or mode. The CURRENT group must approve.
    pub fn rotate(env: Env, new_public_key: BytesN<1312>, new_threshold: u32) -> Result<(), VaultError> {
        env.current_contract_address().require_auth(); // runs __check_auth below
        Self::save(&env, new_public_key, new_threshold)
    }

    /// Mode label for the website. The key itself is what really enforces 2/3 or 3/3.
    pub fn threshold(env: Env) -> u32 {
        env.storage().instance().get(&NEED).unwrap()
    }

    pub fn public_key(env: Env) -> BytesN<1312> {
        env.storage().instance().get(&PK).unwrap()
    }
}

impl Vault {
    fn save(env: &Env, public_key: BytesN<1312>, threshold: u32) -> Result<(), VaultError> {
        if threshold != 2 && threshold != 3 {
            return Err(VaultError::BadThreshold);
        }
        env.storage().instance().set(&PK, &public_key);
        env.storage().instance().set(&NEED, &threshold);
        Ok(())
    }
}

#[contractimpl]
impl CustomAccountInterface for Vault {
    type Signature = BytesN<2420>; // one ML-DSA-44 signature
    type Error = VaultError;

    /// Stellar calls this whenever the vault must approve something.
    /// `signature_payload` is a 32-byte fingerprint of exactly what is being approved.
    fn __check_auth(
        env: Env,
        signature_payload: Hash<32>,
        signature: BytesN<2420>,
        _auth_contexts: Vec<Context>,
    ) -> Result<(), VaultError> {
        let public_key: BytesN<1312> = env.storage().instance().get(&PK).unwrap();
        let message = Bytes::from_array(&env, &signature_payload.to_array());
        // Stellar's built-in check; it stops everything if the signature is wrong.
        env.crypto()
            .ml_dsa_44_verify(&public_key, &message, &signature, &Bytes::new(&env));
        Ok(())
    }
}

#[cfg(test)]
mod test;
