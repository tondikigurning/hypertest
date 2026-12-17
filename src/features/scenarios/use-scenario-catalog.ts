import { useEffect, useRef, useState } from "react";
import type { Scenario } from "./scenario";

const catalogApi = "/api/scenarios";
const catalogSnapshot = "/api/scenarios/snapshot";

async function readCatalog(response: Response | null): Promise<Array<Scenario> | null> {
  if (!response?.ok || !response.headers.get("content-type")?.includes("application/json")) return null;
  try {
    const catalog: unknown = await response.json();
    return Array.isArray(catalog) ? (catalog as Array<Scenario>) : null;
  } catch {
    return null;
  }
}

/** Load the snapshot when the development API is unavailable; refresh after each completed run. */
export function useScenarioCatalog(completedRunId: string | undefined, environment: string) {
  const [scenarios, setScenarios] = useState<Array<Scenario>>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const revision = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const currentRevision = ++revision.current;
    setScenarios([]);
    setError("");
    setLoading(true);
    const load = async () => {
      let response = environment
        ? await fetch(`${catalogApi}?${new URLSearchParams({ environment })}`, { signal: controller.signal }).catch(
            () => null,
          )
        : null;
      const usingSnapshot = !response || response.status >= 500;
      if (usingSnapshot) {
        response = await fetch(catalogSnapshot, { signal: controller.signal }).catch(() => null);
      }
      let catalog = await readCatalog(response);
      if (!catalog) throw new Error("Could not load the scenario catalog.");
      if (!environment || usingSnapshot)
        catalog = catalog.map((scenario) => ({
          ...scenario,
          status: "",
          lastRun: "",
          duration: "",
          evidenceUrl: "",
          examples: [],
        }));
      if (controller.signal.aborted || revision.current !== currentRevision) return;
      setScenarios(catalog);
    };
    load()
      .catch(() => {
        if (!controller.signal.aborted) setError("Could not load scenarios. Please try again later.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [environment]);

  useEffect(() => {
    if (!completedRunId || loading) return;
    const controller = new AbortController();
    const currentRevision = ++revision.current;
    const refresh = async () => {
      try {
        const response = await fetch(`${catalogApi}?${new URLSearchParams({ environment })}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return;
        const catalog: Array<Scenario> = await response.json();
        if (!controller.signal.aborted && revision.current === currentRevision) setScenarios(catalog);
      } catch {
        // The local API is unavailable in static builds.
      }
    };
    void refresh();
    return () => controller.abort();
  }, [completedRunId, loading, environment]);

  useEffect(() => {
    if (!environment || loading) return;
    const controller = new AbortController();
    const refresh = async () => {
      const currentRevision = ++revision.current;
      try {
        const response = await fetch(`${catalogApi}?${new URLSearchParams({ environment })}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const catalog = await readCatalog(response);
        if (catalog && !controller.signal.aborted && revision.current === currentRevision) setScenarios(catalog);
      } catch {
        /* Keep the last available catalog. */
      }
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 10000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [environment, loading]);

  const setAppBug = async (scenario: Scenario, flagged: boolean) => {
    const response = await fetch(`${catalogApi}/app-bug`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scenarioId: scenario.id, file: scenario.file, flagged }),
    });
    if (!response.ok) throw new Error("Could not update the app bug flag. Refresh and try again.");
    revision.current += 1;
    setScenarios((current) => current.map((item) => (item.key === scenario.key ? { ...item, appBug: flagged } : item)));
  };
  const setJiraTicket = async (scenario: Scenario, ticketId: string) => {
    const response = await fetch(`${catalogApi}/jira-ticket`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scenarioId: scenario.id, file: scenario.file, ticketId }),
    });
    if (!response.ok) throw new Error("Could not update the Jira ticket.");
    revision.current += 1;
    setScenarios((current) =>
      current.map((item) => (item.key === scenario.key ? { ...item, jiraTicketId: ticketId } : item)),
    );
  };
  return { scenarios, error, loading, setAppBug, setJiraTicket };
}
