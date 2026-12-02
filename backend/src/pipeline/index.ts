import type { DocumentFormat } from "@workbench/shared";
import { extractText } from "./extractors/textExtractor";
import { extractCsv } from "./extractors/csvExtractor";
import { extractPdf } from "./extractors/pdfExtractor";

// Keeps any single document's contribution to an analysis bounded, regardless
// of how large the source file is — the "sensible handling of large content"
// requirement.
const MAX_CHARS_PER_DOCUMENT = 50_000;
const MAX_CSV_ROWS = 2_000;

export interface PipelineOutcome {
  ok: boolean;
  text?: string;
  count?: number;
  error?: string;
}

/** Runs the format-appropriate extractor for one stored file. Never throws. */
export async function runExtractionPipeline(filePath: string, format: DocumentFormat): Promise<PipelineOutcome> {
  try {
    if (format === "txt") {
      const { text, count } = await extractText(filePath, MAX_CHARS_PER_DOCUMENT);
      return { ok: true, text, count };
    }
    if (format === "csv") {
      const { text, count } = await extractCsv(filePath, MAX_CSV_ROWS);
      return { ok: true, text, count };
    }
    if (format === "pdf") {
      const { text, count } = await extractPdf(filePath, MAX_CHARS_PER_DOCUMENT);
      return { ok: true, text, count };
    }
    return { ok: false, error: `No extractor registered for format "${format}".` };
  } catch (err) {
    return { ok: false, error: `Failed to parse ${format.toUpperCase()} file: ${(err as Error).message}` };
  }
}
