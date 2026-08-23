import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import test from "node:test";
import {
  inspectGateDReadiness,
  runGateDReadinessCli
} from "../verify-gate-d-readiness.mjs";

const execFileAsync = promisify(execFile);
const testDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(testDir, "..", "..");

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
  assert.deepEqual(result.candidateVerification, candidateResult);
  assert.equal(result.blockerCount, 0);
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
