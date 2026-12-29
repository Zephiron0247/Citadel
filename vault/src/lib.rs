//! Citadel vault: a Stellar account run by a group of three.
//!
//! - 2 of 3 members can pay up to a daily limit.
//! - 3 of 3 members can do anything.
//! - Any 1 member can freeze the 2-of-3 payments for a while.
//! - 2 of 3 can replace keys (lost device) after a wait that any 1 member can veto.
//! - Escape hatch: one secret, checked with SHA-256 only, locks the vault and
//!   sends the money to a safe address fixed at creation.
#![no_std]

use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contracterror, contractevent, contractimpl, contracttype,
    crypto::Hash,
    token::TokenClient,
    xdr::ToXdr,
    Address, Bytes, BytesN, Env, Symbol, TryFromVal, Vec,
};

const DAY: u64 = 86_400; // seconds
const FREEZE: u64 = DAY; // how long one freeze lasts
const FREEZE_COOLDOWN: u64 = 7 * DAY; // same member must wait this long to freeze again
const ROTATE_WAIT: u64 = 2 * DAY; // waiting time for a 2-of-3 key change
const MAX_PAYMENTS: u32 = 20;
// Stop the vault being archived: when under 30 days of life remain, extend to 90.
const TTL_LOW: u32 = 30 * 17_280;
const TTL_HIGH: u32 = 90 * 17_280;

#[contracttype]
#[derive(Clone)]
pub struct Keys {
    pub spend: BytesN<1312>,        // group key that needs 2 of 3
    pub full: BytesN<1312>,         // group key that needs 3 of 3
    pub members: Vec<BytesN<1312>>, // each member's own key (freeze and veto only)
}

/// Fixed rules, chosen once when the vault is created.
#[contracttype]
#[derive(Clone)]
pub struct Rules {
    pub token: Address,           // the money the daily limit counts
    pub daily_limit: i128,        // most that 2 of 3 can pay per day
    pub safe: Address,            // where the escape hatch sends money
    pub escape_hash: BytesN<32>,  // SHA-256 of the offline secret
}

/// What a group signature looks like on chain.
#[contracttype]
#[derive(Clone)]
pub struct Approval {
    pub tier: u32, // 2 or 3: which group key signed
    pub signature: BytesN<2420>,
    pub receipt_hash: BytesN<32>,
}

#[contractevent(topics = ["receipt"], data_format = "single-value")]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ReceiptEvent {
    pub receipt_hash: BytesN<32>,
}

#[contracttype]
pub enum Data {
    Keys,
    Rules,
    Escaped,           // true once the hatch has been used
    FrozenUntil,       // time the current freeze ends
    LastFreeze(u32),   // when this member last froze
    Spent,             // (day number, amount paid that day)
    Pending,           // (new keys, time they may be applied)
    Nonce,             // stops a freeze or veto message being reused
    Receipt(BytesN<32>),
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum VaultError {
    BadSetup = 1,
    Escaped = 2,
    Frozen = 3,
    NotAllowedForTwo = 4,
    OverLimit = 5,
    BadPayment = 6,
    TooSoon = 7,
    NothingPending = 8,
    BadMember = 9,
    WrongSecret = 10,
}

#[contract]
pub struct Vault;

#[contractimpl]
impl Vault {
    pub fn __constructor(env: Env, keys: Keys, rules: Rules) -> Result<(), VaultError> {
        check_keys(&keys)?;
        if rules.daily_limit <= 0 || rules.safe == env.current_contract_address() {
            return Err(VaultError::BadSetup);
        }
        env.storage().instance().set(&Data::Keys, &keys);
        env.storage().instance().set(&Data::Rules, &rules);
        keep_alive(&env);
        Ok(())
    }

    /// Payroll: up to 20 payments with one 2-of-3 (or 3-of-3) approval, inside the daily limit.
    pub fn pay(env: Env, payments: Vec<(Address, i128)>) -> Result<(), VaultError> {
        not_escaped(&env)?;
        env.current_contract_address().require_auth(); // runs __check_auth below
        if payments.is_empty() || payments.len() > MAX_PAYMENTS {
            return Err(VaultError::BadPayment);
        }
        let rules = rules(&env);
        let today = env.ledger().timestamp() / DAY;
        let (day, mut spent): (u64, i128) =
            env.storage().instance().get(&Data::Spent).unwrap_or((today, 0));
        if day != today {
            spent = 0; // a new day starts from zero
        }
        for (_, amount) in payments.iter() {
            if amount <= 0 {
                return Err(VaultError::BadPayment);
            }
            spent = spent.checked_add(amount).ok_or(VaultError::OverLimit)?;
        }
        if spent > rules.daily_limit {
            return Err(VaultError::OverLimit);
        }
        env.storage().instance().set(&Data::Spent, &(today, spent));
        let token = TokenClient::new(&env, &rules.token);
        for (to, amount) in payments.iter() {
            token.transfer(&env.current_contract_address(), &to, &amount);
        }
        keep_alive(&env);
        Ok(())
    }

    /// One member stops 2-of-3 payments for a day, using only their own key.
    pub fn freeze(env: Env, member: u32, signature: BytesN<2420>) -> Result<(), VaultError> {
        not_escaped(&env)?;
        let now = env.ledger().timestamp();
        let last: Option<u64> = env.storage().instance().get(&Data::LastFreeze(member));
        if last.is_some_and(|t| now < t + FREEZE_COOLDOWN) {
            return Err(VaultError::TooSoon);
        }
        check_member(&env, member, "freeze", &signature)?;
        env.storage().instance().set(&Data::LastFreeze(member), &now);
        env.storage().instance().set(&Data::FrozenUntil, &(now + FREEZE));
        keep_alive(&env);
        Ok(())
    }

    /// 2 of 3 (or 3 of 3) ask to replace the keys. Nothing changes until the wait is over.
    pub fn propose(env: Env, new_keys: Keys) -> Result<(), VaultError> {
        not_escaped(&env)?;
        env.current_contract_address().require_auth();
        check_keys(&new_keys)?;
        let ready = env.ledger().timestamp() + ROTATE_WAIT;
        env.storage().instance().set(&Data::Pending, &(new_keys, ready));
        keep_alive(&env);
        Ok(())
    }

    /// Any one member cancels a waiting key change.
    pub fn veto(env: Env, member: u32, signature: BytesN<2420>) -> Result<(), VaultError> {
        not_escaped(&env)?;
        if !env.storage().instance().has(&Data::Pending) {
            return Err(VaultError::NothingPending);
        }
        check_member(&env, member, "veto", &signature)?;
        env.storage().instance().remove(&Data::Pending);
        keep_alive(&env);
        Ok(())
    }

    /// Anyone can finish a key change once the wait is over.
    pub fn apply(env: Env) -> Result<(), VaultError> {
        not_escaped(&env)?;
        let (keys, ready): (Keys, u64) = env
            .storage()
            .instance()
            .get(&Data::Pending)
            .ok_or(VaultError::NothingPending)?;
        if env.ledger().timestamp() < ready {
            return Err(VaultError::TooSoon);
        }
        set_keys(&env, &keys);
        Ok(())
    }

    /// All 3 members replace the keys at once. Only a 3-of-3 approval passes __check_auth.
    pub fn rotate_now(env: Env, new_keys: Keys) -> Result<(), VaultError> {
        not_escaped(&env)?;
        env.current_contract_address().require_auth();
        check_keys(&new_keys)?;
        set_keys(&env, &new_keys);
        Ok(())
    }

    /// Escape hatch. Whoever knows the secret can only do one thing: send this
    /// vault's money to the safe address. Call again to sweep later deposits.
    pub fn escape(env: Env, secret: BytesN<32>, tokens: Vec<Address>) -> Result<(), VaultError> {
        let rules = rules(&env);
        let hash = env.crypto().sha256(&Bytes::from_array(&env, &secret.to_array()));
        if hash.to_array() != rules.escape_hash.to_array() {
            return Err(VaultError::WrongSecret);
        }
        env.storage().instance().set(&Data::Escaped, &true); // lock first, then move
        let me = env.current_contract_address();
        for token in tokens.iter() {
            let client = TokenClient::new(&env, &token);
            let balance = client.balance(&me);
            if balance > 0 {
                client.transfer(&me, &rules.safe, &balance);
            }
        }
        keep_alive(&env);
        Ok(())
    }

    /// Anyone can pay to keep the vault from being archived.
    pub fn keep_alive(env: Env) {
        keep_alive(&env);
    }

    pub fn keys(env: Env) -> Keys {
        env.storage().instance().get(&Data::Keys).unwrap()
    }

    pub fn nonce(env: Env) -> u64 {
        env.storage().instance().get(&Data::Nonce).unwrap_or(0)
    }

    pub fn has_receipt(env: Env, hash: BytesN<32>) -> bool {
        env.storage().instance().has(&Data::Receipt(hash))
    }

    /// The 32 bytes a member signs to freeze or veto. It names this vault,
    /// the action and a counter, so it cannot be reused anywhere else.
    pub fn member_message(env: Env, action: Symbol) -> BytesN<32> {
        let data = (env.current_contract_address(), action, Self::nonce(env.clone())).to_xdr(&env);
        env.crypto().sha256(&data).to_bytes()
    }
}

#[contractimpl]
impl CustomAccountInterface for Vault {
    type Signature = Approval;
    type Error = VaultError;

    /// Stellar calls this whenever the vault must approve something.
    fn __check_auth(
        env: Env,
        signature_payload: Hash<32>,
        approval: Approval,
        auth_contexts: Vec<Context>,
    ) -> Result<(), VaultError> {
        not_escaped(&env)?; // after an escape, the group keys are dead for good
        let keys = Self::keys(env.clone());
        let public_key = match approval.tier {
            2 => keys.spend,
            3 => keys.full,
            _ => return Err(VaultError::BadSetup),
        };
        let message = Bytes::from_array(&env, &signature_payload.to_array());
        // Stops everything if the signature is wrong.
        env.crypto()
            .ml_dsa_44_verify(&public_key, &message, &approval.signature, &Bytes::new(&env));
        env.storage()
            .instance()
            .set(&Data::Receipt(approval.receipt_hash.clone()), &true);
        ReceiptEvent { receipt_hash: approval.receipt_hash }.publish(&env);

        if approval.tier == 3 {
            return Ok(()); // everyone agreed
        }
        // 2 of 3 may only call pay() or propose() on this vault, nothing else.
        let frozen_until: u64 = env.storage().instance().get(&Data::FrozenUntil).unwrap_or(0);
        for context in auth_contexts.iter() {
            let Context::Contract(call) = context else {
                return Err(VaultError::NotAllowedForTwo);
            };
            let is_pay = call.fn_name == Symbol::new(&env, "pay");
            let is_propose = call.fn_name == Symbol::new(&env, "propose");
            if call.contract != env.current_contract_address() || !(is_pay || is_propose) {
                return Err(VaultError::NotAllowedForTwo);
            }
            if is_pay && env.ledger().timestamp() < frozen_until {
                return Err(VaultError::Frozen);
            }
        }
        Ok(())
    }
}

fn rules(env: &Env) -> Rules {
    env.storage().instance().get(&Data::Rules).unwrap()
}

fn not_escaped(env: &Env) -> Result<(), VaultError> {
    if env.storage().instance().has(&Data::Escaped) {
        return Err(VaultError::Escaped);
    }
    Ok(())
}

// Three different members, and the two group keys must differ.
fn check_keys(keys: &Keys) -> Result<(), VaultError> {
    let m = &keys.members;
    if keys.spend == keys.full || m.len() != 3 {
        return Err(VaultError::BadSetup);
    }
    let (a, b, c) = (m.get_unchecked(0), m.get_unchecked(1), m.get_unchecked(2));
    if a == b || a == c || b == c {
        return Err(VaultError::BadSetup);
    }
    Ok(())
}

fn set_keys(env: &Env, keys: &Keys) {
    env.storage().instance().set(&Data::Keys, keys);
    env.storage().instance().remove(&Data::Pending);
    keep_alive(env);
}

fn check_member(env: &Env, member: u32, action: &str, signature: &BytesN<2420>) -> Result<(), VaultError> {
    let key = Vault::keys(env.clone()).members.get(member).ok_or(VaultError::BadMember)?;
    let action = Symbol::try_from_val(env, &action).map_err(|_| VaultError::BadMember)?;
    let message = Vault::member_message(env.clone(), action);
    let message = Bytes::from_array(env, &message.to_array());
    env.crypto().ml_dsa_44_verify(&key, &message, signature, &Bytes::new(env));
    env.storage().instance().set(&Data::Nonce, &(Vault::nonce(env.clone()) + 1));
    Ok(())
}

fn keep_alive(env: &Env) {
    env.storage().instance().extend_ttl(TTL_LOW, TTL_HIGH);
}

#[cfg(test)]
mod test;
