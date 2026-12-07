import { type ReactNode, useState } from "react";
import { CloseButton } from "../../../components";
import { EvidenceViewer } from "../../evidence/components/evidence-viewer";
import { DraftRun } from "../../runs/components/draft-run";
import { LocalRun } from "../../runs/components/local-run";
import { hasDistinctExpectedResult, type Scenario } from "../scenario";
import { RunStatus } from "./run-status";
import { ScenarioMetadata } from "./scenario-metadata";
import { ScenarioSteps } from "./scenario-steps";

function ExecutionState({ children }: { children: ReactNode }) {
  return <p className="execution-state">{children}</p>;
}

function ScenarioDetailsDivider() {
  return <div className="divider" />;
}

export function ScenarioDetails({
  scenario,
  status,
  references,
  onClose,
  onOpenReference,
  canFlagAppBug,
  onSetAppBug,
}: {
  scenario?: Scenario;
  status?: string;
  references: Array<{ id: string; matches: Array<Scenario> }>;
  onClose: () => void;
  onOpenReference: (scenario: Scenario) => void;
  canFlagAppBug: boolean;
  onSetAppBug: (scenario: Scenario, flagged: boolean) => Promise<void>;
}) {
  const [flagBusy, setFlagBusy] = useState(false);
  const [flagError, setFlagError] = useState("");
  return (
    <aside className="detail" aria-label="Scenario details">
      {scenario ? (
        <div className="detail-content" key={scenario.key}>
          <div className="detail-top">
            <span className="section-label">SCENARIO DETAILS</span>
            <CloseButton className="close" onClick={onClose} label="Close details" />
          </div>
          <div className="detail-id">{scenario.hasId ? scenario.id : "ID unavailable"}</div>
          <h2>{scenario.title}</h2>
          <div className="detail-metadata">
            <ScenarioMetadata scenario={scenario} />
          </div>
          {canFlagAppBug && !scenario.draft && (
            <div className="app-bug-action">
              <button
                type="button"
                disabled={!scenario.appBugEditable || flagBusy}
                onClick={async () => {
                  setFlagBusy(true);
                  setFlagError("");
                  try {
                    await onSetAppBug(scenario, !scenario.appBug);
                  } catch {
                    setFlagError("Could not update the app bug flag. Refresh and try again.");
                  } finally {
                    setFlagBusy(false);
                  }
                }}
              >
                {scenario.appBug ? "Clear app bug flag" : "Flag app bug"}
              </button>
              {!scenario.appBugEditable && <p>Flagging requires a unique scenario ID.</p>}
              {flagError && <p role="alert">{flagError}</p>}
            </div>
          )}
          <dl className="catalog-metadata">
            <div>
              <dt>Flow</dt>
              <dd>{scenario.flow || "Unassigned flow"}</dd>
            </div>
            <div>
              <dt>Method</dt>
              <dd>{scenario.method || "—"}</dd>
            </div>
            {!scenario.draft && (
              <>
                <div>
                  <dt>Status</dt>
                  <dd>
                    <RunStatus status={status} />
                  </dd>
                </div>
                <div>
                  <dt>Last run</dt>
                  <dd>{scenario.lastRun || "—"}</dd>
                </div>
                <div>
                  <dt>Duration</dt>
                  <dd>{scenario.duration || "—"}</dd>
                </div>
              </>
            )}
          </dl>
          {scenario.examples && scenario.examples.length > 1 && (
            <details>
              <summary>Example results ({scenario.examples.length})</summary>
              <ul>
                {scenario.examples.map((example) => (
                  <li key={example.id}>
                    {example.title}: {example.status}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {!scenario.draft && (
            <EvidenceViewer
              scenario={scenario.key}
              label={scenario.evidenceLabel}
              title={scenario.title}
              scenarioId={scenario.id}
            />
          )}
          {hasDistinctExpectedResult(scenario) && (
            <>
              <h3>Expected result</h3>
              <p className="expect-text">{scenario.expect}</p>
            </>
          )}
          {references.length > 0 && (
            <>
              <h3>References</h3>
              <ul className="references">
                {references.map(({ id, matches }) => (
                  <li key={id}>
                    {matches.length === 1 ? (
                      <button type="button" onClick={() => onOpenReference(matches[0])}>
                        {id} <span>— {matches[0].title}</span>
                      </button>
                    ) : (
                      <span>
                        {id} — {matches.length ? "Multiple scenarios have this ID" : "Not found in this catalog"}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
          {scenario.draftBefore && (
            <details>
              <summary>View the previous version</summary>
              <h3>{scenario.draftBefore.title}</h3>
              <ScenarioSteps background={scenario.draftBefore.background} steps={scenario.draftBefore.steps} />
            </details>
          )}
          <ScenarioDetailsDivider />
          <ScenarioSteps background={scenario.background} steps={scenario.steps} />
          {scenario.draft && scenario.draft !== "deleted" ? (
            <>
              <ScenarioDetailsDivider />
              <DraftRun key={scenario.key} scenario={scenario} />
            </>
          ) : scenario.draft === "deleted" ? (
            <ExecutionState>This scenario is deleted in the draft and cannot be run.</ExecutionState>
          ) : scenario.availability === "unavailable" ? (
            <ExecutionState>Execution unavailable: {scenario.availabilityReasons.join(" ")}</ExecutionState>
          ) : (
            <>
              <ScenarioDetailsDivider />
              <LocalRun key={scenario.key} scenarioId={scenario.id} />
            </>
          )}
        </div>
      ) : (
        <div className="detail-empty">
          <div className="empty-icon">◇</div>
          <h2>Explore a scenario</h2>
          <p>Select a scenario to see its steps and details.</p>
        </div>
      )}
    </aside>
  );
}
