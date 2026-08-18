function assertPlainObject(value, label) {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    throw new TypeError(`${label} must be a plain object.`);
  }
}

function normalizedKey(value) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function compileStringRules(policy) {
  return policy.stringRules.map((rule) => ({
    expression: new RegExp(rule.pattern, rule.flags),
    replacement: rule.replacement
  }));
}

export function createRedactedSerializer(policy) {
  assertPlainObject(policy, "Redaction policy");
  const sensitiveKeys = new Set(policy.sensitiveKeyNames);
  const stringRules = compileStringRules(policy);
  const marker = policy.redactionMarker;

  function redactString(value) {
    return stringRules.reduce(
      (current, rule) =>
        current.replace(rule.expression, rule.replacement),
      value
    );
  }

  function sanitize(value, path, redactedPaths, seen) {
    if (value === null || typeof value === "boolean") return value;
    if (typeof value === "string") {
      const redacted = redactString(value);
      if (redacted !== value) redactedPaths.push(path);
      return redacted;
    }
    if (typeof value === "number") {
      if (!Number.isFinite(value)) {
        throw new TypeError(`Cannot serialize non-finite number at ${path}.`);
      }
      return value;
    }
    if (Array.isArray(value)) {
      if (seen.has(value)) {
        throw new TypeError(`Cannot serialize cyclic value at ${path}.`);
      }
      seen.add(value);
      const result = value.map((entry, index) =>
        sanitize(entry, `${path}[${index}]`, redactedPaths, seen)
      );
      seen.delete(value);
      return result;
    }
    if (typeof value === "object") {
      assertPlainObject(value, path);
      if (seen.has(value)) {
        throw new TypeError(`Cannot serialize cyclic value at ${path}.`);
      }
      seen.add(value);
      const result = {};
      for (const [key, entry] of Object.entries(value)) {
        const childPath = `${path}.${key}`;
        if (sensitiveKeys.has(normalizedKey(key))) {
          result[key] = marker;
          redactedPaths.push(childPath);
        } else {
          result[key] = sanitize(entry, childPath, redactedPaths, seen);
        }
      }
      seen.delete(value);
      return result;
    }
    throw new TypeError(`Cannot serialize ${typeof value} at ${path}.`);
  }

  function serialize(channel, value) {
    const channelPolicy = policy.channels[channel];
    if (!channelPolicy) {
      throw new Error(`Unknown redaction channel ${channel}.`);
    }
    assertPlainObject(value, `${channel} payload`);
    const allowedKeys = new Set(channelPolicy.allowedTopLevelKeys);
    const selected = {};
    const omittedTopLevelKeys = [];
    const redactedPaths = [];

    for (const [key, entry] of Object.entries(value)) {
      if (!allowedKeys.has(key)) {
        omittedTopLevelKeys.push(key);
        continue;
      }
      selected[key] = sanitize(entry, key, redactedPaths, new Set());
    }

    omittedTopLevelKeys.sort();
    redactedPaths.sort();
    return {
      channel,
      value: selected,
      json: JSON.stringify(selected),
      omittedTopLevelKeys,
      redactedPaths
    };
  }

  return {
    redactLogLine: redactString,
    serialize
  };
}
