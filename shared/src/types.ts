// Shared domain types used by both backend and frontend.
// These define the API contract for the Multi-Document Intelligence Workbench.

export type DocumentFormat = "pdf" | "txt" | "csv";

export type DocumentStatus = "processed" | "failed";

/** A document as uploaded, before or after extraction. */
export interface DocumentRecord {
  id: string;
  analysisId: string;
  originalFilename: string;
  storedFilename: string;
  format: DocumentFormat;
  sizeBytes: number;
  status: DocumentStatus;
  /** Reason extraction failed, if status === "failed". */
  error?: string;
  /** Raw extracted text, truncated for storage/analysis if very large. */
  extractedText?: string;
  pageOrRowCount?: number;
  createdAt: string;
}

/** A single atomic key/value pulled directly out of a document's text — not interpreted. */
export interface DocumentFact {
  documentId: string;
  key: string;
  value: string;
  /** Where in the source this was found, for traceability (e.g. "line 12"). */
  location?: string;
}

export type FindingType =
  | "comparison"
  | "discrepancy"
  | "missing"
  | "summary"
  | "keyvalue";

/**
 * A single reported finding. `kind` distinguishes a directly extracted fact
 * from an AI-generated interpretation built on top of one or more facts,
 * per the requirement to keep facts and interpretation clearly separate.
 */
export interface Finding {
  id: string;
  type: FindingType;
  kind: "fact" | "interpretation";
  title: string;
  detail: string;
  /** IDs of every document this finding is traceable to. */
  sourceDocumentIds: string[];
  /** Optional structured data for table-style rendering (e.g. comparison rows). */
  data?: Record<string, unknown>;
}

export interface AnalysisResult {
  id: string;
  instruction: string;
  createdAt: string;
  documents: DocumentRecord[];
  facts: DocumentFact[];
  findings: Finding[];
}

export interface CreateAnalysisResponse {
  analysis: AnalysisResult;
  /** Per-file upload/extraction problems that did not stop the overall analysis. */
  warnings: { filename: string; message: string }[];
}

export interface ApiErrorResponse {
  error: string;
  details?: string[];
}
