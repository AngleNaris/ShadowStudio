import { Agent } from "@earendil-works/pi-agent-core";
import {
  Type,
  createFauxCore,
  fauxAssistantMessage,
  fauxToolCall,
} from "@earendil-works/pi-ai";
import {
  createOpenAiCompatibleRuntime,
  readProviderConfiguration,
} from "./provider.mjs";

function inspectAssetContextTool(context) {
  const assetsById = new Map(context.assets.map((asset) => [asset.assetId, asset]));
  return {
    name: "inspect_asset_context",
    label: "Inspect asset context",
    description: "Read only the bounded Asset Context Package supplied by Rust.",
    parameters: Type.Object({
      assetIds: Type.Array(Type.String({ minLength: 1 }), { minItems: 1 }),
    }),
    executionMode: "sequential",
    async execute(_toolCallId, params, signal) {
      signal?.throwIfAborted();
      const assets = params.assetIds.flatMap((assetId) => {
        const asset = assetsById.get(assetId);
        return asset ? [asset] : [];
      });
      return {
        content: [{ type: "text", text: JSON.stringify({ assets }) }],
        details: {
          projectId: context.projectId,
          contextDigest: context.contextDigest,
          projectionRevision: context.projectionRevision,
          assets,
        },
      };
    },
  };
}

function proposeVirtualOrganizationTool(request) {
  const context = request.payload.context;
  const contextAssetIds = new Set(context.assets.map((asset) => asset.assetId));
  return {
    name: "propose_virtual_organization",
    label: "Propose virtual organization",
    description: "Create a context-bound virtual collection proposal that requires approval.",
    parameters: Type.Object({
      collectionId: Type.String({ minLength: 1 }),
      label: Type.String({ minLength: 1 }),
      assetIds: Type.Array(Type.String({ minLength: 1 }), { minItems: 1 }),
    }),
    executionMode: "sequential",
    async execute(_toolCallId, params, signal) {
      signal?.throwIfAborted();
      if (params.assetIds.some((assetId) => !contextAssetIds.has(assetId))) {
        throw new Error("Proposal referenced an asset outside the supplied context.");
      }
      if (new Set(params.assetIds).size !== params.assetIds.length) {
        throw new Error("Proposal contained duplicate asset ids.");
      }
      const proposal = {
        proposalType: "AssetOrganizationProposal",
        proposalId: `proposal-${request.jobId}`,
        contextDigest: context.contextDigest,
        collections: [
          {
            collectionId: params.collectionId,
            label: params.label,
            assetIds: params.assetIds,
          },
        ],
        physicalFileChanges: false,
        requiresApproval: true,
      };
      return {
        content: [{ type: "text", text: JSON.stringify(proposal) }],
        details: proposal,
        terminate: true,
      };
    },
  };
}

function delayedResponse(delayMs, response) {
  return (_context, options) =>
    new Promise((resolve, reject) => {
      const signal = options?.signal;
      const onAbort = () => {
        clearTimeout(timer);
        reject(new DOMException("The operation was aborted.", "AbortError"));
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", onAbort);
        resolve(response);
      }, delayMs);

      if (signal?.aborted) {
        onAbort();
        return;
      }
      signal?.addEventListener("abort", onAbort, { once: true });
      if (signal?.aborted) onAbort();
    });
}

function createDeterministicRuntime(request) {
  const context = structuredClone(request.payload.context);
  const assetIds = context.assets.map((asset) => asset.assetId);
  const faux = createFauxCore({
    provider: "shadowstudio-deterministic",
    api: "shadowstudio-deterministic",
    tokensPerSecond: 1000,
  });

  const inspectResponse = fauxAssistantMessage(
    fauxToolCall(
      "inspect_asset_context",
      { assetIds },
      { id: `inspect-${request.jobId}` },
    ),
    { stopReason: "toolUse" },
  );
  const proposeResponse = fauxAssistantMessage(
    fauxToolCall(
      "propose_virtual_organization",
      {
        collectionId: `virtual-${request.jobId}`,
        label: request.payload.objective,
        assetIds,
      },
      { id: `propose-${request.jobId}` },
    ),
    { stopReason: "toolUse" },
  );
  const delayMs = Number(request.payload.simulateDelayMs ?? 0);
  if (delayMs > 0) {
    faux.setResponses([delayedResponse(delayMs, inspectResponse), proposeResponse]);
  } else {
    faux.setResponses([inspectResponse, proposeResponse]);
  }
  return {
    mode: "deterministic",
    model: faux.getModel(),
    streamFn: faux.streamSimple,
  };
}

function promptFor(request) {
  const assetIds = request.payload.context.assets.map((asset) => asset.assetId);
  return [
    `Objective: ${request.payload.objective}`,
    `Available assetIds: ${JSON.stringify(assetIds)}`,
    "First call inspect_asset_context for the relevant available assetIds.",
    "Then call propose_virtual_organization exactly once.",
    "Do not modify physical files and do not return prose instead of the proposal tool.",
  ].join("\n");
}

export function createOrganizationRun(request, options = {}) {
  const context = structuredClone(request.payload.context);
  const configuration = readProviderConfiguration(
    options.environment ?? process.env,
  );
  const modelRuntime =
    configuration.mode === "deterministic"
      ? createDeterministicRuntime(request)
      : createOpenAiCompatibleRuntime(configuration, {
          fetch: options.fetch,
        });

  const events = [];
  let proposal = null;
  const allowedTools = new Set([
    "inspect_asset_context",
    "propose_virtual_organization",
  ]);
  const agent = new Agent({
    initialState: {
      systemPrompt:
        "Use only the supplied Asset Context Package. You must inspect supplied asset IDs before proposing. Propose virtual collections that require approval. Never modify physical files.",
      model: modelRuntime.model,
      thinkingLevel: "off",
      tools: [
        inspectAssetContextTool(context),
        proposeVirtualOrganizationTool(request),
      ],
      messages: [],
    },
    streamFn: modelRuntime.streamFn,
    toolExecution: "sequential",
    async beforeToolCall(toolContext) {
      if (!allowedTools.has(toolContext.toolCall.name)) {
        return {
          block: true,
          reason: "Tool is outside the ShadowStudio allowlist.",
          terminate: true,
        };
      }
      return undefined;
    },
    async afterToolCall(toolContext) {
      if (toolContext.toolCall.name === "propose_virtual_organization") {
        proposal = toolContext.result.details;
      }
      return undefined;
    },
  });

  agent.subscribe((event) => {
    events.push(event.type);
  });

  return {
    agent,
    events,
    providerMode: modelRuntime.mode,
    getProposal: () => proposal,
    wasAborted: () => {
      const lastAssistant = [...agent.state.messages]
        .reverse()
        .find((message) => message.role === "assistant");
      return (
        /aborted/i.test(agent.state.errorMessage ?? "") ||
        /aborted/i.test(lastAssistant?.errorMessage ?? "") ||
        lastAssistant?.stopReason === "aborted"
      );
    },
    run: () => agent.prompt(promptFor(request)),
  };
}
