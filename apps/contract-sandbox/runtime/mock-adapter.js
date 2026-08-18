(function attachMockAdapter(root) {
  "use strict";

  const wait = (duration) =>
    duration > 0
      ? new Promise((resolve) => globalThis.setTimeout(resolve, duration))
      : Promise.resolve();

  class MockAdapter {
    constructor(handlers = {}) {
      this.handlers = handlers;
      this.runToken = 0;
      this.activeOperationToken = null;
    }

    cancel() {
      const operationToken = this.activeOperationToken;
      this.runToken += 1;
      this.activeOperationToken = null;
      this.handlers.onCancel?.({ operationToken });
    }

    async run(fixture, options = {}) {
      if (options.injectError === true && fixture.errors.length === 0) {
        throw new RangeError(
          `Scenario ${fixture.scenarioId} does not declare an injectable error.`
        );
      }

      const token = ++this.runToken;
      const operationToken = options.operationToken ?? null;
      this.activeOperationToken = operationToken;
      const stepDelay = Number.isFinite(options.stepDelay) ? options.stepDelay : 260;
      const injectedErrorCode =
        options.injectError === true && fixture.errors.length > 0
          ? fixture.errors[0]
          : null;
      const errorIndex = injectedErrorCode
        ? Math.max(0, Math.floor(fixture.eventSequence.length / 2))
        : -1;

      this.handlers.onStart?.({
        scenarioId: fixture.scenarioId,
        eventCount: fixture.eventSequence.length,
        injectedErrorCode,
        operationToken
      });

      for (let index = 0; index < fixture.eventSequence.length; index += 1) {
        await wait(stepDelay);
        if (token !== this.runToken) {
          return Object.freeze({
            status: "CANCELLED",
            completedEvents: index,
            operationToken
          });
        }

        const eventType = fixture.eventSequence[index];
        this.handlers.onEvent?.({
          eventType,
          index,
          total: fixture.eventSequence.length,
          injectedErrorCode: index === errorIndex ? injectedErrorCode : null,
          operationToken
        });

        if (index === errorIndex) {
          const result = Object.freeze({
            status: "FAILED",
            completedEvents: index + 1,
            errorCode: injectedErrorCode,
            errorOrigin: "INJECTED",
            operationToken
          });
          this.activeOperationToken = null;
          this.handlers.onError?.(result);
          this.handlers.onComplete?.(result);
          return result;
        }
      }

      const result = Object.freeze({
        status: "COMPLETED",
        completedEvents: fixture.eventSequence.length,
        errorCode: fixture.errors[0] ?? null,
        errorOrigin: fixture.errors.length > 0 ? "SCENARIO" : null,
        operationToken
      });
      this.activeOperationToken = null;
      this.handlers.onComplete?.(result);
      return result;
    }
  }

  root.ShadowStudioMockAdapter = Object.freeze({
    MockAdapter
  });
})(globalThis);
