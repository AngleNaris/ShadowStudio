use serde::Deserialize;
use serde_json::{json, Value};
use std::{env, error::Error, fs, path::PathBuf};

#[allow(dead_code)]
mod generated {
    include!(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../../contracts/generated/rust/contract_bindings.rs"
    ));
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Payload {
    canonical_vectors: Vec<CanonicalVector>,
    validation_cases: Vec<ValidationCase>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CanonicalVector {
    vector_id: String,
    input: Value,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ValidationCase {
    vector_id: String,
    schema_id: String,
    value: Value,
}

fn main() -> Result<(), Box<dyn Error>> {
    let payload_path = env::args_os()
        .nth(1)
        .map(PathBuf::from)
        .ok_or("Usage: shadowstudio-contract-runtime-harness <payload.json>")?;
    let payload: Payload = serde_json::from_slice(&fs::read(payload_path)?)?;

    let canonical_results = payload
        .canonical_vectors
        .iter()
        .map(|vector| {
            let (canonical, digest) = generated::canonical_sha256(&vector.input)
                .map_err(|error| format!("{}: {error}", vector.vector_id))?;
            Ok(json!({
                "vectorId": vector.vector_id,
                "canonical": canonical,
                "digest": digest
            }))
        })
        .collect::<Result<Vec<_>, String>>()?;

    let validation_results = payload
        .validation_cases
        .iter()
        .map(|validation_case| {
            let errors =
                generated::validate_contract(&validation_case.schema_id, &validation_case.value)
                    .map_err(|error| format!("{}: {error}", validation_case.vector_id))?;
            Ok(json!({
                "vectorId": validation_case.vector_id,
                "valid": errors.is_empty(),
                "errorCount": errors.len()
            }))
        })
        .collect::<Result<Vec<_>, String>>()?;

    println!(
        "{}",
        serde_json::to_string(&json!({
            "runtime": "rust",
            "canonicalResults": canonical_results,
            "validationResults": validation_results
        }))?
    );
    Ok(())
}
