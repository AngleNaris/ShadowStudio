import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import test from "node:test";
import {
  compareTier1CandidateBaseline,
  writeTier1CandidateBaseline
} from "../generate-tier1-baseline.mjs";
import {
  inspectGateDReadiness,
  runGateDReadinessCli
} from "../verify-gate-d-readiness.mjs";

const execFileAsync = promisify(execFile);
const testDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(testDir, "..", "..");

function candidateBaseline(groups) {
  const body = {
    schemaVersion: "test",
    lifecycle: "PRE_FREEZE",
    baselineKind: "M0A09_CANDIDATE",
    frozen: false,
    gateDPassed: false,
    groupCounts: Object.fromEntries(
      Object.entries(groups).map(([group, files]) => [group, files.length])
    ),
    groups,
    openGates: ["FORMAL_GATE_D_REVIEW"]
  };
  return body;
}

test("Tier-1 verifier import has no execution or output side effects", async () => {
  const moduleUrl = pathToFileURL(
    path.join(rootDir, "scripts", "verify-tier1-candidate.mjs")
  ).href;
  const { stdout, stderr } = await execFileAsync(
    process.execPath,
    ["--input-type=module", "--eval", `await import(${JSON.stringify(moduleUrl)});`],
    { cwd: rootDir }
  );

  assert.equal(stdout, "");
  assert.equal(stderr, "");
});

test("readiness invokes candidate semantics exactly once and reports the frozen state", async () => {
  let calls = 0;
  const candidateResult = {
    status: "PASSED_CANDIDATE_SLICE"
  };

  const result = await inspectGateDReadiness(rootDir, {
    verifyCandidate: async (receivedRootDir, options) => {
      calls += 1;
      assert.equal(receivedRootDir, rootDir);
      assert.deepEqual(options, { emit: false });
      return candidateResult;
    }
  });

  assert.equal(calls, 1);
  assert.equal(result.status, "READY");
  assert.equal(result.lifecycle, "FROZEN");
  assert.equal(result.frozen, true);
  assert.equal(result.gateDPassed, true);
  assert.equal(
    result.candidateBaselineVerificationMode,
    "FROZEN_CONTRACT_GROUPS"
  );
  assert.deepEqual(result.candidateVerification, candidateResult);
  assert.equal(result.blockerCount, 0);
});

test("frozen comparison permits implementation drift but rejects contract drift", async () => {
  const { canonicalSha256 } = await import("../lib/canonical-json.mjs");
  const groups = {
    contractSources: [{ path: "contracts/a.json", sha256: "sha256:a" }],
    fixtureFiles: [{ path: "fixtures/a.json", sha256: "sha256:b" }],
    generatedBindings: [{ path: "contracts/generated/a.ts", sha256: "sha256:c" }],
    designInputs: [{ path: "docs/fixtures/a.json", sha256: "sha256:d" }],
    guardAndBuildSources: [{ path: "crates/a.rs", sha256: "sha256:e" }]
  };
  const candidateBody = candidateBaseline(groups);
  const baseline = {
    ...candidateBody,
    baselineDigest: canonicalSha256(candidateBody).digest
  };
  const implementationDrift = structuredClone(baseline);
  implementationDrift.groups.guardAndBuildSources[0].sha256 = "sha256:changed";
  const contractDrift = structuredClone(implementationDrift);
  contractDrift.groups.contractSources[0].sha256 = "sha256:changed";

  assert.deepEqual(
    compareTier1CandidateBaseline({
      candidateBaseline: baseline,
      renderedBaseline: implementationDrift,
      contractFrozen: true
    }),
    {
      matches: true,
      mode: "FROZEN_CONTRACT_GROUPS",
      driftedGroups: [],
      reason: null
    }
  );
  assert.deepEqual(
    compareTier1CandidateBaseline({
      candidateBaseline: baseline,
      renderedBaseline: contractDrift,
      contractFrozen: true
    }),
    {
      matches: false,
      mode: "FROZEN_CONTRACT_GROUPS",
      driftedGroups: ["contractSources"],
      reason: "FROZEN_GROUP_DRIFT"
    }
  );
});

test("frozen baseline generation verifies without rewriting the approved snapshot", async () => {
  const baselinePath = path.join(
    rootDir,
    "contracts",
    "baselines",
    "m0a09-candidate-baseline.json"
  );
  const before = await fs.readFile(baselinePath, "utf8");

  const result = await writeTier1CandidateBaseline(rootDir);
  const after = await fs.readFile(baselinePath, "utf8");

  assert.equal(result.written, false);
  assert.equal(result.verificationMode, "FROZEN_CONTRACT_GROUPS");
  assert.equal(after, before);
});

test("resolved non-passing candidate result becomes the stable blocker", async () => {
  await assert.rejects(
    inspectGateDReadiness(rootDir, {
      verifyCandidate: async () => ({ status: "FAILED" })
    }),
    (error) =>
      error instanceof Error &&
      error.message.includes("TIER1_CANDIDATE_SEMANTICS_FAILED") &&
      error.message.includes('\\"status\\":\\"FAILED\\"')
  );
});

test("candidate semantic failure becomes a stable readiness blocker", async () => {
  await assert.rejects(
    inspectGateDReadiness(rootDir, {
      verifyCandidate: async () => {
        throw new Error("candidate semantics failed");
      }
    }),
    (error) =>
      error instanceof Error &&
      error.message.includes("TIER1_CANDIDATE_SEMANTICS_FAILED") &&
      error.message.includes("candidate semantics failed")
  );
});

test("--require-ready accepts a READY result", async () => {
  const output = [];
  const exitCode = await runGateDReadinessCli({
    args: ["--require-ready"],
    inspect: async () => ({ status: "READY" }),
    stdout: (value) => output.push(value),
    stderr: (value) => output.push(value)
  });

  assert.equal(exitCode, 0);
  assert.deepEqual(JSON.parse(output[0]), { status: "READY" });
});
