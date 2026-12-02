import { v4 as uuid } from "uuid";
import type { DocumentFact, DocumentRecord, Finding } from "@workbench/shared";
import type { AiAnalysisInput, AiAnalysisOutput, AiProvider } from "./AiProvider";

/**
 * Deterministic, rule-based stand-in for an LLM. It never sees raw concatenated
 * text across documents — every fact is extracted per-document first (preserving
 * document boundaries/provenance), and only the *structured facts* are compared
 * across documents afterward. Swappable behind AiProvider for a real LLM later.
 *
 * Honest scope: this recognizes "Label: value" style lines (common in forms,
 * applications, and structured reports) plus bare dates/amounts/emails anywhere
 * in the text. It is not a general-purpose NLP engine.
 */
export class MockAiProvider implements AiProvider {
  async analyze(input: AiAnalysisInput): Promise<AiAnalysisOutput> {
    const { documents, instruction } = input;

    const factsByDoc = new Map<string, DocumentFact[]>();
    for (const doc of documents) {
      factsByDoc.set(doc.id, extractFacts(doc));
    }
    const allFacts = documents.flatMap((doc) => factsByDoc.get(doc.id) ?? []);

    const findings: Finding[] = [
      ...buildKeyValueFindings(documents, factsByDoc),
      ...buildComparisonFindings(documents, factsByDoc),
      ...buildDiscrepancyFindings(documents, factsByDoc),
      ...buildMissingInfoFindings(documents, factsByDoc),
      buildSummaryFinding(documents, allFacts),
    ];

    return { facts: allFacts, findings: orderByInstructionRelevance(findings, instruction) };
  }
}

// ---- Per-document fact extraction -----------------------------------------

const LABELED_LINE = /^[ \t]*([A-Za-z][A-Za-z /]{1,40}):[ \t]*(.+?)[ \t]*$/;
const DATE_RE = /\b(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4})\b/i;
const AMOUNT_RE = /[$£€]\s?[\d,]+(?:\.\d{2})?/;
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]+/;

function extractFacts(doc: DocumentRecord): DocumentFact[] {
  const text = doc.extractedText ?? "";
  const facts: DocumentFact[] = [];
  const seenKeys = new Set<string>();

  const lines = text.split(/\r?\n/);
  lines.forEach((line, idx) => {
    const match = line.match(LABELED_LINE);
    if (match) {
      const key = normalizeKey(match[1]);
      const value = match[2].trim();
      if (key && value) {
        facts.push({ documentId: doc.id, key, value, location: `line ${idx + 1}` });
        seenKeys.add(key);
      }
    }
  });

  // Fallback scan for bare dates/amounts/emails not already captured as labeled facts,
  // so unlabeled free-text documents still yield something useful.
  if (!seenKeys.has("date")) {
    const m = text.match(DATE_RE);
    if (m) facts.push({ documentId: doc.id, key: "date", value: m[0] });
  }
  if (!seenKeys.has("amount")) {
    const m = text.match(AMOUNT_RE);
    if (m) facts.push({ documentId: doc.id, key: "amount", value: m[0] });
  }
  if (!seenKeys.has("email")) {
    const m = text.match(EMAIL_RE);
    if (m) facts.push({ documentId: doc.id, key: "email", value: m[0] });
  }

  return facts;
}

function normalizeKey(rawKey: string): string {
  return rawKey.trim().toLowerCase().replace(/\s+/g, "_");
}

function normalizeValue(value: string): string {
  return value.trim().toLowerCase().replace(/[,$£€]/g, "").replace(/\s+/g, " ");
}

// ---- Findings builders ------------------------------------------------------

function buildKeyValueFindings(
  documents: DocumentRecord[],
  factsByDoc: Map<string, DocumentFact[]>
): Finding[] {
  return documents.map((doc) => {
    const facts = factsByDoc.get(doc.id) ?? [];
    return {
      id: uuid(),
      type: "keyvalue",
      kind: "fact",
      title: `Extracted fields — ${doc.originalFilename}`,
      detail:
        facts.length > 0
          ? `Found ${facts.length} field(s) in this document.`
          : "No labeled fields were recognized in this document.",
      sourceDocumentIds: [doc.id],
      data: Object.fromEntries(facts.map((f) => [f.key, f.value])),
    };
  });
}

function buildComparisonFindings(
  documents: DocumentRecord[],
  factsByDoc: Map<string, DocumentFact[]>
): Finding[] {
  const keyToDocs = groupFactsByKey(documents, factsByDoc);
  const findings: Finding[] = [];

  for (const [key, entries] of keyToDocs) {
    if (entries.length < 2) continue; // only meaningful once 2+ docs share a field
    const row: Record<string, unknown> = {};
    for (const e of entries) row[e.doc.originalFilename] = e.fact.value;
    findings.push({
      id: uuid(),
      type: "comparison",
      kind: "interpretation",
      title: `Comparison: ${key.replace(/_/g, " ")}`,
      detail: `"${key.replace(/_/g, " ")}" appears in ${entries.length} document(s).`,
      sourceDocumentIds: entries.map((e) => e.doc.id),
      data: row,
    });
  }
  return findings;
}

function buildDiscrepancyFindings(
  documents: DocumentRecord[],
  factsByDoc: Map<string, DocumentFact[]>
): Finding[] {
  const keyToDocs = groupFactsByKey(documents, factsByDoc);
  const findings: Finding[] = [];

  for (const [key, entries] of keyToDocs) {
    if (entries.length < 2) continue;
    const distinctValues = new Set(entries.map((e) => normalizeValue(e.fact.value)));
    if (distinctValues.size <= 1) continue; // all docs agree — no discrepancy

    findings.push({
      id: uuid(),
      type: "discrepancy",
      kind: "interpretation",
      title: `Discrepancy in "${key.replace(/_/g, " ")}"`,
      detail: entries
        .map((e) => `${e.doc.originalFilename}: "${e.fact.value}"`)
        .join(" vs. "),
      sourceDocumentIds: entries.map((e) => e.doc.id),
      data: Object.fromEntries(entries.map((e) => [e.doc.originalFilename, e.fact.value])),
    });
  }
  return findings;
}

function buildMissingInfoFindings(
  documents: DocumentRecord[],
  factsByDoc: Map<string, DocumentFact[]>
): Finding[] {
  const allKeys = new Set<string>();
  for (const facts of factsByDoc.values()) {
    for (const f of facts) allKeys.add(f.key);
  }

  const findings: Finding[] = [];
  for (const doc of documents) {
    const docKeys = new Set((factsByDoc.get(doc.id) ?? []).map((f) => f.key));
    const missing = [...allKeys].filter((k) => !docKeys.has(k));
    if (missing.length === 0) continue;

    findings.push({
      id: uuid(),
      type: "missing",
      kind: "interpretation",
      title: `Missing information in ${doc.originalFilename}`,
      detail: `This document lacks: ${missing.map((k) => k.replace(/_/g, " ")).join(", ")} (present in at least one other document).`,
      sourceDocumentIds: [doc.id],
      data: { missingFields: missing },
    });
  }
  return findings;
}

function buildSummaryFinding(documents: DocumentRecord[], allFacts: DocumentFact[]): Finding {
  return {
    id: uuid(),
    type: "summary",
    kind: "interpretation",
    title: "Consolidated summary",
    detail: `Analyzed ${documents.length} document(s) and extracted ${allFacts.length} field(s) in total. See the comparison, discrepancy, and missing-information findings for details.`,
    sourceDocumentIds: documents.map((d) => d.id),
  };
}

// ---- Helpers ----------------------------------------------------------------

function groupFactsByKey(
  documents: DocumentRecord[],
  factsByDoc: Map<string, DocumentFact[]>
): Map<string, { doc: DocumentRecord; fact: DocumentFact }[]> {
  const map = new Map<string, { doc: DocumentRecord; fact: DocumentFact }[]>();
  for (const doc of documents) {
    for (const fact of factsByDoc.get(doc.id) ?? []) {
      const list = map.get(fact.key) ?? [];
      list.push({ doc, fact });
      map.set(fact.key, list);
    }
  }
  return map;
}

const INSTRUCTION_WEIGHTS: { pattern: RegExp; type: Finding["type"]; weight: number }[] = [
  { pattern: /discrepanc|inconsisten/i, type: "discrepancy", weight: 3 },
  { pattern: /compar/i, type: "comparison", weight: 3 },
  { pattern: /missing/i, type: "missing", weight: 3 },
  { pattern: /financ|revenue|obligat|value/i, type: "comparison", weight: 1 },
  { pattern: /date/i, type: "keyvalue", weight: 1 },
];

function orderByInstructionRelevance(findings: Finding[], instruction: string): Finding[] {
  const typeScore: Partial<Record<Finding["type"], number>> = {};
  for (const { pattern, type, weight } of INSTRUCTION_WEIGHTS) {
    if (pattern.test(instruction)) {
      typeScore[type] = (typeScore[type] ?? 0) + weight;
    }
  }

  return [...findings]
    .map((f, idx) => ({ f, idx, score: typeScore[f.type] ?? 0 }))
    .sort((a, b) => b.score - a.score || a.idx - b.idx)
    .map((x) => x.f);
}
