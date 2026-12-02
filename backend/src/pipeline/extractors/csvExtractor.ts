import fs from "fs/promises";
import { parse } from "csv-parse/sync";
import type { ExtractionOutcome } from "./textExtractor";

/**
 * Extracts a .csv file into a readable text form (header + rows), which is what
 * the analysis layer consumes. Row count is capped to keep large files bounded;
 * malformed CSV throws, which the caller turns into a per-file failure.
 */
export async function extractCsv(filePath: string, maxRows: number): Promise<ExtractionOutcome> {
  const raw = await fs.readFile(filePath, "utf-8");
  const records: string[][] = parse(raw, {
    skip_empty_lines: true,
    relax_column_count: true,
  });

  if (records.length === 0) {
    return { text: "", count: 0 };
  }

  const [header, ...rows] = records;
  const limitedRows = rows.slice(0, maxRows);
  const lines = [header.join(", "), ...limitedRows.map((row) => row.join(", "))];

  return { text: lines.join("\n"), count: rows.length };
}
