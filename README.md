# Multi-Document Intelligence Workbench

Upload multiple documents (PDF, TXT, CSV), describe the analysis you need in plain
English, and get back a structured, provenance-tracked report: a comparison table,
discrepancies, missing-information, key-value extraction, and a consolidated summary.

## Architecture

npm-workspaces monorepo:

```
shared/    @workbench/shared  — TS types shared by frontend & backend (the API contract)
backend/   @workbench/backend — Express + TypeScript API, SQLite storage
frontend/  @workbench/frontend — React + TypeScript (Vite) UI
sample-docs/ — synthetic demo documents (PDF/TXT/CSV)
```

**Request flow** (`POST /api/analyses`):

1. Files + an instruction string arrive as multipart form data.
2. `middleware/upload.ts` (multer) streams each file to disk under a random UUID
   name — the original filename is kept only as metadata, never used on disk.
3. `pipeline/validate.ts` checks extension, declared mime type, and size *before*
   any parsing happens.
4. `pipeline/index.ts` dispatches to a format-specific extractor
   (`extractors/{pdf,text,csv}Extractor.ts`). Every extractor is wrapped so a
   parse failure becomes a structured `{ ok: false, error }` result, never an
   unhandled exception — one bad file can never take down the batch.
5. `services/analysisRunner.ts` orchestrates all of the above, persists every
   document (succeeded or failed) and then hands only the **successfully
   processed** documents, each still tagged with its own id, to the AI layer.
6. `ai/mockProvider.ts` runs two passes:
   - **Per-document**: extracts "Label: value" style lines and bare
     dates/amounts/emails into `DocumentFact[]`, each tagged `kind: "fact"` and
     scoped to the one document it came from.
   - **Cross-document**: compares those *structured facts* (never raw
     concatenated text) to produce `Finding[]` — comparison rows, discrepancies,
     missing-field reports, key-value groupings and a summary — each tagged
     `kind: "interpretation"` and carrying `sourceDocumentIds` back to every
     document it's based on.
7. Everything is persisted to SQLite (`analyses` / `documents` / `facts` /
   `findings` tables) and returned as one `AnalysisResult`.

The AI step sits behind an `AiProvider` interface
(`backend/src/ai/AiProvider.ts`). `MockAiProvider` is the only implementation
here (see "AI tooling disclosure" below) — swapping in a real LLM later means
writing one new class, not touching the rest of the app.

**Frontend**: upload panel → instruction box (with one-click example prompts)
→ tabbed results view (Summary / Comparison / Discrepancies / Missing info /
Key-value), each finding showing a provenance chip per source document and a
copy-to-clipboard button per tab.

## Setup

Requires Node.js 20+ (Node 22 LTS recommended/pinned in `.nvmrc` — `better-sqlite3`'s
native build does not yet have prebuilt binaries for very new Node majors).

```bash
npm install                 # installs all three workspaces
cp .env.example backend/.env
npm run seed                # optional: loads sample-docs into a demo analysis
npm run dev                 # backend on :4000, frontend on :5173
```

Open http://localhost:5173, upload a few files from `sample-docs/`, and try one
of the example instructions.

Run the backend test suite:

```bash
npm run test
```

Build everything (type-checks all three workspaces):

```bash
npm run build
```

## Assumptions

- "Two document formats" from the brief is read as a floor, not a ceiling —
  PDF, TXT and CSV are all supported.
- The mock AI provider recognizes `Label: value`-style lines (the format used
  by application forms, letters and financial summaries) plus bare dates,
  currency amounts, and emails anywhere in the text. It is not a general NLP
  engine — unstructured prose with no labeled fields will only yield whatever
  the bare-pattern fallback finds.
- A "discrepancy" is any field whose normalized value differs across two or
  more documents that both report it. A "missing information" finding is any
  field present in at least one document but absent from another.
- Single-user, local-demo deployment model (no auth) — see Security and
  Productionisation below for what a real deployment would add.

## Completed functionality

- Multi-file upload (PDF/TXT/CSV), with per-file and whole-request size/count
  limits.
- Independent extraction per document, with document boundaries and
  provenance preserved through storage, analysis, and the API response.
- Collective analysis across documents without ever concatenating raw text.
- Comparison table, discrepancy list, missing-information report, key-value
  extraction, and consolidated summary — all backed by real findings, not a
  single prompt dump.
- Clear `fact` vs `interpretation` tagging on every finding.
- Graceful handling of unsupported, empty, or unparsable files — the rest of
  the batch still analyzes successfully, with warnings surfaced in the UI.
- Copy-to-clipboard per results tab.
- SQLite persistence with a retrievable `GET /api/analyses/:id`.
- Seed script building a demo analysis from `sample-docs/`.
- Automated tests for the extraction pipeline and the mock AI provider
  (fact provenance, discrepancy detection, agreement suppressing false
  positives, missing-field detection).

## Known limitations

- The mock AI provider is rule-based, not a real LLM — it will miss
  discrepancies phrased in free prose rather than labeled fields, and its
  "instruction understanding" is keyword-based re-ranking, not comprehension.
- No OCR — scanned/image-only PDFs will extract little or no text.
- No authentication/authorization or multi-tenant isolation.
- No virus/malware scanning of uploaded files.
- SQLite is fine for a single-instance demo; it is not a target for
  concurrent-write-heavy production load.
- Extracted text and CSV rows are capped (50,000 chars / 2,000 rows per
  document) to bound processing cost on very large files; content beyond that
  is silently truncated rather than paginated.

## Security considerations

- Uploaded files are never trusted by name: on-disk filenames are
  server-generated UUIDs; the original name is stored as metadata and only
  ever used for display.
- Extension allow-list (`.pdf`, `.txt`, `.csv`) enforced server-side,
  independent of what the browser/OS claims as the mime type.
- Per-file and per-request size/count limits enforced by multer before any
  parsing.
- Every extractor failure (corrupt PDF, malformed CSV, etc.) is caught and
  converted into a structured per-file error — the server never crashes on a
  bad input, and one bad file doesn't invalidate the batch.
- SQL access goes exclusively through parameterized `better-sqlite3`
  statements — no string-built SQL.
- Known-vulnerable dependency versions were avoided/upgraded during
  development (multer 1.x → 2.x, uuid 9 → 11, csv-parse 5 → 7, vitest 2 → 5)
  after reviewing `npm audit`. One remaining advisory (esbuild/vite dev
  server) affects only the local Vite dev server, not any production build
  artifact.
- Not yet implemented, and required before any real deployment: authN/authZ,
  per-user storage isolation, rate limiting, virus scanning of uploads, and
  HTTPS/TLS termination (left to the hosting layer here).

## How this would be productionised

- Replace SQLite with Postgres (the schema is already plain SQL — porting is
  mechanical) and move uploaded files to object storage (S3/GCS) instead of
  local disk.
- Swap `MockAiProvider` for a real LLM-backed `AiProvider` implementation
  (e.g. an Anthropic API client) with a token-aware chunking strategy for
  very large documents, keeping the same per-document-then-cross-document
  structure so provenance tracking is unaffected.
- Add authentication, per-user/per-org data isolation, and request-level rate
  limiting.
- Move extraction + AI analysis to a background job queue so uploads return
  immediately and large batches don't block the request thread; push status
  updates to the client over polling or a websocket.
- Add structured logging/observability and a virus-scanning step
  (e.g. ClamAV) in the upload pipeline.
- Add CI running `npm run build` and `npm run test` on every push.

## AI development tools disclosure

This implementation was built with **Claude Code** (Anthropic's CLI coding
agent) end-to-end, including the architecture, the pipeline/AI-provider
abstraction, all source files, the synthetic sample documents, and this
README. Node.js itself had to be installed in the working environment first
(via nvm), and dependency versions were adjusted during development to avoid
flagged vulnerabilities (multer, uuid, csv-parse, vitest) and to fix a
native-module build incompatibility with the newest available Node runtime.

Decisions made personally, by the person directing this session, before any
code was written: using a **mocked** AI provider rather than a live LLM API
call (so the project runs offline with no API key), **SQLite** over a
client/server database, limiting formats to **PDF/TXT/CSV** (no image/OCR),
and the **npm-workspaces monorepo** layout. Everything downstream of those
four choices — the specific module boundaries, the fact/interpretation
split, the discrepancy/missing-info algorithms, and the UI — was generated
through the agent and reviewed by running the full test suite and a live
end-to-end smoke test (upload → analyze → inspect findings) against the
sample documents before being accepted.
