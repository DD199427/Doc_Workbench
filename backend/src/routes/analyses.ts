import { Router } from "express";
import { upload } from "../middleware/upload";
import { runAnalysis } from "../services/analysisRunner";
import { getAnalysis } from "../services/analysisStore";

export const analysesRouter = Router();

analysesRouter.post("/", upload.array("files"), async (req, res, next) => {
  try {
    const instruction = String(req.body.instruction ?? "").trim();
    const files = (req.files as Express.Multer.File[]) ?? [];

    if (!instruction) {
      res.status(400).json({ error: "An analysis instruction is required." });
      return;
    }
    if (files.length === 0) {
      res.status(400).json({ error: "At least one document must be uploaded." });
      return;
    }

    const { analysis, warnings } = await runAnalysis(instruction, files);
    res.status(201).json({ analysis, warnings });
  } catch (err) {
    next(err);
  }
});

analysesRouter.get("/:id", (req, res) => {
  const analysis = getAnalysis(req.params.id);
  if (!analysis) {
    res.status(404).json({ error: "Analysis not found." });
    return;
  }
  res.json({ analysis });
});
