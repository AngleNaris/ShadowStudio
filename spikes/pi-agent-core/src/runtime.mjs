import { Agent } from "@earendil-works/pi-agent-core";
import {
  Type,
  createFauxCore,
  fauxAssistantMessage,
  fauxToolCall,
} from "@earendil-works/pi-ai";

const ASSETS = Object.freeze([
  {
    assetId: "asset-001",
    name: "A001_C001_interview_opening.mp4",
    durationUs: 30_080_000,
    people: ["speaker-01"],
    quality: "usable",
  },
  {
    assetId: "asset-002",
    name: "A001_C002_side_interview.mp4",
    durationUs: 48_040_000,
    people: ["speaker-01"],
    quality: "review",
  },
]);

function inspectAssetContextTool() {
  return {
    name: "inspect_asset_context",
    label: "Inspect asset context",
    description: "Read deterministic ShadowStudio asset context by asset id.",
    parameters: Type.Object({
      assetIds: Type.Array(Type.String({ minLength: 1 }), { minItems: 1 }),
    }),
    executionMode: "sequential",
    async execute(_toolCallId, params, signal) {
      signal?.throwIfAborted();
      const assets = ASSETS.filter((asset) => params.assetIds.includes(asset.assetId));
      return {
        content: [{ type: "text", text: JSON.stringify({ assets }) }],
        details: { assets, sourceRevision: 1 },
      };
    },
  };
}

function proposeVirtualOrganizationTool() {
  return {
    name: "propose_virtual_organization",
    label: "Propose virtual organization",
    description: "Create a virtual-only collection and tag proposal.",
    parameters: Type.Object({
      objective: Type.String({ minLength: 1 }),
      assetIds: Type.Array(Type.String({ minLength: 1 }), { minItems: 1 }),
    }),
    executionMode: "sequential",
    async execute(_toolCallId, params, signal) {
      signal?.throwIfAborted();
      const proposal = {
        proposalType: "AssetOrganizationProposal",
        objective: params.objective,
        operations: [
          {
            action: "collection.create_virtual",
            collectionId: "virtual-interview-selects",
            label: "Interview selects",
          },
          ...params.assetIds.map((assetId) => ({
            action: "asset.tag_virtual",
            assetId,
            tag: "interview",
          })),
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

export function createOrganizationRun(request) {
  const faux = createFauxCore({
    provider: "shadowstudio-spike",
    api: "shadowstudio-spike",
    tokensPerSecond: 1000,
  });

  const inspectResponse = fauxAssistantMessage(
    fauxToolCall(
      "inspect_asset_context",
      { assetIds: ["asset-001", "asset-002"] },
      { id: "tool-inspect" },
    ),
    { stopReason: "toolUse" },
  );
  const proposeResponse = fauxAssistantMessage(
    fauxToolCall(
      "propose_virtual_organization",
      {
        objective: request.payload?.objective ?? "Organize interview selects",
        assetIds: ["asset-001", "asset-002"],
      },
      { id: "tool-propose" },
    ),
    { stopReason: "toolUse" },
  );
  const delayMs = Number(request.payload?.simulateDelayMs ?? 0);
  if (delayMs > 0) {
    faux.setResponses([delayedResponse(delayMs, inspectResponse), proposeResponse]);
  } else {
    faux.setResponses([inspectResponse, proposeResponse]);
  }

  const events = [];
  let proposal = null;
  const allowedTools = new Set([
    "inspect_asset_context",
    "propose_virtual_organization",
  ]);
  const agent = new Agent({
    initialState: {
      systemPrompt:
        "Produce virtual asset organization proposals. Never modify physical files.",
      model: faux.getModel(),
      thinkingLevel: "off",
      tools: [inspectAssetContextTool(), proposeVirtualOrganizationTool()],
      messages: [],
    },
    streamFn: faux.streamSimple,
    toolExecution: "sequential",
    async beforeToolCall(context) {
      if (!allowedTools.has(context.toolCall.name)) {
        return {
          block: true,
          reason: "Tool is outside the ShadowStudio allowlist.",
          terminate: true,
        };
      }
      return undefined;
    },
    async afterToolCall(context) {
      if (context.toolCall.name === "propose_virtual_organization") {
        proposal = context.result.details;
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
    run: () => agent.prompt(request.payload?.objective ?? "Organize assets"),
  };
}
