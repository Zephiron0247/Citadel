//! Payments are tested end to end: a real group signature over the real
//! Stellar approval payload, checked by the vault itself.
extern crate std;
use super::*;
use rand::{rngs::OsRng, RngCore};
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::StellarAssetClient,
    vec,
    xdr::{
        HashIdPreimage, HashIdPreimageSorobanAuthorization, InvokeContractArgs, Limits, ScVal,
        SorobanAddressCredentials, SorobanAuthorizationEntry, SorobanAuthorizedFunction,
        SorobanAuthorizedInvocation, SorobanCredentials, WriteXdr,
    },
    IntoVal, Val,
};
use threshold_ml_dsa::{dkg, sdk::ThresholdMlDsa44Sdk, verify};

const SECRET: [u8; 32] = [9u8; 32];
const RECEIPT_HASH: [u8; 32] = [0x5a; 32];

struct World {
    env: Env,
    vault: Address,
    token: Address,
    safe: Address,
    spend: ThresholdMlDsa44Sdk,
    full: ThresholdMlDsa44Sdk,
    member_secrets: std::vec::Vec<std::vec::Vec<u8>>,
    keys: Keys,
}

fn random() -> [u8; 32] {
    let mut b = [0u8; 32];
    OsRng.fill_bytes(&mut b);
    b
}

fn group(need: u8) -> ThresholdMlDsa44Sdk {
    let (pk, keys, _) = dkg::simulate(need, 3, random(), &mut OsRng).unwrap();
    ThresholdMlDsa44Sdk::from_party_keys(pk, keys, 100).unwrap()
}

fn key(env: &Env, bytes: &[u8]) -> BytesN<1312> {
    BytesN::from_array(env, bytes.try_into().unwrap())
}

fn world() -> World {
    let env = Env::default();
    env.ledger().set_timestamp(100 * DAY);
    let (spend, full) = (group(2), group(3));
    let mut members = Vec::new(&env);
    let mut member_secrets = std::vec::Vec::new();
    for _ in 0..3 {
        let (pk, sk) = verify::keygen(&random());
        members.push_back(key(&env, &pk));
        member_secrets.push(sk.to_vec());
    }
    let keys = Keys { spend: key(&env, spend.pk()), full: key(&env, full.pk()), members };
    let token = env.register_stellar_asset_contract_v2(Address::generate(&env)).address();
    let safe = Address::generate(&env);
    let rules = Rules {
        token: token.clone(),
        daily_limit: 100,
        safe: safe.clone(),
        escape_hash: env.crypto().sha256(&Bytes::from_array(&env, &SECRET)).to_bytes(),
    };
    let vault = env.register(Vault, (keys.clone(), rules));
    env.mock_all_auths(); // only to mint the starting money
    StellarAssetClient::new(&env, &token).mint(&vault, &1_000);
    env.set_auths(&[]); // from here on, real signatures only
    World { env, vault, token, safe, spend, full, member_secrets, keys }
}

impl World {
    // Signs one call with a group key and installs that approval.
    fn approve(&mut self, tier: u32, signer_tier: u32, target: &Address, function: &str, args: Vec<Val>) {
        let env = &self.env;
        let call = SorobanAuthorizedInvocation {
            function: SorobanAuthorizedFunction::ContractFn(InvokeContractArgs {
                contract_address: target.into(),
                function_name: function.try_into().unwrap(),
                args: args.iter().map(|v| ScVal::try_from_val(env, &v).unwrap()).collect::<std::vec::Vec<_>>().try_into().unwrap(),
            }),
            sub_invocations: Default::default(),
        };
        let nonce = i64::from_le_bytes(random()[..8].try_into().unwrap());
        let until = env.ledger().sequence() + 100;
        let preimage = HashIdPreimage::SorobanAuthorization(HashIdPreimageSorobanAuthorization {
            network_id: env.ledger().network_id().to_array().into(),
            nonce,
            signature_expiration_ledger: until,
            invocation: call.clone(),
        });
        let bytes = preimage.to_xdr(Limits::none()).unwrap();
        let payload = env.crypto().sha256(&Bytes::from_slice(env, &bytes)).to_array();
        let sig = if signer_tier == 2 {
            self.spend.threshold_sign(&[0, 2], &payload, &mut OsRng).unwrap()
        } else {
            self.full.threshold_sign(&[0, 1, 2], &payload, &mut OsRng).unwrap()
        };
        let approval = Approval {
            tier,
            signature: BytesN::from_array(env, sig.as_slice().try_into().unwrap()),
            receipt_hash: BytesN::from_array(env, &RECEIPT_HASH),
        };
        let value: Val = approval.into_val(env);
        env.set_auths(&[SorobanAuthorizationEntry {
            credentials: SorobanCredentials::Address(SorobanAddressCredentials {
                address: (&self.vault).into(),
                nonce,
                signature_expiration_ledger: until,
                signature: ScVal::try_from_val(env, &value).unwrap(),
            }),
            root_invocation: call,
        }]);
    }

    fn client(&self) -> VaultClient<'static> {
        VaultClient::new(&self.env, &self.vault)
    }

    fn balance(&self, of: &Address) -> i128 {
        TokenClient::new(&self.env, &self.token).balance(of)
    }

    fn pay(&mut self, tier: u32, list: &[i128]) -> bool {
        let mut payments = Vec::new(&self.env);
        for a in list {
            payments.push_back((Address::generate(&self.env), *a));
        }
        let vault = self.vault.clone();
        let args = (payments.clone(),).into_val(&self.env);
        self.approve(tier, tier, &vault, "pay", args);
        self.client().try_pay(&payments).is_ok()
    }

    // A direct token transfer, not through pay().
    fn direct(&mut self, tier: u32, amount: i128) -> bool {
        let to = Address::generate(&self.env);
        let token = self.token.clone();
        let args = (self.vault.clone(), to.clone(), amount).into_val(&self.env);
        self.approve(tier, tier, &token, "transfer", args);
        TokenClient::new(&self.env, &token).try_transfer(&self.vault, &to, &amount).is_ok()
    }

    fn member_sig(&self, member: usize, action: &str) -> BytesN<2420> {
        let message = self.client().member_message(&Symbol::new(&self.env, action)).to_array();
        let sig = verify::sign_standard(&message, &self.member_secrets[member], &random()).unwrap();
        BytesN::from_array(&self.env, sig.as_slice().try_into().unwrap())
    }

    fn new_keys(&self) -> Keys {
        let (a, b) = (group(2), group(3));
        Keys { spend: key(&self.env, a.pk()), full: key(&self.env, b.pk()), members: self.keys.members.clone() }
    }

    fn propose(&mut self, keys: &Keys) -> bool {
        let vault = self.vault.clone();
        let args = (keys.clone(),).into_val(&self.env);
        self.approve(2, 2, &vault, "propose", args);
        self.client().try_propose(keys).is_ok()
    }

    fn escape(&self, secret: [u8; 32]) -> bool {
        self.env.set_auths(&[]);
        let tokens = vec![&self.env, self.token.clone()];
        self.client().try_escape(&BytesN::from_array(&self.env, &secret), &tokens).is_ok()
    }

    fn later(&self, seconds: u64) {
        self.env.ledger().with_mut(|l| l.timestamp += seconds);
    }
}

#[test]
fn two_members_stay_within_the_daily_limit() {
    let mut w = world();
    assert!(w.pay(2, &[60]));
    assert!(!w.pay(2, &[41]), "60 + 41 is over 100");
    assert!(w.pay(2, &[40]));
    w.later(DAY);
    assert!(w.pay(2, &[100]), "new day, new limit");
}

#[test]
fn payroll_counts_the_total() {
    let mut w = world();
    assert!(!w.pay(2, &[40, 40, 40]));
    assert!(!w.pay(2, &[50, -10]));
    assert!(w.pay(2, &[30, 30, 30]));
    assert_eq!(w.balance(&w.vault), 910);
}

#[test]
fn two_members_cannot_use_the_token_directly() {
    let mut w = world();
    assert!(!w.direct(2, 1));
}

#[test]
fn three_members_can_go_over_the_limit() {
    let mut w = world();
    assert!(w.direct(3, 500));
    assert_eq!(w.balance(&w.vault), 500);
}

#[test]
fn valid_threshold_auth_stores_queryable_receipt_hash() {
    let mut w = world();
    let expected = BytesN::from_array(&w.env, &RECEIPT_HASH);
    let payments = vec![&w.env, (Address::generate(&w.env), 1i128)];
    let args = (payments.clone(),).into_val(&w.env);
    let vault = w.vault.clone();
    w.approve(2, 2, &vault, "pay", args);
    w.client().pay(&payments);
    assert!(w.client().has_receipt(&expected));
}

#[test]
fn a_two_member_signature_cannot_claim_to_be_three() {
    let mut w = world();
    let (to, token) = (Address::generate(&w.env), w.token.clone());
    let args = (w.vault.clone(), to.clone(), 500i128).into_val(&w.env);
    w.approve(3, 2, &token, "transfer", args);
    assert!(TokenClient::new(&w.env, &token).try_transfer(&w.vault, &to, &500).is_err());
}

#[test]
fn one_member_freezes_but_not_forever() {
    let mut w = world();
    let sig = w.member_sig(1, "freeze");
    w.client().freeze(&1, &sig);
    assert!(!w.pay(2, &[10]));
    assert!(w.direct(3, 10), "all three can still act");
    w.later(DAY);
    assert!(w.pay(2, &[10]));
    let again = w.member_sig(1, "freeze");
    assert!(w.client().try_freeze(&1, &again).is_err(), "cooldown");
}

#[test]
fn freeze_needs_that_members_own_key() {
    let w = world();
    let sig = w.member_sig(0, "freeze");
    assert!(w.client().try_freeze(&1, &sig).is_err());
}

#[test]
fn lost_device_change_waits_then_happens() {
    let mut w = world();
    let new = w.new_keys();
    assert!(w.propose(&new));
    assert!(w.client().try_apply().is_err(), "too early");
    w.later(ROTATE_WAIT);
    w.client().apply();
    assert!(w.client().keys().spend == new.spend);
}

#[test]
fn any_member_can_veto_a_key_change() {
    let mut w = world();
    let new = w.new_keys();
    assert!(w.propose(&new));
    let sig = w.member_sig(2, "veto");
    w.client().veto(&2, &sig);
    w.later(ROTATE_WAIT);
    assert!(w.client().try_apply().is_err());
}

#[test]
fn three_members_change_keys_at_once() {
    let mut w = world();
    let new = w.new_keys();
    let vault = w.vault.clone();
    let args: Vec<Val> = (new.clone(),).into_val(&w.env);
    w.approve(2, 2, &vault, "rotate_now", args.clone());
    assert!(w.client().try_rotate_now(&new).is_err(), "two are not enough");
    w.approve(3, 3, &vault, "rotate_now", args);
    w.client().rotate_now(&new);
    assert!(w.client().keys().full == new.full);
}

#[test]
fn escape_hatch_empties_the_vault_and_locks_the_group_out() {
    let mut w = world();
    assert!(w.escape(SECRET));
    assert_eq!(w.balance(&w.safe), 1_000);
    assert!(!w.pay(2, &[1]));
    assert!(!w.direct(3, 1));
}

#[test]
fn a_later_deposit_can_be_swept_too() {
    let w = world();
    assert!(w.escape(SECRET));
    w.env.mock_all_auths();
    StellarAssetClient::new(&w.env, &w.token).mint(&w.vault, &5);
    assert!(w.escape(SECRET));
    assert_eq!(w.balance(&w.safe), 1_005);
}

#[test]
fn wrong_secret_is_refused() {
    let w = world();
    assert!(!w.escape([1u8; 32]));
    assert_eq!(w.balance(&w.vault), 1_000);
}

#[test]
#[should_panic]
fn the_two_group_keys_must_differ() {
    let w = world();
    let mut keys = w.keys.clone();
    keys.full = keys.spend.clone();
    let rules = Rules {
        token: w.token.clone(),
        daily_limit: 1,
        safe: w.safe.clone(),
        escape_hash: BytesN::from_array(&w.env, &[0; 32]),
    };
    w.env.register(Vault, (keys, rules));
}
