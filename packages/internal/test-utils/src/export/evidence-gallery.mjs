function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatDuration(durationMs) {
  if (typeof durationMs !== "number" || !Number.isFinite(durationMs) || durationMs < 0) return "-";
  if (durationMs < 1000) return `${Math.round(durationMs)}ms`;
  const seconds = durationMs / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const mins = Math.floor(seconds / 60);
  const rem = Math.round(seconds % 60);
  return `${mins}m ${rem}s`;
}

function isImageName(name) {
  return /\.(png|jpe?g|webp)$/i.test(name || "");
}

function isVideoName(name) {
  return /\.(webm|mp4)$/i.test(name || "");
}

function relativeAssetHref(name) {
  return `./${encodeURIComponent(name)}`;
}

/**
 * Render a self-contained static HTML evidence gallery for a scenario's latest R2 run.
 */
export function renderEvidenceGalleryHtml({
  scenarioId,
  title = "",
  environment,
  status = "unknown",
  executedAt = "",
  durationMs,
  runId = "",
  featureFile = "",
  examples = [],
  attachmentNames = [],
}) {
  const safeStatus = String(status || "unknown").toLowerCase();
  const statusClass =
    safeStatus === "passed"
      ? "status-passed"
      : safeStatus === "failed"
        ? "status-failed"
        : safeStatus === "skipped"
          ? "status-skipped"
          : "status-unknown";

  const allFiles = [...new Set(attachmentNames.filter((name) => name && name !== "index.html"))];
  const videos = allFiles.filter(isVideoName);
  const referencedInSteps = new Set();

  for (const example of examples) {
    for (const step of example.steps ?? []) {
      if (step.evidenceName) referencedInSteps.add(step.evidenceName);
    }
  }

  const extraImages = allFiles.filter((name) => isImageName(name) && !referencedInSteps.has(name));
  const otherFiles = allFiles.filter((name) => !isImageName(name) && !isVideoName(name));

  const videoSection = videos.length
    ? `<section class="card">
        <h2>Run Recording${videos.length > 1 ? "s" : ""}</h2>
        <div class="videos">
          ${videos
            .map(
              (name) => `<figure class="video-item">
                <video controls preload="metadata" src="${relativeAssetHref(name)}"></video>
                <figcaption>${escapeHtml(name)}</figcaption>
              </figure>`,
            )
            .join("\n")}
        </div>
      </section>`
    : "";

  const examplesSection = examples.length
    ? examples
        .map((example, exIndex) => {
          const steps = example.steps ?? [];
          const exLabel = example.title || `Example ${exIndex + 1}`;
          const stepCards = steps
            .map((step, stepIndex) => {
              const stepStatus = String(step.status || "unknown").toLowerCase();
              const stepBadge =
                stepStatus === "passed" ? "step-passed" : stepStatus === "failed" ? "step-failed" : "step-skipped";
              const imgHtml =
                step.evidenceName && allFiles.includes(step.evidenceName)
                  ? `<a class="shot-link" href="${relativeAssetHref(step.evidenceName)}" target="_blank" rel="noopener">
                      <img loading="lazy" src="${relativeAssetHref(step.evidenceName)}" alt="${escapeHtml(step.title || `Step ${stepIndex + 1}`)}" />
                    </a>`
                  : `<div class="no-shot">No step screenshot captured</div>`;
              return `<article class="step-card ${stepStatus === "failed" ? "step-card-failed" : ""}">
                <div class="step-head">
                  <span class="step-num">#${stepIndex + 1}</span>
                  <span class="step-title">${escapeHtml(step.title || step.keyword || "Step")}</span>
                  <span class="badge ${stepBadge}">${escapeHtml(stepStatus.toUpperCase())}</span>
                </div>
                ${step.error ? `<pre class="step-error">${escapeHtml(step.error)}</pre>` : ""}
                ${imgHtml}
              </article>`;
            })
            .join("\n");
          return `<section class="card">
            <h2>${escapeHtml(exLabel)}</h2>
            <div class="steps-grid">${stepCards || '<p class="muted">No steps recorded.</p>'}</div>
          </section>`;
        })
        .join("\n")
    : "";

  const extraImagesSection = extraImages.length
    ? `<section class="card">
        <h2>Additional Screenshots</h2>
        <div class="steps-grid">
          ${extraImages
            .map(
              (name) => `<article class="step-card">
                <div class="step-head"><span class="step-title">${escapeHtml(name)}</span></div>
                <a class="shot-link" href="${relativeAssetHref(name)}" target="_blank" rel="noopener">
                  <img loading="lazy" src="${relativeAssetHref(name)}" alt="${escapeHtml(name)}" />
                </a>
              </article>`,
            )
            .join("\n")}
        </div>
      </section>`
    : "";

  const otherFilesSection = otherFiles.length
    ? `<section class="card">
        <h2>Other Attachments</h2>
        <ul class="file-list">
          ${otherFiles
            .map(
              (name) =>
                `<li><a href="${relativeAssetHref(name)}" target="_blank" rel="noopener">${escapeHtml(name)}</a></li>`,
            )
            .join("\n")}
        </ul>
      </section>`
    : "";

  const emptySection =
    !videos.length && !examples.length && !extraImages.length && !otherFiles.length
      ? `<section class="card"><p class="muted">No media attachments were uploaded for this run.</p></section>`
      : "";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(scenarioId)} · ${escapeHtml(environment.toUpperCase())} Evidence</title>
  <style>
    :root { color-scheme: light dark; --bg: #0f172a; --card: #1e293b; --text: #f8fafc; --muted: #94a3b8; --border: #334155; }
    @media (prefers-color-scheme: light) {
      :root { --bg: #f8fafc; --card: #ffffff; --text: #0f172a; --muted: #475569; --border: #e2e8f0; }
    }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 24px; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: var(--bg); color: var(--text); line-height: 1.5; }
    .container { max-width: 1200px; margin: 0 auto; display: flex; flex-direction: column; gap: 20px; }
    .card { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 20px; }
    .header-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
    .eyebrow { font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); }
    h1 { margin: 4px 0 8px; font-size: 22px; }
    h2 { margin: 0 0 14px; font-size: 17px; }
    .meta { display: flex; flex-wrap: wrap; gap: 16px; font-size: 13px; color: var(--muted); }
    .meta code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
    .badge { display: inline-flex; align-items: center; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; letter-spacing: .04em; }
    .status-passed, .step-passed { background: #16a34a22; color: #16a34a; border: 1px solid #16a34a55; }
    .status-failed, .step-failed { background: #dc262622; color: #ef4444; border: 1px solid #dc262655; }
    .status-skipped, .step-skipped { background: #d9770622; color: #d97706; border: 1px solid #d9770655; }
    .status-unknown { background: #64748b22; color: var(--muted); border: 1px solid var(--border); }
    .videos { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; }
    .video-item { margin: 0; }
    .video-item video { width: 100%; border-radius: 8px; border: 1px solid var(--border); background: #000; }
    .video-item figcaption { margin-top: 6px; font-size: 12px; color: var(--muted); }
    .steps-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; }
    .step-card { border: 1px solid var(--border); border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 10px; }
    .step-card-failed { border-color: #ef4444; }
    .step-head { display: flex; align-items: flex-start; gap: 8px; justify-content: space-between; }
    .step-num { font-weight: 700; color: var(--muted); font-size: 12px; padding-top: 2px; }
    .step-title { flex: 1; font-size: 14px; font-weight: 600; }
    .shot-link img { width: 100%; height: auto; border-radius: 6px; border: 1px solid var(--border); display: block; }
    .no-shot { font-size: 12px; color: var(--muted); padding: 16px; border: 1px dashed var(--border); border-radius: 6px; text-align: center; }
    .step-error { margin: 0; padding: 10px; border-radius: 6px; background: #dc262615; color: #ef4444; font-size: 12px; overflow-x: auto; white-space: pre-wrap; }
    .muted { color: var(--muted); font-size: 14px; margin: 0; }
    .file-list { margin: 0; padding-left: 20px; }
  </style>
</head>
<body>
  <main class="container">
    <header class="card">
      <div class="header-top">
        <div>
          <div class="eyebrow">Hypertest Evidence · ${escapeHtml(environment.toUpperCase())}</div>
          <h1>${escapeHtml(scenarioId)}${title ? ` — ${escapeHtml(title)}` : ""}</h1>
        </div>
        <span class="badge ${statusClass}">${escapeHtml(safeStatus.toUpperCase())}</span>
      </div>
      <div class="meta">
        <span>Executed: <time id="exec-time" datetime="${escapeHtml(executedAt)}">${escapeHtml(executedAt || "-")}</time></span>
        <span>Duration: <strong>${escapeHtml(formatDuration(durationMs))}</strong></span>
        ${featureFile ? `<span>Feature: <code>${escapeHtml(featureFile)}</code></span>` : ""}
        ${runId ? `<span>Run ID: <code>${escapeHtml(runId)}</code></span>` : ""}
      </div>
    </header>
    ${videoSection}
    ${examplesSection}
    ${extraImagesSection}
    ${otherFilesSection}
    ${emptySection}
  </main>
  <script>
    (function(){
      var el = document.getElementById('exec-time');
      if (el && el.dateTime) {
        var d = new Date(el.dateTime);
        if (!isNaN(d.getTime())) el.textContent = d.toLocaleString() + ' (' + el.dateTime + ')';
      }
    })();
  </script>
</body>
</html>
`;
}
