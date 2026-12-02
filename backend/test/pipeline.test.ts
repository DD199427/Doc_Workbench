import fs from "fs/promises";
import os from "os";
import path from "path";
import { describe, it, expect, afterEach } from "vitest";
import { runExtractionPipeline } from "../src/pipeline";
import { validateUpload } from "../src/pipeline/validate";

const tmpFiles: string[] = [];

async function writeTmpFile(ext: string, content: string): Promise<string> {
  const filePath = path.join(os.tmpdir(), `wb-test-${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
  await fs.writeFile(filePath, content, "utf-8");
  tmpFiles.push(filePath);
  return filePath;
}

afterEach(async () => {
  await Promise.all(tmpFiles.splice(0).map((f) => fs.rm(f, { force: true })));
});

describe("validateUpload", () => {
  it("accepts a .txt file within size limits", () => {
    const result = validateUpload({ originalname: "notes.txt", mimetype: "text/plain", size: 100 });
    expect(result.ok).toBe(true);
    expect(result.format).toBe("txt");
  });

  it("rejects an unsupported extension", () => {
    const result = validateUpload({ originalname: "resume.docx", mimetype: "application/msword", size: 100 });
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/Unsupported file extension/);
  });

  it("rejects an empty file", () => {
    const result = validateUpload({ originalname: "empty.txt", mimetype: "text/plain", size: 0 });
    expect(result.ok).toBe(false);
  });
});

describe("runExtractionPipeline", () => {
  it("extracts text content from a .txt file", async () => {
    const filePath = await writeTmpFile(".txt", "Applicant Name: Jane Doe\nDate: 2026-01-01");
    const outcome = await runExtractionPipeline(filePath, "txt");
    expect(outcome.ok).toBe(true);
    expect(outcome.text).toContain("Jane Doe");
  });

  it("extracts rows from a .csv file", async () => {
    const filePath = await writeTmpFile(".csv", "Date,Amount\n2026-01-01,100\n2026-01-02,200");
    const outcome = await runExtractionPipeline(filePath, "csv");
    expect(outcome.ok).toBe(true);
    expect(outcome.count).toBe(2);
    expect(outcome.text).toContain("100");
  });

  it("returns a graceful failure for malformed input instead of throwing", async () => {
    // Not valid PDF content — pdf-parse should reject it, and the pipeline
    // should surface that as a structured failure rather than an exception.
    const filePath = await writeTmpFile(".pdf", "this is not a real pdf");
    const outcome = await runExtractionPipeline(filePath, "pdf");
    expect(outcome.ok).toBe(false);
    expect(outcome.error).toBeTruthy();
  });
});
