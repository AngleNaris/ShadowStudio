function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function hasAnyTag(node, tags) {
  return tags.some((tag) => node.tags.includes(tag));
}

function edgeKey(edge) {
  return `${edge.from}->${edge.to}:${edge.kind}`;
}

function violation(guardId, message, details = {}) {
  return {
    guardId,
    message,
    ...details
  };
}

function validateGraph(graph, policy) {
  assert(graph && typeof graph === "object", "Dependency graph must be an object.");
  assert(
    graph.graphVersion === policy.graphVersion,
    `Dependency graph version ${graph.graphVersion} does not match policy ${policy.graphVersion}.`
  );
  assert(Array.isArray(graph.nodes), "Dependency graph nodes must be an array.");
  assert(Array.isArray(graph.edges), "Dependency graph edges must be an array.");

  const nodes = new Map();
  for (const node of graph.nodes) {
    assert(
      node && typeof node.id === "string" && node.id.length > 0,
      "Dependency graph node id must be a non-empty string."
    );
    assert(!nodes.has(node.id), `Duplicate dependency graph node ${node.id}.`);
    assert(
      Array.isArray(node.tags) &&
        node.tags.every((tag) => typeof tag === "string" && tag.length > 0),
      `Dependency graph node ${node.id} must declare string tags.`
    );
    if (
      node.tags.includes(policy.guards.D6.adapterTag) ||
      node.tags.includes(policy.guards.D6.adapterInternalTag)
    ) {
      assert(
        typeof node.adapterId === "string" && node.adapterId.length > 0,
        `Adapter node ${node.id} must declare adapterId.`
      );
    }
    nodes.set(node.id, node);
  }

  for (const edge of graph.edges) {
    assert(
      edge && typeof edge.from === "string" && typeof edge.to === "string",
      "Dependency graph edge endpoints must be strings."
    );
    assert(nodes.has(edge.from), `Dependency edge references unknown source ${edge.from}.`);
    assert(nodes.has(edge.to), `Dependency edge references unknown target ${edge.to}.`);
    assert(
      policy.allowedEdgeKinds.includes(edge.kind),
      `Dependency edge ${edgeKey(edge)} uses unsupported kind ${edge.kind}.`
    );
  }
  return nodes;
}

function inspectD1(graph, nodes, rule) {
  const violations = [];
  for (const edge of graph.edges) {
    const source = nodes.get(edge.from);
    const target = nodes.get(edge.to);
    if (
      rule.edgeKinds.includes(edge.kind) &&
      hasAnyTag(source, rule.sourceTags) &&
      hasAnyTag(target, rule.forbiddenTargetTags)
    ) {
      violations.push(
        violation(
          "D1",
          `Domain node ${source.id} cannot ${edge.kind} ${target.id}.`,
          { edge: edgeKey(edge) }
        )
      );
    }
  }
  return violations;
}

function inspectD3(graph, nodes, rule) {
  const violations = [];
  for (const node of nodes.values()) {
    if (
      node.tags.includes(rule.journalStoreImplementationTag) &&
      node.processId !== rule.journalOwnerProcessId
    ) {
      violations.push(
        violation(
          "D3",
          `JournalStore implementation ${node.id} must be owned by ${rule.journalOwnerProcessId}.`,
          { node: node.id }
        )
      );
    }
  }
  for (const edge of graph.edges) {
    const source = nodes.get(edge.from);
    const target = nodes.get(edge.to);
    if (
      rule.forbiddenEdgeKinds.includes(edge.kind) &&
      hasAnyTag(source, rule.modelWorkerTags) &&
      hasAnyTag(target, rule.journalTargetTags)
    ) {
      violations.push(
        violation(
          "D3",
          `Model Worker ${source.id} cannot ${edge.kind} Journal target ${target.id}.`,
          { edge: edgeKey(edge) }
        )
      );
    }
  }
  return violations;
}

function inspectTaggedEdgeRule(graph, nodes, guardId, rule, sourceLabel) {
  const violations = [];
  for (const edge of graph.edges) {
    const source = nodes.get(edge.from);
    const target = nodes.get(edge.to);
    if (
      rule.edgeKinds.includes(edge.kind) &&
      hasAnyTag(source, rule.sourceTags) &&
      hasAnyTag(target, rule.forbiddenTargetTags)
    ) {
      violations.push(
        violation(
          guardId,
          `${sourceLabel} ${source.id} cannot ${edge.kind} ${target.id}.`,
          { edge: edgeKey(edge) }
        )
      );
    }
  }
  return violations;
}

function inspectD6(graph, nodes, rule) {
  const violations = [];
  for (const edge of graph.edges) {
    if (!rule.edgeKinds.includes(edge.kind)) continue;
    const source = nodes.get(edge.from);
    const target = nodes.get(edge.to);
    if (!source.tags.includes(rule.adapterTag)) continue;
    const targetsAdapterBoundary =
      target.tags.includes(rule.adapterTag) ||
      target.tags.includes(rule.adapterInternalTag);
    if (
      targetsAdapterBoundary &&
      source.adapterId !== target.adapterId
    ) {
      violations.push(
        violation(
          "D6",
          `Adapter ${source.adapterId} cannot ${edge.kind} ${target.adapterId} implementation ${target.id}.`,
          { edge: edgeKey(edge) }
        )
      );
    }
  }
  return violations;
}

export function inspectDependencyGraph({ graph, policy }) {
  const nodes = validateGraph(graph, policy);
  return [
    ...inspectD1(graph, nodes, policy.guards.D1),
    ...inspectD3(graph, nodes, policy.guards.D3),
    ...inspectTaggedEdgeRule(
      graph,
      nodes,
      "D4",
      policy.guards.D4,
      "Adobe Bridge"
    ),
    ...inspectTaggedEdgeRule(
      graph,
      nodes,
      "D5",
      policy.guards.D5,
      "Adapter"
    ),
    ...inspectD6(graph, nodes, policy.guards.D6)
  ].sort((left, right) => {
    const guardOrder = left.guardId.localeCompare(right.guardId);
    if (guardOrder !== 0) return guardOrder;
    return `${left.edge ?? left.node}:${left.message}`.localeCompare(
      `${right.edge ?? right.node}:${right.message}`
    );
  });
}
