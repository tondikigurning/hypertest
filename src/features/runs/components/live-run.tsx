import { Icon } from "@hyperscal/icons";
import { type ReactNode, useState } from "react";
import { BrowserPreview, CloseButton, Modal, SectionEyebrow, Spinner } from "../../../components";
import { agentFetch } from "../../agent/agent-api";
import { scenarioFailureExplanation } from "../scenario-failure-explanation";
import type { Run } from "../types";
import "./live-run-notice.css";

const stageLabels: Record<string, string> = {
  starting: "Starting run",
  generating: "Generating tests",
  "checking collection": "Finding scenario",
  executing: "Running scenario",
  "starting scenario": "Starting next scenario",
  "finishing scenario": "Finishing failed scenario",
  "finishing run": "Finishing run",
  "saving results": "Saving results",
  "uploading evidence": "Uploading evidence",
  finished: "Run finished",
  cancelling: "Stopping run",
};

function LiveRunMessage({
  tone,
  role,
  children,
}: {
  tone: "empty" | "error";
  role?: "alert" | "status";
  children: ReactNode;
}) {
  return (
    <p className={`live-${tone}`} role={role}>
      {children}
    </p>
  );
}

export function LiveRun({ run, onClose, draft = false }: { run: Run; onClose: () => void; draft?: boolean }) {
  const executionDone = Boolean(run.executionDone || run.done);
  const badgeClass = executionDone ? (run.error && !run.tests.length ? "failed" : run.status) : "running";
  const badgeLabel = run.cancelRequested
    ? run.done
      ? "Cancelled"
      : "Stopping"
    : executionDone
      ? run.error && !run.tests.length
        ? "Failed"
        : run.status
      : run.stage === "finishing scenario" || run.stage === "finishing run"
        ? "Finishing"
        : "Live";
  const [expanded, setExpanded] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const cancel = async () => {
    setCancelling(true);
    setCancelError("");
    try {
      const response = await (draft ? agentFetch : fetch)(
        `${draft ? "/api/agent/draft-run/cancel" : "/api/local/cancel"}?${new URLSearchParams({ run: run.id })}`,
        {
          method: "POST",
        },
      );
      if (!response.ok) throw new Error((await response.json()).error || "Unable to stop the run.");
    } catch (error) {
      setCancelError(error instanceof Error ? error.message : "Unable to stop the run.");
      setCancelling(false);
    }
  };

  return (
    <Modal className={expanded ? "live-dialog expanded" : "live-dialog"} labelledBy="live-title" onClose={onClose}>
      <header className="live-header">
        <div>
          <SectionEyebrow>
            {draft ? "DRAFT SCENARIO RUN" : run.selection?.kind === "scenario" ? "SCENARIO RUN" : "GROUP RUN"}
          </SectionEyebrow>
          <h2 id="live-title">
            {run.scenarioId ||
              (run.selection?.kind === "flow"
                ? run.selection.flow
                : run.selection?.kind === "feature"
                  ? run.selection.file
                  : "Scenario run")}
          </h2>
        </div>
        <div className="live-header-actions">
          <span className={`live-badge ${badgeClass}`}>
            <span /> {badgeLabel}
          </span>
          {!executionDone && (
            <button
              type="button"
              className="live-action stop"
              onClick={cancel}
              disabled={cancelling || run.cancelRequested}
            >
              <span className="live-stop-icon" aria-hidden="true" />
              {cancelling || run.cancelRequested ? "Stopping…" : "Cancel run"}
            </button>
          )}
          <button
            type="button"
            className="evidence-close live-expand"
            onClick={() => setExpanded(!expanded)}
            aria-label={expanded ? "Exit full screen" : "Expand to full screen"}
            title={expanded ? "Exit full screen" : "Expand to full screen"}
          >
            <Icon name={expanded ? "arrows-diagonal-minimize-2" : "arrows-maximize"} aria-hidden="true" />
          </button>
          <CloseButton onClick={onClose} label="Close live run" />
        </div>
      </header>
      <div className="live-layout">
        <section className="live-browser">
          <div className="live-browser-bar">
            <span className="live-browser-dots" aria-hidden="true">
              ● ● ●
            </span>
            <span>Browser preview</span>
          </div>
          <BrowserPreview
            url={`${draft ? "/api/agent/draft-run-frame" : "/api/local/live"}?${new URLSearchParams({ run: run.id })}`}
            done={executionDone}
            label={stageLabels[run.stage] || "Starting browser"}
            fetchFrame={draft ? agentFetch : fetch}
          />
        </section>
        <aside className="live-progress">
          <div className="live-progress-heading">
            <div>
              <strong>Run progress</strong>
              <p>{stageLabels[run.stage] || run.stage}</p>
            </div>
            {!run.done && <Spinner />}
          </div>
          {run.error && run.status !== "passed" && (
            <LiveRunMessage tone="error" role="alert">
              {run.error}
            </LiveRunMessage>
          )}
          {run.error && run.status === "passed" && (
            <details className="live-run-notice">
              <summary>View run details</summary>
              <p>{run.error}</p>
            </details>
          )}
          {cancelError && (
            <LiveRunMessage tone="error" role="alert">
              {cancelError}
            </LiveRunMessage>
          )}
          {run.cancelRequested && (
            <LiveRunMessage tone="error" role="status">
              The runner was stopped. The current scenario may have been interrupted before cleanup completed.
            </LiveRunMessage>
          )}
          {!run.done && run.evidenceUpload?.status === "uploading" && (
            <LiveRunMessage tone="empty" role="status">
              Scenario execution has finished. Evidence is still uploading.
            </LiveRunMessage>
          )}
          {run.done && run.evidenceUpload?.status === "uploaded" && (
            <LiveRunMessage tone="empty" role="status">
              Evidence uploaded for {run.evidenceUpload.scenarioIds.length}{" "}
              {run.evidenceUpload.scenarioIds.length === 1 ? "scenario" : "scenarios"}.
            </LiveRunMessage>
          )}
          {draft && (
            <LiveRunMessage tone="empty">
              Draft results and evidence remain separate from official results.
            </LiveRunMessage>
          )}
          {!draft && run.done && run.evidenceUpload?.status === "unavailable" && (
            <LiveRunMessage tone="empty" role="status">
              Evidence was not uploaded. Check the configured storage credentials and whether this run produced
              screenshots or video.
            </LiveRunMessage>
          )}
          {run.done && run.evidenceUpload?.status === "failed" && (
            <LiveRunMessage tone="error" role="alert">
              Evidence upload failed. The latest result remains separate from evidence upload status.
            </LiveRunMessage>
          )}
          {run.tests.length === 0 && (
            <LiveRunMessage tone="empty">Steps will appear when the scenario starts.</LiveRunMessage>
          )}
          {run.tests.map((test) => (
            <div className="live-test" key={test.testId}>
              <div className="live-test-heading">
                <strong>
                  {test.title}
                  <small className="live-scenario-id">{test.scenarioId}</small>
                </strong>
                <span className={`live-test-status ${test.status}`}>{test.status}</span>
              </div>
              {test.postStepFailure && <p className="live-test-notice">An issue occurred after the steps finished.</p>}
              {(test.steps || []).length ? (
                <ol className="live-steps">
                  {test.steps.map((step) => (
                    <li key={step.id} className={step.status}>
                      <span className="live-step-icon">
                        {step.status === "passed" ? "✓" : step.status === "failed" ? "!" : "●"}
                      </span>
                      <span>{step.title}</span>
                      {typeof step.durationMs === "number" && <small>{(step.durationMs / 1000).toFixed(1)}s</small>}
                    </li>
                  ))}
                </ol>
              ) : (
                <LiveRunMessage tone="empty">
                  {test.status === "pending"
                    ? "Waiting to start."
                    : test.status === "running"
                      ? "Preparing test…"
                      : "No step details were recorded."}
                </LiveRunMessage>
              )}
              {scenarioFailureExplanation(test.status, test.steps || []) && (
                <LiveRunMessage tone="error">
                  {scenarioFailureExplanation(test.status, test.steps || [])}
                </LiveRunMessage>
              )}
            </div>
          ))}
        </aside>
      </div>
    </Modal>
  );
}
