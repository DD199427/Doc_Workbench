import type { DocumentFact, DocumentRecord, Finding } from "@workbench/shared";

export interface AiAnalysisInput {
  documents: DocumentRecord[]; // status === "processed" only
  instruction: string;
}

export interface AiAnalysisOutput {
  facts: DocumentFact[];
  findings: Finding[];
}

/**
 * Contract any analysis engine must satisfy — a deterministic mock today,
 * a real LLM-backed implementation later, with no other code changing.
 */
export interface AiProvider {
  analyze(input: AiAnalysisInput): Promise<AiAnalysisOutput>;
}
