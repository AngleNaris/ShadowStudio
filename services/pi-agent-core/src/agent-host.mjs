import readline from "node:readline";

import {
  PROTOCOL_VERSION,
  responseEnvelope,
  validateEnvelope,
} from "./protocol.mjs";
import { createOrganizationRun } from "./runtime.mjs";

const MAX_COMPLETED_RESULTS = 128;
const completed = new Map();
const inFlight = new Map();
const active = new Map();
let shuttingDown = false;

function send(message, callback) {
  process.stdout.write(`${JSON.stringify(message)}\n`, callback);
}

function errorResponse(request, code, message) {
  return responseEnvelope(request, {
    type: "error",
    ok: false,
    code,
    message,
  });
}

function requestFingerprint(request) {
  return JSON.stringify({
    type: request.type,
    payload: request.payload ?? null,
  });
}

function cacheCompleted(idempotencyKey, entry) {
  completed.set(idempotencyKey, entry);
  if (completed.size > MAX_COMPLETED_RESULTS) {
    completed.delete(completed.keys().next().value);
  }
}

async function executeOrganization(request, fingerprint) {
  let run;

  try {
    run = createOrganizationRun(request);
    active.set(request.jobId, run);
    await run.run();
    if (run.wasAborted()) {
      return {
        type: "cancelled",
        ok: false,
        code: "CANCELLED",
        message: "Agent run cancelled.",
        eventTypes: run.events,
      };
    }
    const proposal = run.getProposal();
    if (
      !proposal ||
      proposal.contextDigest !== request.payload.context.contextDigest ||
      proposal.physicalFileChanges !== false ||
      proposal.requiresApproval !== true
    ) {
      return {
        type: "error",
        ok: false,
        code:
          run.providerMode === "openai_compatible"
            ? "PROVIDER_REQUEST_FAILED"
            : "AGENT_RUN_FAILED",
        message:
          run.providerMode === "openai_compatible"
            ? "The configured model Provider could not produce a valid proposal."
            : "Agent run did not produce a safe organization proposal.",
        eventTypes: run.events,
      };
    }
    const body = {
      type: "result",
      ok: true,
      cached: false,
      proposal,
      eventTypes: run.events,
    };
    cacheCompleted(request.idempotencyKey, { fingerprint, body });
    return body;
  } catch (error) {
    const aborted =
      run?.agent.signal?.aborted ||
      error?.name === "AbortError" ||
      /aborted/i.test(String(error?.message));
    const configurationError =
      error?.code === "PROVIDER_CONFIGURATION_INVALID";
    return {
      type: aborted ? "cancelled" : "error",
      ok: false,
      code: aborted
        ? "CANCELLED"
        : configurationError
          ? "PROVIDER_CONFIGURATION_INVALID"
          : run?.providerMode === "openai_compatible"
            ? "PROVIDER_REQUEST_FAILED"
            : "AGENT_RUN_FAILED",
      message: aborted
        ? "Agent run cancelled."
        : configurationError
          ? "The model Provider configuration is invalid."
          : run?.providerMode === "openai_compatible"
            ? "The configured model Provider request failed."
            : "Agent run failed.",
      eventTypes: run?.events ?? [],
    };
  } finally {
    active.delete(request.jobId);
  }
}

async function handleOrganize(request) {
  const fingerprint = requestFingerprint(request);
  const cached = completed.get(request.idempotencyKey);
  if (cached) {
    if (cached.fingerprint !== fingerprint) {
      send(
        errorResponse(
          request,
          "IDEMPOTENCY_KEY_REUSED",
          "idempotencyKey was already used with a different request.",
        ),
      );
      return;
    }
    send(responseEnvelope(request, { ...cached.body, cached: true }));
    return;
  }

  const pending = inFlight.get(request.idempotencyKey);
  if (pending) {
    if (pending.fingerprint !== fingerprint) {
      send(
        errorResponse(
          request,
          "IDEMPOTENCY_KEY_REUSED",
          "idempotencyKey is active with a different request.",
        ),
      );
      return;
    }
    send(
      responseEnvelope(request, {
        type: "accepted",
        ok: true,
        pid: process.pid,
        duplicate: true,
      }),
    );
    const body = await pending.promise;
    send(
      responseEnvelope(request, {
        ...body,
        cached: body.type === "result",
      }),
    );
    return;
  }

  if (active.has(request.jobId)) {
    send(errorResponse(request, "JOB_ALREADY_ACTIVE", "jobId is already active."));
    return;
  }

  const promise = executeOrganization(request, fingerprint);
  inFlight.set(request.idempotencyKey, { fingerprint, promise });
  send(responseEnvelope(request, { type: "accepted", ok: true, pid: process.pid }));
  try {
    send(responseEnvelope(request, await promise));
  } finally {
    inFlight.delete(request.idempotencyKey);
  }
}

function handleCancel(request) {
  const run = active.get(request.jobId);
  if (!run) {
    send(errorResponse(request, "JOB_NOT_ACTIVE", "No active job matches jobId."));
    return;
  }
  run.agent.abort();
  send(responseEnvelope(request, { type: "cancel_requested", ok: true }));
}

const input = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

input.on("line", (line) => {
  if (shuttingDown) return;

  let request;
  try {
    request = JSON.parse(line);
  } catch {
    send({
      protocolVersion: PROTOCOL_VERSION,
      jobId: "unknown",
      correlationId: "unknown",
      idempotencyKey: "unknown",
      type: "error",
      ok: false,
      code: "INVALID_JSON",
      message: "Input must be valid JSON.",
    });
    return;
  }

  const validation = validateEnvelope(request);
  if (!validation.ok) {
    send(errorResponse(request, validation.code, validation.message));
    return;
  }

  if (request.type === "shutdown") {
    shuttingDown = true;
    input.close();
    process.stdin.unref?.();
    for (const run of active.values()) {
      run.agent.abort();
    }
    void Promise.allSettled(
      [...inFlight.values()].map((entry) => entry.promise),
    ).then(() => {
      send(
        responseEnvelope(request, { type: "shutdown_complete", ok: true }),
        () => process.exit(0),
      );
    });
    return;
  }

  if (request.type === "cancel") {
    handleCancel(request);
    return;
  }

  void handleOrganize(request);
});

input.on("close", () => {
  if (!shuttingDown) {
    for (const run of active.values()) {
      run.agent.abort();
    }
  }
  process.exitCode = 0;
});
