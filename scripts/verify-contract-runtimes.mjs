import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptPath = fileURLToPath(import.meta.url);
const scriptDir = path.dirname(scriptPath);
const defaultRootDir = path.resolve(scriptDir, "..");
const defaultCommandTimeoutMs = 5 * 60 * 1000;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function exists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function readJson(target) {
  return JSON.parse(await fs.readFile(target, "utf8"));
}

function clone(value) {
  return structuredClone(value);
}

function valueAtPath(value, segments, label) {
  let current = value;
  for (const segment of segments ?? []) {
    assert(
      current !== null &&
        typeof current === "object" &&
        Object.hasOwn(current, segment),
      `${label} cannot resolve valuePath segment ${segment}.`
    );
    current = current[segment];
  }
  return current;
}

function applyMutation(value, mutation, label) {
  assert(mutation.op === "set", `${label} uses unsupported mutation ${mutation.op}.`);
  assert(
    Array.isArray(mutation.path) && mutation.path.length > 0,
    `${label} mutation requires a non-empty path.`
  );
  let current = value;
  for (const segment of mutation.path.slice(0, -1)) {
    assert(
      current !== null &&
        typeof current === "object" &&
        Object.hasOwn(current, segment),
      `${label} cannot resolve mutation segment ${segment}.`
    );
    current = current[segment];
  }
  const finalSegment = mutation.path.at(-1);
  assert(
    current !== null &&
      typeof current === "object" &&
      Object.hasOwn(current, finalSegment),
    `${label} cannot resolve mutation target ${finalSegment}.`
  );
  current[finalSegment] = clone(mutation.value);
}

function processClosed(child) {
  return child.exitCode !== null || child.signalCode !== null;
}

function waitForClose(child, timeoutMs) {
  if (processClosed(child)) return Promise.resolve();
  return new Promise((resolve) => {
    const timeout = setTimeout(done, timeoutMs);
    function done() {
      clearTimeout(timeout);
      child.off("close", done);
      resolve();
    }
    child.once("close", done);
  });
}

async function terminateProcessTree(child) {
  if (!child.pid || processClosed(child)) return;

  if (process.platform === "win32") {
    await new Promise((resolve) => {
      const killer = spawn(
        "taskkill.exe",
        ["/PID", String(child.pid), "/T", "/F"],
        {
          windowsHide: true,
          stdio: "ignore"
        }
      );
      killer.once("error", () => {
        child.kill();
        resolve();
      });
      killer.once("close", resolve);
    });
  } else {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      child.kill("SIGTERM");
    }
  }

  await waitForClose(child, 2000);
  if (processClosed(child)) return;

  if (process.platform === "win32") {
    child.kill();
  } else {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      child.kill("SIGKILL");
    }
  }
  await waitForClose(child, 2000);
}

function abortError(signal, label) {
  if (signal?.reason instanceof Error) return signal.reason;
  const error = new Error(`${label} was aborted.`);
  error.name = "AbortError";
  return error;
}

function runCommand(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const label = options.label ?? command;
    const timeoutMs = options.timeoutMs ?? defaultCommandTimeoutMs;
    if (options.signal?.aborted) {
      reject(abortError(options.signal, label));
      return;
    }

    const child = spawn(command, args, {
      cwd: options.cwd,
      detached: process.platform !== "win32",
      env: options.env ?? process.env,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    let terminationError = null;
    const timeout = setTimeout(() => {
      requestTermination(
        new Error(`${label} timed out after ${timeoutMs} milliseconds.`)
      );
    }, timeoutMs);
    const onAbort = () => {
      requestTermination(abortError(options.signal, label));
    };
    const cleanup = () => {
      clearTimeout(timeout);
      options.signal?.removeEventListener("abort", onAbort);
    };
    const settle = (callback, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback(value);
    };
    const requestTermination = (error) => {
      if (settled || terminationError) return;
      terminationError = error;
      void terminateProcessTree(child)
        .then(() => {
          settle(reject, terminationError);
        })
        .catch((terminationFailure) => {
          settle(
            reject,
            new AggregateError(
              [terminationError, terminationFailure],
              `${label} failed during process cleanup.`
            )
          );
        });
    };

    options.signal?.addEventListener("abort", onAbort, { once: true });
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      settle(reject, error);
    });
    child.on("close", (code) => {
      if (terminationError) return;
      if (code !== 0) {
        settle(
          reject,
          new Error(
            `${label} failed with exit code ${code}.\n${stderr || stdout}`
          )
        );
        return;
      }
      settle(resolve, { stdout, stderr });
    });
  });
}

async function resolveExecutable(candidates, label) {
  for (const candidate of candidates) {
    if (!path.isAbsolute(candidate) || (await exists(candidate))) return candidate;
  }
  throw new Error(`Cannot locate ${label}.`);
}

function parseRuntimeResult(result, label) {
  const lines = result.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  assert(lines.length > 0, `${label} produced no JSON result.`);
  try {
    return JSON.parse(lines.at(-1));
  } catch (error) {
    throw new Error(`${label} produced invalid JSON: ${error.message}`);
  }
}

function assertRuntimeResult(runtimeResult, payload) {
  assert(
    typeof runtimeResult.runtime === "string",
    "Runtime result is missing its runtime id."
  );
  const canonicalById = new Map(
    runtimeResult.canonicalResults.map((entry) => [entry.vectorId, entry])
  );
  const validationById = new Map(
    runtimeResult.validationResults.map((entry) => [entry.vectorId, entry])
  );
  assert(
    canonicalById.size === payload.canonicalVectors.length,
    `${runtimeResult.runtime} did not return every canonical vector.`
  );
  assert(
    validationById.size === payload.validationCases.length,
    `${runtimeResult.runtime} did not return every validation vector.`
  );
  for (const vector of payload.canonicalVectors) {
    const actual = canonicalById.get(vector.vectorId);
    assert(actual, `${runtimeResult.runtime} omitted ${vector.vectorId}.`);
    assert(
      actual.canonical === vector.canonical,
      `${runtimeResult.runtime} canonicalized ${vector.vectorId} differently.`
    );
    assert(
      actual.digest === vector.sha256,
      `${runtimeResult.runtime} hashed ${vector.vectorId} differently.`
    );
  }
  for (const validationCase of payload.validationCases) {
    const actual = validationById.get(validationCase.vectorId);
    assert(actual, `${runtimeResult.runtime} omitted ${validationCase.vectorId}.`);
    assert(
      actual.valid === validationCase.expectedValid,
      `${runtimeResult.runtime} returned ${actual.valid} for ${
        validationCase.vectorId
      }, expected ${validationCase.expectedValid}.`
    );
  }
}

async function buildRuntimePayload(rootDir) {
  const fromRoot = (...segments) => path.join(rootDir, ...segments);
  const [canonicalVectors, validationVectors, candidates] = await Promise.all([
    readJson(
      fromRoot(
        "contracts",
        "canonicalization",
        "vectors",
        "core-vectors.json"
      )
    ),
    readJson(
      fromRoot("contracts", "codegen", "runtime-validation-vectors.json")
    ),
    readJson(
      fromRoot("contracts", "examples", "m0a09-core-candidates.json")
    )
  ]);
  const validationCases = validationVectors.validationCases.map((definition) => {
    assert(
      Object.hasOwn(candidates, definition.sourceName),
      `${definition.vectorId} references unknown source ${definition.sourceName}.`
    );
    const source = clone(candidates[definition.sourceName]);
    const value = valueAtPath(source, definition.valuePath, definition.vectorId);
    for (const mutation of definition.mutations) {
      applyMutation(value, mutation, definition.vectorId);
    }
    return {
      vectorId: definition.vectorId,
      schemaId: definition.schemaId,
      expectedValid: definition.expectedValid,
      value
    };
  });
  return {
    schemaVersion: validationVectors.schemaVersion,
    lifecycle: validationVectors.lifecycle,
    canonicalVectors: canonicalVectors.vectors,
    validationCases
  };
}

export async function runContractRuntimeVerification(
  rootDir = defaultRootDir,
  options = {}
) {
  const fromRoot = (...segments) => path.join(rootDir, ...segments);
  const configuredTimeout = process.env.SHADOWSTUDIO_RUNTIME_COMMAND_TIMEOUT_MS;
  const commandTimeoutMs =
    options.commandTimeoutMs ??
    (configuredTimeout ? Number(configuredTimeout) : defaultCommandTimeoutMs);
  assert(
    Number.isSafeInteger(commandTimeoutMs) && commandTimeoutMs > 0,
    "Runtime command timeout must be a positive integer."
  );
  const tempDir = await fs.mkdtemp(
    path.join(os.tmpdir(), "shadowstudio-contract-runtimes-")
  );
  const controller = new AbortController();
  const signalHandlers = new Map(
    ["SIGINT", "SIGTERM"].map((signalName) => [
      signalName,
      () => {
        if (!controller.signal.aborted) {
          controller.abort(
            new Error(
              `Contract runtime verification interrupted by ${signalName}.`
            )
          );
        }
      }
    ])
  );
  for (const [signalName, handler] of signalHandlers) {
    process.once(signalName, handler);
  }
  const runRuntimeCommand = (command, args, commandOptions = {}) =>
    runCommand(command, args, {
      ...commandOptions,
      signal: controller.signal,
      timeoutMs: commandOptions.timeoutMs ?? commandTimeoutMs
    });
  const payloadPath = path.join(tempDir, "payload.json");
  try {
    const payload = await buildRuntimePayload(rootDir);
    await fs.writeFile(payloadPath, JSON.stringify(payload), "utf8");

    const homeDir = process.env.USERPROFILE ?? process.env.HOME ?? "";
    const cargo = await resolveExecutable(
      [
        process.env.CARGO ?? "",
        path.join(homeDir, ".cargo", "bin", "cargo.exe"),
        "cargo"
      ].filter(Boolean),
      "cargo"
    );
    const python = await resolveExecutable(
      [process.env.PYTHON ?? "", "python"].filter(Boolean),
      "python"
    );
    const tscPath = fromRoot(
      "apps",
      "client",
      "node_modules",
      "typescript",
      "bin",
      "tsc"
    );
    assert(await exists(tscPath), `Cannot locate TypeScript compiler at ${tscPath}.`);

    await runRuntimeCommand(
      process.execPath,
      [
        tscPath,
        "--noEmit",
        "--target",
        "ES2022",
        "--module",
        "ESNext",
        "--moduleResolution",
        "Bundler",
        fromRoot(
          "contracts",
          "generated",
          "typescript",
          "contract-bindings.ts"
        )
      ],
      {
        cwd: rootDir,
        label: "Generated TypeScript compile"
      }
    );

    const jsHarness = fromRoot("scripts", "codegen", "verify-js-runtime.mjs");
    const pythonHarness = fromRoot(
      "scripts",
      "codegen",
      "verify-python-runtime.py"
    );
    const cargoManifest = fromRoot(
      "scripts",
      "codegen",
      "rust-runtime-harness",
      "Cargo.toml"
    );
    const commandResults = [];
    commandResults.push(
      await runRuntimeCommand(
        process.execPath,
        [jsHarness, "typescript", payloadPath],
        {
          cwd: rootDir,
          label: "TypeScript generated runtime"
        }
      )
    );
    commandResults.push(
      await runRuntimeCommand(process.execPath, [jsHarness, "uxp", payloadPath], {
        cwd: rootDir,
        label: "UXP generated runtime"
      })
    );
    commandResults.push(
      await runRuntimeCommand(python, [pythonHarness, payloadPath], {
        cwd: rootDir,
        label: "Python generated runtime",
        env: {
          ...process.env,
          PYTHONDONTWRITEBYTECODE: "1"
        }
      })
    );
    commandResults.push(
      await runRuntimeCommand(
        cargo,
        [
          "run",
          "--quiet",
          "--offline",
          "--locked",
          "--manifest-path",
          cargoManifest,
          "--",
          payloadPath
        ],
        {
          cwd: rootDir,
          label: "Rust generated runtime",
          env: {
            ...process.env,
            CARGO_NET_OFFLINE: "true",
            CARGO_TARGET_DIR: path.join(tempDir, "rust-target")
          }
        }
      )
    );

    const runtimes = commandResults.map((result, index) =>
      parseRuntimeResult(
        result,
        ["TypeScript", "UXP", "Python", "Rust"][index]
      )
    );
    for (const runtimeResult of runtimes) {
      assertRuntimeResult(runtimeResult, payload);
    }
    const runtimeIds = runtimes.map((runtime) => runtime.runtime);
    assert(
      new Set(runtimeIds).size === 4,
      "Cross-language verification did not execute four distinct runtimes."
    );
    controller.signal.throwIfAborted();

    return {
      status: "PASSED",
      lifecycle: payload.lifecycle,
      runtimeIds,
      canonicalVectorCount: payload.canonicalVectors.length,
      validationVectorCount: payload.validationCases.length
    };
  } finally {
    for (const [signalName, handler] of signalHandlers) {
      process.off(signalName, handler);
    }
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  console.log(
    JSON.stringify(await runContractRuntimeVerification(), null, 2)
  );
}
