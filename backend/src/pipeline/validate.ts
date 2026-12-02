import path from "path";
import type { DocumentFormat } from "@workbench/shared";
import { config } from "../config";

const EXTENSION_TO_FORMAT: Record<string, DocumentFormat> = {
  ".pdf": "pdf",
  ".txt": "txt",
  ".csv": "csv",
};

const ALLOWED_MIME_TYPES: Record<DocumentFormat, string[]> = {
  pdf: ["application/pdf"],
  txt: ["text/plain"],
  csv: ["text/csv", "application/vnd.ms-excel", "text/plain"],
};

export interface ValidationResult {
  ok: boolean;
  format?: DocumentFormat;
  reason?: string;
}

/**
 * Validates a single uploaded file's extension, declared mime type, and size.
 * Deliberately permissive on mime type (browsers/OS send inconsistent values
 * for csv/txt) but strict on extension, which is the authoritative signal here.
 */
export function validateUpload(file: {
  originalname: string;
  mimetype: string;
  size: number;
}): ValidationResult {
  const ext = path.extname(file.originalname).toLowerCase();
  const format = EXTENSION_TO_FORMAT[ext];

  if (!format) {
    return { ok: false, reason: `Unsupported file extension "${ext || "(none)"}". Allowed: .pdf, .txt, .csv` };
  }

  if (file.size <= 0) {
    return { ok: false, reason: "File is empty." };
  }

  if (file.size > config.maxFileSizeBytes) {
    return {
      ok: false,
      reason: `File exceeds max size of ${Math.round(config.maxFileSizeBytes / (1024 * 1024))}MB.`,
    };
  }

  const allowedMimes = ALLOWED_MIME_TYPES[format];
  if (file.mimetype && !allowedMimes.includes(file.mimetype) && file.mimetype !== "application/octet-stream") {
    // Mime mismatch is suspicious but not fatal on its own; extension + content-based
    // parsing (which will itself fail loudly) is the real gatekeeper. We just flag it.
    return { ok: true, format, reason: `Declared type "${file.mimetype}" is unusual for .${format} but was accepted.` };
  }

  return { ok: true, format };
}
