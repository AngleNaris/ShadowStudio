import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalSha256 } from "./lib/canonical-json.mjs";

const scriptPath = fileURLToPath(import.meta.url);
const scriptDir = path.dirname(scriptPath);
const defaultRootDir = path.resolve(scriptDir, "..");
const SUPPORTED_SCHEMA_KEYWORDS = Object.freeze([
  "$schema",
  "$id",
  "$ref",
  "title",
  "type",
  "required",
  "additionalProperties",
  "properties",
  "items",
  "enum",
  "const",
  "oneOf",
  "allOf",
  "if",
  "then",
  "else",
  "minLength",
  "minItems",
  "maxItems",
  "uniqueItems",
  "minimum",
  "maximum",
  "pattern",
  "format"
]);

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

async function readJson(target) {
  return JSON.parse(await fs.readFile(target, "utf8"));
}

function repoPath(rootDir, target) {
  return path.relative(rootDir, target).replaceAll("\\", "/");
}

function words(value) {
  return value
    .replace(/\bShadowStudio\b/gi, "")
    .replace(/\bCandidate\b/gi, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
}

function pascalCase(value) {
  return words(value)
    .map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase())
    .join("");
}

function snakeCase(value) {
  return words(value)
    .map((word) => word.toLowerCase())
    .join("_");
}

function schemaTypeName(schema, relativePath) {
  const fromTitle = pascalCase(schema.title ?? "");
  if (fromTitle) return fromTitle;
  return pascalCase(path.basename(relativePath, ".schema.json"));
}

function literal(value, readonlyArrays = false) {
  if (Array.isArray(value)) {
    const body = value.map((entry) => literal(entry, readonlyArrays)).join(", ");
    return readonlyArrays ? `readonly [${body}]` : `[${body}]`;
  }
  return JSON.stringify(value);
}

function tsPropertyName(value) {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(value)
    ? value
    : JSON.stringify(value);
}

function tsType(schema, typeById) {
  if (!schema || typeof schema !== "object") return "unknown";
  if (schema.$ref) return typeById.get(schema.$ref) ?? "unknown";
  if (Object.hasOwn(schema, "const")) return literal(schema.const, true);
  if (schema.enum) return schema.enum.map((value) => literal(value)).join(" | ");
  if (schema.oneOf || schema.anyOf) {
    return (schema.oneOf ?? schema.anyOf)
      .map((entry) => tsType(entry, typeById))
      .join(" | ");
  }
  if (Array.isArray(schema.type)) {
    return schema.type
      .map((type) => tsType({ ...schema, type }, typeById))
      .join(" | ");
  }
  if (schema.type === "array") {
    return `ReadonlyArray<${tsType(schema.items ?? {}, typeById)}>`;
  }
  if (schema.type === "object" || schema.properties) {
    const required = new Set(schema.required ?? []);
    const properties = Object.entries(schema.properties ?? {}).map(
      ([key, propertySchema]) =>
        `readonly ${tsPropertyName(key)}${
          required.has(key) ? "" : "?"
        }: ${tsType(propertySchema, typeById)};`
    );
    if (properties.length === 0) {
      return "Readonly<Record<string, unknown>>";
    }
    return `{ ${properties.join(" ")} }`;
  }
  if (schema.type === "string") return "string";
  if (schema.type === "integer" || schema.type === "number") return "number";
  if (schema.type === "boolean") return "boolean";
  if (schema.type === "null") return "null";
  return "unknown";
}

function pythonLiteral(value) {
  if (value === null) return "None";
  if (value === true) return "True";
  if (value === false) return "False";
  return JSON.stringify(value);
}

function pythonType(schema, typeById) {
  if (!schema || typeof schema !== "object") return "Any";
  if (schema.$ref) return JSON.stringify(typeById.get(schema.$ref) ?? "Any");
  if (Object.hasOwn(schema, "const")) {
    if (Array.isArray(schema.const)) {
      return `tuple[${schema.const
        .map((entry) => `Literal[${pythonLiteral(entry)}]`)
        .join(", ")}]`;
    }
    if (schema.const && typeof schema.const === "object") {
      return "dict[str, Any]";
    }
    return `Literal[${pythonLiteral(schema.const)}]`;
  }
  if (schema.enum) {
    return `Literal[${schema.enum.map(pythonLiteral).join(", ")}]`;
  }
  if (schema.oneOf || schema.anyOf) {
    return (schema.oneOf ?? schema.anyOf)
      .map((entry) => pythonType(entry, typeById))
      .join(" | ");
  }
  if (Array.isArray(schema.type)) {
    return schema.type
      .map((type) => pythonType({ ...schema, type }, typeById))
      .join(" | ");
  }
  if (schema.type === "array") {
    return `list[${pythonType(schema.items ?? {}, typeById)}]`;
  }
  if (schema.type === "object" || schema.properties) {
    return "dict[str, Any]";
  }
  if (schema.type === "string") return "str";
  if (schema.type === "integer") return "int";
  if (schema.type === "number") return "float";
  if (schema.type === "boolean") return "bool";
  if (schema.type === "null") return "None";
  return "Any";
}

function rustString(value) {
  return JSON.stringify(value);
}

function sha256Text(value) {
  return `sha256:${createHash("sha256").update(value, "utf8").digest("hex")}`;
}

function schemaRegistry(model) {
  return Object.fromEntries(
    model.schemas.map(({ schema }) => [schema.$id, schema])
  );
}

function inspectSchemaNode(schema, state, location) {
  if (typeof schema === "boolean") return;
  assert(
    schema && typeof schema === "object" && !Array.isArray(schema),
    `${location} must contain a JSON Schema object or boolean.`
  );
  for (const keyword of Object.keys(schema)) {
    state.keywords.add(keyword);
    assert(
      state.supportedKeywords.has(keyword),
      `${location} uses unsupported JSON Schema keyword ${keyword}.`
    );
  }
  if (schema.$ref !== undefined) {
    assert(
      typeof schema.$ref === "string" && state.schemaIds.has(schema.$ref),
      `${location} references unknown or non-local Schema ${schema.$ref}.`
    );
  }
  if (schema.format !== undefined) {
    assert(
      schema.format === "date-time",
      `${location} uses unsupported format ${schema.format}.`
    );
  }
  for (const [key, child] of Object.entries(schema.properties ?? {})) {
    inspectSchemaNode(child, state, `${location}.properties.${key}`);
  }
  if (
    schema.items !== undefined &&
    (typeof schema.items === "boolean" ||
      (schema.items && typeof schema.items === "object"))
  ) {
    inspectSchemaNode(schema.items, state, `${location}.items`);
  }
  if (
    schema.additionalProperties !== undefined &&
    (typeof schema.additionalProperties === "boolean" ||
      (schema.additionalProperties &&
        typeof schema.additionalProperties === "object"))
  ) {
    inspectSchemaNode(
      schema.additionalProperties,
      state,
      `${location}.additionalProperties`
    );
  }
  for (const keyword of ["oneOf", "allOf"]) {
    for (const [index, child] of (schema[keyword] ?? []).entries()) {
      inspectSchemaNode(child, state, `${location}.${keyword}[${index}]`);
    }
  }
  for (const keyword of ["if", "then", "else"]) {
    if (schema[keyword] !== undefined) {
      inspectSchemaNode(schema[keyword], state, `${location}.${keyword}`);
    }
  }
}

function assertCompleteSchemaModel(schemas) {
  const state = {
    keywords: new Set(),
    supportedKeywords: new Set(SUPPORTED_SCHEMA_KEYWORDS),
    schemaIds: new Set(schemas.map(({ schema }) => schema.$id))
  };
  for (const { relativePath, schema } of schemas) {
    inspectSchemaNode(schema, state, relativePath);
  }
  return [...state.keywords].sort();
}

function renderTypeScriptCanonicalRuntime() {
  return [
    "export function canonicalize(value: unknown): string {",
    "  const seen = new Set<object>();",
    "  const compareUtf16 = (left: string, right: string) =>",
    "    left === right ? 0 : left < right ? -1 : 1;",
    "  const serialize = (entry: unknown): string => {",
    '    if (entry === null) return "null";',
    "    if (typeof entry === \"string\") return JSON.stringify(entry.normalize(\"NFC\"));",
    "    if (typeof entry === \"number\") {",
    "      if (!Number.isFinite(entry)) {",
    '        throw new TypeError("Canonical JSON rejects non-finite numbers.");',
    "      }",
    "      if (Number.isInteger(entry) && !Number.isSafeInteger(entry)) {",
    '        throw new TypeError("Canonical JSON rejects integers outside the safe-integer range.");',
    "      }",
    '      if (Object.is(entry, -0)) return "0";',
    "      return JSON.stringify(entry);",
    "    }",
    '    if (typeof entry === "boolean") return entry ? "true" : "false";',
    "    if (Array.isArray(entry)) {",
    "      if (seen.has(entry)) {",
    '        throw new TypeError("Canonical JSON rejects cyclic values.");',
    "      }",
    "      seen.add(entry);",
    "      for (let index = 0; index < entry.length; index += 1) {",
    "        if (!Object.hasOwn(entry, index)) {",
    '          throw new TypeError("Canonical JSON rejects sparse arrays.");',
    "        }",
    "      }",
    "      const result = `[${entry.map((item) => serialize(item)).join(\",\")}]`;",
    "      seen.delete(entry);",
    "      return result;",
    "    }",
    '    if (typeof entry === "object") {',
    "      if (Object.getPrototypeOf(entry) !== Object.prototype) {",
    '        throw new TypeError("Canonical JSON accepts only plain objects.");',
    "      }",
    "      if (Object.getOwnPropertySymbols(entry).length > 0) {",
    '        throw new TypeError("Canonical JSON rejects symbol-keyed object properties.");',
    "      }",
    "      if (seen.has(entry)) {",
    '        throw new TypeError("Canonical JSON rejects cyclic values.");',
    "      }",
    "      seen.add(entry);",
    "      const normalizedKeys = new Set<string>();",
    "      const entries = Object.entries(entry as Record<string, unknown>).map(",
    "        ([rawKey, item]) => {",
    "          if (",
    "            item === undefined ||",
    '            typeof item === "function" ||',
    '            typeof item === "symbol" ||',
    '            typeof item === "bigint"',
    "          ) {",
    "            throw new TypeError(",
    "              `Canonical JSON rejects unsupported value at ${rawKey}.`",
    "            );",
    "          }",
    '          const key = rawKey.normalize("NFC");',
    "          if (normalizedKeys.has(key)) {",
    "            throw new TypeError(",
    "              `Canonical JSON rejects duplicate normalized object key ${key}.`",
    "            );",
    "          }",
    "          normalizedKeys.add(key);",
    "          return [key, item] as const;",
    "        }",
    "      );",
    "      entries.sort(([left], [right]) => compareUtf16(left, right));",
    "      const result = `{${entries",
    "        .map(([key, item]) => `${JSON.stringify(key)}:${serialize(item)}`)",
    '        .join(",")}}`;',
    "      seen.delete(entry);",
    "      return result;",
    "    }",
    "    throw new TypeError(`Canonical JSON rejects ${typeof entry} values.`);",
    "  };",
    "  return serialize(value);",
    "}"
  ].join("\n");
}

function renderJavaScriptCanonicalRuntime() {
  return [
    "function canonicalize(value) {",
    "  const seen = new Set();",
    "  const compareUtf16 = (left, right) =>",
    "    left === right ? 0 : left < right ? -1 : 1;",
    "  const serialize = (entry) => {",
    '    if (entry === null) return "null";',
    "    if (typeof entry === \"string\") return JSON.stringify(entry.normalize(\"NFC\"));",
    "    if (typeof entry === \"number\") {",
    "      if (!Number.isFinite(entry)) {",
    '        throw new TypeError("Canonical JSON rejects non-finite numbers.");',
    "      }",
    "      if (Number.isInteger(entry) && !Number.isSafeInteger(entry)) {",
    '        throw new TypeError("Canonical JSON rejects integers outside the safe-integer range.");',
    "      }",
    '      if (Object.is(entry, -0)) return "0";',
    "      return JSON.stringify(entry);",
    "    }",
    '    if (typeof entry === "boolean") return entry ? "true" : "false";',
    "    if (Array.isArray(entry)) {",
    "      if (seen.has(entry)) {",
    '        throw new TypeError("Canonical JSON rejects cyclic values.");',
    "      }",
    "      seen.add(entry);",
    "      for (let index = 0; index < entry.length; index += 1) {",
    "        if (!Object.hasOwn(entry, index)) {",
    '          throw new TypeError("Canonical JSON rejects sparse arrays.");',
    "        }",
    "      }",
    "      const result = `[${entry.map((item) => serialize(item)).join(\",\")}]`;",
    "      seen.delete(entry);",
    "      return result;",
    "    }",
    '    if (typeof entry === "object") {',
    "      if (Object.getPrototypeOf(entry) !== Object.prototype) {",
    '        throw new TypeError("Canonical JSON accepts only plain objects.");',
    "      }",
    "      if (Object.getOwnPropertySymbols(entry).length > 0) {",
    '        throw new TypeError("Canonical JSON rejects symbol-keyed object properties.");',
    "      }",
    "      if (seen.has(entry)) {",
    '        throw new TypeError("Canonical JSON rejects cyclic values.");',
    "      }",
    "      seen.add(entry);",
    "      const normalizedKeys = new Set();",
    "      const entries = Object.entries(entry).map(([rawKey, item]) => {",
    "        if (",
    "          item === undefined ||",
    '          typeof item === "function" ||',
    '          typeof item === "symbol" ||',
    '          typeof item === "bigint"',
    "        ) {",
    "          throw new TypeError(",
    "            `Canonical JSON rejects unsupported value at ${rawKey}.`",
    "          );",
    "        }",
    '        const key = rawKey.normalize("NFC");',
    "        if (normalizedKeys.has(key)) {",
    "          throw new TypeError(",
    "            `Canonical JSON rejects duplicate normalized object key ${key}.`",
    "          );",
    "        }",
    "        normalizedKeys.add(key);",
    "        return [key, item];",
    "      });",
    "      entries.sort(([left], [right]) => compareUtf16(left, right));",
    "      const result = `{${entries",
    "        .map(([key, item]) => `${JSON.stringify(key)}:${serialize(item)}`)",
    '        .join(",")}}`;',
    "      seen.delete(entry);",
    "      return result;",
    "    }",
    "    throw new TypeError(`Canonical JSON rejects ${typeof entry} values.`);",
    "  };",
    "  return serialize(value);",
    "}"
  ].join("\n");
}

function renderSchemaValidationRuntime({
  typescript = false,
  registryExpression
}) {
  const type = (annotation) => (typescript ? annotation : "");
  const recordCast = (expression) =>
    typescript
      ? `(${expression} as Record<string, unknown>)`
      : expression;
  const schemaCast = (expression) =>
    typescript ? `(${expression} as GeneratedJsonSchema)` : expression;
  const registryCast = typescript
    ? `(${registryExpression} as unknown as Readonly<Record<string, GeneratedJsonSchema>>)`
    : registryExpression;
  const exported = typescript ? "export " : "";
  return [
    typescript
      ? "type GeneratedJsonSchema = boolean | Readonly<Record<string, any>>;"
      : "",
    `function isSchemaObject(value${type(": unknown")})${type(
      ": value is Record<string, unknown>"
    )} {`,
    "  return value !== null && typeof value === \"object\" && !Array.isArray(value);",
    "}",
    "",
    `function schemaDeepEqual(left${type(": unknown")}, right${type(
      ": unknown"
    )})${type(": boolean")} {`,
    "  if (left === right) return true;",
    "  if (Array.isArray(left) && Array.isArray(right)) {",
    "    return (",
    "      left.length === right.length &&",
    "      left.every((entry, index) => schemaDeepEqual(entry, right[index]))",
    "    );",
    "  }",
    "  if (isSchemaObject(left) && isSchemaObject(right)) {",
    "    const leftKeys = Object.keys(left);",
    "    const rightKeys = Object.keys(right);",
    "    if (leftKeys.length !== rightKeys.length) return false;",
    "    return leftKeys.every(",
    "      (key) =>",
    "        Object.hasOwn(right, key) &&",
    `        schemaDeepEqual(${recordCast("left")}[key], ${recordCast(
      "right"
    )}[key])`,
    "    );",
    "  }",
    "  return false;",
    "}",
    "",
    `function matchesSchemaType(value${type(": unknown")}, expected${type(
      ": string"
    )})${type(": boolean")} {`,
    "  switch (expected) {",
    '    case "null":',
    "      return value === null;",
    '    case "boolean":',
    '      return typeof value === "boolean";',
    '    case "string":',
    '      return typeof value === "string";',
    '    case "number":',
    '      return typeof value === "number" && Number.isFinite(value);',
    '    case "integer":',
    "      return (",
    '        typeof value === "number" &&',
    "        Number.isFinite(value) &&",
    "        Number.isInteger(value)",
    "      );",
    '    case "array":',
    "      return Array.isArray(value);",
    '    case "object":',
    "      return isSchemaObject(value);",
    "    default:",
    "      return false;",
    "  }",
    "}",
    "",
    `function isRfc3339DateTime(value${type(": string")})${type(
      ": boolean"
    )} {`,
    "  const match =",
    "    /^(\\d{4})-(\\d{2})-(\\d{2})T(\\d{2}):(\\d{2}):(\\d{2})(?:\\.\\d+)?(?:Z|([+-])(\\d{2}):(\\d{2}))$/.exec(",
    "      value",
    "    );",
    "  if (!match) return false;",
    "  const year = Number(match[1]);",
    "  const month = Number(match[2]);",
    "  const day = Number(match[3]);",
    "  const hour = Number(match[4]);",
    "  const minute = Number(match[5]);",
    "  const second = Number(match[6]);",
    "  const offsetHour = match[8] ? Number(match[8]) : 0;",
    "  const offsetMinute = match[9] ? Number(match[9]) : 0;",
    "  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);",
    "  const daysInMonth = [",
    "    31,",
    "    leapYear ? 29 : 28,",
    "    31,",
    "    30,",
    "    31,",
    "    30,",
    "    31,",
    "    31,",
    "    30,",
    "    31,",
    "    30,",
    "    31",
    "  ];",
    "  return (",
    "    month >= 1 &&",
    "    month <= 12 &&",
    "    day >= 1 &&",
    "    day <= daysInMonth[month - 1] &&",
    "    hour <= 23 &&",
    "    minute <= 59 &&",
    "    second <= 59 &&",
    "    offsetHour <= 23 &&",
    "    offsetMinute <= 59",
    "  );",
    "}",
    "",
    `function validateGeneratedSchema(schema${type(
      ": GeneratedJsonSchema"
    )}, value${type(": unknown")}, path${type(
      ": string"
    )}, schemaRegistry${type(
      ": Readonly<Record<string, GeneratedJsonSchema>>"
    )}, errors${type(": string[]")})${type(": void")} {`,
    "  if (schema === true) return;",
    "  if (schema === false) {",
    '    errors.push(`${path}: rejected by a false Schema.`);',
    "    return;",
    "  }",
    "",
    '  if (typeof schema.$ref === "string") {',
    "    const referenced = schemaRegistry[schema.$ref];",
    "    if (referenced === undefined) {",
    '      errors.push(`${path}: unresolved local Schema reference ${schema.$ref}.`);',
    "    } else {",
    "      validateGeneratedSchema(referenced, value, path, schemaRegistry, errors);",
    "    }",
    "  }",
    "",
    '  if (Object.hasOwn(schema, "const") && !schemaDeepEqual(value, schema.const)) {',
    '    errors.push(`${path}: value does not match const.`);',
    "  }",
    "  if (",
    "    Array.isArray(schema.enum) &&",
    "    !schema.enum.some((entry) => schemaDeepEqual(value, entry))",
    "  ) {",
    '    errors.push(`${path}: value is not in enum.`);',
    "  }",
    "",
    "  if (schema.type !== undefined) {",
    "    const expectedTypes = Array.isArray(schema.type)",
    "      ? schema.type",
    "      : [schema.type];",
    "    if (",
    "      !expectedTypes.some(",
    '        (expected) => typeof expected === "string" && matchesSchemaType(value, expected)',
    "      )",
    "    ) {",
    '      errors.push(`${path}: expected type ${expectedTypes.join("|")}.`);',
    "      return;",
    "    }",
    "  }",
    "",
    "  if (Array.isArray(schema.allOf)) {",
    "    for (const branch of schema.allOf) {",
    `      validateGeneratedSchema(${schemaCast(
      "branch"
    )}, value, path, schemaRegistry, errors);`,
    "    }",
    "  }",
    "  if (Array.isArray(schema.oneOf)) {",
    "    let matchedBranches = 0;",
    "    for (const branch of schema.oneOf) {",
    `      const branchErrors${type(": string[]")} = [];`,
    `      validateGeneratedSchema(${schemaCast(
      "branch"
    )}, value, path, schemaRegistry, branchErrors);`,
    "      if (branchErrors.length === 0) matchedBranches += 1;",
    "    }",
    "    if (matchedBranches !== 1) {",
    '      errors.push(`${path}: expected exactly one oneOf branch, matched ${matchedBranches}.`);',
    "    }",
    "  }",
    "  if (schema.if !== undefined) {",
    `    const conditionErrors${type(": string[]")} = [];`,
    "    validateGeneratedSchema(",
    `      ${schemaCast("schema.if")},`,
    "      value,",
    "      path,",
    "      schemaRegistry,",
    "      conditionErrors",
    "    );",
    "    const selected =",
    "      conditionErrors.length === 0 ? schema.then : schema.else;",
    "    if (selected !== undefined) {",
    "      validateGeneratedSchema(",
    `        ${schemaCast("selected")},`,
    "        value,",
    "        path,",
    "        schemaRegistry,",
    "        errors",
    "      );",
    "    }",
    "  }",
    "",
    "  if (isSchemaObject(value)) {",
    `    const objectValue = ${recordCast("value")};`,
    "    const properties = isSchemaObject(schema.properties)",
    "      ? schema.properties",
    "      : {};",
    "    if (Array.isArray(schema.required)) {",
    "      for (const key of schema.required) {",
    "        if (typeof key === \"string\" && !Object.hasOwn(objectValue, key)) {",
    '          errors.push(`${path}: missing required property ${key}.`);',
    "        }",
    "      }",
    "    }",
    "    for (const [key, propertySchema] of Object.entries(properties)) {",
    "      if (Object.hasOwn(objectValue, key)) {",
    "        validateGeneratedSchema(",
    `          ${schemaCast("propertySchema")},`,
    "          objectValue[key],",
    '          `${path}.${key}`,',
    "          schemaRegistry,",
    "          errors",
    "        );",
    "      }",
    "    }",
    "    for (const [key, entry] of Object.entries(objectValue)) {",
    "      if (Object.hasOwn(properties, key)) continue;",
    "      if (schema.additionalProperties === false) {",
    '        errors.push(`${path}: additional property ${key} is not allowed.`);',
    "      } else if (",
    "        schema.additionalProperties === true ||",
    "        isSchemaObject(schema.additionalProperties)",
    "      ) {",
    "        validateGeneratedSchema(",
    `          ${schemaCast("schema.additionalProperties")},`,
    "          entry,",
    '          `${path}.${key}`,',
    "          schemaRegistry,",
    "          errors",
    "        );",
    "      }",
    "    }",
    "  }",
    "",
    "  if (Array.isArray(value)) {",
    "    if (typeof schema.minItems === \"number\" && value.length < schema.minItems) {",
    '      errors.push(`${path}: array is shorter than minItems ${schema.minItems}.`);',
    "    }",
    "    if (typeof schema.maxItems === \"number\" && value.length > schema.maxItems) {",
    '      errors.push(`${path}: array is longer than maxItems ${schema.maxItems}.`);',
    "    }",
    "    if (schema.uniqueItems === true) {",
    "      for (let left = 0; left < value.length; left += 1) {",
    "        for (let right = left + 1; right < value.length; right += 1) {",
    "          if (schemaDeepEqual(value[left], value[right])) {",
    '            errors.push(`${path}: array items ${left} and ${right} are not unique.`);',
    "          }",
    "        }",
    "      }",
    "    }",
    "    if (schema.items !== undefined) {",
    "      for (let index = 0; index < value.length; index += 1) {",
    "        validateGeneratedSchema(",
    `          ${schemaCast("schema.items")},`,
    "          value[index],",
    '          `${path}[${index}]`,',
    "          schemaRegistry,",
    "          errors",
    "        );",
    "      }",
    "    }",
    "  }",
    "",
    '  if (typeof value === "string") {',
    "    if (",
    '      typeof schema.minLength === "number" &&',
    "      Array.from(value).length < schema.minLength",
    "    ) {",
    '      errors.push(`${path}: string is shorter than minLength ${schema.minLength}.`);',
    "    }",
    '    if (typeof schema.pattern === "string") {',
    "      try {",
    "        if (!new RegExp(schema.pattern).test(value)) {",
    '          errors.push(`${path}: string does not match pattern ${schema.pattern}.`);',
    "        }",
    "      } catch {",
    '        errors.push(`${path}: Schema pattern ${schema.pattern} is invalid.`);',
    "      }",
    "    }",
    '    if (schema.format === "date-time" && !isRfc3339DateTime(value)) {',
    '      errors.push(`${path}: string is not an RFC 3339 date-time.`);',
    "    }",
    "  }",
    "",
    '  if (typeof value === "number" && Number.isFinite(value)) {',
    '    if (typeof schema.minimum === "number" && value < schema.minimum) {',
    '      errors.push(`${path}: number is below minimum ${schema.minimum}.`);',
    "    }",
    '    if (typeof schema.maximum === "number" && value > schema.maximum) {',
    '      errors.push(`${path}: number is above maximum ${schema.maximum}.`);',
    "    }",
    "  }",
    "}",
    "",
    `${exported}function validateContract(schemaId${type(
      ": string"
    )}, value${type(": unknown")})${type(": readonly string[]")} {`,
    `  const schemaRegistry${type(
      ": Readonly<Record<string, GeneratedJsonSchema>>"
    )} = ${registryCast};`,
    "  const schema = schemaRegistry[schemaId];",
    "  if (schema === undefined) {",
    '    return [`Unknown generated Schema ${schemaId}.`];',
    "  }",
    `  const errors${type(": string[]")} = [];`,
    "  validateGeneratedSchema(schema, value, \"$\", schemaRegistry, errors);",
    "  return errors;",
    "}"
  ]
    .filter(Boolean)
    .join("\n");
}

function renderTypeScript(model) {
  const schemas = schemaRegistry(model);
  const enumBlocks = model.enums
    .map((definition) => {
      const typeName = pascalCase(definition.enumId);
      const constantName = `${typeName}Values`;
      return [
        `export const ${constantName} = ${JSON.stringify(
          definition.values
        )} as const;`,
        `export type ${typeName} = (typeof ${constantName})[number];`
      ].join("\n");
    })
    .join("\n\n");
  const schemaBlocks = model.schemas
    .map(
      ({ schema, typeName }) =>
        `export type ${typeName} = ${tsType(schema, model.typeById)};`
    )
    .join("\n\n");
  const schemaMap = model.schemas
    .map(({ schema, typeName }) => `  readonly ${JSON.stringify(schema.$id)}: ${typeName};`)
    .join("\n");
  return [
    `/* ${model.naming.generatedHeader} */`,
    `export const CONTRACT_SOURCE_DIGEST = ${JSON.stringify(
      model.sourceDigest
    )} as const;`,
    `export const CONTRACT_SCHEMA_VERSION = ${JSON.stringify(
      model.manifest.schemaVersion
    )} as const;`,
    `export const CONTRACT_SCHEMA_IDS = ${JSON.stringify(
      model.schemas.map(({ schema }) => schema.$id)
    )} as const;`,
    `export const SUPPORTED_SCHEMA_KEYWORDS = ${JSON.stringify(
      model.schemaKeywords
    )} as const;`,
    `export const CONTRACT_SCHEMAS = ${JSON.stringify(schemas)} as const;`,
    `export const ERROR_CODES = ${JSON.stringify(model.errorCodes)} as const;`,
    "export type ErrorCode = (typeof ERROR_CODES)[number];",
    "",
    renderTypeScriptCanonicalRuntime(),
    "",
    renderSchemaValidationRuntime({
      typescript: true,
      registryExpression: "CONTRACT_SCHEMAS"
    }),
    "",
    enumBlocks,
    "",
    "// Runtime validators consume the complete generated Draft 2020-12 Schema AST.",
    schemaBlocks,
    "",
    "export interface ContractTypeBySchemaId {",
    schemaMap,
    "}",
    ""
  ].join("\n");
}

function renderPython(model) {
  const schemas = schemaRegistry(model);
  const enumBlocks = model.enums
    .map(
      (definition) =>
        `${pascalCase(definition.enumId)} = Literal[${definition.values
          .map(pythonLiteral)
          .join(", ")}]`
    )
    .join("\n");
  const schemaBlocks = model.schemas
    .map(({ schema, typeName }) => {
      if (schema.type !== "object" && !schema.properties) {
        return `${typeName} = ${pythonType(schema, model.typeById)}`;
      }
      const required = new Set(schema.required ?? []);
      const properties = Object.entries(schema.properties ?? {}).map(
        ([key, propertySchema]) =>
          `${JSON.stringify(key)}: ${
            required.has(key) ? "Required" : "NotRequired"
          }[${pythonType(propertySchema, model.typeById)}]`
      );
      return `${typeName} = TypedDict(${JSON.stringify(typeName)}, {${properties.join(
        ", "
      )}}, total=False)`;
    })
    .join("\n");
  const schemaMap = model.schemas
    .map(
      ({ schema, typeName }) =>
        `    ${JSON.stringify(schema.$id)}: ${typeName},`
    )
    .join("\n");
  return [
    `# ${model.naming.generatedHeader}`,
    "import hashlib",
    "import json",
    "import math",
    "import unicodedata",
    "from typing import Any, Literal, NotRequired, Required, TypedDict",
    "",
    `CONTRACT_SOURCE_DIGEST = ${JSON.stringify(model.sourceDigest)}`,
    `CONTRACT_SCHEMA_VERSION = ${JSON.stringify(model.manifest.schemaVersion)}`,
    `CONTRACT_SCHEMA_IDS = ${JSON.stringify(
      model.schemas.map(({ schema }) => schema.$id)
    )}`,
    `SUPPORTED_SCHEMA_KEYWORDS = ${JSON.stringify(model.schemaKeywords)}`,
    `CONTRACT_SCHEMAS = json.loads(${JSON.stringify(JSON.stringify(schemas))})`,
    `ERROR_CODES = ${JSON.stringify(model.errorCodes)}`,
    "",
    "def _format_number(value: int | float) -> str:",
    "    if isinstance(value, int):",
    "        if abs(value) > 9007199254740991:",
    "            raise TypeError(",
    '                "Canonical JSON rejects integers outside the safe-integer range."',
    "            )",
    "        return str(value)",
    "    if not math.isfinite(value):",
    '        raise TypeError("Canonical JSON rejects non-finite numbers.")',
    "    if value == 0:",
    '        return "0"',
    "    if value.is_integer():",
    "        if abs(value) > 9007199254740991:",
    "            raise TypeError(",
    '                "Canonical JSON rejects integers outside the safe-integer range."',
    "            )",
    "        return str(int(value))",
    "    text = repr(value).lower()",
    '    if "e" not in text:',
    "        return text",
    '    coefficient, exponent_text = text.split("e", 1)',
    "    exponent = int(exponent_text)",
    '    sign = "-" if coefficient.startswith("-") else ""',
    '    digits = coefficient.lstrip("-").replace(".", "")',
    "    if -6 <= exponent < 21:",
    "        point = 1 + exponent",
    "        if point <= 0:",
    '            return f"{sign}0.{\'0\' * -point}{digits}"',
    "        if point >= len(digits):",
    '            return f"{sign}{digits}{\'0\' * (point - len(digits))}"',
    '        return f"{sign}{digits[:point]}.{digits[point:]}"',
    '    mantissa = digits[0] if len(digits) == 1 else f"{digits[0]}.{digits[1:]}"',
    '    exponent_sign = "+" if exponent >= 0 else ""',
    '    return f"{sign}{mantissa}e{exponent_sign}{exponent}"',
    "",
    "def _utf16_sort_key(value: str) -> bytes:",
    '    return value.encode("utf-16-be", "surrogatepass")',
    "",
    "def canonicalize(value: Any) -> str:",
    "    seen: set[int] = set()",
    "",
    "    def serialize(entry: Any) -> str:",
    "        if entry is None:",
    '            return "null"',
    "        if isinstance(entry, str):",
    "            return json.dumps(",
    '                unicodedata.normalize("NFC", entry),',
    "                ensure_ascii=False,",
    '                separators=(",", ":"),',
    "            )",
    "        if isinstance(entry, bool):",
    '            return "true" if entry else "false"',
    "        if isinstance(entry, (int, float)):",
    "            return _format_number(entry)",
    "        if isinstance(entry, list):",
    "            identity = id(entry)",
    "            if identity in seen:",
    '                raise TypeError("Canonical JSON rejects cyclic values.")',
    "            seen.add(identity)",
    '            result = "[" + ",".join(serialize(item) for item in entry) + "]"',
    "            seen.remove(identity)",
    "            return result",
    "        if isinstance(entry, dict):",
    "            identity = id(entry)",
    "            if identity in seen:",
    '                raise TypeError("Canonical JSON rejects cyclic values.")',
    "            seen.add(identity)",
    "            normalized: dict[str, Any] = {}",
    "            for raw_key, item in entry.items():",
    "                if not isinstance(raw_key, str):",
    '                    raise TypeError("Canonical JSON requires string object keys.")',
    '                key = unicodedata.normalize("NFC", raw_key)',
    "                if key in normalized:",
    "                    raise TypeError(",
    '                        f"Canonical JSON rejects duplicate normalized object key {key}."',
    "                    )",
    "                normalized[key] = item",
    "            parts = []",
    "            for key in sorted(normalized, key=_utf16_sort_key):",
    "                encoded_key = json.dumps(",
    "                    key, ensure_ascii=False, separators=(\",\", \":\")",
    "                )",
    '                parts.append(f"{encoded_key}:{serialize(normalized[key])}")',
    '            result = "{" + ",".join(parts) + "}"',
    "            seen.remove(identity)",
    "            return result",
    '        raise TypeError(f"Canonical JSON rejects {type(entry).__name__} values.")',
    "",
    "    return serialize(value)",
    "",
    "def canonical_sha256(value: Any) -> dict[str, str]:",
    "    canonical = canonicalize(value)",
    "    digest = hashlib.sha256(canonical.encode(\"utf-8\")).hexdigest()",
    '    return {"canonical": canonical, "digest": f"sha256:{digest}"}',
    "",
    "def validate_contract(schema_id: str, value: Any) -> list[str]:",
    "    from jsonschema import Draft202012Validator, FormatChecker",
    "    from referencing import Registry, Resource",
    "",
    "    if schema_id not in CONTRACT_SCHEMAS:",
    '        raise KeyError(f"Unknown Schema {schema_id}.")',
    "    registry = Registry().with_resources(",
    "        [",
    "            (key, Resource.from_contents(schema))",
    "            for key, schema in CONTRACT_SCHEMAS.items()",
    "        ]",
    "    )",
    "    validator = Draft202012Validator(",
    "        CONTRACT_SCHEMAS[schema_id],",
    "        registry=registry,",
    "        format_checker=FormatChecker(),",
    "    )",
    "    return sorted(error.message for error in validator.iter_errors(value))",
    "",
    enumBlocks,
    "",
    "# Runtime validation consumes the complete generated Draft 2020-12 Schema AST.",
    schemaBlocks,
    "",
    "SCHEMA_TYPES = {",
    schemaMap,
    "}",
    ""
  ].join("\n");
}

function renderRust(model) {
  const schemas = schemaRegistry(model);
  const enumBlocks = model.enums
    .map((definition) => {
      const variants = definition.values
        .map(
          (value) =>
            `    #[serde(rename = ${rustString(value)})]\n    ${pascalCase(value)},`
        )
        .join("\n");
      return [
        "#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]",
        `pub enum ${pascalCase(definition.enumId)} {`,
        variants,
        "}"
      ].join("\n");
    })
    .join("\n\n");
  const schemaEntries = model.schemas
    .map(
      ({ schema }) =>
        `    SchemaDefinition { id: ${rustString(
          schema.$id
        )}, required_fields: &[${(schema.required ?? [])
          .map(rustString)
          .join(", ")}], schema_json: ${rustString(
            JSON.stringify(schema)
          )} },`
    )
    .join("\n");
  const schemaWrappers = model.schemas
    .map(({ schema, typeName }) =>
      [
        "#[derive(Debug, Clone, PartialEq, serde::Serialize, serde::Deserialize)]",
        "#[serde(transparent)]",
        `pub struct ${typeName}(pub serde_json::Value);`,
        `impl ${typeName} {`,
        `    pub const SCHEMA_ID: &'static str = ${rustString(schema.$id)};`,
        "}"
      ].join("\n")
    )
    .join("\n\n");
  return [
    `// ${model.naming.generatedHeader}`,
    "use sha2::{Digest, Sha256};",
    "use std::collections::{BTreeMap, BTreeSet};",
    "use unicode_normalization::UnicodeNormalization;",
    "",
    `pub const CONTRACT_SOURCE_DIGEST: &str = ${rustString(
      model.sourceDigest
    )};`,
    `pub const CONTRACT_SCHEMA_VERSION: &str = ${rustString(
      model.manifest.schemaVersion
    )};`,
    `pub const ERROR_CODES: &[&str] = &[${model.errorCodes
      .map(rustString)
      .join(", ")}];`,
    `pub const SUPPORTED_SCHEMA_KEYWORDS: &[&str] = &[${model.schemaKeywords
      .map(rustString)
      .join(", ")}];`,
    "",
    "#[derive(Debug, Clone, Copy)]",
    "pub struct SchemaDefinition {",
    "    pub id: &'static str,",
    "    pub required_fields: &'static [&'static str],",
    "    pub schema_json: &'static str,",
    "}",
    "",
    "pub const SCHEMAS: &[SchemaDefinition] = &[",
    schemaEntries,
    "];",
    "",
    `pub const CONTRACT_SCHEMAS_JSON: &str = r###"${JSON.stringify(
      schemas
    )}"###;`,
    "",
    "pub fn contract_schemas() -> Result<BTreeMap<String, serde_json::Value>, serde_json::Error> {",
    "    serde_json::from_str(CONTRACT_SCHEMAS_JSON)",
    "}",
    "",
    "pub fn validate_contract(",
    "    schema_id: &str,",
    "    value: &serde_json::Value,",
    ") -> Result<Vec<String>, String> {",
    "    let schemas = contract_schemas()",
    '        .map_err(|error| format!("Generated Schema registry is invalid: {error}."))?;',
    "    let schema = schemas",
    "        .get(schema_id)",
    '        .ok_or_else(|| format!("Unknown generated Schema {schema_id}."))?;',
    "    let mut registry = jsonschema::Registry::new();",
    "    for (id, contents) in &schemas {",
    "        registry = registry",
    "            .add(",
    "                id.as_str(),",
    "                jsonschema::Resource::from_contents(contents.clone()),",
    "            )",
    '            .map_err(|error| format!("Generated Schema {id} is invalid: {error}."))?;',
    "    }",
    "    let registry = registry",
    "        .prepare()",
    '        .map_err(|error| format!("Generated Schema registry failed: {error}."))?;',
    "    let validator = jsonschema::draft202012::options()",
    "        .with_registry(&registry)",
    "        .should_validate_formats(true)",
    "        .build(schema)",
    '        .map_err(|error| format!("Generated Schema {schema_id} failed to compile: {error}."))?;',
    "    let mut errors = validator",
    "        .iter_errors(value)",
    "        .map(|error| error.to_string())",
    "        .collect::<Vec<_>>();",
    "    errors.sort();",
    "    Ok(errors)",
    "}",
    "",
    "fn serialize_number(number: &serde_json::Number) -> Result<String, String> {",
    "    const MAX_SAFE_INTEGER: i128 = 9_007_199_254_740_991;",
    "    if let Some(value) = number.as_i64() {",
    "        if i128::from(value).abs() > MAX_SAFE_INTEGER {",
    "            return Err(",
    '                "Canonical JSON rejects integers outside the safe-integer range.".to_string(),',
    "            );",
    "        }",
    "        return Ok(value.to_string());",
    "    }",
    "    if let Some(value) = number.as_u64() {",
    "        if i128::from(value) > MAX_SAFE_INTEGER {",
    "            return Err(",
    '                "Canonical JSON rejects integers outside the safe-integer range.".to_string(),',
    "            );",
    "        }",
    "        return Ok(value.to_string());",
    "    }",
    "    let value = number",
    "        .as_f64()",
    '        .ok_or_else(|| "Canonical JSON rejects an unsupported number.".to_string())?;',
    "    if !value.is_finite() {",
    '        return Err("Canonical JSON rejects non-finite numbers.".to_string());',
    "    }",
    "    if value == 0.0 {",
    '        return Ok("0".to_string());',
    "    }",
    "    if value.fract() == 0.0 && value.abs() > MAX_SAFE_INTEGER as f64 {",
    "        return Err(",
    '            "Canonical JSON rejects integers outside the safe-integer range.".to_string(),',
    "        );",
    "    }",
    "    let mut buffer = ryu_js::Buffer::new();",
    "    Ok(buffer.format_finite(value).to_string())",
    "}",
    "",
    "fn serialize_value(",
    "    value: &serde_json::Value,",
    "    seen: &mut BTreeSet<usize>,",
    ") -> Result<String, String> {",
    "    match value {",
    '        serde_json::Value::Null => Ok("null".to_string()),',
    "        serde_json::Value::Bool(value) => Ok(value.to_string()),",
    "        serde_json::Value::Number(value) => serialize_number(value),",
    "        serde_json::Value::String(value) => serde_json::to_string(",
    "            &value.nfc().collect::<String>(),",
    "        )",
    '        .map_err(|error| format!("Canonical string encoding failed: {error}.")),',
    "        serde_json::Value::Array(values) => {",
    "            let identity = values.as_ptr() as usize;",
    "            if !seen.insert(identity) {",
    '                return Err("Canonical JSON rejects cyclic values.".to_string());',
    "            }",
    "            let serialized = values",
    "                .iter()",
    "                .map(|entry| serialize_value(entry, seen))",
    "                .collect::<Result<Vec<_>, _>>()?;",
    "            seen.remove(&identity);",
    '            Ok(format!("[{}]", serialized.join(",")))',
    "        }",
    "        serde_json::Value::Object(entries) => {",
    "            let identity = entries as *const _ as usize;",
    "            if !seen.insert(identity) {",
    '                return Err("Canonical JSON rejects cyclic values.".to_string());',
    "            }",
    "            let mut normalized = BTreeMap::<Vec<u16>, (String, &serde_json::Value)>::new();",
    "            for (raw_key, entry) in entries {",
    "                let key = raw_key.nfc().collect::<String>();",
    "                let sort_key = key.encode_utf16().collect::<Vec<_>>();",
    "                if normalized.insert(sort_key, (key.clone(), entry)).is_some() {",
    "                    return Err(format!(",
    '                        "Canonical JSON rejects duplicate normalized object key {key}."',
    "                    ));",
    "                }",
    "            }",
    "            let serialized = normalized",
    "                .values()",
    "                .map(|(key, entry)| {",
    "                    let encoded_key = serde_json::to_string(key)",
    '                        .map_err(|error| format!("Canonical key encoding failed: {error}."))?;',
    "                    Ok(format!(",
    '                        "{encoded_key}:{}",',
    "                        serialize_value(entry, seen)?",
    "                    ))",
    "                })",
    "                .collect::<Result<Vec<String>, String>>()?;",
    "            seen.remove(&identity);",
    '            Ok(format!("{{{}}}", serialized.join(",")))',
    "        }",
    "    }",
    "}",
    "",
    "pub fn canonicalize(value: &serde_json::Value) -> Result<String, String> {",
    "    serialize_value(value, &mut BTreeSet::new())",
    "}",
    "",
    "pub fn canonical_sha256(value: &serde_json::Value) -> Result<(String, String), String> {",
    "    let canonical = canonicalize(value)?;",
    "    let digest = Sha256::digest(canonical.as_bytes());",
    '    Ok((canonical, format!("sha256:{digest:x}")))',
    "}",
    "",
    enumBlocks,
    "",
    schemaWrappers,
    ""
  ].join("\n");
}

function renderUxp(model) {
  const registry = {
    sourceDigest: model.sourceDigest,
    schemaVersion: model.manifest.schemaVersion,
    supportedSchemaKeywords: model.schemaKeywords,
    schemas: schemaRegistry(model),
    schemaRequiredFields: Object.fromEntries(
      model.schemas.map(({ schema }) => [schema.$id, schema.required ?? []])
    ),
    enums: Object.fromEntries(
      model.enums.map((definition) => [
        definition.enumId,
        definition.values
      ])
    ),
    errorCodes: model.errorCodes
  };
  return [
    `// ${model.naming.generatedHeader}`,
    '"use strict";',
    `const registry = Object.freeze(${JSON.stringify(registry, null, 2)});`,
    renderJavaScriptCanonicalRuntime(),
    renderSchemaValidationRuntime({
      registryExpression: "registry.schemas"
    }),
    "globalThis.ShadowStudioGeneratedContracts = Object.freeze({",
    "  registry,",
    "  canonicalize,",
    "  validateContract",
    "});",
    ""
  ].join("\n");
}

export async function renderContractBindings(rootDir = defaultRootDir) {
  const fromRoot = (...segments) => path.join(rootDir, ...segments);
  const [manifest, targets, naming, errorCatalog] = await Promise.all([
    readJson(fromRoot("contracts", "contract-manifest.json")),
    readJson(fromRoot("contracts", "codegen", "targets.json")),
    readJson(fromRoot("contracts", "codegen", "naming-rules.json")),
    readJson(fromRoot("contracts", "errors", "catalog.json"))
  ]);
  const schemaFiles = (await listFiles(fromRoot("contracts", "schemas")))
    .filter((file) => file.endsWith(".json"))
    .sort();
  const enumFiles = (await listFiles(fromRoot("contracts", "enums")))
    .filter((file) => file.endsWith(".json"))
    .sort();
  const schemas = await Promise.all(
    schemaFiles.map(async (file) => {
      const schema = await readJson(file);
      return {
        relativePath: repoPath(rootDir, file),
        schema,
        typeName: schemaTypeName(schema, repoPath(rootDir, file))
      };
    })
  );
  schemas.sort((left, right) => left.schema.$id.localeCompare(right.schema.$id));
  const schemaKeywords = assertCompleteSchemaModel(schemas);
  const enums = await Promise.all(enumFiles.map(readJson));
  enums.sort((left, right) => left.enumId.localeCompare(right.enumId));
  const typeById = new Map(
    schemas.map(({ schema, typeName }) => [schema.$id, typeName])
  );
  assert(
    new Set(schemas.map(({ typeName }) => typeName)).size === schemas.length,
    "Generated Schema type names must be unique."
  );
  const sourceModel = {
    manifest,
    targets,
    naming,
    schemas: schemas.map(({ relativePath, schema }) => ({
      relativePath,
      schema
    })),
    enums,
    errorCatalog
  };
  const sourceDigest = canonicalSha256(sourceModel).digest;
  const model = {
    manifest,
    naming,
    schemas,
    enums,
    typeById,
    sourceDigest,
    schemaKeywords,
    errorCodes: errorCatalog.entries.map((entry) => entry.code).sort()
  };
  const renderers = {
    typescript: renderTypeScript,
    rust: renderRust,
    python: renderPython,
    uxp: renderUxp
  };
  const outputs = new Map();
  for (const target of targets.targets) {
    const renderer = renderers[target.targetId];
    assert(renderer, `Unsupported codegen target ${target.targetId}.`);
    outputs.set(target.output, renderer(model));
  }
  const bindingsManifest = {
    schemaVersion: manifest.schemaVersion,
    lifecycle: manifest.lifecycle,
    generatorVersion: targets.generatorVersion,
    completeSchemaModel: targets.completeSchemaModel,
    supportedSchemaKeywords: schemaKeywords,
    sourceDigest,
    targets: targets.targets.map((target) => ({
      ...target,
      sha256: sha256Text(outputs.get(target.output))
    }))
  };
  outputs.set(
    "contracts/generated/bindings-manifest.json",
    `${JSON.stringify(bindingsManifest, null, 2)}\n`
  );
  return {
    bindingsManifest,
    outputs,
    sourceDigest
  };
}

export async function writeContractBindings(rootDir = defaultRootDir) {
  const rendered = await renderContractBindings(rootDir);
  for (const [relativePath, source] of rendered.outputs) {
    const target = path.join(rootDir, relativePath);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, source, "utf8");
  }
  return rendered;
}

if (process.argv[1] && path.resolve(process.argv[1]) === scriptPath) {
  const rendered = await writeContractBindings();
  console.log(
    JSON.stringify(
      {
        status: "GENERATED",
        lifecycle: rendered.bindingsManifest.lifecycle,
        sourceDigest: rendered.sourceDigest,
        targetCount: rendered.bindingsManifest.targets.length,
        completeSchemaModel: rendered.bindingsManifest.completeSchemaModel
      },
      null,
      2
    )
  );
}
