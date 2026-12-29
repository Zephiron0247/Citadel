//! Turns the bytes being signed into words, so a member sees what they approve.
//! The member works this out from the exact bytes it signs, so nobody can lie to it.
use crate::mail::{err, hex, sha256};
use stellar_xdr::{
    HashIdPreimage, Limits, ReadXdr, ScAddress, ScVal, ScVec, SorobanAuthorizedFunction,
    SorobanAuthorizedInvocation, WriteXdr,
};

const TESTNET: &str = "Test SDF Network ; September 2015";

fn value(v: &ScVal) -> String {
    match v {
        ScVal::Address(a) => a.to_string(),
        // Amounts are in stroops: 10,000,000 = 1 coin.
        ScVal::I128(n) => {
            let units = ((n.hi as i128) << 64) | n.lo as i128;
            format!("{}.{:07}", units / 10_000_000, (units % 10_000_000).abs())
        }
        ScVal::U32(n) => n.to_string(),
        ScVal::Vec(Some(items)) => format!("[{}]", items.iter().map(value).collect::<Vec<_>>().join(", ")),
        // A new set of keys: show a short fingerprint members can compare.
        ScVal::Map(_) => format!("(new keys, fingerprint {})", v.to_xdr(Limits::none()).map(|b| hex(&sha256(&b))[..16].to_string()).unwrap_or_default()),
        ScVal::Bytes(b) => format!("({} bytes)", b.len()),
        other => format!("{other:?}"),
    }
}

fn invocation(i: &SorobanAuthorizedInvocation, depth: usize, out: &mut String) {
    let pad = "  ".repeat(depth);
    match &i.function {
        SorobanAuthorizedFunction::ContractFn(call) => {
            out.push_str(&format!("{pad}ACTION   {}\n", call.function_name.to_utf8_string_lossy()));
            out.push_str(&format!("{pad}CONTRACT {}\n", call.contract_address));
            for arg in call.args.iter() {
                out.push_str(&format!("{pad}  {}\n", value(arg)));
            }
        }
        other => out.push_str(&format!("{pad}UNUSUAL ACTION {other:?}\n")),
    }
    for sub in i.sub_invocations.iter() {
        invocation(sub, depth + 1, out);
    }
}

// Describe a payment approval. Anything that is not a testnet approval is rejected.
pub fn approval(preimage: &[u8]) -> Result<String, String> {
    let decoded = HashIdPreimage::from_xdr(preimage, Limits { depth: 64, len: preimage.len() }).map_err(err)?;
    let (network, expires, call) = match &decoded {
        HashIdPreimage::SorobanAuthorization(a) => (&a.network_id, a.signature_expiration_ledger, &a.invocation),
        HashIdPreimage::SorobanAuthorizationWithAddress(a) => (&a.network_id, a.signature_expiration_ledger, &a.invocation),
        _ => return Err("this is not a payment approval".into()),
    };
    if network.0 != sha256(TESTNET.as_bytes()) {
        return Err("not for Stellar testnet".into());
    }
    let mut out = String::new();
    invocation(call, 0, &mut out);
    out.push_str(&format!("Expires at ledger {expires}. Fingerprint {}", &hex(&sha256(preimage))[..16]));
    Ok(out)
}

// The same 32 bytes the vault's member_message() builds: (vault, action, counter).
pub fn member_message(vault: &str, action: &str, nonce: u64) -> Result<[u8; 32], String> {
    let parts: Vec<ScVal> = vec![
        ScVal::Address(vault.parse::<ScAddress>().map_err(err)?),
        ScVal::Symbol(action.try_into().map_err(err)?),
        ScVal::U64(nonce),
    ];
    let tuple = ScVal::Vec(Some(ScVec(parts.try_into().map_err(err)?)));
    Ok(sha256(&tuple.to_xdr(Limits::none()).map_err(err)?))
}
