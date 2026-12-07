import { label, type Scenario } from "../scenario";

export function ScenarioMetadata({ scenario }: { scenario: Scenario }) {
  const visibleTags = scenario.tags.filter(
    (tag) =>
      !/^@(flow|expect|type|ref):/.test(tag) &&
      !/^@[A-Z]{2,4}_[A-Z0-9_]+_E2E_\d{3,4}$/.test(tag) &&
      !["@smoke", "@regression", "@quarantine", "@fixme", "@mock"].includes(tag),
  );
  const badges = [
    ...(scenario.draft
      ? [
          {
            text: "Draft",
            tone: "attention",
          },
        ]
      : []),
    ...scenario.catalogTags.filter((tag) => tag !== "fixme").map((tag) => ({ text: label(tag), tone: "suite" })),
    ...(scenario.type ? [{ text: label(scenario.type), tone: "neutral" }] : []),
    ...(scenario.tags.includes("@mock") ? [{ text: "Mock", tone: "neutral" }] : []),
    ...(scenario.tags.includes("@quarantine") ? [{ text: "Quarantined", tone: "attention" }] : []),
    ...(scenario.appBug ? [{ text: "Fixme · App bug", tone: "app-bug" }] : []),
    ...visibleTags.map((tag) => ({ text: label(tag.slice(1)), tone: "neutral" })),
  ];
  return (
    <span className="scenario-meta">
      {badges.map((badge, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: Duplicate labels are possible and badges have no state.
        <span className={`scenario-badge ${badge.tone}`} key={`${badge.tone}-${badge.text}-${index}`}>
          {badge.text}
        </span>
      ))}
    </span>
  );
}
