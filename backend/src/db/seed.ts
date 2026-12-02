/**
 * Seeds the database with one demo analysis built from the synthetic
 * documents in /sample-docs, using the exact same pipeline the API uses.
 * Run with: npm run seed --workspace=backend
 */
import fs from "fs";
import path from "path";
import { runAnalysis, type UploadedFile } from "../services/analysisRunner";

const SAMPLE_DIR = path.resolve(__dirname, "../../../sample-docs");

const MIME_BY_EXT: Record<string, string> = {
  ".pdf": "application/pdf",
  ".txt": "text/plain",
  ".csv": "text/csv",
};

async function main() {
  const filenames = fs.readdirSync(SAMPLE_DIR).filter((f) => MIME_BY_EXT[path.extname(f).toLowerCase()]);

  const files: UploadedFile[] = filenames.map((filename) => {
    const fullPath = path.join(SAMPLE_DIR, filename);
    const stat = fs.statSync(fullPath);
    return {
      originalname: filename,
      mimetype: MIME_BY_EXT[path.extname(filename).toLowerCase()],
      size: stat.size,
      path: fullPath,
      filename,
    };
  });

  const instruction =
    "Compare the information across all uploaded documents, highlight discrepancies in names, addresses and dates, and report missing information.";

  const { analysis, warnings } = await runAnalysis(instruction, files);

  console.log(`Seeded analysis ${analysis.id} with ${analysis.documents.length} document(s), ${analysis.facts.length} fact(s), ${analysis.findings.length} finding(s).`);
  if (warnings.length > 0) {
    console.log("Warnings:", warnings);
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
