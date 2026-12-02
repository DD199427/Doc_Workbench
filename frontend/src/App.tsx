import { useState } from "react";
import type { AnalysisResult } from "@workbench/shared";
import { UploadPanel } from "./components/UploadPanel";
import { InstructionInput } from "./components/InstructionInput";
import { ResultsView } from "./components/ResultsView";
import { createAnalysis } from "./api/client";

export default function App() {
  const [files, setFiles] = useState<File[]>([]);
  const [instruction, setInstruction] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ analysis: AnalysisResult; warnings: { filename: string; message: string }[] } | null>(
    null
  );

  async function handleSubmit() {
    setError(null);
    if (files.length === 0) {
      setError("Please upload at least one document.");
      return;
    }
    if (!instruction.trim()) {
      setError("Please describe the analysis you need.");
      return;
    }

    setLoading(true);
    try {
      const response = await createAnalysis(instruction.trim(), files);
      setResult(response);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>Multi-Document Intelligence Workbench</h1>
        <p>Upload documents, describe what to analyze, and get a provenance-tracked report.</p>
      </header>

      <UploadPanel files={files} onChange={setFiles} disabled={loading} />
      <InstructionInput value={instruction} onChange={setInstruction} disabled={loading} />

      <div className="submit-row">
        <button className="submit-button" onClick={handleSubmit} disabled={loading}>
          {loading ? "Analyzing..." : "Run analysis"}
        </button>
        {error && <span className="error-text">{error}</span>}
      </div>

      {result && <ResultsView analysis={result.analysis} warnings={result.warnings} />}
    </div>
  );
}
