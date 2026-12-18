export interface EvidenceFile {
  id: string;
  name: string;
  mimeType: string;
  url?: string;
  publicUrl?: string;
  exampleId?: string;
  exampleTitle?: string;
  failed?: boolean;
  unavailable?: boolean;
}

interface EvidenceExample {
  id: string;
  title: string;
  steps?: Array<{ id: number; title: string; status: string; evidenceName?: string }>;
}

/** Associate files by example and step before sorting so identical step names cannot collide. */
export function organizeEvidence(files: Array<EvidenceFile>, examples: Array<EvidenceExample>): Array<EvidenceFile> {
  const remaining = [...files];
  const ordered: Array<EvidenceFile> = [];
  for (const example of examples) {
    for (const [index, step] of (example.steps ?? []).entries()) {
      const fileIndex = step.evidenceName
        ? remaining.findIndex(
            (file) => file.name === step.evidenceName && (!file.exampleId || file.exampleId === example.id),
          )
        : -1;
      const file = fileIndex >= 0 ? remaining.splice(fileIndex, 1)[0] : undefined;
      ordered.push({
        ...(file ?? { id: `${example.id}-step-${index + 1}`, mimeType: "image/png", unavailable: true }),
        name: `Step ${index + 1}: ${step.title}`,
        exampleId: example.id,
        exampleTitle: examples.length > 1 ? example.title : undefined,
        failed: step.status === "failed",
      });
    }
    const otherFiles = remaining.filter((file) => file.exampleId === example.id);
    for (const file of otherFiles) {
      remaining.splice(remaining.indexOf(file), 1);
      ordered.push({ ...file, exampleTitle: examples.length > 1 ? example.title : undefined });
    }
  }
  remaining.sort(
    (a, b) =>
      Number(a.mimeType.startsWith("video/")) - Number(b.mimeType.startsWith("video/")) || a.name.localeCompare(b.name),
  );
  return [...ordered, ...remaining];
}
