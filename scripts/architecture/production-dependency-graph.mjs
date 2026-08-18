import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const ROLE_DEFINITIONS = {
  DOMAIN_KERNEL: {
    directoryName: "domain-kernel",
    processId: "P2",
    tags: ["DOMAIN"]
  },
  PORTS: {
    directoryName: "ports",
    processId: "P2",
    tags: ["PORT"]
  },
  APP_CORE: {
    directoryName: "app-core",
    processId: "P2",
    tags: ["APPLICATION"]
  }
};

function toRepoPath(value) {
  return value.split(path.sep).join("/");
}

function resolveCargoExecutable(rootDir) {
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

export function buildProductionDependencyGraph({ metadata, policy }) {
  assert(
    policy.graphVersion && Array.isArray(policy.modules),
    "Production module policy is incomplete."
  );
  assert(
    Array.isArray(metadata.packages) &&
      Array.isArray(metadata.workspace_members) &&
      typeof metadata.workspace_root === "string",
    "Cargo metadata is incomplete."
  );

  const workspaceMemberIds = new Set(metadata.workspace_members);
  const workspacePackages = metadata.packages.filter((entry) =>
    workspaceMemberIds.has(entry.id)
  );
  const policyByPackage = new Map(
    policy.modules.map((entry) => [entry.packageName, entry])
  );
  assert(
    policyByPackage.size === policy.modules.length,
    "Production module policy contains duplicate package names."
  );

  for (const entry of workspacePackages) {
    assert(
      policyByPackage.has(entry.name),
      `Cargo workspace package ${entry.name} is missing from the production module policy.`
    );
  }
  const packageByName = new Map(
    workspacePackages.map((packageEntry) => [packageEntry.name, packageEntry])
  );
  const moduleFacts = [];
  for (const entry of policy.modules) {
    const packageEntry = packageByName.get(entry.packageName);
    assert(
      packageEntry,
      `Production module ${entry.packageName} is missing from Cargo metadata.`
    );
    const role = ROLE_DEFINITIONS[entry.role];
    assert(role, `Production module ${entry.packageName} has an unknown role.`);
    const actualManifestPath = toRepoPath(
      path.relative(metadata.workspace_root, packageEntry.manifest_path)
    );
    assert(
      actualManifestPath === entry.manifestPath,
      `Production module ${entry.packageName} manifest path drifted: expected ${entry.manifestPath}, actual ${actualManifestPath}.`
    );
    const nodeId = path.posix.dirname(actualManifestPath);
    assert(
      path.posix.basename(nodeId) === role.directoryName,
      `Production module ${entry.packageName} role ${entry.role} does not match ${nodeId}.`
    );
    moduleFacts.push({
      packageName: entry.packageName,
      nodeId,
      processId: role.processId,
      tags: role.tags
    });
  }

  const nodes = moduleFacts
    .map((entry) => ({
      id: entry.nodeId,
      processId: entry.processId,
      tags: [...entry.tags].sort()
    }))
    .sort((left, right) => left.id.localeCompare(right.id));
  const nodeByPackage = new Map(
    moduleFacts.map((entry) => [entry.packageName, entry.nodeId])
  );
  const edges = [];
  for (const packageEntry of workspacePackages) {
    const from = nodeByPackage.get(packageEntry.name);
    for (const dependency of packageEntry.dependencies ?? []) {
      const to = nodeByPackage.get(dependency.name);
      if (!to) continue;
      assert(
        dependency.path,
        `Internal dependency ${packageEntry.name} -> ${dependency.name} must be a path dependency.`
      );
      edges.push({ from, to, kind: "DEPENDS_ON" });
    }
  }
  edges.sort((left, right) =>
    `${left.from}:${left.to}:${left.kind}`.localeCompare(
      `${right.from}:${right.to}:${right.kind}`
    )
  );

  return {
    graphVersion: policy.graphVersion,
    nodes,
    edges
  };
}

export function loadCargoMetadata({ rootDir, policy }) {
  const manifestPath = path.join(rootDir, policy.workspaceManifest);
  const cargo = resolveCargoExecutable(rootDir);
  const output = execFileSync(
    cargo,
    [
      "metadata",
      "--format-version",
      "1",
      "--no-deps",
      "--manifest-path",
      manifestPath
    ],
    {
      cwd: rootDir,
      encoding: "utf8",
      windowsHide: true
    }
  );
  return JSON.parse(output);
}

export function discoverProductionDependencyGraph({ rootDir, policy }) {
  return buildProductionDependencyGraph({
    metadata: loadCargoMetadata({ rootDir, policy }),
    policy
  });
}
