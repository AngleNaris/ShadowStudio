export const PROTOCOL_VERSION = "1";
export const MAX_CONTEXT_ASSETS = 200;

const UNKNOWN_ID = "unknown";
const REQUIRED_FIELDS = [
  "protocolVersion",
  "jobId",
  "correlationId",
  "idempotencyKey",
  "type",
];
const ASSET_KINDS = new Set(["VIDEO", "AUDIO", "IMAGE", "DOCUMENT", "OTHER"]);
const AVAILABILITY = new Set(["ONLINE", "OFFLINE"]);

function isNonEmptyString(value) {
  return typeof value === "string" && value.length > 0 && value.trim() === value;
}

function invalidPayload(message) {
  return { ok: false, code: "INVALID_PAYLOAD", message };
}

function validateAsset(asset, index, seenAssetIds) {
  if (!asset || typeof asset !== "object" || Array.isArray(asset)) {
    return invalidPayload(`context.assets[${index}] must be an object.`);
  }
  for (const field of ["assetId", "sourceId", "displayName", "kind", "availability"]) {
    if (!isNonEmptyString(asset[field])) {
      return invalidPayload(`context.assets[${index}].${field} must be a non-empty string.`);
    }
  }
  if (!ASSET_KINDS.has(asset.kind)) {
    return invalidPayload(`context.assets[${index}].kind is unsupported.`);
  }
  if (!AVAILABILITY.has(asset.availability)) {
    return invalidPayload(`context.assets[${index}].availability is unsupported.`);
  }
  if (
    asset.durationUs !== null &&
    (!Number.isSafeInteger(asset.durationUs) || asset.durationUs < 0)
  ) {
    return invalidPayload(`context.assets[${index}].durationUs must be null or a non-negative integer.`);
  }
  if (seenAssetIds.has(asset.assetId)) {
    return invalidPayload(`context.assets contains duplicate assetId ${asset.assetId}.`);
  }
  seenAssetIds.add(asset.assetId);
  return { ok: true };
}

function validateOrganizePayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return invalidPayload("organize_assets payload must be an object.");
  }
  if (!isNonEmptyString(payload.objective)) {
    return invalidPayload("payload.objective must be a non-empty string.");
  }
  const context = payload.context;
  if (!context || typeof context !== "object" || Array.isArray(context)) {
    return invalidPayload("payload.context must be an object.");
  }
  if (!isNonEmptyString(context.projectId)) {
    return invalidPayload("context.projectId must be a non-empty string.");
  }
  if (!isNonEmptyString(context.contextDigest)) {
    return invalidPayload("context.contextDigest must be a non-empty string.");
  }
  if (
    !Number.isSafeInteger(context.projectionRevision) ||
    context.projectionRevision < 0
  ) {
    return invalidPayload("context.projectionRevision must be a non-negative integer.");
  }
  if (
    !context.query ||
    typeof context.query !== "object" ||
    Array.isArray(context.query) ||
    !isNonEmptyString(context.query.text) ||
    !Number.isSafeInteger(context.query.limit) ||
    context.query.limit < 1 ||
    context.query.limit > MAX_CONTEXT_ASSETS
  ) {
    return invalidPayload("context.query must contain bounded text and limit.");
  }
  if (
    !Array.isArray(context.assets) ||
    context.assets.length === 0 ||
    context.assets.length > MAX_CONTEXT_ASSETS ||
    context.assets.length > context.query.limit
  ) {
    return invalidPayload("context.assets must be non-empty and within the query limit.");
  }

  const seenAssetIds = new Set();
  for (const [index, asset] of context.assets.entries()) {
    const result = validateAsset(asset, index, seenAssetIds);
    if (!result.ok) return result;
  }
  return { ok: true };
}

export function validateEnvelope(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, code: "INVALID_MESSAGE", message: "Message must be an object." };
  }

  const missing = REQUIRED_FIELDS.filter((field) => !isNonEmptyString(value[field]));
  if (missing.length > 0) {
    return {
      ok: false,
      code: "INVALID_MESSAGE",
      message: `Missing required field(s): ${missing.join(", ")}`,
    };
  }
  if (value.protocolVersion !== PROTOCOL_VERSION) {
    return {
      ok: false,
      code: "VERSION_UNSUPPORTED",
      message: `Expected protocolVersion ${PROTOCOL_VERSION}.`,
    };
  }
  if (!["organize_assets", "cancel", "shutdown"].includes(value.type)) {
    return {
      ok: false,
      code: "UNSUPPORTED_MESSAGE",
      message: `Unsupported message type: ${value.type}`,
    };
  }
  if (value.type === "organize_assets") {
    return validateOrganizePayload(value.payload);
  }
  return { ok: true };
}

export function responseEnvelope(request, body) {
  const source =
    request && typeof request === "object" && !Array.isArray(request) ? request : {};
  const requiredString = (value) =>
    typeof value === "string" && value.length > 0 ? value : UNKNOWN_ID;

  return {
    protocolVersion: PROTOCOL_VERSION,
    jobId: requiredString(source.jobId),
    correlationId: requiredString(source.correlationId),
    idempotencyKey: requiredString(source.idempotencyKey),
    ...body,
  };
}
