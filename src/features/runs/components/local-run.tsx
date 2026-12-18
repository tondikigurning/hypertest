import { Icon } from "@hyperscal/icons";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { FormField, Modal, PrimaryButton, SecretField, Spinner, TextInput } from "../../../components";
import type { RunConfig } from "../run-environment-state";
import { readRunVariables, readVariables, writeRunVariables } from "../run-variables";
import type { Run, RunSelection } from "../types";
import { activeRunKey, useActiveRun } from "../use-active-run";
import { useRunEnvironment } from "../use-run-environment";
import { useRunMonitor } from "../use-run-monitor";
import { LiveRun } from "./live-run";
import { RunDialogHeading } from "./run-dialog-heading";
import { RunPanel } from "./run-panel";

function RunHint({ children }: { children: ReactNode }) {
  return <p className="muted">{children}</p>;
}

function defaultVariableValues(config?: RunConfig) {
  return Object.fromEntries(
    config?.variables.map(({ name, defaultValue }) => [name, defaultValue || ""] as const) || [],
  );
}

function VariableField({
  variable,
  value,
  editable,
  onFocus,
  onValueChange,
}: {
  variable: RunConfig["variables"][number];
  value: string;
  editable: boolean;
  onFocus: () => void;
  onValueChange: (value: string) => void;
}) {
  const label = variable.label.replace(/^E2E\s+/i, "").replace(/^\p{L}/u, (letter) => letter.toLocaleUpperCase());
  const props = {
    id: variable.name,
    name: variable.name,
    required: variable.required,
    inputMode: variable.name.endsWith("_EMAIL") ? ("email" as const) : undefined,
    spellCheck: false,
    autoComplete: variable.hidden ? "new-password" : "off",
    readOnly:
      ["E2E_USERNAME", "E2E_PASSWORD", "E2E_SKY_USERNAME", "E2E_SKY_PASSWORD"].includes(variable.name) && !editable,
    onFocus,
    value,
    onValueChange,
  };
  return variable.hidden ? (
    <SecretField label={label} {...props} />
  ) : (
    <FormField htmlFor={variable.name} label={label}>
      <TextInput {...props} />
    </FormField>
  );
}

export function EnvironmentVariables({ disabled = false }: { disabled?: boolean }) {
  const { config, environment, variablesOpen, setVariablesOpen } = useRunEnvironment();
  const [values, setValues] = useState<Record<string, string>>({});
  const [editableAccounts, setEditableAccounts] = useState<Record<string, boolean>>({});
  const trigger = useRef<HTMLButtonElement>(null);
  const initializedOpen = useRef(false);
  const profileEnvironment = useRef("");
  useEffect(() => {
    if (!variablesOpen) {
      initializedOpen.current = false;
      return;
    }
    if (!initializedOpen.current || profileEnvironment.current !== environment) {
      setValues(readRunVariables(environment, defaultVariableValues(config)));
      initializedOpen.current = true;
      profileEnvironment.current = environment;
    }
  }, [config, environment, variablesOpen]);
  useEffect(() => {
    if (disabled && variablesOpen) {
      setValues({});
      setEditableAccounts({});
      setVariablesOpen(false);
    }
  }, [disabled, variablesOpen, setVariablesOpen]);
  if (!config) return null;
  const closeVariables = () => {
    setValues({});
    setEditableAccounts({});
    setVariablesOpen(false);
  };
  const fields = (variables: RunConfig["variables"]) =>
    variables.map((variable) => (
      <VariableField
        key={variable.name}
        variable={variable}
        value={values[variable.name] || ""}
        editable={Boolean(editableAccounts[variable.name])}
        onFocus={() => setEditableAccounts((current) => ({ ...current, [variable.name]: true }))}
        onValueChange={(value) => setValues((current) => ({ ...current, [variable.name]: value }))}
      />
    ));
  const legacyData = Object.fromEntries(
    Object.entries(readVariables()).filter(([name, value]) => name.startsWith("E2E_CASE_") && value),
  );
  const environmentLabel = config.environments.find((item) => item.id === environment)?.label || environment;
  return (
    <>
      <button
        type="button"
        className="environment-trigger"
        ref={trigger}
        disabled={disabled}
        title={disabled ? "Variables are locked while a run is active" : undefined}
        onClick={() => {
          setVariablesOpen(true);
        }}
      >
        Variables
      </button>
      {variablesOpen && (
        <Modal
          className="group-run-dialog environment-dialog"
          labelledBy="environment-title"
          onClose={closeVariables}
          returnFocus={trigger}
        >
          <RunDialogHeading
            titleId="environment-title"
            title="Variables"
            description="Settings stay in this browser tab across refreshes and runs."
            closeLabel="Close environment variables"
            onClose={closeVariables}
          />
          <form
            autoComplete="off"
            onSubmit={(event) => {
              event.preventDefault();
              if (profileEnvironment.current !== environment) return;
              writeRunVariables(environment, values);
              setValues({});
              setEditableAccounts({});
              setVariablesOpen(false);
            }}
          >
            <details className="group-scenario-list variable-section" open>
              <summary>Default account</summary>
              <div className="variable-section-content">
                {fields(config.variables.filter(({ name }) => name === "E2E_USERNAME" || name === "E2E_PASSWORD"))}
              </div>
            </details>
            <details className="group-scenario-list variable-section">
              <summary>SKY account</summary>
              <div className="variable-section-content">
                {fields(
                  config.variables.filter(({ name }) => name === "E2E_SKY_USERNAME" || name === "E2E_SKY_PASSWORD"),
                )}
              </div>
            </details>
            <details className="group-scenario-list variable-section">
              <summary>Organization settings</summary>
              <div className="variable-section-content">
                {fields(
                  config.variables.filter(
                    ({ name }) =>
                      name === "E2E_ENTITY" ||
                      name === "E2E_MSP" ||
                      name === "E2E_SKY_ENTITY" ||
                      name === "E2E_SKY_MSP",
                  ),
                )}
              </div>
            </details>
            <details className="group-scenario-list variable-section">
              <summary>Cases test data · {environmentLabel || "Select an environment"}</summary>
              <div className="variable-section-content">
                {Object.keys(legacyData).length > 0 && (
                  <button
                    type="button"
                    className="environment-trigger"
                    onClick={() => setValues((current) => ({ ...current, ...legacyData }))}
                  >
                    Copy previous shared test data for review
                  </button>
                )}
                {Object.keys(legacyData).length > 0 && (
                  <p className="muted">Copying replaces the fields below. Review them before saving.</p>
                )}
                {fields(config.variables.filter(({ name }) => name.startsWith("E2E_CASE_")))}
              </div>
            </details>
            <details className="group-scenario-list variable-section">
              <summary>SKY Cases test data</summary>
              <div className="variable-section-content">
                {fields(config.variables.filter(({ name }) => name.startsWith("E2E_SKY_CASE_")))}
                {fields(config.variables.filter(({ name }) => name === "E2E_CASE_TRANSFER_AGENT_EMAIL"))}
              </div>
            </details>
            {fields(
              config.variables.filter(
                ({ name }) =>
                  ![
                    "E2E_USERNAME",
                    "E2E_PASSWORD",
                    "E2E_SKY_USERNAME",
                    "E2E_SKY_PASSWORD",
                    "E2E_SKY_ENTITY",
                    "E2E_SKY_MSP",
                    "E2E_ENTITY",
                    "E2E_MSP",
                  ].includes(name) &&
                  !name.startsWith("E2E_CASE_") &&
                  !name.startsWith("E2E_SKY_CASE_"),
              ),
            )}
            <PrimaryButton type="submit" disabled={!environment}>
              Save variables
            </PrimaryButton>
          </form>
        </Modal>
      )}
    </>
  );
}

function PlayIcon() {
  return <Icon name="player-play-filled" aria-hidden="true" className="play-icon" />;
}

export function LocalRun({
  scenarioId,
  selection,
  scopeLabel,
  unavailable = false,
}: {
  scenarioId?: string;
  selection?: RunSelection;
  scopeLabel?: string;
  unavailable?: boolean;
}) {
  const { config, environment, variablesOpen, setVariablesOpen } = useRunEnvironment();
  const run = useActiveRun();
  const { setMonitoring } = useRunMonitor();
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showLive, setShowLive] = useState(false);
  useEffect(() => {
    if (!variablesOpen && config) {
      const values = readRunVariables(environment);
      if (config.variables.every(({ name, required }) => !required || values[name]?.trim())) {
        setError((current) =>
          current === "Set the required environment variables before starting a run." ? "" : current,
        );
      }
    }
  }, [config, environment, variablesOpen]);
  const start = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    const variables = readRunVariables(environment, defaultVariableValues(config));
    if (config?.variables.some(({ name, required }) => required && !variables[name]?.trim())) {
      setError("Set the required environment variables before starting a run.");
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch("/api/local/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selection: selection || { kind: "scenario", scenarioId }, variables, environment }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to start the run.");
      await queryClient.cancelQueries({ queryKey: activeRunKey });
      queryClient.setQueryData<Run>(activeRunKey, data);
      setMonitoring(true);
      setShowLive(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start the run.");
    } finally {
      setSubmitting(false);
    }
  };
  const current =
    run &&
    (selection
      ? JSON.stringify(run.selection) === JSON.stringify(selection)
      : run.scenarioIds?.includes(scenarioId || ""))
      ? run
      : null;
  const activeRun = run && !run.done ? run : null;
  const currentRun = current && !current.done ? current : null;
  if (!config) return <RunHint>Local execution is available from the development server.</RunHint>;
  if (!scenarioId && !selection) return <RunHint>This scenario has no valid ID for selection.</RunHint>;
  return (
    <RunPanel>
      <form onSubmit={start}>
        <PrimaryButton
          type="submit"
          className={selection ? "group-run-submit" : "scenario-run-button"}
          disabled={unavailable || submitting || Boolean(activeRun)}
        >
          {submitting || currentRun ? (
            <>
              <Spinner variant="play" />
              {submitting ? "Starting..." : "Running..."}
            </>
          ) : (
            <>
              <PlayIcon />
              <span>{scopeLabel || "Run scenario"}</span>
            </>
          )}
        </PrimaryButton>
      </form>
      {error && (
        <p className="run-form-error" role="alert">
          {error}
          {(error === "Set the required environment variables before starting a run." ||
            error.includes(" in Variables")) && (
            <>
              {" "}
              <button type="button" className="run-error-action" onClick={() => setVariablesOpen(true)}>
                Open settings
              </button>
            </>
          )}
        </p>
      )}
      {showLive && current && <LiveRun run={current} onClose={() => setShowLive(false)} />}
    </RunPanel>
  );
}

interface RunItem {
  key: string;
  id: string;
  title: string;
  file?: string;
  availability: "unknown" | "unavailable";
}

export function GroupRun({ selection, name, items }: { selection: RunSelection; name: string; items: Array<RunItem> }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
  };
  const unavailable = items.filter((item) => item.availability === "unavailable").length;
  return (
    <>
      <button
        type="button"
        ref={trigger}
        className="group-run-button"
        onClick={() => setOpen(true)}
        aria-label={`Run ${selection.kind} ${name}`}
        title={`Run ${selection.kind}`}
      >
        <PlayIcon />
      </button>
      {open && (
        <Modal className="group-run-dialog" labelledBy="group-run-title" onClose={close} returnFocus={trigger}>
          <RunDialogHeading
            titleId="group-run-title"
            title={name}
            description={
              selection.kind === "flow"
                ? "Run every scenario in this flow"
                : selection.kind === "module"
                  ? "Run every scenario in this module"
                  : selection.kind === "group"
                    ? "Run every scenario in this group and its child files"
                    : "Run every scenario in this feature"
            }
            closeLabel="Close run form"
            onClose={close}
            kicker={
              <>
                <Icon name="player-play-filled" aria-hidden="true" /> RUN {selection.kind.toUpperCase()}
              </>
            }
          />
          <details className="group-scenario-list">
            <summary>
              Scenarios in this run <span>{items.length}</span>
            </summary>
            <ul>
              {items.map((item) => (
                <li key={item.key}>
                  <span>
                    <strong>{item.title}</strong>
                    <small>
                      {item.id || "ID unavailable"}
                      {(selection.kind === "group" || selection.kind === "module") && item.file
                        ? ` · ${item.file}`
                        : ""}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          </details>
          {unavailable > 0 && (
            <p className="group-run-warning" role="status">
              {unavailable} {unavailable === 1 ? "scenario is" : "scenarios are"} unavailable. The run cannot start
              until the selection is resolved.
            </p>
          )}
          <LocalRun selection={selection} scopeLabel={`Run ${selection.kind}`} unavailable={unavailable > 0} />
        </Modal>
      )}
    </>
  );
}
