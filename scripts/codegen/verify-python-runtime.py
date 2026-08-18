from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path

sys.dont_write_bytecode = True

ROOT = Path(__file__).resolve().parents[2]
GENERATED_PATH = (
    ROOT / "contracts" / "generated" / "python" / "contract_bindings.py"
)

spec = importlib.util.spec_from_file_location(
    "shadowstudio_generated_contract_bindings",
    GENERATED_PATH,
)
if spec is None or spec.loader is None:
    raise RuntimeError(f"Cannot load generated Python bindings at {GENERATED_PATH}.")
generated = importlib.util.module_from_spec(spec)
spec.loader.exec_module(generated)

if len(sys.argv) != 2:
    raise RuntimeError("Usage: verify-python-runtime.py <payload.json>")

payload = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
canonical_results = []
for vector in payload["canonicalVectors"]:
    result = generated.canonical_sha256(vector["input"])
    canonical_results.append(
        {
            "vectorId": vector["vectorId"],
            "canonical": result["canonical"],
            "digest": result["digest"],
        }
    )

validation_results = []
for validation_case in payload["validationCases"]:
    errors = generated.validate_contract(
        validation_case["schemaId"],
        validation_case["value"],
    )
    validation_results.append(
        {
            "vectorId": validation_case["vectorId"],
            "valid": len(errors) == 0,
            "errorCount": len(errors),
        }
    )

print(
    json.dumps(
        {
            "runtime": "python",
            "canonicalResults": canonical_results,
            "validationResults": validation_results,
        },
        ensure_ascii=True,
        separators=(",", ":"),
    )
)
