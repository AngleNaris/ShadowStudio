import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalSha256 } from "./lib/canonical-json.mjs";

const scriptPath = fileURLToPath(import.meta.url);
const scriptDir = path.dirname(scriptPath);
const defaultRootDir = path.resolve(scriptDir, "..");
export const FROZEN_BASELINE_GROUPS = Object.freeze([
  "contractSources",
  "fixtureFiles",
  "generatedBindings",
  "designInputs"
]);

async function exists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function listFiles(directory) {
  if (!(await exists(directory))) return [];
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const target = path.join(directory, entry.name);
      return entry.isDirectory() ? listFiles(target) : [target];
    })
  );
  return nested.flat();
}

function toRepoPath(rootDir, target) {
  return path.relative(rootDir, target).replaceAll("\\", "/");
}

async function hashFile(rootDir, target) {
  const content = await fs.readFile(target);
  return {
    path: toRepoPath(rootDir, target),
    bytes: content.byteLength,
    sha256: `sha256:${createHash("sha256").update(content).digest("hex")}`
  };
}

async function hashGroup(rootDir, files) {
  const uniqueFiles = [...new Set(files.map((file) => path.resolve(file)))].sort(
    (left, right) => toRepoPath(rootDir, left).localeCompare(toRepoPath(rootDir, right))
  );
  return Promise.all(uniqueFiles.map((file) => hashFile(rootDir, file)));
}

function withoutBaselineDigest(baseline) {
  const { baselineDigest: _baselineDigest, ...body } = baseline;
  return body;
}

export function compareTier1CandidateBaseline({
  candidateBaseline,
  renderedBaseline,
  contractFrozen
}) {
  const candidateBody = withoutBaselineDigest(candidateBaseline);
  const candidateDigest = canonicalSha256(candidateBody).digest;
  if (candidateBaseline.baselineDigest !== candidateDigest) {
    return {
      matches: false,
      mode: contractFrozen ? "FROZEN_CONTRACT_GROUPS" : "PRE_FREEZE_FULL_SOURCE",
      driftedGroups: [],
      reason: "CANDIDATE_BASELINE_DIGEST_INVALID"
    };
  }

  if (!contractFrozen) {
    return {
      matches:
        JSON.stringify(candidateBaseline) === JSON.stringify(renderedBaseline),
      mode: "PRE_FREEZE_FULL_SOURCE",
      driftedGroups: [],
      reason: null
    };
  }

  const driftedGroups = FROZEN_BASELINE_GROUPS.filter(
    (group) =>
      JSON.stringify(candidateBaseline.groups?.[group]) !==
      JSON.stringify(renderedBaseline.groups?.[group])
  );
  return {
    matches: driftedGroups.length === 0,
    mode: "FROZEN_CONTRACT_GROUPS",
    driftedGroups,
    reason: driftedGroups.length === 0 ? null : "FROZEN_GROUP_DRIFT"
  };
}

export async function renderTier1CandidateBaseline(rootDir = defaultRootDir) {
  const fromRoot = (...segments) => path.join(rootDir, ...segments);
  const manifest = JSON.parse(
    await fs.readFile(fromRoot("contracts", "contract-manifest.json"), "utf8")
  );
  const contractFiles = await listFiles(fromRoot("contracts"));
  const fixtureFiles = await listFiles(fromRoot("fixtures"));

  const contractSources = contractFiles.filter((file) => {
    const relativePath = toRepoPath(rootDir, file);
    return (
      !relativePath.startsWith("contracts/generated/") &&
      !relativePath.startsWith("contracts/baselines/")
    );
  });
  const generatedBindings = contractFiles.filter((file) => {
    const relativePath = toRepoPath(rootDir, file);
    return (
      relativePath.startsWith("contracts/generated/") &&
      !relativePath.includes("/__pycache__/") &&
      !relativePath.endsWith(".pyc")
    );
  });
  const browserBundle = fromRoot(
    "apps",
    "contract-sandbox",
    "generated",
    "contract-data.js"
  );
  if (await exists(browserBundle)) generatedBindings.push(browserBundle);

  const designInputs = [
    fromRoot("docs", "fixtures", "catalog.json"),
    fromRoot("docs", "fixtures", "event-sequences.json")
  ];
  const codegenHarnessSources = (
    await listFiles(fromRoot("scripts", "codegen"))
  ).filter((file) => {
    const relativePath = toRepoPath(rootDir, file);
    return (
      !relativePath.includes("/__pycache__/") &&
      !relativePath.endsWith(".pyc")
    );
  });
  const productionModulePolicy = JSON.parse(
    await fs.readFile(
      fromRoot("scripts", "architecture", "production-module-policy.json"),
      "utf8"
    )
  );
  const rustCoreSources = (
    await Promise.all(
      productionModulePolicy.modules.map((entry) =>
        listFiles(fromRoot(...entry.manifestPath.split("/").slice(0, -1)))
      )
    )
  )
    .flat()
    .filter((file) => !toRepoPath(rootDir, file).includes("/target/"));
  const guardAndBuildSources = [
    fromRoot("Cargo.toml"),
    fromRoot("Cargo.lock"),
    fromRoot("rust-toolchain.toml"),
    fromRoot("package.json"),
    fromRoot("package-lock.json"),
    fromRoot("apps", "client", "package.json"),
    fromRoot("scripts", "architecture", "client-dependency-policy.json"),
    fromRoot("scripts", "architecture", "client-dependency-guard.mjs"),
    fromRoot("scripts", "architecture", "dependency-graph-policy.json"),
    fromRoot("scripts", "architecture", "dependency-graph-guard.mjs"),
    fromRoot("scripts", "architecture", "dependency-graph-vectors.json"),
    fromRoot("scripts", "architecture", "production-dependency-graph.mjs"),
    fromRoot("scripts", "architecture", "production-module-policy.json"),
    fromRoot("scripts", "build-contract-sandbox.mjs"),
    fromRoot("scripts", "generate-client-fixtures.mjs"),
    fromRoot("scripts", "generate-client-policy.mjs"),
    fromRoot("scripts", "generate-contract-bindings.mjs"),
    fromRoot("scripts", "generate-tier1-baseline.mjs"),
    fromRoot("scripts", "lib", "canonical-json.mjs"),
    fromRoot("scripts", "lib", "redacted-serialization.mjs"),
    fromRoot("scripts", "verify-contract-sandbox.mjs"),
    fromRoot("scripts", "verify-contract-runtimes.mjs"),
    fromRoot("scripts", "verify-core.mjs"),
    fromRoot("scripts", "verify-gate-d-readiness.mjs"),
    fromRoot("scripts", "verify-tier1-candidate.mjs"),
    fromRoot("scripts", "tests", "verify-gate-d-readiness.test.mjs"),
    ...codegenHarnessSources,
    ...rustCoreSources
  ];

  const groups = {
    contractSources: await hashGroup(rootDir, contractSources),
    fixtureFiles: await hashGroup(
      rootDir,
      fixtureFiles.filter((file) => file.endsWith(".json"))
    ),
    generatedBindings: await hashGroup(rootDir, generatedBindings),
    designInputs: await hashGroup(rootDir, designInputs),
    guardAndBuildSources: await hashGroup(rootDir, guardAndBuildSources)
  };
  const groupCounts = Object.fromEntries(
    Object.entries(groups).map(([group, files]) => [group, files.length])
  );
  const baselineBody = {
    schemaVersion: manifest.schemaVersion,
    lifecycle: "PRE_FREEZE",
    baselineKind: "M0A09_CANDIDATE",
    frozen: false,
    gateDPassed: false,
    groupCounts,
    groups,
    openGates: ["FORMAL_GATE_D_REVIEW"]
  };
  return {
    ...baselineBody,
    baselineDigest: canonicalSha256(baselineBody).digest
  };
}

export async function writeTier1CandidateBaseline(rootDir = defaultRootDir) {
  const output = path.join(
    rootDir,
    "contracts",
    "baselines",
    "m0a09-candidate-baseline.json"
  );
  const manifest = JSON.parse(
    await fs.readFile(
      path.join(rootDir, "contracts", "contract-manifest.json"),
      "utf8"
    )
  );
  const renderedBaseline = await renderTier1CandidateBaseline(rootDir);
  if (
    manifest.lifecycle === "FROZEN" &&
    manifest.frozen === true &&
    manifest.gateDPassed === true
  ) {
    const baseline = JSON.parse(await fs.readFile(output, "utf8"));
    const comparison = compareTier1CandidateBaseline({
      candidateBaseline: baseline,
      renderedBaseline,
      contractFrozen: true
    });
    if (!comparison.matches) {
      throw new Error(
        `Frozen Tier-1 baseline verification failed: ${
          comparison.driftedGroups.join(", ") || comparison.reason
        }.`
      );
    }
    return {
      baseline,
      output,
      written: false,
      verificationMode: comparison.mode
    };
  }

  await fs.mkdir(path.dirname(output), { recursive: true });
  await fs.writeFile(
    output,
    `${JSON.stringify(renderedBaseline, null, 2)}\n`,
    "utf8"
  );
  return {
    baseline: renderedBaseline,
    output,
    written: true,
    verificationMode: "PRE_FREEZE_FULL_SOURCE"
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === scriptPath) {
  const { baseline, output, written, verificationMode } =
    await writeTier1CandidateBaseline();
  console.log(
    JSON.stringify(
      {
        status: written ? "BASELINED_CANDIDATE" : "VERIFIED_FROZEN_BASELINE",
        lifecycle: baseline.lifecycle,
        frozen: baseline.frozen,
        gateDPassed: baseline.gateDPassed,
        baselineDigest: baseline.baselineDigest,
        groupCounts: baseline.groupCounts,
        verificationMode,
        output: toRepoPath(defaultRootDir, output)
      },
      null,
      2
    )
  );
}
