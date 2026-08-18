import { createHash } from "node:crypto";
import fs from "node:fs/promises";

const [runtime, payloadPath] = process.argv.slice(2);
if (!runtime || !payloadPath) {
  throw new Error("Usage: verify-js-runtime.mjs <typescript|uxp> <payload.json>");
}

let canonicalize;
let validateContract;
if (runtime === "typescript") {
  const generated = await import(
    "../../contracts/generated/typescript/contract-bindings.ts"
  );
  ({ canonicalize, validateContract } = generated);
} else if (runtime === "uxp") {
  await import("../../contracts/generated/uxp/contract-bindings.js");
  ({ canonicalize, validateContract } =
    globalThis.ShadowStudioGeneratedContracts);
} else {
  throw new Error(`Unknown JavaScript runtime ${runtime}.`);
}

const payload = JSON.parse(await fs.readFile(payloadPath, "utf8"));
const canonicalResults = payload.canonicalVectors.map((vector) => {
  const canonical = canonicalize(vector.input);
  const digest = `sha256:${createHash("sha256")
    .update(canonical, "utf8")
    .digest("hex")}`;
  return {
    vectorId: vector.vectorId,
    canonical,
    digest
  };
});
const validationResults = payload.validationCases.map((validationCase) => {
  const errors = [...validateContract(validationCase.schemaId, validationCase.value)];
  return {
    vectorId: validationCase.vectorId,
    valid: errors.length === 0,
    errorCount: errors.length
  };
});

console.log(
  JSON.stringify({
    runtime,
    canonicalResults,
    validationResults
  })
);
