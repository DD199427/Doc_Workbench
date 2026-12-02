import type { ApiErrorResponse, CreateAnalysisResponse } from "@workbench/shared";

const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:4000";

export async function createAnalysis(instruction: string, files: File[]): Promise<CreateAnalysisResponse> {
  const form = new FormData();
  form.append("instruction", instruction);
  for (const file of files) form.append("files", file);

  const res = await fetch(`${API_BASE}/api/analyses`, { method: "POST", body: form });
  const body = await res.json();

  if (!res.ok) {
    const err = body as ApiErrorResponse;
    throw new Error(err.details?.join(", ") || err.error || "Analysis request failed.");
  }

  return body as CreateAnalysisResponse;
}
