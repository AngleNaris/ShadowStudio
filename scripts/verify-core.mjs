import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inspectDependencyGraph } from "./architecture/dependency-graph-guard.mjs";
import {
  buildProductionDependencyGraph,
  loadCargoMetadata
} from "./architecture/production-dependency-graph.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "..");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function resolveCargoExecutable() {
  if (process.env.CARGO) return process.env.CARGO;
  if (process.platform === "win32" && process.env.USERPROFILE) {
    const userCargo = path.join(
      process.env.USERPROFILE,
      ".cargo",
      "bin",
      "cargo.exe"
    );
    if (fs.existsSync(userCargo)) return userCargo;
  }
  return "cargo";
}

const policy = JSON.parse(
  fs.readFileSync(
    path.join(rootDir, "scripts", "architecture", "production-module-policy.json"),
    "utf8"
  )
);
const dependencyPolicy = JSON.parse(
  fs.readFileSync(
    path.join(rootDir, "scripts", "architecture", "dependency-graph-policy.json"),
    "utf8"
  )
);
const cargo = resolveCargoExecutable();
for (const args of [
  ["fmt", "--check", "--all"],
  ["test", "--workspace", "--locked"]
]) {
  execFileSync(cargo, args, {
    cwd: rootDir,
    stdio: "inherit",
    windowsHide: true
  });
}

const cargoMetadata = loadCargoMetadata({ rootDir, policy });
const productionGraph = buildProductionDependencyGraph({
  metadata: cargoMetadata,
  policy
});
const productionViolations = inspectDependencyGraph({
  graph: productionGraph,
  policy: dependencyPolicy
});
assert(
  productionViolations.length === 0,
  `Production dependency graph violations: ${productionViolations
    .map((entry) => `${entry.guardId}:${entry.message}`)
    .join(", ")}`
);

const negativeGraph = structuredClone(productionGraph);
negativeGraph.nodes.push({
  id: "apps/client",
  processId: "P1",
  tags: ["PRESENTATION"]
});
negativeGraph.edges.push({
  from: "crates/domain-kernel",
  to: "apps/client",
  kind: "IMPORTS"
});
const negativeViolations = inspectDependencyGraph({
  graph: negativeGraph,
  policy: dependencyPolicy
});
assert(
  negativeViolations.length === 1 && negativeViolations[0].guardId === "D1",
  "Production dependency graph probe did not reject Domain-to-Presentation imports."
);

const incompleteMetadata = {
  workspace_root: path.join(rootDir, "synthetic-workspace"),
  packages: [
    {
      id: "unknown 0.1.0 (path+file:///unknown)",
      name: "unknown-production-package",
      manifest_path: path.join(
        rootDir,
        "synthetic-workspace",
        "unknown",
        "Cargo.toml"
      ),
      dependencies: []
    }
  ],
  workspace_members: ["unknown 0.1.0 (path+file:///unknown)"]
};
let incompleteRejected = false;
try {
  buildProductionDependencyGraph({ metadata: incompleteMetadata, policy });
} catch (error) {
  incompleteRejected = /missing from the production module policy/.test(
    String(error.message)
  );
}
assert(
  incompleteRejected,
  "Production graph discovery did not reject an undeclared workspace package."
);

const relabeledPolicy = structuredClone(policy);
relabeledPolicy.modules[0].role = "APP_CORE";
let relabeledRejected = false;
try {
  buildProductionDependencyGraph({
    metadata: cargoMetadata,
    policy: relabeledPolicy
  });
} catch (error) {
  relabeledRejected = /role APP_CORE does not match/.test(String(error.message));
}
assert(
  relabeledRejected,
  "Production graph discovery did not reject a policy role that conflicts with the Cargo manifest path."
);

console.log(
  JSON.stringify(
    {
      status: "PASSED",
      rustWorkspacePackages: productionGraph.nodes.length,
      productionDependencyEdges: productionGraph.edges.length,
      productionDependencyViolations: productionViolations.length,
      d1NegativeProbeViolations: negativeViolations.length,
      productionPolicyNegativeProbes: 2
    },
    null,
    2
  )
);
