import { SelectInput } from "../../../components";
import type { useAgentEffort } from "../use-agent-effort";

export function AgentEffortSelect({
  control,
  disabled,
}: {
  control: ReturnType<typeof useAgentEffort>;
  disabled: boolean;
}) {
  return (
    <div
      className="agent-effort"
      title={
        control.loading
          ? "Loading effort options."
          : control.failed
            ? "Could not load effort options; provider default will be used."
            : control.options.length === 1
              ? "Effort levels are not known for this model."
              : "Reasoning effort"
      }
    >
      <SelectInput
        label="Reasoning effort"
        value={control.effort}
        disabled={disabled || control.loading || control.options.length === 1}
        onChange={control.select}
        options={control.options.map((value) => ({
          value,
          label: value === "provider-default" ? "Provider default" : value,
        }))}
      />
    </div>
  );
}
