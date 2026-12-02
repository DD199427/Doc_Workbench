import { v4 as uuid } from "uuid";
import type { AnalysisResult, DocumentRecord } from "@workbench/shared";
import { validateUpload } from "../pipeline/validate";
import { runExtractionPipeline } from "../pipeline";
import { MockAiProvider } from "../ai/mockProvider";
import type { AiProvider } from "../ai/AiProvider";
import { createAnalysis, saveDocument, saveFacts, saveFindings, getAnalysis } from "./analysisStore";

export interface UploadedFile {
  originalname: string;
  mimetype: string;
  size: number;
  path: string; // stored path on disk
  filename: string; // stored filename
}

export interface RunAnalysisWarning {
  filename: string;
  message: string;
}

const aiProvider: AiProvider = new MockAiProvider();

/**
 * End-to-end orchestration for one analysis request: validates and extracts
 * every uploaded file independently (one bad file never aborts the others),
 * persists everything, then runs the collective AI pass over the structured
 * per-document output — never over raw concatenated text.
 */
export async function runAnalysis(
  instruction: string,
  files: UploadedFile[]
): Promise<{ analysis: AnalysisResult; warnings: RunAnalysisWarning[] }> {
  const { id: analysisId, createdAt } = createAnalysis(instruction);
  const warnings: RunAnalysisWarning[] = [];
  const documents: DocumentRecord[] = [];

  for (const file of files) {
    const validation = validateUpload(file);

    if (!validation.ok) {
      const doc: DocumentRecord = {
        id: uuid(),
        analysisId,
        originalFilename: file.originalname,
        storedFilename: file.filename,
        format: guessFormatForDisplay(file.originalname),
        sizeBytes: file.size,
        status: "failed",
        error: validation.reason,
        createdAt,
      };
      documents.push(doc);
      warnings.push({ filename: file.originalname, message: validation.reason ?? "Validation failed" });
      continue;
    }

    if (validation.reason) {
      warnings.push({ filename: file.originalname, message: validation.reason });
    }

    const outcome = await runExtractionPipeline(file.path, validation.format!);
    if (!outcome.ok) {
      const doc: DocumentRecord = {
        id: uuid(),
        analysisId,
        originalFilename: file.originalname,
        storedFilename: file.filename,
        format: validation.format!,
        sizeBytes: file.size,
        status: "failed",
        error: outcome.error,
        createdAt,
      };
      documents.push(doc);
      warnings.push({ filename: file.originalname, message: outcome.error ?? "Extraction failed" });
      continue;
    }

    documents.push({
      id: uuid(),
      analysisId,
      originalFilename: file.originalname,
      storedFilename: file.filename,
      format: validation.format!,
      sizeBytes: file.size,
      status: "processed",
      extractedText: outcome.text,
      pageOrRowCount: outcome.count,
      createdAt,
    });
  }

  for (const doc of documents) {
    saveDocument(analysisId, doc);
  }

  const processedDocs = documents.filter((d) => d.status === "processed");
  const { facts, findings } =
    processedDocs.length > 0
      ? await aiProvider.analyze({ documents: processedDocs, instruction })
      : { facts: [], findings: [] };

  if (facts.length > 0) saveFacts(analysisId, facts);
  if (findings.length > 0) saveFindings(analysisId, findings);

  const analysis = getAnalysis(analysisId);
  if (!analysis) {
    throw new Error("Failed to load analysis immediately after creating it.");
  }

  return { analysis, warnings };
}

function guessFormatForDisplay(filename: string): DocumentRecord["format"] {
  const ext = filename.split(".").pop()?.toLowerCase();
  if (ext === "pdf") return "pdf";
  if (ext === "csv") return "csv";
  return "txt";
}
