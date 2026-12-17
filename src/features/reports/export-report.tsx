import { useId, useState } from "react";
import "./export-report.css";

export function ExportReport({ scope, environment, count }: { scope: string; environment: string; count: number }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const descriptionId = useId();

  async function download() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/reports/export?${new URLSearchParams({ scope, environment })}`);
      if (!response.ok) {
        if (response.status === 401 || response.status === 403)
          throw new Error("Your session cannot export this report. Sign in again and retry.");
        if (response.status === 404) throw new Error("No scenarios were found. Refresh the catalog and try again.");
        throw new Error("The report could not be prepared. Please try again.");
      }
      const blob = await response.blob();
      if (!blob.size || !blob.type.toLowerCase().startsWith("application/pdf"))
        throw new Error("The server did not return a valid PDF. Please try again.");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `hypertest-${scope.replaceAll("/", "-")}-${environment}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (cause) {
      setError(
        cause instanceof TypeError
          ? "Could not connect to the server. Check your connection and try again."
          : cause instanceof Error
            ? cause.message
            : "Could not export the report. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="report-export">
      <button
        type="button"
        className="open-prd-button"
        onClick={download}
        disabled={loading || !environment}
        aria-describedby={descriptionId}
        title={`Export all ${count} scenarios in ${environment.toUpperCase()}, including those hidden by filters`}
      >
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 3v11m-4-4 4 4 4-4M5 16v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />
        </svg>
        <span>{loading ? "Preparing…" : "Export PDF"}</span>
      </button>
      <span id={descriptionId} className="report-export-description">
        Exports all {count} scenarios in this selection for {environment.toUpperCase()}, including scenarios hidden by
        filters.
      </span>
      <span className="report-export-description" role="status">
        {loading ? "Preparing your PDF…" : ""}
      </span>
      {error && (
        <div className="report-export-error">
          <span role="alert">{error}</span>
          <button type="button" aria-label="Dismiss export error" onClick={() => setError("")}>
            ×
          </button>
        </div>
      )}
    </div>
  );
}
