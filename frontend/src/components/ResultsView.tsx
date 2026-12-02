import { useMemo, useState } from "react";
import type { AnalysisResult, Finding, FindingType } from "@workbench/shared";
import { ProvenanceBadge } from "./ProvenanceBadge";
import { CopyButton } from "./CopyButton";

interface Props {
  analysis: AnalysisResult;
  warnings: { filename: string; message: string }[];
}

const TABS: { type: FindingType; label: string }[] = [
  { type: "summary", label: "Consolidated summary" },
  { type: "comparison", label: "Comparison table" },
  { type: "discrepancy", label: "Discrepancies" },
  { type: "missing", label: "Missing information" },
  { type: "keyvalue", label: "Key-value extraction" },
];

export function ResultsView({ analysis, warnings }: Props) {
  const filenameById = useMemo(
    () => new Map(analysis.documents.map((d) => [d.id, d.originalFilename])),
    [analysis.documents]
  );

  const findingsByType = useMemo(() => {
    const map = new Map<FindingType, Finding[]>();
    for (const f of analysis.findings) {
      const list = map.get(f.type) ?? [];
      list.push(f);
      map.set(f.type, list);
    }
    return map;
  }, [analysis.findings]);

  const availableTabs = TABS.filter((t) => (findingsByType.get(t.type)?.length ?? 0) > 0);
  const [activeTab, setActiveTab] = useState<FindingType>(availableTabs[0]?.type ?? "summary");

  const activeFindings = findingsByType.get(activeTab) ?? [];

  function serializeActiveTab(): string {
    return JSON.stringify(
      activeFindings.map((f) => ({
        title: f.title,
        detail: f.detail,
        kind: f.kind,
        sourceDocuments: f.sourceDocumentIds.map((id) => filenameById.get(id) ?? id),
        data: f.data,
      })),
      null,
      2
    );
  }

  const failedDocs = analysis.documents.filter((d) => d.status === "failed");

  return (
    <div className="panel results">
      <h2>3. Results</h2>

      <div className="doc-status-list">
        {analysis.documents.map((doc) => (
          <span key={doc.id} className={`doc-status ${doc.status}`}>
            {doc.originalFilename} — {doc.status === "processed" ? "processed" : `failed: ${doc.error}`}
          </span>
        ))}
      </div>

      {(warnings.length > 0 || failedDocs.length > 0) && (
        <div className="warnings">
          {warnings.map((w, i) => (
            <div key={i} className="warning">
              ⚠ {w.filename}: {w.message}
            </div>
          ))}
        </div>
      )}

      {availableTabs.length === 0 ? (
        <p className="hint">No findings were produced. All uploaded documents may have failed to process.</p>
      ) : (
        <>
          <div className="tabs">
            {availableTabs.map((t) => (
              <button
                key={t.type}
                className={t.type === activeTab ? "tab active" : "tab"}
                onClick={() => setActiveTab(t.type)}
              >
                {t.label} ({findingsByType.get(t.type)?.length})
              </button>
            ))}
          </div>

          <div className="tab-panel">
            <div className="tab-panel-header">
              <CopyButton getText={serializeActiveTab} />
            </div>
            {activeFindings.map((finding) => (
              <article key={finding.id} className="finding">
                <header>
                  <h3>{finding.title}</h3>
                  <span className={`kind-badge ${finding.kind}`}>
                    {finding.kind === "fact" ? "Extracted fact" : "AI interpretation"}
                  </span>
                </header>
                <p>{finding.detail}</p>
                {finding.data && Object.keys(finding.data).length > 0 && (
                  <table className="finding-table">
                    <tbody>
                      {Object.entries(finding.data).map(([key, value]) => (
                        <tr key={key}>
                          <th>{key}</th>
                          <td>{Array.isArray(value) ? value.join(", ") : String(value)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <ProvenanceBadge documentIds={finding.sourceDocumentIds} filenameById={filenameById} />
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
