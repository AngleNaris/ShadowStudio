import { createHash } from "node:crypto";

function compareUtf16(left, right) {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function normalizeString(value) {
  return value.normalize("NFC");
}

function serializeNumber(value) {
  if (!Number.isFinite(value)) {
    throw new TypeError("Canonical JSON rejects non-finite numbers.");
  }
  if (Number.isInteger(value) && !Number.isSafeInteger(value)) {
    throw new TypeError(
      "Canonical JSON rejects integers outside the safe-integer range."
    );
  }
  if (Object.is(value, -0)) return "0";
  return JSON.stringify(value);
}

function serializeObject(value, seen) {
  if (Object.getPrototypeOf(value) !== Object.prototype) {
    throw new TypeError("Canonical JSON accepts only plain objects.");
  }
  if (Object.getOwnPropertySymbols(value).length > 0) {
    throw new TypeError("Canonical JSON rejects symbol-keyed object properties.");
  }
  if (seen.has(value)) {
    throw new TypeError("Canonical JSON rejects cyclic values.");
  }
  seen.add(value);

  const normalizedEntries = [];
  const normalizedKeys = new Set();
  for (const [rawKey, entryValue] of Object.entries(value)) {
    if (
      entryValue === undefined ||
      typeof entryValue === "function" ||
      typeof entryValue === "symbol" ||
      typeof entryValue === "bigint"
    ) {
      throw new TypeError(`Canonical JSON rejects unsupported value at ${rawKey}.`);
    }
    const key = normalizeString(rawKey);
    if (normalizedKeys.has(key)) {
      throw new TypeError(
        `Canonical JSON rejects duplicate normalized object key ${key}.`
      );
    }
    normalizedKeys.add(key);
    normalizedEntries.push([key, entryValue]);
  }
  normalizedEntries.sort(([left], [right]) => compareUtf16(left, right));
  const result = `{${normalizedEntries
    .map(
      ([key, entryValue]) =>
        `${JSON.stringify(key)}:${serializeValue(entryValue, seen)}`
    )
    .join(",")}}`;
  seen.delete(value);
  return result;
}

function serializeArray(value, seen) {
  if (seen.has(value)) {
    throw new TypeError("Canonical JSON rejects cyclic values.");
  }
  seen.add(value);
  for (let index = 0; index < value.length; index += 1) {
    if (!Object.hasOwn(value, index)) {
      throw new TypeError("Canonical JSON rejects sparse arrays.");
    }
  }
  const result = `[${value.map((entry) => serializeValue(entry, seen)).join(",")}]`;
  seen.delete(value);
  return result;
}

function serializeValue(value, seen) {
  if (value === null) return "null";
  if (typeof value === "string") return JSON.stringify(normalizeString(value));
  if (typeof value === "number") return serializeNumber(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (Array.isArray(value)) return serializeArray(value, seen);
  if (typeof value === "object") return serializeObject(value, seen);
  throw new TypeError(`Canonical JSON rejects ${typeof value} values.`);
}

export function canonicalize(value) {
  return serializeValue(value, new Set());
}

export function canonicalSha256(value) {
  const canonical = canonicalize(value);
  const digest = createHash("sha256").update(canonical, "utf8").digest("hex");
  return {
    canonical,
    digest: `sha256:${digest}`
  };
}
