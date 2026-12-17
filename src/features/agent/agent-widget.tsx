import { Icon } from "@hyperscal/icons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Modal, TextAreaInput, TextInput } from "../../components";
import { useActiveRun } from "../runs/use-active-run";
import { useDraftRuns } from "../runs/use-draft-runs";
import { useRunEnvironment } from "../runs/use-run-environment";
import { label as displayLabel } from "../scenarios/scenario";
import { isScenarioInScope } from "../scenarios/selectors";
import { agentFetch, agentStorageKey, getActiveDraftId, setActiveDraftId } from "./agent-api";
import { combineAnswer, groupAutomaticApprovals } from "./agent-conversation";
import { AgentSettings } from "./agent-settings";
import { readAgentVariables } from "./agent-variables";
import {
  AgentContextAction,
  AgentContextError,
  AgentContextOption,
  AgentContextResults,
  AgentContextSearch,
} from "./components/agent-context-controls";
import { AgentEffortSelect } from "./components/agent-effort-select";
import { AgentModelSelect } from "./components/agent-model-select";
import {
  AgentAlert,
  AgentModelButton,
  AgentReviewHeading,
  AgentReviewStatus,
  AgentWorkspaceButton,
  PullRequestLink,
} from "./components/agent-review-controls";
import { AgentStarterButton } from "./components/agent-starter-button";
import { AgentWorkspaceTab } from "./components/agent-workspace-tab";
import { ExplorationPreview } from "./components/exploration-preview";
import { QRex, type QRexMood } from "./q-rex";
import { useAgentEffort } from "./use-agent-effort";
import { useWidgetDrag } from "./use-widget-drag";
import "./agent.css";

interface Message {
  id: string;
  role: "user" | "assistant" | "tool";
  text: string;
  itemId?: string;
  contexts?: Array<{ id: string; kind: ContextKind; label: string; source: string }>;
  skill?: string;
}
type ContextKind = "scenario" | "feature" | "scenario-flow" | "flow" | "file" | "run" | "note" | "upload";
interface ContextScenario {
  key: string;
  title: string;
  id: string;
  file: string;
  module: string;
  feature?: string;
  flow?: string;
  steps: Array<string>;
  tags?: Array<string>;
}
interface ContextAttachment {
  id: string;
  kind: ContextKind;
  ref: string;
  label: string;
  auto?: boolean;
  value?: ContextScenario | { file: string; module: string; title: string };
  module?: string;
  title?: string;
  text?: string;
  data?: string;
  size?: number;
  mime?: string;
}
interface Session {
  messages: Array<Message>;
  history?: Array<{ title: string; url: string; number: number; status: string; createdAt: string }>;
  busy: boolean;
  activity?: { phase: string; lastAction?: string; actions: number };
  explorationActive?: boolean;
  error: string;
  mode: string;
  provider?: string;
  model?: string;

  baseCommit?: string;
  branch?: string;
  baseBranch?: string;
  syncConflicts?: Array<string>;
  requestedSkill?: string;
  canCancel?: boolean;
  allowAll?: boolean;
  userRequest?: { id: string | number; questions: Array<AgentQuestion> };
  approvalRequest?: {
    id: string | number;
    kind: "command" | "file" | "data-safety" | "prd-review" | "flow-review";
    reason: string;
    command: string;
  };
}
interface LocalDraft {
  id: string;
  title: string;
  branch?: string;
  targetBranch: string;
  status: "active" | "archived";
  lastActivityAt: string;
}
interface PullRequestRecord {
  title: string;
  url: string;
  number: number;
  branch: string;
  baseBranch: string;
  status: string;
  createdAt: string;
  mergedAt?: string;
  closedAt?: string;
}
interface AgentQuestion {
  id: string;
  header: string;
  question: string;
  isSecret: boolean;
  options: Array<{ label: string; description: string; recommended?: boolean }> | null;
}
interface DraftFeature {
  file: string;
  deleted?: boolean;
  scenarios: Array<{ id: string; title: string; line: number; steps: Array<string> }>;
}
const endpoint = "/api/agent";

function formatHistoryDate(value: string | undefined) {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(date);
}

function summarizePatch(patch: string | undefined) {
  const files: Array<string> = [];
  let additions = 0;
  let deletions = 0;
  for (const line of patch?.split("\n") ?? []) {
    if (line.startsWith("diff --git ")) {
      const match = line.match(/^diff --git a\/(.+) b\/(.+)$/);
      files.push(match?.[2] ?? line.slice("diff --git ".length));
    } else if (line.startsWith("+") && !line.startsWith("+++")) additions++;
    else if (line.startsWith("-") && !line.startsWith("---")) deletions++;
  }
  return { files: [...new Set(files)], additions, deletions };
}

const contextStorageKey = () => agentStorageKey("contexts");
const commands = [
  { name: "ask-qa", description: "Ask about testing or investigate a scenario." },
  { name: "write-prd", description: "Import, explore, or review a menu PRD." },
  { name: "write-e2e-scenarios", description: "Discover, write or review E2E scenarios." },
  { name: "write-e2e-code", description: "Implement or repair E2E test code." },
];

function contextId() {
  return globalThis.crypto?.randomUUID?.() ?? `context-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function isContextAttachment(item: unknown): item is ContextAttachment {
  if (!item || typeof item !== "object") return false;
  const candidate = item as ContextAttachment;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.ref === "string" &&
    typeof candidate.label === "string" &&
    ["scenario", "feature", "scenario-flow", "flow", "file", "run", "note"].includes(candidate.kind) &&
    (candidate.kind !== "note" || (typeof candidate.text === "string" && typeof candidate.title === "string"))
  );
}

function readContexts(): Array<ContextAttachment> | undefined {
  try {
    const raw = localStorage.getItem(contextStorageKey());
    if (raw === null) return undefined;
    const value = JSON.parse(raw);
    return Array.isArray(value)
      ? value
          .map((item) =>
            item && typeof item === "object" && "kind" in item && item.kind === "category"
              ? { ...item, kind: "scenario-flow" }
              : item,
          )
          .filter(isContextAttachment)
          .slice(0, 8)
      : [];
  } catch {
    return [];
  }
}

function contextDisplayLabel(item: ContextAttachment) {
  if ((item.kind === "feature" || item.kind === "scenario") && item.value?.title) return item.value.title;
  if (item.kind === "scenario-flow") {
    try {
      const identity = JSON.parse(item.ref);
      if (Array.isArray(identity) && typeof identity[2] === "string") return identity[2];
    } catch {
      return item.label;
    }
  }
  return item.label;
}

function selectionAttachment(
  scenario?: ContextScenario,
  feature?: { module: string; file: string; title: string },
  group?: { path: string; title: string },
): ContextAttachment | undefined {
  if (scenario) {
    return {
      id: "current-selection",
      kind: "scenario" as const,
      ref: scenario.key,
      label: scenario.title,
      auto: true,
      value: scenario,
    };
  }
  if (feature) {
    return {
      id: "current-selection",
      kind: "feature" as const,
      ref: feature.file,
      label: feature.title,
      auto: true,
      value: feature,
    };
  }
  if (group) {
    return {
      id: "current-selection",
      kind: "note",
      ref: `group:${group.path}`,
      label: group.title,
      title: group.title,
      text: `Selected menu or test group in the explorer: ${group.path}. Scope includes its feature, if present, and all descendant feature files. Resolve the matching sources and single menu PRD in your workspace before editing; the explorer selection may differ from the committed draft base.`,
      auto: true,
    };
  }
  return undefined;
}

function initialContexts(
  scenario?: ContextScenario,
  feature?: { module: string; file: string; title: string },
  group?: { path: string; title: string },
) {
  const stored = readContexts();
  if (!stored) {
    const selected = selectionAttachment(scenario, feature, group);
    return selected ? [selected] : [];
  }
  const selected = selectionAttachment(scenario, feature, group);
  const validStored = stored.filter(
    (item) => !item.auto || (selected && item.ref === selected.ref && item.kind === selected.kind),
  );
  return validStored;
}

export function AgentWidget({
  scenario,
  feature,
  group,
  contextScenarios,
  home,
}: {
  home: boolean;
  scenario?: ContextScenario;
  feature?: { module: string; file: string; title: string };
  group?: { path: string; title: string };
  contextScenarios: Array<ContextScenario>;
}) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const widgetDrag = useWidgetDrag(!home);
  const [view, setView] = useState<"chat" | "changes" | "history" | "settings">("chat");
  const [message, setMessage] = useState("");
  const [waves, setWaves] = useState(0);
  const [selectedSkill, setSelectedSkill] = useState<string>();
  const [contexts, setContexts] = useState<Array<ContextAttachment>>(() => initialContexts(scenario, feature, group));
  const [contextPicker, setContextPicker] = useState<
    "menu" | "scenario" | "feature" | "scenario-flow" | "flow" | "file" | "run" | "note" | null
  >(null);
  const [contextSearch, setContextSearch] = useState("");
  const [contextFiles, setContextFiles] = useState<Array<string>>([]);
  const [contextLoading, setContextLoading] = useState(false);
  const [contextPreview, setContextPreview] = useState<string>();
  const [editingNote, setEditingNote] = useState<string>();
  const [editingContextId, setEditingContextId] = useState<string>();
  const [noteTitle, setNoteTitle] = useState("");
  const [noteText, setNoteText] = useState("");
  const [contextError, setContextError] = useState("");
  const [skillsOpen, setSkillsOpen] = useState(false);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [readingFile, setReadingFile] = useState(false);
  const contextRef = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if ((contextPicker || contextPreview) && contextRef.current) {
      contextRef.current.scrollTop = contextRef.current.scrollHeight;
    }
  }, [contextPicker, contextPreview]);
  useEffect(() => {
    if (home && contextPicker && contextPicker !== "menu" && contextPicker !== "feature") {
      setContextPicker("menu");
      setEditingContextId(undefined);
    }
  }, [home, contextPicker]);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const latestRun = useActiveRun(true);
  const { run: draftRun, starting: draftRunStarting } = useDraftRuns();
  const selectionSignature = scenario
    ? `scenario:${scenario.key}`
    : feature
      ? `feature:${feature.file}`
      : group
        ? `group:${group.path}`
        : "";
  const previousSelection = useRef(selectionSignature);
  const close = () => {
    setOpen(false);
    toggleRef.current?.focus();
  };
  const selectPrompt = (value: string) => {
    const match = value.match(/^\/(ask-qa|write-prd|write-e2e-scenarios|write-e2e-code)\s*/);
    if (match) {
      setSelectedSkill(match[1]);
      setMessage(value.slice(match[0].length));
    } else setMessage(value);
    setSkillsOpen(false);
    composerRef.current?.focus();
  };
  useEffect(() => {
    if (home && sessionStorage.getItem(agentStorageKey("prd-start"))) {
      const prompt = sessionStorage.getItem(agentStorageKey("prd-start")) || "Help me create or import a PRD for ";
      sessionStorage.removeItem(agentStorageKey("prd-start"));
      const storedContext = sessionStorage.getItem(agentStorageKey("prd-context"));
      sessionStorage.removeItem(agentStorageKey("prd-context"));
      if (storedContext) {
        try {
          const contextValue: unknown = JSON.parse(storedContext);
          let selected: ContextAttachment | undefined;
          if (
            contextValue &&
            typeof contextValue === "object" &&
            "module" in contextValue &&
            "menu" in contextValue &&
            typeof contextValue.module === "string" &&
            typeof contextValue.menu === "string"
          ) {
            const scope = selectionAttachment(undefined, undefined, {
              path: `${contextValue.module}/${contextValue.menu}`,
              title: `${displayLabel(contextValue.module)} / ${displayLabel(contextValue.menu)}`,
            });
            if (scope) selected = { ...scope, id: contextId(), auto: false };
          } else if (
            contextValue &&
            typeof contextValue === "object" &&
            "module" in contextValue &&
            "file" in contextValue &&
            "title" in contextValue &&
            typeof contextValue.module === "string" &&
            typeof contextValue.file === "string" &&
            typeof contextValue.title === "string"
          ) {
            selected = {
              id: contextId(),
              kind: "feature" as const,
              ref: contextValue.file,
              label: contextValue.title,
              value: { module: contextValue.module, file: contextValue.file, title: contextValue.title },
            };
          }
          if (selected) {
            const attachment = selected;
            setContexts((current) => {
              const retained = current.filter((item) => !item.auto);
              if (retained.some((item) => item.kind === attachment.kind && item.ref === attachment.ref))
                return retained;
              if (retained.length >= 8) {
                setContextError("Remove a context item to attach the selected menu.");
                return retained;
              }
              return [...retained, attachment];
            });
          }
        } catch {
          setContextError("Could not attach the selected menu. Add it using the context picker.");
        }
      }
      setSelectedSkill("write-prd");
      setMessage(prompt);
      composerRef.current?.focus();
    }
  }, [home]);
  useEffect(() => {
    if (!open || home) return;
    composerRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, home]);
  const [session, setSession] = useState<Session>();
  const [activeDraftId, setDraftIdState] = useState(() => getActiveDraftId());
  const effortControl = useAgentEffort(session?.provider, session?.model);
  const effort = effortControl.effort;
  const [drafts, setDrafts] = useState<Array<LocalDraft>>([]);
  const [draftsLoading, setDraftsLoading] = useState(false);
  const [draftError, setDraftError] = useState("");
  const [pullRequests, setPullRequests] = useState<Array<PullRequestRecord>>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historyStatus, setHistoryStatus] = useState("all");
  useEffect(() => {
    const update = () => setDraftIdState(getActiveDraftId());
    window.addEventListener("automation-agent-draft-change", update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener("automation-agent-draft-change", update);
      window.removeEventListener("storage", update);
    };
  }, []);
  // Recalculate after text changes and whenever the conditionally rendered composer returns.
  // biome-ignore lint/correctness/useExhaustiveDependencies: These values control the textarea's content and presence.
  useEffect(() => {
    const resizeComposer = () => {
      const composer = composerRef.current;
      if (!composer) return;
      composer.style.height = "auto";
      composer.style.height = `${composer.scrollHeight}px`;
    };
    resizeComposer();
    window.addEventListener("resize", resizeComposer);
    return () => window.removeEventListener("resize", resizeComposer);
  }, [message, open, home, view, session?.userRequest]);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [selectingModel, setSelectingModel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [reviewConfirmation, setReviewConfirmation] = useState<"reset" | "finalize">();
  const [confirmReset, setConfirmReset] = useState(false);
  const [connectionError, setConnectionError] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [answerDetails, setAnswerDetails] = useState<Record<string, string>>({});
  const [patch, setPatch] = useState<string>();
  const [reviewDigest, setReviewDigest] = useState<string>();
  const [scenarioAnswer, setScenarioAnswer] = useState<{ digest: string; answer: "yes" | "no" }>();
  const [declinedScenarioDigest, setDeclinedScenarioDigest] = useState<string>();
  const [reviewNotice, setReviewNotice] = useState("");
  const [scenarioReview, setScenarioReview] = useState<{
    hasChanges: boolean;
    approved: boolean;
  }>();
  const [preview, setPreview] = useState<Array<DraftFeature>>([]);
  const [commitMessage, setCommitMessage] = useState("");
  const patchSummary = useMemo(() => summarizePatch(patch), [patch]);
  const historyCounts = useMemo(() => {
    const counts = { open: 0, merged: 0, closed: 0 };
    for (const pullRequest of pullRequests) {
      const status = pullRequest.status.toLowerCase();
      if (status === "open" || status === "merged" || status === "closed") counts[status]++;
    }
    return counts;
  }, [pullRequests]);
  const visiblePullRequests = useMemo(
    () =>
      historyStatus === "all"
        ? pullRequests
        : pullRequests.filter((pullRequest) => pullRequest.status.toLowerCase() === historyStatus),
    [historyStatus, pullRequests],
  );
  const requestNumber = useRef(0);
  const historyRequestNumber = useRef(0);
  const reviewRequestNumber = useRef(0);
  const latestResponse = useRef(0);
  const messagesRef = useRef<HTMLDivElement>(null);
  const followMessages = useRef(true);

  useEffect(() => {
    if (selectionSignature === previousSelection.current) return;
    previousSelection.current = selectionSignature;
    const selected = selectionAttachment(scenario, feature, group);
    setContexts((current) => {
      const manual = current.filter((item) => !item.auto);
      const alreadyAttached =
        selected && manual.some((item) => item.kind === selected.kind && item.ref === selected.ref);
      return [...manual, ...(selected && !alreadyAttached && manual.length < 8 ? [selected] : [])];
    });
  }, [selectionSignature, scenario, feature, group]);

  useEffect(() => {
    try {
      localStorage.setItem(
        contextStorageKey(),
        JSON.stringify(contexts.filter((item) => item.kind !== "upload" && item.kind !== "note")),
      );
    } catch {
      setContextError("Context changes could not be saved in this browser.");
    }
  }, [contexts]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== contextStorageKey() || !event.newValue) return;
      try {
        const value = JSON.parse(event.newValue);
        if (Array.isArray(value)) setContexts(value.filter(isContextAttachment).slice(0, 8));
      } catch {
        setContextError("Context from another tab could not be loaded.");
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if ((contextPicker !== "file" && contextPicker !== "flow") || contextSearch.trim().length < 2) {
      setContextFiles([]);
      setContextLoading(false);
      return;
    }
    const controller = new AbortController();
    setContextFiles([]);
    setContextError("");
    setContextLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const response = await agentFetch(`${endpoint}/context-files?query=${encodeURIComponent(contextSearch)}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const result = (await response.json()) as Array<string> & { error?: string };
        if (!response.ok) throw new Error(result.error || "Could not search project files.");
        setContextFiles(result);
      } catch (cause) {
        if (!controller.signal.aborted) {
          setContextFiles([]);
          setContextError(cause instanceof Error ? cause.message : "Could not search project files.");
        }
      } finally {
        if (!controller.signal.aborted) setContextLoading(false);
      }
    }, 180);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [contextPicker, contextSearch]);

  const featureOptions = useMemo(() => {
    const features = new Map<string, { module: string; file: string; title: string }>();
    for (const item of contextScenarios) {
      if (!features.has(item.file))
        features.set(item.file, {
          module: item.module,
          file: item.file,
          title: item.feature || item.file.replace(/\.feature$/, ""),
        });
    }
    return [...features.values()];
  }, [contextScenarios]);

  const flowOptions = useMemo(() => {
    const groups = new Map<string, { file: string; module: string; flow: string; feature: string }>();
    for (const item of contextScenarios) {
      if (feature && item.file !== feature.file) continue;
      if (group && !isScenarioInScope(item.file, group.path)) continue;
      const name = item.flow || "Unassigned flow";
      const key = JSON.stringify([item.module, item.file, name]);
      groups.set(key, { file: item.file, module: item.module, flow: name, feature: item.feature || item.file });
    }
    return [...groups.values()];
  }, [contextScenarios, feature, group]);

  const selectedContextRefs = useMemo(() => new Set(contexts.map((item) => `${item.kind}:${item.ref}`)), [contexts]);

  const scenarioOptions = useMemo(() => {
    const query = contextSearch.trim().toLowerCase();
    return contextScenarios
      .filter((item) => !selectedContextRefs.has(`scenario:${item.key}`))
      .filter((item) => !query || `${item.id} ${item.title} ${item.file} ${item.module}`.toLowerCase().includes(query))
      .slice(0, 30);
  }, [contextScenarios, contextSearch, selectedContextRefs]);

  const applySnapshot = useCallback((snapshot: Session, sequence: number) => {
    if (sequence < latestResponse.current) return;
    latestResponse.current = sequence;
    setSession(snapshot);
  }, []);

  const loadDrafts = useCallback(async () => {
    setDraftsLoading(true);
    setDraftError("");
    try {
      const response = await agentFetch(`${endpoint}/workspace`, { method: "POST" });
      const result = (await response.json()) as LocalDraft & { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not prepare the workspace.");
      setDrafts([result]);
      if (result.id !== activeDraftId) {
        setActiveDraftId(result.id);
        setDraftIdState(result.id);
      }
    } catch (cause) {
      setDraftError(
        cause instanceof SyntaxError
          ? "Could not prepare the workspace. Check that the local Hypertest API is running."
          : cause instanceof Error
            ? cause.message
            : "Could not prepare the workspace.",
      );
    } finally {
      setDraftsLoading(false);
    }
  }, [activeDraftId]);

  const loadPullRequests = useCallback(async () => {
    const sequence = ++historyRequestNumber.current;
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const response = await agentFetch(`${endpoint}/pull-requests/refresh`, {
        method: "POST",
        cache: "no-store",
      });
      const result = (await response.json()) as Array<PullRequestRecord> & { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not load PR history.");
      if (sequence === historyRequestNumber.current) setPullRequests(result as Array<PullRequestRecord>);
    } catch (cause) {
      if (sequence === historyRequestNumber.current)
        setHistoryError(cause instanceof Error ? cause.message : "Could not load PR history.");
    } finally {
      if (sequence === historyRequestNumber.current) setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDrafts();
  }, [loadDrafts]);

  useEffect(() => {
    if ((!open && !home) || view !== "history") return;
    void loadPullRequests();
  }, [open, home, view, loadPullRequests]);

  useEffect(() => {
    if (!activeDraftId) return;
    const controller = new AbortController();
    const refresh = async () => {
      const sequence = ++requestNumber.current;
      try {
        const response = await agentFetch(`${endpoint}/session`, { signal: controller.signal, cache: "no-store" });
        if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) throw new Error();
        const snapshot = (await response.json()) as Session;
        if (!controller.signal.aborted) {
          applySnapshot(snapshot, sequence);
          setConnectionError(false);
        }
      } catch {
        if (!controller.signal.aborted) setConnectionError(true);
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 1500);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [activeDraftId, applySnapshot]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Scroll when conversation content or visibility changes.
  useEffect(() => {
    const container = messagesRef.current;
    if (container && followMessages.current && session?.messages.length) container.scrollTop = container.scrollHeight;
  }, [session?.messages, session?.busy, open]);

  const addContext = (item: ContextAttachment) => {
    setContextError("");
    if (editingContextId) {
      if (
        contexts.some(
          (existing) => existing.id !== editingContextId && existing.kind === item.kind && existing.ref === item.ref,
        )
      ) {
        setContextError("That context is already attached.");
        return;
      }
      setContexts((current) =>
        current.map((existing) => (existing.id === editingContextId ? { ...item, id: editingContextId } : existing)),
      );
      setEditingContextId(undefined);
      setContextPicker(null);
      setContextSearch("");
      return;
    }
    if (contexts.some((existing) => existing.kind === item.kind && existing.ref === item.ref)) {
      setContextError("That context is already attached.");
      return;
    }
    if (contexts.length >= 8) {
      setContextError("Attach up to 8 context items per message.");
      return;
    }
    setContexts((current) => [...current, item]);
    setContextPicker(null);
    setContextSearch("");
  };

  const removeContext = (id: string) => {
    setContexts((current) => current.filter((item) => item.id !== id));
    setContextPreview(undefined);
  };

  const editContext = (item: ContextAttachment) => {
    setContextError("");
    setContextPreview(item.id);
    setEditingContextId(item.id);
    if (item.kind === "note") openNoteEditor(item);
    else if (item.kind !== "upload") {
      setContextSearch("");
      setContextPicker(item.kind);
    }
  };

  const addScenarioContext = (item: ContextScenario) =>
    addContext({
      id: contextId(),
      kind: "scenario",
      ref: item.key,
      label: item.title,
      value: item,
    });

  const addFeatureContext = (item: { module: string; file: string; title: string }) =>
    addContext({
      id: contextId(),
      kind: "feature",
      ref: item.file,
      label: item.title,
      value: item,
    });

  const addScenarioFlowContext = (item: { file: string; module: string; flow: string }) =>
    addContext({
      id: contextId(),
      kind: "scenario-flow",
      ref: JSON.stringify([item.module, item.file, item.flow]),
      label: item.flow,
    });

  const addFlowContext = (registryPath: string) => {
    addContext({
      id: contextId(),
      kind: "file",
      ref: registryPath,
      label: `Flow registry · ${registryPath.replace(/^e2e\/tests\/bdd\/features\//, "").replace(/\.flows\.md$/, "")}`,
    });
  };

  const saveNote = () => {
    if (!noteText.trim()) {
      setContextError("Add a short note before attaching it.");
      return;
    }
    const updated = contexts.find((item) => item.id === editingNote);
    const id = updated?.id ?? contextId();
    const item: ContextAttachment = {
      id,
      kind: "note",
      ref: id,
      label: noteTitle.trim() || "User note",
      title: noteTitle.trim() || "User note",
      text: noteText.trim(),
    };
    if (updated) setContexts((current) => current.map((entry) => (entry.id === updated.id ? item : entry)));
    else addContext(item);
    setEditingNote(undefined);
    setEditingContextId(undefined);
    setNoteTitle("");
    setNoteText("");
    setContextPicker(null);
    setContextPreview(id);
  };

  const openNoteEditor = (item?: ContextAttachment) => {
    setEditingNote(item?.id);
    setEditingContextId(item?.id);
    setNoteTitle(item?.title || "");
    setNoteText(item?.text || "");
    setContextPicker("note");
    setContextError("");
  };

  const { environment } = useRunEnvironment();

  const submit = async () => {
    if (
      !message.trim() ||
      sending ||
      selectingModel ||
      effortControl.loading ||
      readingFile ||
      reviewing ||
      !session ||
      connectionError ||
      !session.provider ||
      !session.model ||
      !drafts.some((draft) => draft.id === activeDraftId && draft.status === "active") ||
      session.busy ||
      draftRunStarting ||
      draftRun
    )
      return;
    setSending(true);
    followMessages.current = true;
    setError("");
    setPatch(undefined);
    setReviewDigest(undefined);
    setScenarioReview(undefined);
    setPreview([]);
    const sequence = ++requestNumber.current;
    try {
      const response = await agentFetch(`${endpoint}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          skill: selectedSkill,
          contexts,
          environment,
          variables: readAgentVariables(),
          effort,
          effortTarget: { provider: session.provider, model: session.model },
        }),
      });
      const result = (await response.json()) as Session & { error: string };
      if (!response.ok) throw new Error(result.error);
      applySnapshot(result, sequence);
      setMessage("");
      setContexts((items) => items.filter((item) => item.kind !== "upload"));
      setSelectedSkill(undefined);
      setSkillsOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send message.");
    } finally {
      setSending(false);
    }
  };

  const decideApproval = async (decision: "accept" | "decline") => {
    if (!session?.approvalRequest || sending) return;
    setSending(true);
    setError("");
    const sequence = ++requestNumber.current;
    try {
      const response = await agentFetch(`${endpoint}/approval`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId: session.approvalRequest.id, decision }),
      });
      const result = (await response.json()) as Session & { error: string };
      if (!response.ok) throw new Error(result.error);
      applySnapshot(result, sequence);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send decision.");
    } finally {
      setSending(false);
    }
  };

  const setAllowAll = async (allowAll: boolean) => {
    if (!session || sending) return;
    setSending(true);
    setError("");
    const sequence = ++requestNumber.current;
    try {
      const response = await agentFetch(`${endpoint}/approval-mode`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ allowAll }),
      });
      const result = (await response.json()) as Session & { error: string };
      if (!response.ok) throw new Error(result.error);
      applySnapshot(result, sequence);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not change approval mode.");
    } finally {
      setSending(false);
    }
  };

  const loadReview = useCallback(async () => {
    const sequence = ++reviewRequestNumber.current;
    setReviewing(true);
    setReviewNotice("");
    setError("");
    try {
      const response = await agentFetch(`${endpoint}/diff`, { cache: "no-store" });
      const result = (await response.json()) as {
        patch?: string;
        digest?: string;
        scenarioDigest?: string;
        branch?: string;
        baseCommit?: string;
        baseBranch?: string;
        scenarioApproved?: boolean;
        preview?: Array<DraftFeature>;
        error?: string;
      };
      if (!response.ok) throw new Error(result.error);
      if (sequence !== reviewRequestNumber.current) return;
      setSession(
        (current) =>
          current && {
            ...current,
            branch: result.branch,
            baseCommit: result.baseCommit || current.baseCommit,
            baseBranch: result.baseBranch || current.baseBranch,
          },
      );
      setPatch(result.patch || "No changes in this workspace.");
      setReviewDigest(result.patch ? result.digest : undefined);
      setScenarioReview({
        hasChanges: Boolean(result.scenarioDigest),
        approved: Boolean(result.scenarioApproved),
      });
      setPreview(result.preview ?? []);
    } catch (cause) {
      if (sequence !== reviewRequestNumber.current) return;
      setPatch(undefined);
      setReviewDigest(undefined);
      setScenarioReview(undefined);
      setPreview([]);
      setError(cause instanceof Error ? cause.message : "Could not load changes.");
    } finally {
      if (sequence === reviewRequestNumber.current) setReviewing(false);
    }
  }, []);

  const lastMessageId = session?.messages.at(-1)?.id;
  const sessionAvailable = Boolean(session);
  const draftRunning = Boolean(draftRun);
  // biome-ignore lint/correctness/useExhaustiveDependencies: Refresh the review when a new decision or turn appears.
  useEffect(() => {
    if (!activeDraftId || !sessionAvailable || session?.busy || connectionError || draftRunStarting || draftRunning) {
      ++reviewRequestNumber.current;
      setReviewing(false);
      return;
    }
    void loadReview();
    return () => {
      ++reviewRequestNumber.current;
    };
  }, [
    activeDraftId,
    sessionAvailable,
    session?.busy,
    lastMessageId,
    connectionError,
    draftRunStarting,
    draftRunning,
    loadReview,
  ]);

  const reviewDiff = async (force = false) => {
    if (reviewing || (sending && !force)) return;
    setView("changes");
    await loadReview();
  };

  const approveScenarios = async () => {
    if (!reviewDigest || sending) return;
    setSending(true);
    setError("");
    try {
      const response = await agentFetch(`${endpoint}/approve-scenarios`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ digest: reviewDigest }),
      });
      const result = (await response.json()) as Session & { error?: string };
      if (!response.ok) throw new Error(result.error);
      applySnapshot(result, ++requestNumber.current);
      setScenarioReview((current) => current && { ...current, approved: true });
    } catch (cause) {
      setReviewDigest(undefined);
      setScenarioReview(undefined);
      setError(
        `${cause instanceof Error ? cause.message : "Could not approve scenario changes."} Open Changes to review the latest version.`,
      );
    } finally {
      setSending(false);
    }
  };

  const resetChanges = async () => {
    if (!reviewDigest || sending) return;
    setSending(true);
    setError("");
    try {
      const response = await agentFetch(`${endpoint}/reset-changes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ digest: reviewDigest }),
      });
      const result = (await response.json()) as Session & { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not reset changes.");
      applySnapshot(result, ++requestNumber.current);
      setSending(false);
      await reviewDiff(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not reset changes.");
    } finally {
      setSending(false);
    }
  };

  const syncDraft = async () => {
    if (!reviewDigest || sending) return;
    setSending(true);
    setError("");
    try {
      const response = await agentFetch(`${endpoint}/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: commitMessage.trim() || "Sync draft with target branch",
          digest: reviewDigest,
        }),
      });
      const result = (await response.json()) as {
        status?: string;
        conflicts?: Array<string>;
        digest?: string;
        error?: string;
        sync?: { status?: string; conflicts?: Array<string> };
      };
      if (!response.ok) {
        if (result.sync?.conflicts)
          setSession((current) => current && { ...current, syncConflicts: result.sync?.conflicts });
        throw new Error(result.error || "Could not synchronize the workspace.");
      }
      const conflicts = result.conflicts || [];
      setSession((current) => current && { ...current, syncConflicts: conflicts });
      if (result.status === "conflicts") {
        setError(`Resolve target-branch conflicts in the workspace: ${conflicts.join(", ")}`);
        return;
      }
      setSending(false);
      await reviewDiff(true);
      setReviewNotice(
        result.status === "updated" || result.status === "merge-ready"
          ? "The workspace is synchronized. Review the updated changes before finalizing."
          : "The workspace is up to date with its target branch.",
      );
    } catch (cause) {
      const error = cause instanceof Error ? cause.message : "Could not synchronize the workspace.";
      setError(error);
    } finally {
      setSending(false);
    }
  };

  const finalize = async () => {
    if (!reviewDigest || !commitMessage.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      const response = await agentFetch(`${endpoint}/finalize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: commitMessage, digest: reviewDigest }),
      });
      const result = (await response.json()) as {
        pullRequest?: { url: string };
        session?: Session;
        error?: string;
        sync?: { status?: string; conflicts?: Array<string> };
      };
      if (!response.ok) {
        if (result.sync) {
          setSession((current) => current && { ...current, syncConflicts: result.sync?.conflicts });
          if (result.sync.status !== "conflicts") {
            setSending(false);
            await reviewDiff(true);
          }
        }
        throw new Error(result.error);
      }
      if (result.session) applySnapshot(result.session, ++requestNumber.current);
      const draftsResponse = await agentFetch(`${endpoint}/drafts`, { cache: "no-store" });
      const remainingDrafts = (await draftsResponse.json()) as Array<LocalDraft>;
      setDrafts(remainingDrafts);
      const nextDraft = remainingDrafts.find((draft) => draft.status === "active") || remainingDrafts[0];
      if (nextDraft) {
        setActiveDraftId(nextDraft.id);
        setDraftIdState(nextDraft.id);
        setSession(undefined);
      } else {
        setActiveDraftId("");
        setDraftIdState("");
        setSession(undefined);
      }
      setReviewDigest(undefined);
      setScenarioReview(undefined);
      setPreview([]);
      setCommitMessage("");
      setView("history");
      void loadPullRequests();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not finalize changes.");
    } finally {
      setSending(false);
    }
  };

  const submitAnswers = async () => {
    if (!session?.userRequest || sending) return;
    setSending(true);
    setError("");
    const sequence = ++requestNumber.current;
    try {
      const response = await agentFetch(`${endpoint}/answers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId: session.userRequest.id,
          answers: Object.fromEntries(
            session.userRequest.questions.map((question) => [
              question.id,
              combineAnswer(answers[question.id] ?? "", answerDetails[question.id] ?? ""),
            ]),
          ),
          environment,
          variables: readAgentVariables(),
        }),
      });
      const result = (await response.json()) as Session & { error: string };
      if (!response.ok) throw new Error(result.error);
      applySnapshot(result, sequence);
      setAnswers({});
      setAnswerDetails({});
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not send answer.");
    } finally {
      setSending(false);
    }
  };

  const reset = async () => {
    setSending(true);
    setError("");
    const sequence = ++requestNumber.current;
    try {
      const response = await agentFetch(`${endpoint}/reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!response.ok) throw new Error("Could not start a new conversation.");
      applySnapshot((await response.json()) as Session, sequence);
      setAnswers({});
      setAnswerDetails({});
      setConfirmReset(false);
      setView("chat");
      setMessage("");
      setSelectedSkill(undefined);
      {
        const selected = selectionAttachment(scenario, feature, group);
        setContexts(selected ? [selected] : []);
      }
      setContextPicker(null);
      setContextPreview(undefined);
      setEditingContextId(undefined);
      setPatch(undefined);
      setReviewDigest(undefined);
      setScenarioReview(undefined);
      setPreview([]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start a new conversation.");
    } finally {
      setSending(false);
    }
  };

  const cancel = async () => {
    setCancelling(true);
    setError("");
    const sequence = ++requestNumber.current;
    try {
      const response = await agentFetch(`${endpoint}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const result = (await response.json()) as Session & { error: string };
      if (!response.ok) throw new Error(result.error);
      applySnapshot(result, sequence);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not stop the agent.");
    } finally {
      setCancelling(false);
    }
  };

  const selectedDraft = drafts.find((draft) => draft.id === activeDraftId);
  const mood: QRexMood =
    connectionError || (Boolean(draftError) && !selectedDraft && !draftsLoading)
      ? "offline"
      : !session
        ? "connecting"
        : session.approvalRequest || session.userRequest
          ? "waiting"
          : session.busy || sending || reviewing
            ? "working"
            : message.trim()
              ? "listening"
              : "idle";
  const needsProvider = Boolean(session && !connectionError && (!session.provider || !session.model));
  const canShowReview = Boolean(
    session?.branch && !connectionError && !session.busy && !draftRunStarting && !draftRun && !reviewing,
  );
  const reviewBlocked = Boolean(
    (scenarioReview?.hasChanges && !scenarioReview.approved && !session?.allowAll) || session?.syncConflicts?.length,
  );
  const syncApprovalBlocked = Boolean(scenarioReview?.hasChanges && !scenarioReview.approved && !session?.allowAll);
  const statusLabel =
    selectedDraft?.status === "archived" && mood !== "offline"
      ? "Draft archived"
      : (draftRunStarting || draftRun) && mood !== "offline"
        ? "Draft run in progress"
        : needsProvider && mood !== "waiting" && mood !== "working" && mood !== "offline"
          ? "AI setup needed"
          : {
              offline: connectionError ? "Reconnecting" : "Unavailable",
              connecting: "Connecting",
              waiting: "Needs your input",
              working: reviewing ? "Loading changes" : "Working",
              listening: "Ready for your request",
              idle: "Ready",
            }[mood];
  const sendBlockedReason = sending
    ? "Sending your message…"
    : selectingModel
      ? "Checking model tool support…"
      : effortControl.loading
        ? "Loading model effort options…"
        : draftRunStarting || draftRun
          ? "Wait for the draft scenario run and evidence capture to finish."
          : draftsLoading && !selectedDraft
            ? "Loading local drafts…"
            : draftError && !selectedDraft
              ? "Retry preparing the workspace before chatting."
              : !selectedDraft
                ? "Preparing your workspace?"
                : selectedDraft.status === "archived"
                  ? "Workspace is unavailable."
                  : readingFile
                    ? "Reading the attached file…"
                    : reviewing
                      ? "Loading workspace changes…"
                      : !session || connectionError
                        ? "Connecting to Q-Rex…"
                        : session.busy
                          ? "The agent is working. Stop it before sending another message."
                          : !session.provider || !session.model
                            ? "Configure and select a tested provider model in Provider settings."
                            : !message.trim()
                              ? "Enter a message."
                              : undefined;
  return (
    <div ref={widgetDrag.ref} style={widgetDrag.style} className={home ? "agent-widget agent-home" : "agent-widget"}>
      {session?.explorationActive && <ExplorationPreview key={activeDraftId} />}
      {(open || home) && (
        <section id="agent-panel" className="agent-panel" aria-label="Q-Rex">
          <header className="agent-header" {...(!home ? widgetDrag.handleProps : {})}>
            <div className="agent-heading">
              <button
                className="agent-mascot-button"
                type="button"
                onClick={() => setWaves((count) => count + 1)}
                aria-label="Wave to Q-Rex"
                title="Wave to Q-Rex"
              >
                <span key={waves} className={waves ? "agent-mascot-wave" : undefined}>
                  <QRex mood={mood} />
                </span>
                {waves > 0 && (
                  <span className="agent-mascot-hello" aria-hidden="true">
                    Hi!
                  </span>
                )}
              </button>
              <span className="agent-sr-only" aria-live="polite">
                {waves > 0 && <span key={waves}>Q-Rex waves back!</span>}
              </span>
              <span className="agent-heading-copy">
                <strong>Q-Rex</strong>
                <span
                  role="status"
                  data-mood={mood}
                  className={mood === "offline" ? "agent-status offline" : "agent-status"}
                >
                  <i aria-hidden="true" />
                  {statusLabel}
                </span>
              </span>
            </div>
            <div className="agent-model-controls">
              {session?.provider && session.model && activeDraftId ? (
                <AgentModelSelect
                  key={activeDraftId}
                  draftId={activeDraftId}
                  provider={session.provider}
                  model={session.model}
                  disabled={
                    view === "settings" ||
                    connectionError ||
                    selectedDraft?.status !== "active" ||
                    Boolean(session.busy || sending || reviewing || draftRunStarting || draftRun)
                  }
                  onSelecting={setSelectingModel}
                  onSelected={(selection) => {
                    latestResponse.current = ++requestNumber.current;
                    setSession((current) => current && { ...current, ...selection });
                  }}
                />
              ) : (
                <AgentModelButton onClick={() => setView("settings")}>Configure AI provider</AgentModelButton>
              )}
              {session?.provider && session.model && (
                <AgentEffortSelect
                  control={effortControl}
                  disabled={Boolean(selectingModel || sending || session.busy)}
                />
              )}
            </div>
            <div className="agent-header-actions">
              {!home && (
                <button
                  type="button"
                  onClick={() => navigate("/")}
                  className="agent-expand"
                  aria-label="Open Q-Rex fullscreen"
                  title="Open Q-Rex fullscreen"
                >
                  <Icon name="arrows-diagonal" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                disabled={sending || reviewing || session?.busy || draftRunStarting || Boolean(draftRun)}
                className="agent-new-chat"
                aria-label="New chat"
                title="Start a new conversation"
              >
                <Icon name="plus" aria-hidden="true" /> <span>New chat</span>
              </button>
              {!home && (
                <button
                  type="button"
                  onClick={close}
                  className="agent-close"
                  aria-label="Close Q-Rex"
                  title="Close chat"
                >
                  <Icon name="x" aria-hidden="true" />
                </button>
              )}
            </div>
          </header>
          {confirmReset && (
            <div className="agent-reset" role="alert">
              <p>Start a new chat? The current conversation will be replaced. Its worktree and branch are retained.</p>
              <div>
                <button type="button" onClick={() => setConfirmReset(false)}>
                  Keep chat
                </button>
                <button type="button" disabled={sending} onClick={() => void reset()}>
                  Start new chat
                </button>
              </div>
            </div>
          )}
          {draftError && (
            <AgentAlert as="div" className="agent-draft-error">
              <span>{draftError}</span>
              <button type="button" disabled={draftsLoading} onClick={() => void loadDrafts()}>
                Retry
              </button>
            </AgentAlert>
          )}
          {selectedDraft?.status === "archived" && (
            <p className="agent-archive-note" role="status">
              This workspace was archived after 30 days without activity. Its local branch and worktree were kept.
            </p>
          )}
          <nav className="agent-tabs" aria-label="Agent workspace">
            <AgentWorkspaceTab current={view === "chat"} onSelect={() => setView("chat")}>
              Chat
            </AgentWorkspaceTab>
            <AgentWorkspaceTab
              current={view === "changes"}
              onSelect={() => {
                setView("changes");
                setError("");
                if (
                  session &&
                  !connectionError &&
                  !session.busy &&
                  !sending &&
                  !reviewing &&
                  !draftRunStarting &&
                  !draftRun
                )
                  void reviewDiff();
              }}
            >
              {reviewing ? "Loading..." : "Changes"}{" "}
              {reviewDigest && (
                <>
                  <span className="agent-change-dot" aria-hidden="true" />
                  <span className="agent-sr-only">Changes ready for review</span>
                </>
              )}
            </AgentWorkspaceTab>
            <AgentWorkspaceTab current={view === "history"} onSelect={() => setView("history")}>
              PR history
            </AgentWorkspaceTab>
            <AgentWorkspaceTab current={view === "settings"} onSelect={() => setView("settings")}>
              Provider
            </AgentWorkspaceTab>
          </nav>
          {view === "settings" && (
            <AgentSettings
              key={`${activeDraftId}:${session?.provider}:${session?.model}:${Boolean(selectedDraft && session && !connectionError && selectedDraft.status === "active")}`}
              available={Boolean(selectedDraft && session && !connectionError && selectedDraft.status === "active")}
              unavailableReason={
                connectionError
                  ? "Reconnect to the local API to manage provider settings."
                  : selectedDraft?.status === "archived"
                    ? "Workspace is unavailable."
                    : "Prepare the workspace to manage provider settings."
              }
              agentBusy={Boolean(session?.busy || sending || selectingModel || draftRunStarting || draftRun)}
              onSessionSaved={(saved) => {
                setSession((current) => current && { ...current, provider: saved.provider, model: saved.model });
              }}
            />
          )}
          {view === "history" && (
            <section className="agent-pr-history" aria-label="Pull request history" aria-busy={historyLoading}>
              <AgentReviewHeading
                title="Pull request history"
                description="Pull requests created in this browser's local preview."
              />
              {!historyLoading && !historyError && pullRequests.length > 0 && (
                <fieldset className="agent-history-filters">
                  <legend className="agent-sr-only">Filter pull requests by status</legend>
                  {(
                    [
                      ["all", "All", pullRequests.length],
                      ["open", "Open", historyCounts.open],
                      ["merged", "Merged", historyCounts.merged],
                      ["closed", "Closed", historyCounts.closed],
                    ] as const
                  ).map(([status, label, count]) => (
                    <button
                      type="button"
                      key={status}
                      aria-pressed={historyStatus === status}
                      onClick={() => setHistoryStatus(status)}
                    >
                      {label} <span>{count}</span>
                    </button>
                  ))}
                </fieldset>
              )}
              {historyLoading ? (
                <AgentReviewStatus>Loading pull requests…</AgentReviewStatus>
              ) : historyError ? (
                <AgentAlert>{historyError}</AgentAlert>
              ) : visiblePullRequests.length ? (
                <ul className="agent-pr-list">
                  {visiblePullRequests.map((pullRequest) => (
                    <li key={pullRequest.url}>
                      <div className="agent-pr-main">
                        <span className="agent-pr-number">PR #{pullRequest.number}</span>
                        <PullRequestLink url={pullRequest.url}>{pullRequest.title}</PullRequestLink>
                        <small>
                          <code>{pullRequest.branch}</code> → <code>{pullRequest.baseBranch}</code>
                        </small>
                        {formatHistoryDate(pullRequest.createdAt) && (
                          <small className="agent-pr-date">
                            Created{" "}
                            <time dateTime={pullRequest.createdAt}>{formatHistoryDate(pullRequest.createdAt)}</time>
                            {formatHistoryDate(pullRequest.mergedAt || pullRequest.closedAt) && (
                              <>
                                <span aria-hidden="true"> · </span>
                                {pullRequest.mergedAt ? "Merged" : "Closed"}{" "}
                                <time dateTime={pullRequest.mergedAt || pullRequest.closedAt}>
                                  {formatHistoryDate(pullRequest.mergedAt || pullRequest.closedAt)}
                                </time>
                              </>
                            )}
                          </small>
                        )}
                      </div>
                      <span className="agent-pr-status" data-status={pullRequest.status.toLowerCase()}>
                        {pullRequest.status.toLowerCase()}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : pullRequests.length ? (
                <AgentReviewStatus>No {historyStatus} pull requests in this history.</AgentReviewStatus>
              ) : (
                <AgentReviewStatus>
                  No pull requests yet. Create a pull request after reviewing changes to see it here. History belongs to
                  this browser's local preview identity.
                </AgentReviewStatus>
              )}
            </section>
          )}
          {view === "chat" && (
            <div
              className="agent-messages"
              ref={messagesRef}
              onScroll={(event) => {
                const el = event.currentTarget;
                followMessages.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
              }}
              aria-live="polite"
              aria-relevant="additions text"
            >
              {needsProvider && selectedDraft?.status === "active" && (
                <div
                  className={session?.messages.length ? "agent-readiness" : "agent-readiness agent-readiness-empty"}
                  role="status"
                >
                  {!session?.messages.length && <QRex mood={mood} large />}
                  <div>
                    <strong>Set up an AI provider to start chatting</strong>
                    <p>Save a provider key and choose a model for this chat.</p>
                  </div>
                  <button type="button" onClick={() => setView("settings")}>
                    Open provider settings
                  </button>
                </div>
              )}
              {!selectedDraft && !draftsLoading && !draftError && (
                <p className="agent-review-empty" role="status">
                  Preparing your workspace?
                </p>
              )}
              {draftsLoading && !selectedDraft && (
                <p className="agent-review-empty" role="status">
                  Loading local drafts…
                </p>
              )}
              {!session && !connectionError && selectedDraft && (
                <p className="agent-review-empty" role="status">
                  Connecting to the agent…
                </p>
              )}
              {session &&
                !session.messages.length &&
                !needsProvider &&
                !error &&
                !session.error &&
                !connectionError &&
                selectedDraft?.status === "active" &&
                !session.busy &&
                !session.userRequest &&
                !session.approvalRequest &&
                !draftRunStarting &&
                !draftRun && (
                  <div className="agent-welcome">
                    <QRex mood={mood} large />
                    <span className="agent-eyebrow">YOUR QA SIDEKICK</span>
                    <h2>Small arms. Big test coverage.</h2>
                    <p>I’m Q-Rex. Let’s explore, design, and improve your tests.</p>
                    <div className="agent-starters">
                      <AgentStarterButton
                        title="Understand & investigate"
                        description="Understand coverage and find gaps"
                        onSelect={() =>
                          selectPrompt(
                            scenario
                              ? "Explain this scenario and identify gaps in its coverage."
                              : "Help me understand our QA workflows and test coverage.",
                          )
                        }
                      />
                      <AgentStarterButton
                        title="Create a menu PRD"
                        description="Import a document or explore a module"
                        onSelect={() => selectPrompt("/write-prd Help me create or import a PRD for ")}
                      />
                      <AgentStarterButton
                        title="Design a scenario"
                        description="Draft a test for review"
                        onSelect={() => selectPrompt("/write-e2e-scenarios Help me draft scenarios for ")}
                      />
                      <AgentStarterButton
                        title="Work on test code"
                        description="Implement or repair a test"
                        onSelect={() => selectPrompt("/write-e2e-code Help me repair the implementation of ")}
                      />
                    </div>
                  </div>
                )}

              {groupAutomaticApprovals(session?.messages ?? []).map((group) =>
                group.kind ? (
                  <details className="agent-message agent-browser-approvals" key={group.messages[0].id}>
                    <summary>
                      {group.messages.length} {group.kind === "browser" ? "browser" : "flow review"}{" "}
                      {group.messages.length === 1 ? "decision" : "decisions"} automatically allowed
                    </summary>
                    {group.messages.map((item) => (
                      <p key={item.id}>{item.text}</p>
                    ))}
                  </details>
                ) : (
                  group.messages.map((item) => (
                    <div className={`agent-message ${item.role}`} key={item.id}>
                      <strong>
                        {item.role === "user" ? "You" : item.role === "tool" ? "HyperTest runner" : "Q-Rex"}
                      </strong>
                      {(item.skill || item.contexts?.length) && (
                        <div className="agent-message-contexts">
                          {item.skill && <span className="agent-message-skill">/{item.skill}</span>}
                          {item.contexts?.map((context) => (
                            <span key={context.id} title={context.source}>
                              {context.label}
                            </span>
                          ))}
                        </div>
                      )}
                      <p>{item.text}</p>
                    </div>
                  ))
                ),
              )}
              {session?.syncConflicts?.length ? (
                <section className="agent-message agent-sync-conflicts" role="alert">
                  <strong>Resolve the merge conflict first</strong>
                  <p>
                    Ask Q-Rex in chat to resolve the listed files. Review and approve scenario changes after the
                    workspace is synchronized.
                  </p>
                  <ul>
                    {session.syncConflicts.map((file) => (
                      <li key={file}>
                        <code>{file}</code>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {scenarioReview?.hasChanges &&
                !session?.syncConflicts?.length &&
                !scenarioReview.approved &&
                !session?.allowAll &&
                !session?.busy &&
                !session?.approvalRequest &&
                !session?.userRequest && (
                  <section
                    className="agent-message agent-scenario-request"
                    aria-label="Scenario review"
                    aria-live="polite"
                  >
                    <strong>Scenario review</strong>
                    <p>Review the scenario preview and the full diff in Changes before answering.</p>
                    <ul>
                      {preview.map((feature) => (
                        <li key={feature.file}>
                          <strong>{feature.file}</strong>
                          {feature.deleted
                            ? " ? deleted"
                            : feature.scenarios.map((draft) => (
                                <span key={draft.line}>
                                  {" "}
                                  ? {draft.id || "No ID"}: {draft.title} (line {draft.line})
                                </span>
                              ))}
                        </li>
                      ))}
                    </ul>
                    <p>Preview lists all scenarios in changed features; the diff identifies the changes.</p>
                    <div className="agent-scenario-actions">
                      <button type="button" disabled={reviewing || sending} onClick={() => void reviewDiff()}>
                        Open Changes
                      </button>
                    </div>
                    {!session?.allowAll && !scenarioReview.approved && (
                      <form
                        className="agent-form agent-questions"
                        onSubmit={(event) => {
                          event.preventDefault();
                          if (scenarioAnswer?.digest === reviewDigest && scenarioAnswer?.answer === "yes") {
                            void approveScenarios();
                          } else if (scenarioAnswer?.digest === reviewDigest && scenarioAnswer?.answer === "no") {
                            setDeclinedScenarioDigest(reviewDigest);
                          }
                        }}
                      >
                        <fieldset>
                          <legend>Do you approve the scenario changes shown in Changes?</legend>
                          <label>
                            <input
                              type="radio"
                              name="scenario-approval"
                              checked={scenarioAnswer?.digest === reviewDigest && scenarioAnswer?.answer === "yes"}
                              onChange={() =>
                                reviewDigest && setScenarioAnswer({ digest: reviewDigest, answer: "yes" })
                              }
                            />
                            Yes, approve these scenarios
                            <small>Applies to the current scenario version. Live-data approval is separate.</small>
                          </label>
                          <label>
                            <input
                              type="radio"
                              name="scenario-approval"
                              checked={scenarioAnswer?.digest === reviewDigest && scenarioAnswer?.answer === "no"}
                              onChange={() => reviewDigest && setScenarioAnswer({ digest: reviewDigest, answer: "no" })}
                            />
                            No, I want changes
                            <small>Tell Q-Rex what to change in the chat.</small>
                          </label>
                        </fieldset>
                        {declinedScenarioDigest === reviewDigest && scenarioAnswer?.answer === "no" ? (
                          <p role="status">Approval is pending. Describe the changes you want in the chat.</p>
                        ) : (
                          <button
                            type="submit"
                            disabled={
                              reviewing ||
                              sending ||
                              !reviewDigest ||
                              scenarioAnswer?.digest !== reviewDigest ||
                              !scenarioAnswer?.answer ||
                              Boolean(session?.syncConflicts?.length)
                            }
                          >
                            {sending ? "Submitting…" : "Submit answer"}
                          </button>
                        )}
                      </form>
                    )}
                  </section>
                )}
              {session?.busy && !session.userRequest && !session.approvalRequest && (
                <div className="agent-working" role="status">
                  <QRex mood="working" />
                  <div className="agent-working-copy">
                    <strong>
                      {session.activity?.phase || "Q-Rex is working"}
                      <span className="agent-working-dots" aria-hidden="true">
                        ...
                      </span>
                    </strong>
                    {session.activity?.lastAction && (
                      <span>
                        Last action: {session.activity.lastAction} · {session.activity.actions} actions
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
          {view === "changes" && (
            <section className="agent-diff" aria-label="Workspace changes" aria-busy={reviewing}>
              <AgentReviewHeading
                title="Review changes"
                description="Inspect the current changes before approving scenarios or creating a pull request."
              />
              {session?.branch && (
                <div className="agent-branch">
                  <div className="agent-branch-heading">
                    <span className="agent-branch-label">Local branch</span>
                    <code className="agent-branch-name">{session.branch}</code>
                  </div>
                  {(session.baseBranch || session.baseCommit) && (
                    <div className="agent-branch-meta">
                      {session.baseBranch && (
                        <span className="agent-branch-detail">
                          <span>Target</span>
                          <code>{session.baseBranch}</code>
                        </span>
                      )}
                      {session.baseCommit && (
                        <span className="agent-branch-detail">
                          <span>Based on</span>
                          <code>{session.baseCommit.slice(0, 7)}</code>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
              {reviewNotice && canShowReview && (
                <p className="agent-changes-notice" role="status">
                  {reviewNotice}
                </p>
              )}
              {canShowReview && reviewDigest && (
                <section className="agent-change-summary" aria-label="Change summary">
                  <div className="agent-change-metrics">
                    <span>
                      <strong>{patchSummary.files.length}</strong> {patchSummary.files.length === 1 ? "file" : "files"}
                    </span>
                    <span className="agent-change-added">+{patchSummary.additions} added</span>
                    <span className="agent-change-removed">−{patchSummary.deletions} removed</span>
                  </div>
                  {patchSummary.files.length > 0 && (
                    <details>
                      <summary>Files changed</summary>
                      <ul>
                        {patchSummary.files.map((file) => (
                          <li key={file}>
                            <code>{file}</code>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </section>
              )}
              {reviewing ? (
                <AgentReviewStatus>Loading workspace changes...</AgentReviewStatus>
              ) : !selectedDraft ? (
                <AgentReviewStatus>Prepare the workspace to review changes.</AgentReviewStatus>
              ) : connectionError || !session ? (
                <AgentReviewStatus>Connect to the local agent to load workspace changes.</AgentReviewStatus>
              ) : !session.branch ? (
                <AgentReviewStatus>
                  No changes yet. Ask Q-Rex to make changes, then return here to review them.
                </AgentReviewStatus>
              ) : session.busy || draftRunStarting || draftRun ? (
                <AgentReviewStatus>
                  Wait for the current work to finish, then reopen Changes to review the latest diff.
                </AgentReviewStatus>
              ) : error && !patch ? (
                <AgentReviewStatus>Changes could not be loaded. Reopen Changes to try again.</AgentReviewStatus>
              ) : !reviewDigest ? (
                <AgentReviewStatus>
                  No changes yet. Ask Q-Rex to work, then return here to review them.
                </AgentReviewStatus>
              ) : null}
              {session?.syncConflicts && session.syncConflicts.length > 0 && (
                <div className="agent-review-section agent-sync-conflicts" role="alert">
                  <h3>Resolve target-branch conflicts</h3>
                  <p>Ask the Agent to resolve these files, or resolve them in the local worktree, then sync again.</p>
                  <ul>
                    {session.syncConflicts.map((file) => (
                      <li key={file}>
                        <code>{file}</code>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {canShowReview && scenarioReview?.hasChanges && !session?.syncConflicts?.length && (
                <div className="agent-review-section agent-scenario-review">
                  <h3>Scenario approval</h3>
                  {session?.allowAll ? (
                    <p>Allow all is enabled. Scenario changes can proceed without manual approval.</p>
                  ) : scenarioReview.approved ? (
                    <p>Approved for the current scenario version. Changes to it will require another review.</p>
                  ) : (
                    <>
                      <p>
                        Review the scenario preview and file changes below, then approve this version before
                        implementation or submission.
                      </p>
                      <AgentWorkspaceButton type="button" disabled={sending} onClick={() => setView("chat")}>
                        Answer in Chat
                      </AgentWorkspaceButton>
                    </>
                  )}
                </div>
              )}
              {canShowReview && preview.length > 0 && (
                <details className="agent-scenario-preview" open>
                  <summary>
                    Scenario preview{" "}
                    <span>
                      {preview.length} {preview.length === 1 ? "feature" : "features"}
                    </span>
                  </summary>
                  <p>Shows every scenario in changed features, including unchanged scenarios.</p>
                  {preview.map((feature) => (
                    <div className="agent-preview-feature" key={feature.file}>
                      <strong>{feature.file}</strong>
                      {feature.deleted ? (
                        <p>Feature deleted</p>
                      ) : (
                        feature.scenarios.map((draft) => (
                          <div className="agent-preview-scenario" key={draft.line}>
                            <p>
                              {draft.id || "No ID"}: {draft.title} (line {draft.line})
                            </p>
                            <pre>{draft.steps.join("\n")}</pre>
                          </div>
                        ))
                      )}
                    </div>
                  ))}
                </details>
              )}
              {canShowReview && reviewDigest && (
                <details className="agent-review-section">
                  <summary>Review file changes (diff)</summary>
                  <p className="agent-diff-help">
                    Lines starting with + were added; lines starting with − were removed.
                  </p>
                  <pre className="agent-patch">
                    {patch?.split("\n").map((line, index) => (
                      <span
                        className={
                          line.startsWith("+") && !line.startsWith("+++")
                            ? "addition"
                            : line.startsWith("-") && !line.startsWith("---")
                              ? "deletion"
                              : line.startsWith("@@")
                                ? "hunk"
                                : undefined
                        }
                        key={String(index)}
                      >
                        {`${line}\n`}
                      </span>
                    ))}
                  </pre>
                </details>
              )}
              {canShowReview && reviewDigest && (
                <form
                  className="agent-commit"
                  onSubmit={(event) => {
                    event.preventDefault();
                    setReviewConfirmation("finalize");
                  }}
                >
                  <div className="agent-section-heading">
                    <h3>Create a pull request</h3>
                    <span>
                      Changes are synchronized with the target when you create the PR. If synchronization changes the
                      changes, review them again before retrying.
                    </span>
                  </div>
                  <label htmlFor="agent-commit-message">Pull request title</label>
                  <TextInput
                    id="agent-commit-message"
                    value={commitMessage}
                    onValueChange={setCommitMessage}
                    maxLength={200}
                    placeholder="e.g. Add checkout validation scenarios"
                  />
                  <p>
                    Check the conversation for test results. Creating a PR does not mean tests passed. The PR uses the
                    GitHub CLI account on this computer and appears in PR history.
                  </p>
                  {syncApprovalBlocked && (
                    <p className="agent-sync-approval-hint" role="status">
                      Review the scenario changes and answer the approval question in Chat before syncing.
                    </p>
                  )}
                  <AgentWorkspaceButton
                    type="button"
                    disabled={sending || draftRunStarting || Boolean(draftRun) || !reviewDigest || syncApprovalBlocked}
                    onClick={() => void syncDraft()}
                  >
                    {sending ? "Syncing…" : "Sync now (optional)"}
                  </AgentWorkspaceButton>
                  <AgentWorkspaceButton
                    type="submit"
                    disabled={
                      sending ||
                      draftRunStarting ||
                      Boolean(draftRun) ||
                      !reviewDigest ||
                      !commitMessage.trim() ||
                      reviewBlocked
                    }
                  >
                    Create pull request
                  </AgentWorkspaceButton>
                </form>
              )}
              {canShowReview && reviewDigest && (
                <section className="agent-review-section agent-delete-draft-section">
                  <h3>Delete changes</h3>
                  <p>
                    Remove the reviewed changes and local branch. Your chat stays available, and a new branch will be
                    created when the workspace has changes again.
                  </p>
                  <button type="button" disabled={sending} onClick={() => setReviewConfirmation("reset")}>
                    Delete changes
                  </button>
                </section>
              )}
            </section>
          )}
          {session?.canCancel && (
            <div
              className="agent-stop-bar"
              data-state={
                cancelling ? "stopping" : session.userRequest || session.approvalRequest ? "waiting" : "working"
              }
            >
              <div className="agent-stop-status" role="status">
                <span className="agent-stop-indicator" aria-hidden="true" />
                <span>
                  {cancelling
                    ? "Stopping Q-Rex…"
                    : session.userRequest || session.approvalRequest
                      ? "Needs your response"
                      : "Working on your request"}
                </span>
              </div>
              <button type="button" onClick={() => void cancel()} disabled={cancelling}>
                <span className="agent-stop-icon" aria-hidden="true" />
                {cancelling ? "Stopping…" : "Stop agent"}
              </button>
            </div>
          )}
          {view !== "history" && (error || session?.error || connectionError) && (
            <AgentAlert>
              {error || session?.error || "Cannot connect to the local Hypertest API. Retrying..."}
            </AgentAlert>
          )}
          {view !== "chat" && session?.approvalRequest && (
            <div className="agent-form agent-approval">
              <p>Q-Rex is waiting for your decision in Chat.</p>
              <button type="button" onClick={() => setView("chat")}>
                Go to Chat
              </button>
            </div>
          )}
          {view === "chat" && session?.approvalRequest ? (
            <fieldset className="agent-form agent-approval">
              <legend>
                {session.approvalRequest.kind === "data-safety"
                  ? "Live data-safety approval"
                  : session.approvalRequest.kind === "prd-review"
                    ? "PRD review"
                    : session.approvalRequest.kind === "flow-review"
                      ? "Confirm business flows"
                      : session.approvalRequest.kind === "command"
                        ? "Command permission"
                        : "File permission"}
              </legend>
              {session.approvalRequest.reason && <p>{session.approvalRequest.reason}</p>}
              {session.approvalRequest.command && <pre>{session.approvalRequest.command}</pre>}
              <label>
                <input
                  type="checkbox"
                  checked={Boolean(session.allowAll)}
                  disabled={sending}
                  onChange={(event) => void setAllowAll(event.target.checked)}
                />{" "}
                Allow all agent approvals for this session
              </label>
              <p>
                Automatically allows PRD, flow, scenario and live-data actions, including changes to the selected
                environment. Turns off when the API restarts or the chat resets.
              </p>
              <div>
                <button type="button" disabled={sending} onClick={() => void decideApproval("decline")}>
                  Decline
                </button>{" "}
                <button type="button" disabled={sending} onClick={() => void decideApproval("accept")}>
                  {session.approvalRequest.kind === "data-safety"
                    ? "Approve this action"
                    : session.approvalRequest.kind === "prd-review"
                      ? "Approve this PRD version"
                      : session.approvalRequest.kind === "flow-review"
                        ? "Confirm these flows"
                        : "Allow"}
                </button>
              </div>
            </fieldset>
          ) : view === "chat" && session?.userRequest ? (
            <form
              className="agent-form agent-questions"
              onSubmit={(event) => {
                event.preventDefault();
                void submitAnswers();
              }}
            >
              {session.userRequest.questions.map((question) => (
                <fieldset key={question.id}>
                  <legend>{question.question}</legend>
                  {!question.isSecret &&
                    question.options?.map((option) => (
                      <label key={option.label}>
                        <input
                          type="radio"
                          name={question.id}
                          checked={answers[question.id] === option.label}
                          onChange={() => setAnswers((current) => ({ ...current, [question.id]: option.label }))}
                        />
                        {option.label}
                        <small>
                          {option.recommended ? "Recommended. " : ""}
                          {option.description}
                        </small>
                      </label>
                    ))}
                  {!question.isSecret && question.options?.some((option) => option.label === answers[question.id]) && (
                    <button type="button" onClick={() => setAnswers((current) => ({ ...current, [question.id]: "" }))}>
                      Clear selection
                    </button>
                  )}
                  {question.isSecret ? (
                    <div className="agent-secret-answer">
                      <p>
                        Secret values are never sent to Q-Rex. Add this value in HyperTest Variables, then continue
                        without sharing it.
                      </p>
                      <button
                        type="button"
                        onClick={() => setAnswers((current) => ({ ...current, [question.id]: "withheld" }))}
                      >
                        Continue without sharing secret
                      </button>
                    </div>
                  ) : (
                    <TextInput
                      aria-label={`Your answer: ${question.question}`}
                      type="text"
                      placeholder={question.options?.length ? "Add details or type your answer" : "Type your answer"}
                      value={answerDetails[question.id] ?? ""}
                      onValueChange={(value) => setAnswerDetails((current) => ({ ...current, [question.id]: value }))}
                    />
                  )}
                </fieldset>
              ))}
              <button
                type="submit"
                disabled={
                  sending ||
                  session.userRequest.questions.some(
                    (question) => !combineAnswer(answers[question.id] ?? "", answerDetails[question.id] ?? ""),
                  )
                }
              >
                Send answers
              </button>
            </form>
          ) : view === "chat" && !needsProvider ? (
            <form
              className="agent-form agent-composer"
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <label className="agent-sr-only" htmlFor="agent-message">
                Message Q-Rex
              </label>
              <fieldset className="agent-composer-context" ref={contextRef}>
                <legend className="agent-sr-only">Message context</legend>
                <div className="agent-context-chips">
                  {selectedSkill && (
                    <span className="agent-skill-chip">
                      <span>Skill</span>
                      <strong>/{selectedSkill}</strong>
                      <button
                        type="button"
                        aria-label="Clear selected skill"
                        onClick={() => setSelectedSkill(undefined)}
                      >
                        ×
                      </button>
                    </span>
                  )}
                  {contexts.map((item) => (
                    <span className="agent-context-chip" key={item.id}>
                      <button
                        type="button"
                        className="agent-context-chip-main"
                        onClick={() => setContextPreview(contextPreview === item.id ? undefined : item.id)}
                      >
                        <span className="agent-context-kind">
                          {item.kind === "feature" ? "menu" : item.kind === "upload" ? "file" : item.kind}
                        </span>
                        <span className="agent-context-chip-label">{contextDisplayLabel(item)}</span>
                      </button>
                      {item.kind === "note" && (
                        <button
                          type="button"
                          className="agent-context-chip-action"
                          aria-label={`Edit ${item.label}`}
                          onClick={() => editContext(item)}
                        >
                          Edit
                        </button>
                      )}
                      <button
                        type="button"
                        className="agent-context-chip-remove"
                        aria-label={`Remove ${item.label}`}
                        onClick={() => removeContext(item.id)}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <button
                    type="button"
                    className="agent-context-add agent-attach-button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach an image, document or spreadsheet"
                    disabled={readingFile || contexts.length >= 8}
                  >
                    <Icon name="paperclip" aria-hidden="true" /> {readingFile ? "Adding file..." : "Attach file"}
                  </button>
                  <input
                    ref={fileInputRef}
                    className="agent-sr-only"
                    type="file"
                    tabIndex={-1}
                    aria-hidden="true"
                    accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.docx,.xlsx,.txt,.md,.csv,.json,.xml,.yaml,.yml,.feature,.ts,.tsx,.js,.mjs,.log"
                    onChange={async (event) => {
                      const file = event.currentTarget.files?.[0];
                      event.currentTarget.value = "";
                      if (!file) return;
                      const extension = file.name.toLowerCase().match(/\.[^.]+$/)?.[0];
                      const allowed = [
                        ".png",
                        ".jpg",
                        ".jpeg",
                        ".webp",
                        ".gif",
                        ".pdf",
                        ".docx",
                        ".xlsx",
                        ".txt",
                        ".md",
                        ".csv",
                        ".json",
                        ".xml",
                        ".yaml",
                        ".yml",
                        ".feature",
                        ".ts",
                        ".tsx",
                        ".js",
                        ".mjs",
                        ".log",
                      ];
                      const total = contexts.reduce((sum, item) => sum + (item.size || 0), 0);
                      if (!extension || !allowed.includes(extension)) {
                        setContextError("This file type is not supported. Use an image, PDF, DOCX, XLSX or text file.");
                        return;
                      }
                      if (!file.size || total + file.size > 10_000_000 || file.name.length > 180) {
                        setContextError(
                          "Choose a non-empty file with a name up to 180 characters; attachments can total up to 10 MB.",
                        );
                        return;
                      }
                      setReadingFile(true);
                      try {
                        const dataUrl = await new Promise<string>((resolve, reject) => {
                          const reader = new FileReader();
                          reader.onload = () =>
                            typeof reader.result === "string"
                              ? resolve(reader.result)
                              : reject(new Error("Could not read file."));
                          reader.onerror = () => reject(new Error("Could not read file."));
                          reader.readAsDataURL(file);
                        });
                        setContexts((items) => [
                          ...items,
                          {
                            id: contextId(),
                            kind: "upload",
                            ref: file.name,
                            label: file.name,
                            title: file.name,
                            data: dataUrl.split(",")[1],
                            mime: file.type,
                            size: file.size,
                          },
                        ]);
                        setContextError("");
                      } catch (cause) {
                        setContextError(cause instanceof Error ? cause.message : "Could not read file.");
                      } finally {
                        setReadingFile(false);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="agent-context-add"
                    onClick={() => {
                      setContextError("");
                      setSkillsOpen(false);
                      setContextPicker(contextPicker === "menu" ? null : "menu");
                      setContextSearch("");
                    }}
                    aria-expanded={contextPicker !== null}
                  >
                    + Add context <span>{contexts.length}/8</span>
                  </button>
                  {contexts.length > 0 && (
                    <button
                      type="button"
                      className="agent-context-clear"
                      onClick={() => {
                        setContexts([]);
                        setContextPreview(undefined);
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>
                {contextPreview &&
                  (() => {
                    const item = contexts.find((candidate) => candidate.id === contextPreview);
                    if (!item) return null;
                    return (
                      <div className="agent-context-preview">
                        <div>
                          <strong>{contextDisplayLabel(item)}</strong>
                          <button
                            type="button"
                            onClick={() => setContextPreview(undefined)}
                            aria-label="Close context details"
                          >
                            ×
                          </button>
                        </div>
                        {!["feature", "scenario-flow", "scenario"].includes(item.kind) && (
                          <small>
                            {item.kind === "note"
                              ? "Custom note"
                              : item.kind === "upload"
                                ? "Attachment | sent with your next message"
                                : item.ref}
                          </small>
                        )}
                        {item.kind === "upload" ? (
                          <div className="agent-file-details">
                            {item.mime?.startsWith("image/") && item.data && (
                              <img src={`data:${item.mime};base64,${item.data}`} alt={`Preview of ${item.label}`} />
                            )}
                            <span>
                              {item.size ? `${(item.size / 1000).toFixed(1)} KB` : "File ready"} | Ready to send
                            </span>
                          </div>
                        ) : item.kind === "note" ? (
                          <p>{item.text}</p>
                        ) : (
                          <p>Source content is loaded from the selected QA workspace when you send this message.</p>
                        )}
                        {item.kind !== "run" && item.kind !== "upload" && (
                          <AgentContextAction onSelect={() => editContext(item)}>Change context</AgentContextAction>
                        )}
                        <AgentContextAction onSelect={() => removeContext(item.id)}>Remove</AgentContextAction>
                      </div>
                    );
                  })()}
                {contextPicker && (
                  <section className="agent-context-picker" aria-label="Add context to message">
                    <div className="agent-context-picker-heading">
                      <strong>
                        {contextPicker === "menu"
                          ? "Add context"
                          : contextPicker === "note"
                            ? editingNote
                              ? "Edit note"
                              : "Add a note"
                            : `Add ${contextPicker === "feature" ? "menu" : contextPicker === "file" ? "source file" : contextPicker === "scenario-flow" ? "flow" : contextPicker}`}
                      </strong>
                      <button
                        type="button"
                        onClick={() => {
                          setContextPicker(null);
                          setEditingContextId(undefined);
                          setEditingNote(undefined);
                        }}
                        aria-label="Close context picker"
                      >
                        ×
                      </button>
                    </div>
                    {contextPicker === "menu" ? (
                      <div className="agent-context-options">
                        <button type="button" onClick={() => setContextPicker("feature")}>
                          Menu
                        </button>
                        {!home && (
                          <>
                            <button type="button" onClick={() => setContextPicker("scenario-flow")}>
                              Flow
                            </button>
                            <button type="button" onClick={() => setContextPicker("scenario")}>
                              Scenario
                            </button>
                          </>
                        )}
                      </div>
                    ) : contextPicker === "note" ? (
                      <div className="agent-context-note-form">
                        <label htmlFor="agent-note-title">
                          Label
                          <TextInput
                            id="agent-note-title"
                            value={noteTitle}
                            maxLength={80}
                            placeholder="Acceptance criteria"
                            onValueChange={setNoteTitle}
                          />
                        </label>
                        <label htmlFor="agent-note-text">
                          Note
                          <TextAreaInput
                            id="agent-note-text"
                            value={noteText}
                            maxLength={4000}
                            rows={3}
                            placeholder="Add only context relevant to this QA task."
                            onValueChange={setNoteText}
                          />
                        </label>
                        <small>Do not put passwords, tokens, or credentials in a note.</small>
                        <button type="button" onClick={saveNote}>
                          {editingNote ? "Save changes" : "Attach note"}
                        </button>
                      </div>
                    ) : contextPicker === "scenario" ? (
                      <>
                        <AgentContextSearch
                          value={contextSearch}
                          placeholder="Search scenarios"
                          label="Search scenarios to attach"
                          maxLength={160}
                          onChange={setContextSearch}
                        />
                        <AgentContextResults>
                          {scenarioOptions.map((item) => (
                            <AgentContextOption
                              key={item.key}
                              title={item.title}
                              description={item.feature || displayLabel(item.module)}
                              onSelect={() => addScenarioContext(item)}
                            />
                          ))}
                          {scenarioOptions.length === 0 && <p>No matching scenarios.</p>}
                        </AgentContextResults>
                      </>
                    ) : contextPicker === "feature" ? (
                      <>
                        <AgentContextSearch
                          value={contextSearch}
                          placeholder="Search menus"
                          label="Search menus to attach"
                          maxLength={160}
                          onChange={setContextSearch}
                        />
                        <AgentContextResults>
                          {featureOptions
                            .filter((item) => !selectedContextRefs.has(`feature:${item.file}`))
                            .filter((item) =>
                              `${item.module} ${item.title} ${item.file}`
                                .toLowerCase()
                                .includes(contextSearch.trim().toLowerCase()),
                            )
                            .slice(0, 30)
                            .map((item) => (
                              <AgentContextOption
                                key={item.file}
                                title={item.title}
                                description={displayLabel(item.module)}
                                onSelect={() => addFeatureContext(item)}
                              />
                            ))}
                        </AgentContextResults>
                      </>
                    ) : contextPicker === "scenario-flow" ? (
                      <>
                        <AgentContextSearch
                          value={contextSearch}
                          placeholder="Search flows"
                          label="Search flows to attach"
                          maxLength={160}
                          onChange={setContextSearch}
                        />
                        <AgentContextResults>
                          {flowOptions
                            .filter(
                              (item) =>
                                !selectedContextRefs.has(
                                  `scenario-flow:${JSON.stringify([item.module, item.file, item.flow])}`,
                                ),
                            )
                            .filter((item) =>
                              `${item.flow} ${item.feature} ${item.module}`
                                .toLowerCase()
                                .includes(contextSearch.trim().toLowerCase()),
                            )
                            .slice(0, 30)
                            .map((item) => (
                              <AgentContextOption
                                key={JSON.stringify([item.module, item.file, item.flow])}
                                title={item.flow}
                                description={item.feature}
                                onSelect={() => addScenarioFlowContext(item)}
                              />
                            ))}
                          {flowOptions.every((item) =>
                            selectedContextRefs.has(
                              `scenario-flow:${JSON.stringify([item.module, item.file, item.flow])}`,
                            ),
                          ) && <p>No flows available.</p>}
                        </AgentContextResults>
                      </>
                    ) : contextPicker === "flow" ? (
                      <>
                        <AgentContextSearch
                          value={contextSearch}
                          placeholder="Search flow registries by menu"
                          label="Search flow registries"
                          onChange={setContextSearch}
                        />
                        <AgentContextResults>
                          {contextFiles
                            .filter((path) => path.endsWith(".flows.md"))
                            .map((path) => (
                              <AgentContextOption
                                key={path}
                                title={path}
                                description="Flow inventory and review state"
                                onSelect={() => addFlowContext(path)}
                              />
                            ))}
                          {contextLoading && <p>Searching flow registries...</p>}
                          {contextSearch.trim().length < 2 && (
                            <p>Type at least 2 characters to search flow registries.</p>
                          )}
                          {!contextLoading &&
                            !contextError &&
                            contextSearch.trim().length >= 2 &&
                            contextFiles.filter((path) => path.endsWith(".flows.md")).length === 0 && (
                              <p>No flow registry found for that search.</p>
                            )}
                        </AgentContextResults>
                      </>
                    ) : contextPicker === "file" ? (
                      <>
                        <AgentContextSearch
                          value={contextSearch}
                          placeholder="Search project source files"
                          label="Search source files to attach"
                          onChange={setContextSearch}
                        />
                        <AgentContextResults>
                          {contextFiles.map((path) => (
                            <AgentContextOption
                              key={path}
                              title={path.split("/").at(-1)}
                              description={path}
                              onSelect={() => addContext({ id: contextId(), kind: "file", ref: path, label: path })}
                            />
                          ))}
                          {contextLoading && <p>Searching project sources...</p>}
                          {contextSearch.trim().length < 2 && (
                            <p>Type at least 2 characters to search safe project sources.</p>
                          )}
                          {!contextLoading &&
                            !contextError &&
                            contextSearch.trim().length >= 2 &&
                            contextFiles.length === 0 && <p>No matching source files.</p>}
                        </AgentContextResults>
                      </>
                    ) : (
                      <AgentContextResults>
                        {latestRun?.done && (
                          <AgentContextOption
                            title={
                              <>
                                {latestRun.status} · {latestRun.scenarioId}
                              </>
                            }
                            description={latestRun.target}
                            onSelect={() =>
                              addContext({
                                id: contextId(),
                                kind: "run",
                                ref: latestRun.id,
                                label: `Run result · ${latestRun.scenarioId} · ${latestRun.status}`,
                              })
                            }
                          />
                        )}
                        {!latestRun?.done && <p>No completed run is available to attach.</p>}
                      </AgentContextResults>
                    )}
                    {contextError && <AgentContextError>{contextError}</AgentContextError>}
                  </section>
                )}
                {contextError && !contextPicker && <AgentContextError>{contextError}</AgentContextError>}
              </fieldset>
              <TextAreaInput
                id="agent-message"
                className="agent-message-input"
                ref={composerRef}
                value={message}
                aria-describedby="agent-message-hint"
                onValueChange={setMessage}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                  if (event.ctrlKey || event.metaKey) {
                    event.preventDefault();
                    const input = event.currentTarget;
                    const start = input.selectionStart;
                    const end = input.selectionEnd;
                    const next = `${message.slice(0, start)}\n${message.slice(end)}`;
                    if (next.length > 8000) return;
                    setMessage(next);
                    requestAnimationFrame(() => input.setSelectionRange(start + 1, start + 1));
                  } else if (!event.shiftKey && !event.altKey) {
                    event.preventDefault();
                    void submit();
                  }
                }}
                placeholder={scenario ? "Ask about this scenario..." : "Ask a question or describe a testing task..."}
                rows={2}
                maxLength={8000}
              />
              <div className="agent-composer-toolbar">
                <button
                  className="agent-skill-button"
                  type="button"
                  onClick={() => {
                    setContextPicker(null);
                    setSkillsOpen(!skillsOpen);
                  }}
                  title="Choose a QA skill"
                  aria-expanded={skillsOpen}
                >
                  / <span>Skills</span>
                </button>
                {skillsOpen && (
                  <fieldset className="agent-commands">
                    <legend className="agent-sr-only">Available QA skills</legend>
                    {commands.map((command) => (
                      <button
                        type="button"
                        key={command.name}
                        onClick={() => {
                          setSelectedSkill(command.name);
                          setSkillsOpen(false);
                        }}
                      >
                        <strong>/{command.name}</strong>
                        <small>{command.description}</small>
                      </button>
                    ))}
                  </fieldset>
                )}
                <span
                  className={
                    sendBlockedReason && sendBlockedReason !== "Enter a message."
                      ? "agent-keyboard-hint agent-send-reason"
                      : "agent-keyboard-hint"
                  }
                  id="agent-message-hint"
                >
                  {sendBlockedReason === "Enter a message."
                    ? "Enter to send · Shift + Enter for a new line"
                    : sendBlockedReason || "Enter to send · Shift + Enter for a new line"}
                </span>
                <button type="submit" disabled={Boolean(sendBlockedReason)} title={sendBlockedReason}>
                  {sending ? "Sending..." : "Send"} <span aria-hidden="true">&#8593;</span>
                </button>
              </div>
            </form>
          ) : null}
        </section>
      )}
      {reviewConfirmation && (
        <Modal
          className="prd-confirm-dialog agent-confirm-dialog"
          labelledBy="agent-confirm-title"
          onClose={() => setReviewConfirmation(undefined)}
        >
          <h2 id="agent-confirm-title">
            {reviewConfirmation === "reset" ? "Delete changes?" : "Create pull request?"}
          </h2>
          <p>
            {reviewConfirmation === "reset"
              ? "This removes all reviewed changes and the local branch. Your chat stays available. You can create a new branch when the workspace has changes again. This cannot be undone."
              : "The reviewed changes will be finalized and submitted as a pull request using the GitHub CLI account on this computer."}
          </p>
          <div className="prd-confirm-actions">
            <button
              type="button"
              className="prd-action-button"
              disabled={sending}
              onClick={() => setReviewConfirmation(undefined)}
            >
              {reviewConfirmation === "reset" ? "Keep changes" : "Cancel"}
            </button>
            <button
              type="button"
              className="prd-delete-button"
              disabled={sending}
              onClick={() => {
                const action = reviewConfirmation;
                setReviewConfirmation(undefined);
                if (action === "reset") void resetChanges();
                else void finalize();
              }}
            >
              {reviewConfirmation === "reset" ? "Delete changes" : "Create pull request"}
            </button>
          </div>
        </Modal>
      )}
      {!home && (
        <button
          ref={toggleRef}
          className={open ? "agent-toggle is-open" : "agent-toggle"}
          type="button"
          onClick={() => setOpen(!open)}
          onKeyDown={widgetDrag.onKeyDown}
          {...widgetDrag.handleProps}
          aria-expanded={open}
          aria-controls="agent-panel"
        >
          <span className="agent-toggle-avatar" aria-hidden="true">
            <QRex mood={mood} />
          </span>
          <span className="agent-toggle-copy">
            <strong>{open ? "Minimize chat" : "Chat with Q-Rex"}</strong>
            <span className="agent-toggle-status" data-mood={mood}>
              <i aria-hidden="true" /> {statusLabel}
            </span>
          </span>
          <span className="agent-toggle-arrow" aria-hidden="true">
            {open ? "↓" : "↗"}
          </span>
        </button>
      )}
    </div>
  );
}
