import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import readline from "node:readline";

const child = spawn(process.execPath, ["src/agent-host.mjs"], {
  cwd: import.meta.dirname,
  stdio: ["pipe", "pipe", "pipe"],
  windowsHide: true,
});

const lines = readline.createInterface({
  input: child.stdout,
  crlfDelay: Infinity,
});
const responses = [];
const waiters = [];
let stderr = "";

child.stderr.setEncoding("utf8");
child.stderr.on("data", (chunk) => {
  stderr += chunk;
});

lines.on("line", (line) => {
  const response = JSON.parse(line);
  responses.push(response);
  const responseIndex = responses.length - 1;
  for (const waiter of [...waiters]) {
    if (responseIndex >= waiter.startIndex && waiter.predicate(response)) {
      waiter.resolve(response);
      waiters.splice(waiters.indexOf(waiter), 1);
    }
  }
});

function send(message) {
  child.stdin.write(`${JSON.stringify(message)}\n`);
}

function sendRaw(line) {
  child.stdin.write(`${line}\n`);
}

function waitFor(predicate, label, timeoutMs = 5000, startIndex = 0) {
  const existing = responses.slice(startIndex).find(predicate);
  if (existing) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const index = waiters.indexOf(waiter);
      if (index >= 0) waiters.splice(index, 1);
      reject(
        new Error(
          `Timed out waiting for ${label}. responses=${JSON.stringify(responses)} stderr=${stderr}`,
        ),
      );
    }, timeoutMs);
    const waiter = {
      predicate,
      startIndex,
      resolve(value) {
        clearTimeout(timer);
        resolve(value);
      },
    };
    waiters.push(waiter);
  });
}

function assertEnvelope(response) {
  assert.equal(response.protocolVersion, "1");
  for (const field of ["jobId", "correlationId", "idempotencyKey", "type"]) {
    assert.equal(typeof response[field], "string", `${field} must be a string`);
    assert.notEqual(response[field].length, 0, `${field} must not be empty`);
  }
}

function envelope(overrides = {}) {
  return {
    protocolVersion: "1",
    jobId: "job-organize",
    correlationId: "correlation-organize",
    idempotencyKey: "idempotency-organize",
    type: "organize_assets",
    payload: { objective: "Group interview selects" },
    ...overrides,
  };
}

async function terminateOwnedChild() {
  if (child.exitCode !== null) return;
  if (process.platform === "win32") {
    const killer = spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
      windowsHide: true,
      stdio: "ignore",
    });
    await new Promise((resolve) => killer.once("exit", resolve));
  } else {
    child.kill("SIGKILL");
  }
}

async function main() {
  console.log(`Pi Agent Core Spike host PID: ${child.pid}`);

  let cursor = responses.length;
  sendRaw("{not-json");
  const invalidJson = await waitFor(
    (response) => response.code === "INVALID_JSON",
    "invalid-json rejection",
    5000,
    cursor,
  );
  assertEnvelope(invalidJson);

  cursor = responses.length;
  sendRaw("null");
  const invalidPrimitive = await waitFor(
    (response) => response.code === "INVALID_MESSAGE",
    "non-object rejection",
    5000,
    cursor,
  );
  assertEnvelope(invalidPrimitive);
  assert.equal(invalidPrimitive.jobId, "unknown");

  cursor = responses.length;
  send(envelope({ correlationId: "" }));
  const invalid = await waitFor(
    (response) => response.code === "INVALID_MESSAGE",
    "invalid-message rejection",
    5000,
    cursor,
  );
  assert.equal(invalid.ok, false);
  assertEnvelope(invalid);

  cursor = responses.length;
  send(envelope({ protocolVersion: "999", correlationId: "correlation-version" }));
  const unsupported = await waitFor(
    (response) => response.code === "VERSION_UNSUPPORTED",
    "version rejection",
    5000,
    cursor,
  );
  assert.equal(unsupported.ok, false);
  assertEnvelope(unsupported);

  cursor = responses.length;
  send(envelope());
  const accepted = await waitFor(
    (response) => response.type === "accepted" && response.jobId === "job-organize",
    "organize acceptance",
    5000,
    cursor,
  );
  assert.equal(accepted.pid, child.pid);
  const result = await waitFor(
    (response) => response.type === "result" && response.jobId === "job-organize",
    "organization result",
    5000,
    cursor,
  );
  assert.equal(result.ok, true);
  assert.equal(result.cached, false);
  assert.equal(result.proposal.proposalType, "AssetOrganizationProposal");
  assert.equal(result.proposal.physicalFileChanges, false);
  assert.equal(result.proposal.requiresApproval, true);
  assert.deepEqual(
    result.eventTypes.filter((type) => type === "tool_execution_end"),
    ["tool_execution_end", "tool_execution_end"],
  );

  cursor = responses.length;
  send(envelope({ jobId: "job-replay", correlationId: "correlation-replay" }));
  const replay = await waitFor(
    (response) =>
      response.type === "result" &&
      response.correlationId === "correlation-replay" &&
      response.cached === true,
    "idempotent replay",
    5000,
    cursor,
  );
  assert.deepEqual(replay.proposal, result.proposal);

  cursor = responses.length;
  send(
    envelope({
      jobId: "job-replay-conflict",
      correlationId: "correlation-replay-conflict",
      payload: { objective: "Different request" },
    }),
  );
  const replayConflict = await waitFor(
    (response) => response.code === "IDEMPOTENCY_KEY_REUSED",
    "idempotency conflict",
    5000,
    cursor,
  );
  assertEnvelope(replayConflict);

  const concurrentPayload = {
    objective: "Group delayed interview selects",
    simulateDelayMs: 150,
  };
  cursor = responses.length;
  send(
    envelope({
      jobId: "job-concurrent-primary",
      correlationId: "correlation-concurrent-primary",
      idempotencyKey: "idempotency-concurrent",
      payload: concurrentPayload,
    }),
  );
  await waitFor(
    (response) =>
      response.type === "accepted" &&
      response.jobId === "job-concurrent-primary",
    "concurrent primary acceptance",
    5000,
    cursor,
  );
  send(
    envelope({
      jobId: "job-concurrent-replay",
      correlationId: "correlation-concurrent-replay",
      idempotencyKey: "idempotency-concurrent",
      payload: concurrentPayload,
    }),
  );
  const duplicateAccepted = await waitFor(
    (response) =>
      response.type === "accepted" &&
      response.jobId === "job-concurrent-replay",
    "concurrent replay acceptance",
    5000,
    cursor,
  );
  assert.equal(duplicateAccepted.duplicate, true);
  const concurrentPrimary = await waitFor(
    (response) =>
      response.type === "result" &&
      response.jobId === "job-concurrent-primary",
    "concurrent primary result",
    5000,
    cursor,
  );
  const concurrentReplay = await waitFor(
    (response) =>
      response.type === "result" &&
      response.jobId === "job-concurrent-replay",
    "concurrent replay result",
    5000,
    cursor,
  );
  assert.equal(concurrentPrimary.cached, false);
  assert.equal(concurrentReplay.cached, true);
  assert.deepEqual(concurrentReplay.proposal, concurrentPrimary.proposal);
  assert.equal(concurrentPrimary.proposal.physicalFileChanges, false);
  assert.equal(concurrentPrimary.proposal.requiresApproval, true);

  cursor = responses.length;
  send(
    envelope({
      jobId: "job-cancel",
      correlationId: "correlation-cancel",
      idempotencyKey: "idempotency-cancel",
      payload: { simulateDelayMs: 10_000 },
    }),
  );
  await waitFor(
    (response) => response.type === "accepted" && response.jobId === "job-cancel",
    "cancel-test acceptance",
    5000,
    cursor,
  );
  send(
    envelope({
      type: "cancel",
      jobId: "job-cancel",
      correlationId: "correlation-cancel-request",
      idempotencyKey: "idempotency-cancel-request",
      payload: undefined,
    }),
  );
  await waitFor(
    (response) =>
      response.type === "cancel_requested" && response.jobId === "job-cancel",
    "cancel acknowledgement",
    5000,
    cursor,
  );
  const cancelled = await waitFor(
    (response) => response.type === "cancelled" && response.jobId === "job-cancel",
    "cancelled result",
    5000,
    cursor,
  );
  assert.equal(cancelled.code, "CANCELLED");

  cursor = responses.length;
  send(
    envelope({
      type: "shutdown",
      jobId: "job-shutdown",
      correlationId: "correlation-shutdown",
      idempotencyKey: "idempotency-shutdown",
      payload: undefined,
    }),
  );
  await waitFor(
    (response) => response.type === "shutdown_complete",
    "shutdown",
    5000,
    cursor,
  );
  const exitCode = await new Promise((resolve) => child.once("exit", resolve));
  assert.equal(exitCode, 0, stderr);

  console.log("PASS: protocol validation and complete error envelopes");
  console.log("PASS: Pi Agent Core tool loop and event stream");
  console.log("PASS: virtual-only proposal and approval requirement");
  console.log("PASS: completed and concurrent idempotent replay");
  console.log("PASS: cancellation and self-terminating owned child cleanup");
}

try {
  await main();
} finally {
  await terminateOwnedChild();
}
