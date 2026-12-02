import { v4 as uuid } from "uuid";
import { db } from "../db/client";
import type { AnalysisResult, DocumentFact, DocumentRecord, Finding } from "@workbench/shared";

export function createAnalysis(instruction: string): { id: string; createdAt: string } {
  const id = uuid();
  const createdAt = new Date().toISOString();
  db.prepare("INSERT INTO analyses (id, instruction, created_at) VALUES (?, ?, ?)").run(
    id,
    instruction,
    createdAt
  );
  return { id, createdAt };
}

export function saveDocument(analysisId: string, doc: DocumentRecord): void {
  db.prepare(
    `INSERT INTO documents
      (id, analysis_id, original_filename, stored_filename, format, size_bytes, status, error, extracted_text, page_or_row_count, created_at)
     VALUES (@id, @analysisId, @originalFilename, @storedFilename, @format, @sizeBytes, @status, @error, @extractedText, @pageOrRowCount, @createdAt)`
  ).run({
    id: doc.id,
    analysisId,
    originalFilename: doc.originalFilename,
    storedFilename: doc.storedFilename,
    format: doc.format,
    sizeBytes: doc.sizeBytes,
    status: doc.status,
    error: doc.error ?? null,
    extractedText: doc.extractedText ?? null,
    pageOrRowCount: doc.pageOrRowCount ?? null,
    createdAt: doc.createdAt,
  });
}

export function saveFacts(analysisId: string, facts: DocumentFact[]): void {
  const stmt = db.prepare(
    "INSERT INTO facts (id, analysis_id, document_id, key, value, location) VALUES (?, ?, ?, ?, ?, ?)"
  );
  const insertMany = db.transaction((items: DocumentFact[]) => {
    for (const f of items) {
      stmt.run(uuid(), analysisId, f.documentId, f.key, f.value, f.location ?? null);
    }
  });
  insertMany(facts);
}

export function saveFindings(analysisId: string, findings: Finding[]): void {
  const stmt = db.prepare(
    `INSERT INTO findings (id, analysis_id, type, kind, title, detail, source_document_ids, data)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertMany = db.transaction((items: Finding[]) => {
    for (const f of items) {
      stmt.run(
        f.id,
        analysisId,
        f.type,
        f.kind,
        f.title,
        f.detail,
        JSON.stringify(f.sourceDocumentIds),
        f.data ? JSON.stringify(f.data) : null
      );
    }
  });
  insertMany(findings);
}

export function getAnalysis(id: string): AnalysisResult | null {
  const analysisRow = db.prepare("SELECT * FROM analyses WHERE id = ?").get(id) as
    | { id: string; instruction: string; created_at: string }
    | undefined;
  if (!analysisRow) return null;

  const documentRows = db.prepare("SELECT * FROM documents WHERE analysis_id = ?").all(id) as any[];
  const factRows = db.prepare("SELECT * FROM facts WHERE analysis_id = ?").all(id) as any[];
  const findingRows = db.prepare("SELECT * FROM findings WHERE analysis_id = ?").all(id) as any[];

  const documents: DocumentRecord[] = documentRows.map((r) => ({
    id: r.id,
    analysisId: r.analysis_id,
    originalFilename: r.original_filename,
    storedFilename: r.stored_filename,
    format: r.format,
    sizeBytes: r.size_bytes,
    status: r.status,
    error: r.error ?? undefined,
    extractedText: r.extracted_text ?? undefined,
    pageOrRowCount: r.page_or_row_count ?? undefined,
    createdAt: r.created_at,
  }));

  const facts: DocumentFact[] = factRows.map((r) => ({
    documentId: r.document_id,
    key: r.key,
    value: r.value,
    location: r.location ?? undefined,
  }));

  const findings: Finding[] = findingRows.map((r) => ({
    id: r.id,
    type: r.type,
    kind: r.kind,
    title: r.title,
    detail: r.detail,
    sourceDocumentIds: JSON.parse(r.source_document_ids),
    data: r.data ? JSON.parse(r.data) : undefined,
  }));

  return {
    id: analysisRow.id,
    instruction: analysisRow.instruction,
    createdAt: analysisRow.created_at,
    documents,
    facts,
    findings,
  };
}
