import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalSha256 } from "./lib/canonical-json.mjs";

const scriptPath = fileURLToPath(import.meta.url);
const scriptDir = path.dirname(scriptPath);
const defaultRootDir = path.resolve(scriptDir, "..");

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
  const baseline = await renderTier1CandidateBaseline(rootDir);
  const output = path.join(
    rootDir,
    "contracts",
    "baselines",
    "m0a09-candidate-baseline.json"
  );
  await fs.mkdir(path.dirname(output), { recursive: true });
  await fs.writeFile(output, `${JSON.stringify(baseline, null, 2)}\n`, "utf8");
  return {
    baseline,
    output
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === scriptPath) {
  const { baseline, output } = await writeTier1CandidateBaseline();
  console.log(
    JSON.stringify(
      {
        status: "BASELINED_CANDIDATE",
        lifecycle: baseline.lifecycle,
        frozen: baseline.frozen,
        gateDPassed: baseline.gateDPassed,
        baselineDigest: baseline.baselineDigest,
        groupCounts: baseline.groupCounts,
        output: toRepoPath(defaultRootDir, output)
      },
      null,
      2
    )
  );
}
