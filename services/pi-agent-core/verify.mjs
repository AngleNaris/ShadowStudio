import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import readline from "node:readline";
import {
  createOpenAiCompatibleRuntime,
  readProviderConfiguration,
} from "./src/provider.mjs";
import { createOrganizationRun } from "./src/runtime.mjs";

const child = spawn(process.execPath, ["src/agent-host.mjs"], {
  cwd: import.meta.dirname,
  stdio: ["pipe", "pipe", "pipe"],
  windowsHide: true,
});
const lines = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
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

function context() {
  return {
    projectId: "project-1",
    query: { text: "interview", limit: 10 },
    projectionRevision: 7,
    contextDigest: "sha256:context-7",
    assets: [
      {
        assetId: "asset-001",
        sourceId: "source-1",
        displayName: "A001_C001_interview_opening.mp4",
        kind: "VIDEO",
        durationUs: 30_080_000,
        availability: "ONLINE",
      },
      {
        assetId: "asset-002",
        sourceId: "source-1",
        displayName: "A001_C002_side_interview.mp4",
        kind: "VIDEO",
        durationUs: 48_040_000,
        availability: "OFFLINE",
      },
    ],
  };
}

function envelope(overrides = {}) {
  return {
    protocolVersion: "1",
    jobId: "job-organize",
    correlationId: "correlation-organize",
    idempotencyKey: "idempotency-organize",
    type: "organize_assets",
    payload: {
      objective: "Group interview selects",
      context: context(),
    },
    ...overrides,
  };
}

function providerEnvironment(overrides = {}) {
  return {
    SHADOWSTUDIO_PROVIDER_MODE: "openai_compatible",
    SHADOWSTUDIO_PROVIDER_ID: "shadowstudio-test-provider",
    SHADOWSTUDIO_PROVIDER_BASE_URL: "https://api.example.test/v1",
    SHADOWSTUDIO_PROVIDER_ALLOWED_HOSTS: "api.example.test",
    SHADOWSTUDIO_PROVIDER_MODEL: "shadow-model",
    SHADOWSTUDIO_PROVIDER_API_KEY: "stage8-provider-secret",
    SHADOWSTUDIO_PROVIDER_DATA_LEVEL: "TEXT_METADATA",
    ...overrides,
  };
}

function verifyProviderConfiguration() {
  assert.deepEqual(readProviderConfiguration({}), { mode: "deterministic" });

  const configuration = readProviderConfiguration(providerEnvironment());
  const runtime = createOpenAiCompatibleRuntime(configuration);
  assert.equal(runtime.mode, "openai_compatible");
  assert.equal(runtime.model.provider, "shadowstudio-test-provider");
  assert.equal(runtime.model.id, "shadow-model");
  assert.equal(runtime.model.baseUrl, "https://api.example.test/v1");
  assert.equal(typeof runtime.streamFn, "function");
  assert.deepEqual(runtime.publicConfiguration, {
    providerId: "shadowstudio-test-provider",
    modelId: "shadow-model",
  });
  assert.equal(
    JSON.stringify(runtime.publicConfiguration).includes("stage8-provider-secret"),
    false,
  );

  assert.throws(
    () =>
      readProviderConfiguration(
        providerEnvironment({
          SHADOWSTUDIO_PROVIDER_BASE_URL: "http://api.example.test/v1",
        }),
      ),
    /must use HTTPS/,
  );
  assert.throws(
    () =>
      readProviderConfiguration(
        providerEnvironment({
          SHADOWSTUDIO_PROVIDER_ALLOWED_HOSTS: "other.example.test",
        }),
      ),
    /not allowlisted/,
  );
  assert.throws(
    () =>
      readProviderConfiguration(
        providerEnvironment({
          SHADOWSTUDIO_PROVIDER_DATA_LEVEL: "DISABLED",
        }),
      ),
    /TEXT_METADATA/,
  );
  const missingKey = providerEnvironment();
  delete missingKey.SHADOWSTUDIO_PROVIDER_API_KEY;
  assert.throws(
    () => readProviderConfiguration(missingKey),
    /SHADOWSTUDIO_PROVIDER_API_KEY is required/,
  );
  const missingModel = providerEnvironment();
  delete missingModel.SHADOWSTUDIO_PROVIDER_MODEL;
  assert.throws(
    () => readProviderConfiguration(missingModel),
    /SHADOWSTUDIO_PROVIDER_MODEL is required/,
  );
  assert.throws(
    () =>
      readProviderConfiguration(
        providerEnvironment({
          SHADOWSTUDIO_PROVIDER_MODEL: "invalid model id",
        }),
      ),
    /not a valid identifier/,
  );
}

function openAiToolCallChunk(id, model, toolCallId, name, argumentsValue) {
  return {
    id,
    object: "chat.completion.chunk",
    created: 1,
    model,
    choices: [
      {
        index: 0,
        delta: {
          role: "assistant",
          tool_calls: [
            {
              index: 0,
              id: toolCallId,
              type: "function",
              function: {
                name,
                arguments: JSON.stringify(argumentsValue),
              },
            },
          ],
        },
        finish_reason: null,
      },
    ],
  };
}

function openAiToolCallFinish(id, model) {
  return {
    id,
    object: "chat.completion.chunk",
    created: 1,
    model,
    choices: [
      {
        index: 0,
        delta: {},
        finish_reason: "tool_calls",
      },
    ],
  };
}

function eventStreamResponse(chunks) {
  const body = [
    ...chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`),
    "data: [DONE]\n\n",
  ].join("");
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });
}

async function verifyOpenAiCompatibleAgentLoop() {
  let callCount = 0;
  const fakeFetch = async (_url, init) => {
    callCount += 1;
    const body = JSON.parse(init.body);
    assert.equal(body.model, "shadow-model");
    assert.deepEqual(
      body.tools.map((tool) => tool.function.name),
      ["inspect_asset_context", "propose_virtual_organization"],
    );
    if (callCount === 1) {
      return eventStreamResponse([
        openAiToolCallChunk(
          "chatcmpl-inspect",
          body.model,
          "inspect-call",
          "inspect_asset_context",
          { assetIds: ["asset-001", "asset-002"] },
        ),
        openAiToolCallFinish("chatcmpl-inspect", body.model),
      ]);
    }
    if (callCount === 2) {
      return eventStreamResponse([
        openAiToolCallChunk(
          "chatcmpl-propose",
          body.model,
          "propose-call",
          "propose_virtual_organization",
          {
            collectionId: "virtual-real-provider",
            label: "Interview selects",
            assetIds: ["asset-001", "asset-002"],
          },
        ),
        openAiToolCallFinish("chatcmpl-propose", body.model),
      ]);
    }
    throw new Error("Unexpected third Provider request.");
  };
  const run = createOrganizationRun(envelope(), {
    environment: providerEnvironment(),
    fetch: fakeFetch,
  });

  await run.run();

  assert.equal(run.providerMode, "openai_compatible");
  assert.equal(callCount, 2);
  assert.deepEqual(run.getProposal(), {
    proposalType: "AssetOrganizationProposal",
    proposalId: "proposal-job-organize",
    contextDigest: "sha256:context-7",
    collections: [
      {
        collectionId: "virtual-real-provider",
        label: "Interview selects",
        assetIds: ["asset-001", "asset-002"],
      },
    ],
    physicalFileChanges: false,
    requiresApproval: true,
  });
}

async function verifySafeProviderFailure() {
  const providerChild = spawn(process.execPath, ["src/agent-host.mjs"], {
    cwd: import.meta.dirname,
    env: {
      PATH: process.env.PATH,
      SYSTEMROOT: process.env.SYSTEMROOT,
      SHADOWSTUDIO_PROVIDER_MODE: "openai_compatible",
      SHADOWSTUDIO_PROVIDER_DATA_LEVEL: "TEXT_METADATA",
      SHADOWSTUDIO_PROVIDER_BASE_URL: "https://api.example.test/v1",
      SHADOWSTUDIO_PROVIDER_ALLOWED_HOSTS: "api.example.test",
      SHADOWSTUDIO_PROVIDER_API_KEY: "stage8-provider-secret",
    },
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  const providerLines = readline.createInterface({
    input: providerChild.stdout,
    crlfDelay: Infinity,
  });
  let providerStderr = "";
  providerChild.stderr.setEncoding("utf8");
  providerChild.stderr.on("data", (chunk) => {
    providerStderr += chunk;
  });
  const providerResponses = [];
  providerLines.on("line", (line) => {
    providerResponses.push(JSON.parse(line));
  });
  const waitForProvider = async (predicate, label) => {
    const deadline = Date.now() + 5_000;
    while (Date.now() < deadline) {
      const match = providerResponses.find(predicate);
      if (match) return match;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error(
      `Timed out waiting for ${label}. responses=${JSON.stringify(providerResponses)} stderr=${providerStderr}`,
    );
  };

  try {
    providerChild.stdin.write(`${JSON.stringify(envelope())}\n`);
    const failure = await waitForProvider(
      (response) => response.type === "error",
      "safe Provider configuration failure",
    );
    assert.equal(failure.code, "PROVIDER_CONFIGURATION_INVALID");
    assert.equal(failure.message, "The model Provider configuration is invalid.");
    const serialized = JSON.stringify(failure);
    assert.equal(serialized.includes("stage8-provider-secret"), false);
    assert.equal(serialized.includes("api.example.test"), false);
    assert.equal(providerStderr.includes("stage8-provider-secret"), false);

    providerChild.stdin.write(
      `${JSON.stringify({
        protocolVersion: "1",
        jobId: "provider-shutdown",
        correlationId: "provider-shutdown",
        idempotencyKey: "provider-shutdown",
        type: "shutdown",
      })}\n`,
    );
    await waitForProvider(
      (response) => response.type === "shutdown_complete",
      "Provider child shutdown",
    );
    const exitCode = await waitForExit(providerChild);
    assert.equal(exitCode, 0, providerStderr);
  } finally {
    if (providerChild.exitCode === null) {
      if (process.platform === "win32") {
        const killer = spawn(
          "taskkill",
          ["/PID", String(providerChild.pid), "/T", "/F"],
          {
            windowsHide: true,
            stdio: "ignore",
          },
        );
        await new Promise((resolve) => killer.once("exit", resolve));
      } else {
        providerChild.kill("SIGKILL");
      }
    }
  }
}

function send(message) {
  child.stdin.write(`${JSON.stringify(message)}\n`);
}

function waitFor(predicate, label, timeoutMs = 5000, startIndex = 0) {
  const existing = responses.slice(startIndex).find(predicate);
  if (existing) return Promise.resolve(existing);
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

function waitForExit(ownedChild) {
  if (ownedChild.exitCode !== null) {
    return Promise.resolve(ownedChild.exitCode);
  }
  return new Promise((resolve) => ownedChild.once("exit", resolve));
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
  console.log(`ShadowStudio Pi service PID: ${child.pid}`);
  verifyProviderConfiguration();
  await verifyOpenAiCompatibleAgentLoop();
  await verifySafeProviderFailure();

  let cursor = responses.length;
  send(envelope({ payload: { objective: "Invalid", context: { ...context(), assets: [] } } }));
  const invalid = await waitFor(
    (response) => response.code === "INVALID_PAYLOAD",
    "empty-context rejection",
    5000,
    cursor,
  );
  assert.equal(invalid.ok, false);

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
  assert.equal(result.proposal.contextDigest, "sha256:context-7");
  assert.equal(result.proposal.physicalFileChanges, false);
  assert.equal(result.proposal.requiresApproval, true);
  assert.deepEqual(
    result.proposal.collections[0].assetIds,
    ["asset-001", "asset-002"],
  );
  assert.deepEqual(
    result.eventTypes.filter((type) => type === "tool_execution_end"),
    ["tool_execution_end", "tool_execution_end"],
  );

  cursor = responses.length;
  send(
    envelope({
      jobId: "job-replay",
      correlationId: "correlation-replay",
    }),
  );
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
      jobId: "job-cancel",
      correlationId: "correlation-cancel",
      idempotencyKey: "idempotency-cancel",
      payload: {
        objective: "Delayed organization",
        context: context(),
        simulateDelayMs: 10_000,
      },
    }),
  );
  await waitFor(
    (response) => response.type === "accepted" && response.jobId === "job-cancel",
    "cancel test acceptance",
    5000,
    cursor,
  );
  send({
    protocolVersion: "1",
    jobId: "job-cancel",
    correlationId: "correlation-cancel-request",
    idempotencyKey: "idempotency-cancel-request",
    type: "cancel",
  });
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
  send({
    protocolVersion: "1",
    jobId: "job-shutdown",
    correlationId: "correlation-shutdown",
    idempotencyKey: "idempotency-shutdown",
    type: "shutdown",
  });
  await waitFor(
    (response) => response.type === "shutdown_complete",
    "shutdown",
    5000,
    cursor,
  );
  const exitCode = await waitForExit(child);
  assert.equal(exitCode, 0, stderr);

  console.log("PASS: bounded Rust-supplied Asset Context validation");
  console.log("PASS: real Pi Agent loop and typed virtual proposal tools");
  console.log("PASS: context-bound proposal, idempotency and cancellation");
  console.log("PASS: graceful shutdown and owned process cleanup");
  console.log("PASS: OpenAI-compatible Provider configuration and safe errors");
}

try {
  await main();
} finally {
  await terminateOwnedChild();
}
