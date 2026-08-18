(function startContractSandbox(root) {
  "use strict";

  const contractData = root.ShadowStudioContractData;
  const fixtureData = root.ShadowStudioFixtureData;
  const { decide } = root.ShadowStudioPolicyKernel;
  const { MockAdapter } = root.ShadowStudioMockAdapter;

  if (!contractData || !fixtureData || !decide || !MockAdapter) {
    throw new Error("Contract sandbox bootstrap data is incomplete.");
  }

  const motionReveal = 170;
  const motionLayout = 220;
  const scenarioLabels = {
    "happy-path": "搜索、计划、授权与执行闭环",
    loading: "项目加载与稳定骨架",
    empty: "空结果与下一步动作",
    "query-failed": "查询失败与重试",
    "source-offline": "源素材离线",
    "permission-denied": "人工拒绝授权",
    "cloud-blocked": "云数据策略阻断",
    "unsupported-media": "不支持的媒体",
    "low-confidence": "低置信度人工复核",
    "identity-conflict": "人物候选冲突",
    "project-drift": "Adobe 工程漂移",
    "task-partial": "复合任务部分成功",
    "cancel-and-recover": "取消与恢复",
    "undo-expired": "Undo 已过期",
    "adobe-unavailable": "Adobe 不可用降级"
  };
  const eventLabels = {
    ASSET_DISCOVERED: "发现素材",
    ASSET_MARKED_OFFLINE: "标记源素材离线",
    ASSET_REJECTED: "拒绝不支持的素材",
    CAPABILITY_SNAPSHOT_UPDATED: "更新能力快照",
    DEGRADATION_CHANGED: "更新降级路径",
    GRANT_CREATED: "建立授权 Grant",
    IDENTITY_CONFLICT_DETECTED: "检测身份候选冲突",
    PERMISSION_DECIDED: "记录权限决策",
    PLAN_APPROVED: "批准计划",
    PLAN_CREATED: "生成计划",
    PLAN_VALIDATED: "校验计划",
    PROJECT_DRIFT_DETECTED: "检测项目漂移",
    PROJECT_OPEN_REQUESTED: "请求打开项目",
    PROPOSAL_CREATED: "创建人工复核建议",
    SEARCH_COMPLETED: "完成搜索",
    SEARCH_FAILED: "搜索失败",
    SEARCH_REQUESTED: "请求搜索",
    TASK_CANCEL_REQUESTED: "请求取消任务",
    TASK_PARTIAL: "任务部分完成",
    TASK_QUEUED: "任务进入队列",
    TASK_RECOVERY_REQUIRED: "任务需要恢复",
    TASK_RECOVERY_STARTED: "开始恢复任务",
    TASK_STARTED: "开始执行任务",
    TASK_SUCCEEDED: "任务执行成功",
    UNDO_REJECTED: "拒绝 Undo",
    UNDO_REQUESTED: "请求 Undo"
  };
  const stateOrder = [
    "READY",
    "LOADING",
    "EMPTY",
    "FAILED",
    "OFFLINE",
    "PERMISSION_REQUIRED",
    "DEGRADED",
    "PARTIAL",
    "RECOVERING"
  ];
  const state = {
    scenarioId: "happy-path",
    requestedScenarioId: "happy-path",
    scenarioFilter: "",
    replayState: "IDLE",
    completedEvents: 0,
    projectionTab: "commands",
    inspectorTab: "policy",
    executionMode: "READ_ONLY_PLAN",
    cloudDataLevel: "DISABLED",
    projectDrift: false,
    swapTokens: new WeakMap(),
    operationToken: 0,
    bannerToken: 0,
    emptyToken: 0
  };

  const elements = Object.fromEntries(
    [
      "scenario-count",
      "scenario-search",
      "scenario-list",
      "coverage-summary",
      "scenario-summary",
      "scenario-id",
      "scenario-title",
      "scenario-description",
      "run-mode",
      "reset-run",
      "run-scenario",
      "primary-state",
      "replay-state",
      "event-progress-label",
      "event-progress-value",
      "error-banner",
      "error-banner-label",
      "error-code",
      "event-list",
      "event-empty",
      "projection-content",
      "inspector-content",
      "policy-action",
      "cloud-level",
      "project-drift",
      "policy-result",
      "fixture-status"
    ].map((id) => [id, document.getElementById(id)])
  );

  const scenarios = fixtureData.catalog.scenarios;
  const scenarioById = new Map(scenarios.map((scenario) => [scenario.scenarioId, scenario]));
  const fixtureById = fixtureData.fixtures;

  function currentScenario() {
    return scenarioById.get(state.scenarioId);
  }

  function currentFixture() {
    return fixtureById[state.scenarioId];
  }

  function setReplayState(value) {
    state.replayState = value;
    elements["replay-state"].textContent = value;
    elements["replay-state"].className = `state-${value.toLowerCase()}`;
  }

  function nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }

  function beginOperation() {
    state.operationToken += 1;
    return state.operationToken;
  }

  function isCurrentOperation(operationToken) {
    return operationToken === state.operationToken;
  }

  async function transitionRegion(element, render) {
    const token = (state.swapTokens.get(element) ?? 0) + 1;
    state.swapTokens.set(element, token);
    element.classList.remove("is-entering");
    element.classList.add("is-leaving");
    await new Promise((resolve) => setTimeout(resolve, motionReveal));
    if (state.swapTokens.get(element) !== token) {
      return;
    }
    render();
    element.classList.remove("is-leaving");
    element.classList.add("is-entering");
    await nextFrame();
    setTimeout(() => {
      if (state.swapTokens.get(element) === token) {
        element.classList.remove("is-entering");
      }
    }, motionReveal);
  }

  function stateClass(value) {
    return `state-${value.toLowerCase()}`;
  }

  function groupScenarios(items) {
    return stateOrder
      .map((primaryState) => ({
        primaryState,
        items: items.filter((scenario) => scenario.primaryState === primaryState)
      }))
      .filter((group) => group.items.length > 0);
  }

  function renderScenarioList() {
    const query = state.scenarioFilter.trim().toLocaleLowerCase("zh-CN");
    const filtered = scenarios.filter((scenario) => {
      const searchText = [
        scenario.scenarioId,
        scenarioLabels[scenario.scenarioId],
        scenario.primaryState,
        fixtureById[scenario.scenarioId].description
      ]
        .join(" ")
        .toLocaleLowerCase("zh-CN");
      return searchText.includes(query);
    });

    elements["scenario-list"].replaceChildren();
    if (filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "scenario-list-empty";
      empty.innerHTML = "<strong>没有匹配场景</strong><span>调整名称、状态或用途筛选。</span>";
      elements["scenario-list"].append(empty);
    } else if (!filtered.some((scenario) => scenario.scenarioId === state.scenarioId)) {
      const context = document.createElement("div");
      context.className = "scenario-filter-context";
      context.textContent = "当前场景已被筛选隐藏";
      elements["scenario-list"].append(context);
    }
    for (const group of groupScenarios(filtered)) {
      const label = document.createElement("div");
      label.className = "scenario-group-label";
      label.textContent = group.primaryState;
      elements["scenario-list"].append(label);

      for (const scenario of group.items) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `scenario-item${scenario.scenarioId === state.scenarioId ? " active" : ""}`;
        button.dataset.scenarioId = scenario.scenarioId;
        button.setAttribute(
          "aria-current",
          scenario.scenarioId === state.scenarioId ? "true" : "false"
        );
        button.innerHTML = `
          <span class="scenario-name">${scenarioLabels[scenario.scenarioId]}</span>
          <span class="state-dot ${stateClass(scenario.primaryState)}" aria-label="${scenario.primaryState}"></span>
          <span class="scenario-id">${scenario.scenarioId}</span>
        `;
        elements["scenario-list"].append(button);
      }
    }

    elements["scenario-count"].textContent = String(filtered.length);
  }

  function updateScenarioSelection() {
    elements["scenario-list"].querySelectorAll("[data-scenario-id]").forEach((button) => {
      const active = button.dataset.scenarioId === state.scenarioId;
      button.classList.toggle("active", active);
      button.setAttribute("aria-current", String(active));
    });
  }

  function renderScenarioSummary() {
    const scenario = currentScenario();
    const fixture = currentFixture();
    elements["scenario-id"].textContent = scenario.scenarioId;
    elements["scenario-title"].textContent = scenarioLabels[scenario.scenarioId];
    elements["scenario-description"].textContent = fixture.description;
    elements["primary-state"].textContent = scenario.primaryState;
    elements["primary-state"].className = stateClass(scenario.primaryState);
    elements["run-mode"].value = "NORMAL";
    elements["run-mode"].querySelector('[value="INJECT_ERROR"]').disabled =
      fixture.errors.length === 0;
  }

  function tableMarkup(items, label) {
    if (items.length === 0) {
      return `<div class="empty-data">此场景没有 ${label}</div>`;
    }
    return `
      <table class="data-table">
        <thead><tr><th>#</th><th>${label}</th></tr></thead>
        <tbody>
          ${items
            .map(
              (item, index) =>
                `<tr><td>${String(index + 1).padStart(2, "0")}</td><td><code>${item}</code></td></tr>`
            )
            .join("")}
        </tbody>
      </table>
    `;
  }

  function renderProjection() {
    const fixture = currentFixture();
    const renderers = {
      commands: () => tableMarkup(fixture.inputCommands, "Command"),
      viewmodels: () => tableMarkup(fixture.finalViewModels, "ViewModel"),
      audit: () => tableMarkup(fixture.auditEntries, "Audit Event"),
      undo: () => `
        <div class="undo-summary">
          <div class="undo-state">
            <span>Undo 状态</span>
            <strong>${fixture.undoOutcome.status}</strong>
          </div>
          <div class="undo-reason">
            <span>原因</span>
            <code>${fixture.undoOutcome.reasonCode ?? "无副作用或无需撤销"}</code>
          </div>
        </div>
      `
    };
    elements["projection-content"].innerHTML = renderers[state.projectionTab]();
  }

  function updateProjectionTabs() {
    document.querySelectorAll("[data-projection-tab]").forEach((button) => {
      const active = button.dataset.projectionTab === state.projectionTab;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
    });
  }

  function renderPolicyInspector() {
    const actions = contractData.policyActions.actions;
    elements["inspector-content"].innerHTML = `
      <section id="policy-inspector" class="inspector-section">
        <header class="inspector-head">
          <span class="eyebrow">真实纯函数</span>
          <h3>Policy Kernel</h3>
          <p>决策来自契约矩阵，UI 只展示结果。</p>
        </header>
        <label class="field">
          <span>动作</span>
          <select id="policy-action">
            ${actions
              .map(
                (action) =>
                  `<option value="${action.actionId}">${action.label}</option>`
              )
              .join("")}
          </select>
        </label>
        <fieldset class="field">
          <legend>执行权限</legend>
          <div id="execution-mode" class="segmented" role="radiogroup">
            <button type="button" role="radio" data-mode="READ_ONLY_PLAN">只读计划</button>
            <button type="button" role="radio" data-mode="ASK_BEFORE_EXECUTE">执行前询问</button>
            <button type="button" role="radio" data-mode="FULL_ACCESS">完全访问</button>
          </div>
        </fieldset>
        <label class="field">
          <span>云数据权限</span>
          <select id="cloud-level">
            <option value="DISABLED">禁用</option>
            <option value="TEXT_METADATA">文本与元数据</option>
            <option value="SELECTED_FRAMES">选定关键帧</option>
            <option value="SELECTED_MEDIA_CLIPS">选定媒体片段</option>
          </select>
        </label>
        <label class="toggle-field">
          <input id="project-drift" type="checkbox">
          <span>模拟项目漂移</span>
        </label>
        <div id="policy-result" class="policy-result motion-region" aria-live="polite"></div>
      </section>
    `;
    refreshInspectorElementRefs();
    bindPolicyControls();
    renderPolicyResult({ animate: false });
  }

  function renderErrorInspector() {
    const scenarioErrors = new Set(currentFixture().errors);
    elements["inspector-content"].innerHTML = `
      <section class="catalog-list">
        ${contractData.errorCatalog.entries
          .map(
            (entry) => `
              <div class="catalog-row">
                <code>${entry.code}</code>
                <span class="type-label${entry.entryStatus === "CANDIDATE_PLACEHOLDER" ? " warning" : ""}">
                  ${entry.entryStatus === "CANDIDATE_PLACEHOLDER" ? "CANDIDATE" : "BASELINE"}
                </span>
                <p>${scenarioErrors.has(entry.code) ? "当前场景引用" : entry.userAction} · ${entry.retryable ? "可重试" : "不可重试"}</p>
              </div>
            `
          )
          .join("")}
      </section>
    `;
  }

  function renderCapabilityInspector() {
    elements["inspector-content"].innerHTML = `
      <section class="catalog-list">
        ${contractData.capabilityCatalog.descriptors
          .map(
            (descriptor) => `
              <div class="catalog-row">
                <code>${descriptor.capabilityId}</code>
                <span class="type-label">${descriptor.maturity}</span>
                <p>${descriptor.source.providerId} · Adobe capability: ${descriptor.adobeCapability ? "是" : "否"}</p>
              </div>
            `
          )
          .join("")}
      </section>
    `;
  }

  function refreshInspectorElementRefs() {
    elements["policy-action"] = document.getElementById("policy-action");
    elements["cloud-level"] = document.getElementById("cloud-level");
    elements["project-drift"] = document.getElementById("project-drift");
    elements["policy-result"] = document.getElementById("policy-result");
  }

  function renderInspector() {
    const renderers = {
      policy: renderPolicyInspector,
      errors: renderErrorInspector,
      capabilities: renderCapabilityInspector
    };
    renderers[state.inspectorTab]();
  }

  function updateInspectorTabs() {
    document.querySelectorAll("[data-inspector-tab]").forEach((button) => {
      const active = button.dataset.inspectorTab === state.inspectorTab;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
    });
  }

  function bindPolicyControls() {
    elements["cloud-level"].value = state.cloudDataLevel;
    elements["project-drift"].checked = state.projectDrift;
    document.querySelectorAll("[data-mode]").forEach((button) => {
      const checked = button.dataset.mode === state.executionMode;
      button.setAttribute("aria-checked", String(checked));
    });

    elements["policy-action"].addEventListener("change", () => renderPolicyResult());
    elements["cloud-level"].addEventListener("change", () => {
      state.cloudDataLevel = elements["cloud-level"].value;
      renderPolicyResult();
    });
    elements["project-drift"].addEventListener("change", () => {
      state.projectDrift = elements["project-drift"].checked;
      renderPolicyResult();
    });
    document.querySelectorAll("[data-mode]").forEach((button) => {
      button.addEventListener("click", () => {
        state.executionMode = button.dataset.mode;
        document.querySelectorAll("[data-mode]").forEach((candidate) => {
          candidate.setAttribute(
            "aria-checked",
            String(candidate.dataset.mode === state.executionMode)
          );
        });
        renderPolicyResult();
      });
    });
  }

  function currentPolicyDecision() {
    if (!elements["policy-action"]) {
      return null;
    }
    return decide({
      actionId: elements["policy-action"].value,
      executionMode: state.executionMode,
      cloudDataLevel: state.cloudDataLevel,
      context: { projectDrift: state.projectDrift },
      actions: contractData.policyActions,
      matrix: contractData.policyMatrix
    });
  }

  function policyResultMarkup(result) {
    return `
      <div class="decision-line">
        <span>决策</span>
        <strong class="decision decision-${result.decision.toLowerCase()}">${result.decision}</strong>
      </div>
      <div class="decision-meta">
        <span>风险</span><code>${result.riskClass}</code>
        <span>外部副作用</span><code>${result.externalSideEffect ? "是" : "否"}</code>
        <span>原因</span><code>${result.reasonCodes.join(" · ")}</code>
      </div>
    `;
  }

  function renderPolicyResult(options = {}) {
    const result = currentPolicyDecision();
    if (!result) {
      return Promise.resolve();
    }
    const render = () => {
      elements["policy-result"].innerHTML = policyResultMarkup(result);
    };
    if (options.animate === false) {
      render();
      return Promise.resolve();
    }
    return transitionRegion(elements["policy-result"], render);
  }

  async function hideErrorBanner(operationToken) {
    const bannerToken = ++state.bannerToken;
    if (elements["error-banner"].hidden) {
      return true;
    }
    elements["error-banner"].classList.remove("is-entering");
    elements["error-banner"].classList.add("is-leaving");
    await new Promise((resolve) => setTimeout(resolve, motionReveal));
    if (
      !isCurrentOperation(operationToken) ||
      bannerToken !== state.bannerToken
    ) {
      return false;
    }
    elements["error-banner"].hidden = true;
    elements["error-banner"].classList.remove("is-leaving");
    elements["error-code"].textContent = "";
    return true;
  }

  async function showErrorBanner(code, origin = "INJECTED", operationToken) {
    if (!isCurrentOperation(operationToken)) {
      return false;
    }
    const bannerToken = ++state.bannerToken;
    elements["error-banner-label"].textContent =
      origin === "SCENARIO"
        ? "场景结果引用 Error Catalog"
        : "已注入 Error Catalog 中的错误";
    elements["error-code"].textContent = code;
    elements["error-banner"].hidden = false;
    elements["error-banner"].classList.remove("is-leaving");
    elements["error-banner"].classList.add("is-entering");
    setTimeout(
      () => {
        if (
          isCurrentOperation(operationToken) &&
          bannerToken === state.bannerToken
        ) {
          elements["error-banner"].classList.remove("is-entering");
        }
      },
      motionReveal
    );
    return true;
  }

  async function hideEventEmpty(operationToken) {
    const emptyToken = ++state.emptyToken;
    if (elements["event-empty"].hidden) {
      return true;
    }
    elements["event-empty"].classList.remove("is-entering");
    elements["event-empty"].classList.add("is-leaving");
    await new Promise((resolve) => setTimeout(resolve, motionReveal));
    if (
      !isCurrentOperation(operationToken) ||
      emptyToken !== state.emptyToken
    ) {
      return false;
    }
    elements["event-empty"].hidden = true;
    elements["event-empty"].classList.remove("is-leaving");
    return true;
  }

  async function showEventEmpty(operationToken) {
    if (!isCurrentOperation(operationToken)) {
      return false;
    }
    const emptyToken = ++state.emptyToken;
    const wasLeaving = elements["event-empty"].classList.contains("is-leaving");
    if (!elements["event-empty"].hidden && !wasLeaving) {
      return true;
    }
    elements["event-empty"].hidden = false;
    elements["event-empty"].classList.remove("is-leaving");
    elements["event-empty"].classList.remove("is-entering");
    void elements["event-empty"].offsetWidth;
    elements["event-empty"].classList.add("is-entering");
    await nextFrame();
    setTimeout(
      () => {
        if (
          isCurrentOperation(operationToken) &&
          emptyToken === state.emptyToken
        ) {
          elements["event-empty"]?.classList.remove("is-entering");
        }
      },
      motionReveal
    );
    return true;
  }

  async function clearEvents(operationToken, options = {}) {
    const showEmpty = options.showEmpty ?? true;
    const rows = [...elements["event-list"].children].reverse();
    rows.forEach((row, index) => {
      row.style.animationDelay = `${index * 14}ms`;
      row.classList.add("is-leaving");
    });
    if (rows.length > 0) {
      await new Promise((resolve) => setTimeout(resolve, motionLayout + rows.length * 14));
    }
    if (!isCurrentOperation(operationToken)) {
      return false;
    }
    elements["event-list"].replaceChildren();
    state.completedEvents = 0;
    updateProgress(0, currentFixture().eventSequence.length);
    if (showEmpty) {
      await showEventEmpty(operationToken);
    } else {
      await hideEventEmpty(operationToken);
    }
    return isCurrentOperation(operationToken);
  }

  function updateProgress(completed, total) {
    state.completedEvents = completed;
    elements["event-progress-label"].textContent = `${completed} / ${total}`;
    elements["event-progress-value"].style.width = `${
      total === 0 ? 0 : (completed / total) * 100
    }%`;
  }

  function appendEvent(event) {
    if (!isCurrentOperation(event.operationToken)) {
      return;
    }
    const row = document.createElement("div");
    row.className = `event-row is-entering${event.injectedErrorCode ? " has-error" : ""}`;
    row.dataset.eventType = event.eventType;
    row.innerHTML = `
      <span class="event-index">${String(event.index + 1).padStart(2, "0")}</span>
      <code class="event-type">${event.eventType}</code>
      <span class="event-purpose">${eventLabels[event.eventType] ?? "领域事件"}</span>
      <span class="event-source">${event.injectedErrorCode ? "ERROR" : "MOCK"}</span>
    `;
    elements["event-list"].append(row);
    requestAnimationFrame(() => {
      setTimeout(() => row.classList.remove("is-entering"), motionLayout);
    });
    row.scrollIntoView({ block: "nearest" });
    updateProgress(event.index + 1, event.total);
  }

  const adapter = new MockAdapter({
    onStart: ({ operationToken }) => {
      if (!isCurrentOperation(operationToken)) {
        return;
      }
      setReplayState("RUNNING");
      elements["run-scenario"].disabled = true;
      elements["reset-run"].disabled = false;
    },
    onEvent: appendEvent,
    onError: ({ errorCode, errorOrigin, operationToken }) =>
      showErrorBanner(errorCode, errorOrigin, operationToken),
    onComplete: ({ status, errorCode, errorOrigin, operationToken }) => {
      if (!isCurrentOperation(operationToken)) {
        return;
      }
      setReplayState(status);
      elements["run-scenario"].disabled = false;
      if (status === "COMPLETED" && errorCode) {
        showErrorBanner(errorCode, errorOrigin, operationToken);
      }
    },
    onCancel: ({ operationToken }) => {
      if (!isCurrentOperation(operationToken)) {
        return;
      }
      if (state.replayState === "RUNNING") {
        setReplayState("CANCELLED");
      }
      elements["run-scenario"].disabled = false;
    }
  });

  async function runScenario(options = {}) {
    state.requestedScenarioId = state.scenarioId;
    const operationToken = beginOperation();
    adapter.cancel();
    elements["run-scenario"].disabled = true;
    elements["reset-run"].disabled = true;
    setReplayState("IDLE");
    await Promise.all([
      clearEvents(operationToken, { showEmpty: false }),
      hideErrorBanner(operationToken)
    ]);
    if (!isCurrentOperation(operationToken)) {
      return Object.freeze({ status: "CANCELLED", operationToken });
    }
    const injectError =
      options.injectError ??
      elements["run-mode"].value === "INJECT_ERROR";
    try {
      return await adapter.run(currentFixture(), {
        injectError,
        stepDelay: options.stepDelay,
        operationToken
      });
    } catch (error) {
      if (isCurrentOperation(operationToken)) {
        setReplayState("FAILED");
        elements["run-scenario"].disabled = false;
        elements["reset-run"].disabled = false;
      }
      throw error;
    }
  }

  async function resetScenario() {
    state.requestedScenarioId = state.scenarioId;
    const operationToken = beginOperation();
    adapter.cancel();
    elements["run-scenario"].disabled = true;
    elements["reset-run"].disabled = true;
    await Promise.all([
      clearEvents(operationToken, { showEmpty: true }),
      hideErrorBanner(operationToken)
    ]);
    if (!isCurrentOperation(operationToken)) {
      return;
    }
    setReplayState("IDLE");
    elements["run-scenario"].disabled = false;
    elements["reset-run"].disabled = true;
  }

  async function selectScenario(scenarioId) {
    if (
      !scenarioById.has(scenarioId) ||
      scenarioId === state.requestedScenarioId
    ) {
      return;
    }
    state.requestedScenarioId = scenarioId;
    const operationToken = beginOperation();
    adapter.cancel();
    elements["run-scenario"].disabled = true;
    elements["reset-run"].disabled = true;
    await Promise.all([
      clearEvents(operationToken, { showEmpty: true }),
      hideErrorBanner(operationToken)
    ]);
    if (!isCurrentOperation(operationToken)) {
      return;
    }
    state.scenarioId = scenarioId;
    setReplayState("IDLE");
    updateScenarioSelection();
    updateProgress(0, currentFixture().eventSequence.length);
    await Promise.all([
      transitionRegion(elements["scenario-summary"], renderScenarioSummary),
      transitionRegion(elements["projection-content"], renderProjection),
      state.inspectorTab === "errors"
        ? transitionRegion(elements["inspector-content"], renderInspector)
        : Promise.resolve()
    ]);
    if (!isCurrentOperation(operationToken)) {
      return;
    }
    elements["run-scenario"].disabled = false;
    elements["reset-run"].disabled = true;
  }

  async function setProjectionTab(tab) {
    if (tab === state.projectionTab) {
      return;
    }
    state.projectionTab = tab;
    updateProjectionTabs();
    await transitionRegion(elements["projection-content"], renderProjection);
  }

  async function setInspectorTab(tab) {
    if (tab === state.inspectorTab) {
      return;
    }
    state.inspectorTab = tab;
    updateInspectorTabs();
    await transitionRegion(elements["inspector-content"], renderInspector);
  }

  function bindEvents() {
    elements["scenario-search"].addEventListener("input", () => {
      state.scenarioFilter = elements["scenario-search"].value;
      transitionRegion(elements["scenario-list"], renderScenarioList);
    });
    elements["scenario-list"].addEventListener("click", (event) => {
      const button = event.target.closest("[data-scenario-id]");
      if (button) {
        selectScenario(button.dataset.scenarioId);
      }
    });
    elements["run-scenario"].addEventListener("click", () => runScenario());
    elements["reset-run"].addEventListener("click", resetScenario);
    document.querySelectorAll("[data-projection-tab]").forEach((button) => {
      button.addEventListener("click", () => setProjectionTab(button.dataset.projectionTab));
    });
    document.querySelectorAll("[data-inspector-tab]").forEach((button) => {
      button.addEventListener("click", () => setInspectorTab(button.dataset.inspectorTab));
    });
  }

  function initialize() {
    elements["coverage-summary"].textContent =
      `${fixtureData.catalog.coverageSummary.coveredCells} / ` +
      `${fixtureData.catalog.coverageSummary.applicableCells} 状态单元`;
    elements["fixture-status"].textContent = "Fixture Schema";
    elements["fixture-status"].parentElement.lastChild.textContent =
      ` ${fixtureData.catalog.coverageSummary.fixtureFileCount} / ` +
      `${fixtureData.catalog.coverageSummary.fixtureFileCount}`;
    renderScenarioList();
    renderScenarioSummary();
    renderProjection();
    renderPolicyInspector();
    state.operationToken = 1;
    updateProgress(0, currentFixture().eventSequence.length);
    elements["reset-run"].disabled = true;
    bindEvents();
  }

  root.__shadowstudioContractSandbox = Object.freeze({
    selectScenario,
    runScenario,
    resetScenario,
    setProjectionTab,
    setInspectorTab,
    evaluatePolicy: (input) =>
      decide({
        ...input,
        actions: contractData.policyActions,
        matrix: contractData.policyMatrix
      }),
    getState: () => ({
      scenarioId: state.scenarioId,
      requestedScenarioId: state.requestedScenarioId,
      replayState: state.replayState,
      completedEvents: state.completedEvents,
      projectionTab: state.projectionTab,
      inspectorTab: state.inspectorTab,
      eventRows: elements["event-list"].children.length,
      errorCode: elements["error-code"].textContent,
      manifestLifecycle: contractData.manifest.lifecycle,
      externalRequests: 0,
      adobeWrites: 0
    })
  });

  initialize();
})(globalThis);
