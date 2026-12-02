import { describe, it, expect } from "vitest";
import { MockAiProvider } from "../src/ai/mockProvider";
import type { DocumentRecord } from "@workbench/shared";

function doc(partial: Partial<DocumentRecord>): DocumentRecord {
  return {
    id: partial.id ?? "doc-id",
    analysisId: "analysis-1",
    originalFilename: partial.originalFilename ?? "doc.txt",
    storedFilename: "stored.txt",
    format: "txt",
    sizeBytes: 100,
    status: "processed",
    createdAt: new Date().toISOString(),
    ...partial,
  };
}

describe("MockAiProvider", () => {
  it("extracts facts independently per document, tagged with their source document", async () => {
    const docA = doc({ id: "a", originalFilename: "a.txt", extractedText: "Applicant Name: Jane Doe\nAmount: $100.00" });
    const docB = doc({ id: "b", originalFilename: "b.txt", extractedText: "Applicant Name: Jane Doe\nAmount: $500.00" });

    const provider = new MockAiProvider();
    const { facts } = await provider.analyze({ documents: [docA, docB], instruction: "compare" });

    const amountFacts = facts.filter((f) => f.key === "amount");
    expect(amountFacts).toHaveLength(2);
    expect(amountFacts.find((f) => f.documentId === "a")?.value).toBe("$100.00");
    expect(amountFacts.find((f) => f.documentId === "b")?.value).toBe("$500.00");
  });

  it("flags a discrepancy finding when the same field differs across documents, with correct provenance", async () => {
    const docA = doc({ id: "a", originalFilename: "a.txt", extractedText: "Address: 42 Riverside Lane" });
    const docB = doc({ id: "b", originalFilename: "b.txt", extractedText: "Address: 17 Oak Street" });

    const provider = new MockAiProvider();
    const { findings } = await provider.analyze({ documents: [docA, docB], instruction: "compare" });

    const discrepancy = findings.find((f) => f.type === "discrepancy" && f.title.includes("address"));
    expect(discrepancy).toBeTruthy();
    expect(discrepancy!.kind).toBe("interpretation");
    expect(discrepancy!.sourceDocumentIds.sort()).toEqual(["a", "b"]);
  });

  it("does not flag a discrepancy when values agree across documents", async () => {
    const docA = doc({ id: "a", originalFilename: "a.txt", extractedText: "Licence Number: DL-1" });
    const docB = doc({ id: "b", originalFilename: "b.txt", extractedText: "Licence Number: DL-1" });

    const provider = new MockAiProvider();
    const { findings } = await provider.analyze({ documents: [docA, docB], instruction: "compare" });

    const discrepancy = findings.find((f) => f.type === "discrepancy" && f.title.includes("licence"));
    expect(discrepancy).toBeUndefined();
  });

  it("reports missing information for a document lacking a field present elsewhere", async () => {
    const docA = doc({ id: "a", originalFilename: "a.txt", extractedText: "Email: a@example.com" });
    const docB = doc({ id: "b", originalFilename: "b.txt", extractedText: "Name: Someone" });

    const provider = new MockAiProvider();
    const { findings } = await provider.analyze({ documents: [docA, docB], instruction: "find missing info" });

    const missingForB = findings.find((f) => f.type === "missing" && f.sourceDocumentIds.includes("b"));
    expect(missingForB).toBeTruthy();
    expect((missingForB!.data as any).missingFields).toContain("email");
  });
});
