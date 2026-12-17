import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import { createLocalRunService } from "./local-run-service.mjs";

test("step capture is enabled for Explorer and disabled in isolated draft runs", async () => {
  for (const skipEvidenceUpload of [false, true]) {
    let environment;
    let finish;
    const finished = new Promise((resolve) => {
      finish = resolve;
    });
    const service = createLocalRunService({
      skipEvidenceUpload,
      fingerprint: () => "fixture",
      onFinished: async () => finish(),
      spawnProcess: (_command, _args, options) => {
        environment = options.env;
        const child = new EventEmitter();
        process.nextTick(() => child.emit("close", 1));
        return child;
      },
    });
    try {
      service.start(
        { selection: { kind: "scenario", scenarioId: "fixture" }, ids: ["fixture"], files: ["fixture.feature"] },
        {},
      );
      await finished;
      await new Promise((resolve) => setImmediate(resolve));
      assert.equal(environment.HYPERTEST_STEP_EVIDENCE, skipEvidenceUpload ? "0" : "1");
    } finally {
      service.dispose();
    }
  }
});
