import path from "node:path";

const staticImportPattern =
  /\b(?:import|export)\s+(?:(?:type\s+)?[^"'()]*?\s+from\s+)?["']([^"']+)["']/g;
const dynamicImportPattern = /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g;

function toRepoPath(rootDir, target) {
  return path.relative(rootDir, target).replaceAll("\\", "/");
}

function isPathInside(target, prefix) {
  return target === prefix || target.startsWith(`${prefix}/`);
}

function hasForbiddenSegment(repoPath, forbiddenSegments) {
  const segments = repoPath.toLowerCase().split("/");
  return forbiddenSegments.some((segment) =>
    segments.includes(segment.toLowerCase())
  );
}

function externalPackageRoot(specifier) {
  if (specifier.startsWith("@")) {
    return specifier.split("/").slice(0, 2).join("/");
  }
  return specifier.split("/")[0];
}

export function collectImportSpecifiers(source) {
  const specifiers = [];
  for (const pattern of [staticImportPattern, dynamicImportPattern]) {
    pattern.lastIndex = 0;
    let match = pattern.exec(source);
    while (match) {
      specifiers.push(match[1]);
      match = pattern.exec(source);
    }
  }
  return [...new Set(specifiers)].sort();
}

export function inspectClientImport({
  rootDir,
  importer,
  specifier,
  policy
}) {
  if (
    specifier.startsWith("node:") ||
    specifier.startsWith("/") ||
    /^[A-Za-z]:[\\/]/.test(specifier)
  ) {
    return `forbidden runtime import ${specifier}`;
  }

  if (!specifier.startsWith(".")) {
    const packageRoot = externalPackageRoot(specifier);
    if (!policy.allowedRuntimePackages.includes(packageRoot)) {
      return `package ${packageRoot} is outside the client runtime allowlist`;
    }
    return null;
  }

  const resolved = path.resolve(path.dirname(importer), specifier);
  const repoPath = toRepoPath(rootDir, resolved);
  if (
    !policy.allowedWorkspacePrefixes.some((prefix) =>
      isPathInside(repoPath, prefix)
    )
  ) {
    return `workspace import ${repoPath} is outside the client allowlist`;
  }
  if (hasForbiddenSegment(repoPath, policy.forbiddenPathSegments)) {
    return `workspace import ${repoPath} crosses a forbidden architecture boundary`;
  }
  return null;
}

export function inspectClientSource({
  rootDir,
  importer,
  source,
  policy
}) {
  return collectImportSpecifiers(source)
    .map((specifier) => ({
      specifier,
      violation: inspectClientImport({
        rootDir,
        importer,
        specifier,
        policy
      })
    }))
    .filter((result) => result.violation);
}
