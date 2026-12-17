import { useState } from "react";
import { jiraReferenceUrl } from "../jira-reference";
import type { Scenario } from "../scenario";

export function ScenarioIssue({
  scenario,
  canEdit,
  onSetAppBug,
  onSetJiraTicket,
}: {
  scenario: Scenario;
  canEdit: boolean;
  onSetAppBug: (scenario: Scenario, flagged: boolean) => Promise<void>;
  onSetJiraTicket: (scenario: Scenario, ticketId: string) => Promise<void>;
}) {
  const [flagBusy, setFlagBusy] = useState(false);
  const [ticketBusy, setTicketBusy] = useState(false);
  const [draft, setDraft] = useState(scenario.jiraTicketId ?? "");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const ticket = draft.trim().toUpperCase();
  const url = scenario.jiraTicketId ? jiraReferenceUrl(scenario.jiraTicketId) : undefined;
  const editable = canEdit && scenario.appBugEditable;

  async function saveTicket(value: string) {
    setTicketBusy(true);
    setError("");
    try {
      await onSetJiraTicket(scenario, value);
      setDraft(value);
      setEditing(false);
    } catch {
      setError("Could not update the Jira ticket. Please try again.");
    } finally {
      setTicketBusy(false);
    }
  }

  return (
    <section className="scenario-issue" aria-label="App bug and Jira ticket">
      <div className="scenario-issue-header">
        <div>
          <h3>App bug</h3>
          <p className={scenario.appBug ? "issue-status flagged" : "issue-status"}>
            {scenario.appBug ? "Flagged" : "Not flagged"}
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            className={scenario.appBug ? "issue-button issue-button-clear" : "issue-button"}
            disabled={!editable || flagBusy}
            onClick={async () => {
              setFlagBusy(true);
              setError("");
              try {
                await onSetAppBug(scenario, !scenario.appBug);
              } catch {
                setError("Could not update the app bug flag. Please try again.");
              } finally {
                setFlagBusy(false);
              }
            }}
          >
            {flagBusy ? "Saving…" : scenario.appBug ? "Clear flag" : "Flag app bug"}
          </button>
        )}
      </div>
      <div className={editing ? "scenario-issue-ticket is-editing" : "scenario-issue-ticket"}>
        <div className="scenario-issue-ticket-heading">
          <div>
            <strong>Jira ticket</strong>
            {!editing &&
              (url ? (
                <p>
                  <a href={url} target="_blank" rel="noopener noreferrer">
                    {scenario.jiraTicketId} ↗
                  </a>
                </p>
              ) : (
                <p>{scenario.jiraTicketId || "Not linked"}</p>
              ))}
          </div>
          {editable && !editing && (
            <button
              type="button"
              className="issue-link-button"
              onClick={() => {
                setDraft(scenario.jiraTicketId ?? "");
                setError("");
                setEditing(true);
              }}
            >
              {scenario.jiraTicketId ? "Edit" : "Add ticket"}
            </button>
          )}
        </div>
        {editing ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (jiraReferenceUrl(ticket)) void saveTicket(ticket);
            }}
          >
            <label htmlFor="jira-ticket-id">Issue key</label>
            <div className="scenario-issue-input">
              <input
                id="jira-ticket-id"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="e.g. HST-123"
                autoComplete="off"
                disabled={ticketBusy}
              />
              <button type="submit" className="issue-button" disabled={ticketBusy || !jiraReferenceUrl(ticket)}>
                {ticketBusy ? "Saving…" : "Save"}
              </button>
              <button
                type="button"
                className="issue-link-button"
                disabled={ticketBusy}
                onClick={() => {
                  setEditing(false);
                  setError("");
                }}
              >
                Cancel
              </button>
            </div>
            {scenario.jiraTicketId && (
              <button
                type="button"
                className="issue-link-button"
                disabled={ticketBusy}
                onClick={() => void saveTicket("")}
              >
                Remove ticket
              </button>
            )}
          </form>
        ) : null}
      </div>
      {canEdit && !scenario.appBugEditable && (
        <p className="scenario-issue-hint">A unique scenario ID is required to edit this information.</p>
      )}
      {error && (
        <p className="scenario-issue-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
