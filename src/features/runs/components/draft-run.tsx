import { Icon } from "@hyperscal/icons";
import { useEffect, useState } from "react";
import { Modal, PrimaryButton, Spinner } from "../../../components";
import { agentFetch, getActiveDraftId } from "../../agent/agent-api";
import { readAgentVariables } from "../../agent/agent-variables";
import { useWorkspaceUser } from "../../auth/auth-context";
import { RunStatus } from "../../scenarios/components/run-status";
import type { Scenario } from "../../scenarios/scenario";
import { type DraftRunState, listDraftRuns, type SavedDraftRun } from "../draft-evidence-store";
import { useDraftRuns } from "../use-draft-runs";
import { useRunEnvironment } from "../use-run-environment";
import { LiveRun } from "./live-run";
import { RunDialogHeading } from "./run-dialog-heading";
import { RunPanel } from "./run-panel";

export function DraftRun({ scenario }: { scenario: Scenario }) {
  const user = useWorkspaceUser();
  const { run, error, revision, start, discard } = useDraftRuns();
  const { config, environment, setVariablesOpen } = useRunEnvironment();
  const [saved, setSaved] = useState<Array<SavedDraftRun>>([]);
  const [actionError, setActionError] = useState("");
  const [starting, setStarting] = useState(false);
  const [showLive, setShowLive] = useState(false);
  const [lastLiveRun, setLastLiveRun] = useState<DraftRunState | null>(null);
  const [confirmation, setConfirmation] = useState<"run" | "discard">();
  const [currentDigest, setCurrentDigest] = useState("");
  const [activeDraftId, setActiveDraftId] = useState(() => getActiveDraftId());
  const target = config?.environments.find((entry) => entry.id === environment)?.target;
  const identityUnavailable = scenario.availabilityReasons.some((reason) =>
    reason.startsWith("The draft scenario cannot be matched to one unique scenario identity."),
  );
  useEffect(() => {
    if (showLive && run) setLastLiveRun(run);
  }, [run, showLive]);
  useEffect(() => {
    if (!run && lastLiveRun && !lastLiveRun.done) setShowLive(false);
  }, [run, lastLiveRun]);
  useEffect(() => {
    const update = () => setActiveDraftId(getActiveDraftId());
    window.addEventListener("automation-agent-draft-change", update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener("automation-agent-draft-change", update);
      window.removeEventListener("storage", update);
    };
  }, []);
  useEffect(() => {
    void revision; // Reload locally persisted results after the background monitor saves a run.
    setSaved([]);
    setCurrentDigest("");
    if (!activeDraftId) return;
    let cancelled = false;
    const controller = new AbortController();
    const headers = { "X-Automation-Draft-Id": activeDraftId };
    const load = async () => {
      try {
        const session = await agentFetch("/api/agent/session", {
          cache: "no-store",
          headers,
          signal: controller.signal,
        });
        const info = (await session.json()) as { taskId?: string };
        if (!info.taskId) {
          if (!cancelled) setSaved([]);
          return;
        }
        const [results, review] = await Promise.all([
          listDraftRuns(user.id, info.taskId, scenario.id),
          agentFetch("/api/agent/diff", { cache: "no-store", headers, signal: controller.signal }).then(
            (response) => response.json() as Promise<{ digest?: string }>,
          ),
        ]);
        if (!cancelled) {
          setSaved(results);
          setCurrentDigest(review.digest || "");
        }
      } catch {
        if (!cancelled) setActionError("Saved draft evidence is unavailable in this browser.");
      }
    };
    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [scenario.id, revision, activeDraftId, user.id]);
  const [links, setLinks] = useState<Array<{ key: string; title: string; url: string; type: string }>>([]);
  useEffect(() => {
    const urls = saved.flatMap((item) =>
      item.evidence.map((file) => ({
        key: `${item.id}:${file.key}`,
        title: file.title,
        type: file.contentType,
        url: URL.createObjectURL(file.blob),
      })),
    );
    setLinks(urls);
    return () => {
      for (const link of urls) URL.revokeObjectURL(link.url);
    };
  }, [saved]);
  const execute = async () => {
    if (!scenario.hasId || identityUnavailable || !target || starting || run) return;
    setStarting(true);
    setActionError("");
    setLastLiveRun(null);
    try {
      await start(scenario.id, scenario.file, environment);
      setShowLive(true);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Could not start the draft run.");
    } finally {
      setStarting(false);
    }
  };
  return (
    <>
      <RunPanel>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const variables = readAgentVariables();
            if (!variables.E2E_USERNAME?.trim() || !variables.E2E_PASSWORD?.trim()) {
              setActionError("Set E2E username and password in Variables before running.");
              return;
            }
            setActionError("");
            setConfirmation("run");
          }}
        >
          <PrimaryButton
            type="submit"
            className="scenario-run-button"
            disabled={!activeDraftId || !scenario.hasId || identityUnavailable || !target || starting || Boolean(run)}
          >
            {starting || (run && !run.done && run.scenarioId === scenario.id) ? (
              <>
                <Spinner variant="play" />
                {starting ? "Starting..." : "Running..."}
              </>
            ) : (
              <>
                <Icon name="player-play-filled" aria-hidden="true" className="play-icon" />
                <span>Run scenario</span>
              </>
            )}
          </PrimaryButton>
        </form>
        {(!activeDraftId || !scenario.hasId || !target || identityUnavailable) && (
          <div className="draft-run-blockers" role="status">
            {!activeDraftId && <p>Select a local draft to continue.</p>}
            {!scenario.hasId && <p>This scenario needs a unique ID to run.</p>}
            {!target && <p>Select an environment to continue.</p>}
            {identityUnavailable && <p>This scenario cannot be matched to a unique draft identity.</p>}
          </div>
        )}
        {run && (
          <p className="draft-run-progress" role="status">
            {run.done
              ? error
                ? "Draft run finished."
                : "Saving draft results."
              : run.scenarioId === scenario.id
                ? "Draft run in progress."
                : "Another draft run is in progress."}
            {run.scenarioId === scenario.id && (
              <button type="button" className="run-error-action" onClick={() => setShowLive(true)}>
                View run
              </button>
            )}
          </p>
        )}
        {(actionError || error) && (
          <p className="draft-run-error" role="alert">
            {actionError || error}
            {actionError === "Set E2E username and password in Variables before running." && (
              <>
                {" "}
                <button type="button" className="run-error-action" onClick={() => setVariablesOpen(true)}>
                  Open Variables
                </button>
              </>
            )}
          </p>
        )}
        {run?.done && error && (
          <button type="button" className="draft-discard-button" onClick={() => setConfirmation("discard")}>
            Discard temporary evidence
          </button>
        )}
        {saved.length > 0 && (
          <section className="draft-run-results">
            <h3>Draft results</h3>
            <p className="draft-run-results-note">Saved in this browser; official results are unchanged.</p>
            {saved.slice(0, 1).map((item) => (
              <article className="draft-run-result" key={item.id}>
                <div className="draft-run-result-top">
                  <RunStatus status={item.status} />
                  <time dateTime={item.savedAt}>
                    {new Intl.DateTimeFormat(undefined, {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "Asia/Jakarta",
                    }).format(new Date(item.savedAt))} WIB
                  </time>
                </div>
                <p>
                  {item.target}
                  {currentDigest && item.digest !== currentDigest && " · Earlier draft version"}
                </p>
                {item.error && <p>{item.error}</p>}
                {item.evidence.length ? (
                  <ul>
                    {links
                      .filter((link) => link.key.startsWith(`${item.id}:`))
                      .map((link) => (
                        <li key={link.key}>
                          <a href={link.url} target="_blank" rel="noreferrer">
                            {link.title} ·{" "}
                            {link.type.startsWith("video/")
                              ? "Video"
                              : link.type.startsWith("image/")
                                ? "Screenshot"
                                : "Evidence"}
                          </a>
                        </li>
                      ))}
                  </ul>
                ) : (
                  <p>No evidence recorded for this run.</p>
                )}
              </article>
            ))}
            {saved.length > 1 && (
              <details className="draft-run-history">
                <summary>Earlier runs ({saved.length - 1})</summary>
                {saved.slice(1).map((item) => (
                  <article className="draft-run-result" key={item.id}>
                    <div className="draft-run-result-top">
                      <RunStatus status={item.status} />
                      <time dateTime={item.savedAt}>
                        {new Intl.DateTimeFormat(undefined, {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone: "Asia/Jakarta",
                        }).format(new Date(item.savedAt))} WIB
                      </time>
                    </div>
                    <p>
                      {item.target}
                      {currentDigest && item.digest !== currentDigest && " · Earlier draft version"}
                    </p>
                    {item.error && <p>{item.error}</p>}
                    {item.evidence.length > 0 && (
                      <ul>
                        {links
                          .filter((link) => link.key.startsWith(`${item.id}:`))
                          .map((link) => (
                            <li key={link.key}>
                              <a href={link.url} target="_blank" rel="noreferrer">
                                {link.title} ·{" "}
                                {link.type.startsWith("video/")
                                  ? "Video"
                                  : link.type.startsWith("image/")
                                    ? "Screenshot"
                                    : "Evidence"}
                              </a>
                            </li>
                          ))}
                      </ul>
                    )}
                  </article>
                ))}
              </details>
            )}
          </section>
        )}
      </RunPanel>
      {showLive && (run || lastLiveRun) && (
        <LiveRun run={(run || lastLiveRun) as DraftRunState} draft onClose={() => setShowLive(false)} />
      )}
      {confirmation && (
        <Modal
          className="group-run-dialog draft-confirm-dialog"
          labelledBy="draft-run-confirm-title"
          onClose={() => setConfirmation(undefined)}
        >
          <RunDialogHeading
            titleId="draft-run-confirm-title"
            title={confirmation === "run" ? "Run draft scenario" : "Discard temporary evidence?"}
            description={
              confirmation === "run" ? scenario.title : "This removes the temporary evidence for this draft run."
            }
            closeLabel="Close confirmation"
            onClose={() => setConfirmation(undefined)}
          />
          {confirmation === "run" && (
            <div className="draft-confirm-details">
              <p>
                <strong>
                  {scenario.id} · {environment}
                </strong>
                <br />
                {target}
              </p>
              <p>
                This run can change data. Confirm that you reviewed the scenario, setup and implementation, and that it
                uses E2E-owned data, creates it when needed, and skips when suitable data is unavailable.
              </p>
              <p>Results are saved in this browser separately from official results.</p>
            </div>
          )}
          <div className="draft-run-confirm-actions">
            <button type="button" onClick={() => setConfirmation(undefined)}>
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                const action = confirmation;
                setConfirmation(undefined);
                if (action === "run") void execute();
                else void discard().catch((cause) => setActionError(cause.message));
              }}
            >
              {confirmation === "run" ? "Confirm and run" : "Discard evidence"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
