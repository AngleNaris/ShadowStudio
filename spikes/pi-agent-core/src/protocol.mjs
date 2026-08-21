export const PROTOCOL_VERSION = "1";
const UNKNOWN_ID = "unknown";

const REQUIRED_FIELDS = [
  "protocolVersion",
  "jobId",
  "correlationId",
  "idempotencyKey",
  "type",
];

export function validateEnvelope(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, code: "INVALID_MESSAGE", message: "Message must be an object." };
  }

  const missing = REQUIRED_FIELDS.filter(
    (field) => typeof value[field] !== "string" || value[field].length === 0,
  );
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
