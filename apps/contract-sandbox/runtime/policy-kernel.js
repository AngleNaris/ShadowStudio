(function attachPolicyKernel(root) {
  "use strict";

  const strength = Object.freeze({
    ALLOW: 1,
    PLAN_ONLY: 2,
    ASK: 3,
    DENY: 4
  });

  function stronger(current, candidate) {
    return strength[candidate] > strength[current] ? candidate : current;
  }

  function matches(rule, facts) {
    return Object.entries(rule.when).every(([key, expected]) => facts[key] === expected);
  }

  function decide({ actionId, executionMode, cloudDataLevel, context, actions, matrix }) {
    const action = actions.actions.find((candidate) => candidate.actionId === actionId);
    if (!action) {
      return Object.freeze({
        decision: "DENY",
        actionId,
        executionMode,
        cloudDataLevel,
        reasonCodes: ["UNKNOWN_ACTION"],
        externalSideEffect: false
      });
    }

    let decision = matrix.executionModes[executionMode]?.[actionId] ?? "DENY";
    const reasonCodes = [`EXECUTION_MODE.${executionMode}`];

    if (action.cloudRelevant) {
      const cloudDecision = matrix.cloudLevels[cloudDataLevel]?.[actionId] ?? "DENY";
      const next = stronger(decision, cloudDecision);
      if (next !== decision || cloudDecision === decision) {
        reasonCodes.push(`CLOUD_DATA_LEVEL.${cloudDataLevel}`);
      }
      decision = next;
    }

    const facts = {
      ...context,
      externalSideEffect: action.externalSideEffect
    };
    for (const rule of matrix.contextRules) {
      if (!matches(rule, facts)) {
        continue;
      }
      decision = stronger(decision, rule.decision);
      reasonCodes.push(rule.reasonCode);
    }

    return Object.freeze({
      decision,
      actionId,
      executionMode,
      cloudDataLevel,
      reasonCodes: Object.freeze(reasonCodes),
      externalSideEffect: action.externalSideEffect,
      riskClass: action.riskClass,
      requiresPlanHash: action.requiresPlanHash
    });
  }

  root.ShadowStudioPolicyKernel = Object.freeze({
    decide
  });
})(globalThis);
