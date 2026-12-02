import { useEffect, useState } from "react";
import { agentFetch, agentStorageKey } from "./agent-api";
import { effortPresetKey, isEffortLevel, readEffortPresets, writeEffortPreset } from "./agent-effort-preferences";

export function useAgentEffort(provider?: string, model?: string) {
  const [presets, setPresets] = useState(() => readEffortPresets(localStorage, agentStorageKey("effort")));
  const [catalog, setCatalog] = useState<{ target: string; efforts: Array<string>; failed?: boolean }>();
  const target = JSON.stringify([provider, model]);
  useEffect(() => {
    if (!provider || !model) return;
    const controller = new AbortController();
    void agentFetch("/api/agent/effort-options", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider, model }),
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load effort options.");
        const result: { efforts: Array<string> } = await response.json();
        if (!controller.signal.aborted) setCatalog({ target, efforts: result.efforts });
      })
      .catch(() => {
        if (!controller.signal.aborted) setCatalog({ target, efforts: [], failed: true });
      });
    return () => controller.abort();
  }, [provider, model, target]);
  const current = catalog?.target === target ? catalog : undefined;
  const options = ["provider-default", ...(current?.efforts || []).filter(isEffortLevel)];
  const saved = provider && model ? presets[effortPresetKey(provider, model)] : undefined;
  const effort = saved && options.includes(saved) ? saved : "provider-default";
  return {
    effort,
    options,
    loading: !!provider && !!model && !current,
    failed: current?.failed ?? false,
    select: (value: string) => {
      if (!provider || !model || !isEffortLevel(value) || !options.includes(value)) return;
      setPresets(writeEffortPreset(localStorage, provider, model, value, agentStorageKey("effort")));
    },
  };
}
