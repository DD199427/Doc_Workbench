import fs from "fs/promises";

export interface ExtractionOutcome {
  text: string;
  count: number; // page/row/line count, format-dependent
}

/** Extracts a plain .txt file. Large files are capped to keep downstream analysis bounded. */
export async function extractText(filePath: string, maxChars: number): Promise<ExtractionOutcome> {
  const raw = await fs.readFile(filePath, "utf-8");
  const lineCount = raw.split(/\r?\n/).length;
  const text = raw.length > maxChars ? raw.slice(0, maxChars) : raw;
  return { text, count: lineCount };
}
