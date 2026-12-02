import fs from "fs/promises";
// pdf-parse has no useful ESM types; import via require to avoid its debug-mode
// entrypoint quirks under ts-node/tsx.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const pdfParse = require("pdf-parse");
import type { ExtractionOutcome } from "./textExtractor";

/** Extracts text + page count from a PDF. Text is capped to keep analysis bounded. */
export async function extractPdf(filePath: string, maxChars: number): Promise<ExtractionOutcome> {
  const buffer = await fs.readFile(filePath);
  const result = await pdfParse(buffer);
  const text = result.text.length > maxChars ? result.text.slice(0, maxChars) : result.text;
  return { text, count: result.numpages ?? 0 };
}
