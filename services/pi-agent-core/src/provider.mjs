import {
  createModels,
  createProvider,
} from "@earendil-works/pi-ai";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";

const DEFAULT_PROVIDER_ID = "shadowstudio-openai-compatible";
const DEFAULT_CONTEXT_WINDOW = 128_000;
const DEFAULT_MAX_TOKENS = 4_096;
const MAX_CONTEXT_WINDOW = 2_000_000;
const MAX_OUTPUT_TOKENS = 131_072;

export class ProviderConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ProviderConfigurationError";
    this.code = "PROVIDER_CONFIGURATION_INVALID";
  }
}

function required(environment, name) {
  const value = environment[name]?.trim();
  if (!value) {
    throw new ProviderConfigurationError(`${name} is required.`);
  }
  return value;
}

function boundedPositiveInteger(environment, name, fallback, maximum) {
  const raw = environment[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0 || value > maximum) {
    throw new ProviderConfigurationError(`${name} is outside the supported range.`);
  }
  return value;
}

function identifier(environment, name, fallback) {
  const value = environment[name]?.trim() || fallback;
  if (!value) {
    throw new ProviderConfigurationError(`${name} is required.`);
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(value)) {
    throw new ProviderConfigurationError(`${name} is not a valid identifier.`);
  }
  return value;
}

function validatedBaseUrl(environment) {
  const raw = required(environment, "SHADOWSTUDIO_PROVIDER_BASE_URL");
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new ProviderConfigurationError(
      "SHADOWSTUDIO_PROVIDER_BASE_URL must be a valid HTTPS URL.",
    );
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new ProviderConfigurationError(
      "SHADOWSTUDIO_PROVIDER_BASE_URL must use HTTPS without credentials, query or fragment.",
    );
  }

  const allowedHosts = required(
    environment,
    "SHADOWSTUDIO_PROVIDER_ALLOWED_HOSTS",
  )
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
  if (!allowedHosts.includes(url.hostname.toLowerCase())) {
    throw new ProviderConfigurationError(
      "SHADOWSTUDIO_PROVIDER_BASE_URL host is not allowlisted.",
    );
  }
  return raw.replace(/\/+$/, "");
}

export function readProviderConfiguration(environment = process.env) {
  const mode = environment.SHADOWSTUDIO_PROVIDER_MODE?.trim() || "deterministic";
  if (mode === "deterministic") {
    return { mode };
  }
  if (mode !== "openai_compatible") {
    throw new ProviderConfigurationError(
      "SHADOWSTUDIO_PROVIDER_MODE must be deterministic or openai_compatible.",
    );
  }
  if (required(environment, "SHADOWSTUDIO_PROVIDER_DATA_LEVEL") !== "TEXT_METADATA") {
    throw new ProviderConfigurationError(
      "OpenAI-compatible Provider requires TEXT_METADATA data level.",
    );
  }

  const contextWindow = boundedPositiveInteger(
    environment,
    "SHADOWSTUDIO_PROVIDER_CONTEXT_WINDOW",
    DEFAULT_CONTEXT_WINDOW,
    MAX_CONTEXT_WINDOW,
  );
  const maxTokens = boundedPositiveInteger(
    environment,
    "SHADOWSTUDIO_PROVIDER_MAX_TOKENS",
    DEFAULT_MAX_TOKENS,
    MAX_OUTPUT_TOKENS,
  );
  if (maxTokens > contextWindow) {
    throw new ProviderConfigurationError(
      "SHADOWSTUDIO_PROVIDER_MAX_TOKENS cannot exceed the context window.",
    );
  }

  return {
    mode,
    providerId: identifier(
      environment,
      "SHADOWSTUDIO_PROVIDER_ID",
      DEFAULT_PROVIDER_ID,
    ),
    baseUrl: validatedBaseUrl(environment),
    modelId: identifier(environment, "SHADOWSTUDIO_PROVIDER_MODEL"),
    apiKey: required(environment, "SHADOWSTUDIO_PROVIDER_API_KEY"),
    contextWindow,
    maxTokens,
  };
}

export function createOpenAiCompatibleRuntime(configuration, options = {}) {
  if (configuration.mode !== "openai_compatible") {
    throw new ProviderConfigurationError(
      "OpenAI-compatible runtime requires openai_compatible mode.",
    );
  }

  const model = {
    id: configuration.modelId,
    name: configuration.modelId,
    api: "openai-completions",
    provider: configuration.providerId,
    baseUrl: configuration.baseUrl,
    reasoning: false,
    input: ["text"],
    cost: {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
    },
    contextWindow: configuration.contextWindow,
    maxTokens: configuration.maxTokens,
  };
  const provider = createProvider({
    id: configuration.providerId,
    name: configuration.providerId,
    baseUrl: configuration.baseUrl,
    auth: {
      apiKey: {
        name: "ShadowStudio Provider API key",
        async resolve({ signal }) {
          signal.throwIfAborted();
          return {
            auth: { apiKey: configuration.apiKey },
            source: "process environment",
          };
        },
      },
    },
    models: [model],
    api: openAICompletionsApi(),
  });
  const models = createModels();
  models.setProvider(provider);
  const streamSimple = models.streamSimple.bind(models);
  const streamFn = (activeModel, context, streamOptions = {}) =>
    streamSimple(activeModel, context, {
      ...streamOptions,
      ...(options.fetch ? { fetch: options.fetch } : {}),
      maxRetries: 0,
    });

  return {
    mode: configuration.mode,
    model,
    streamFn,
    publicConfiguration: {
      providerId: configuration.providerId,
      modelId: configuration.modelId,
    },
  };
}
