import express from "express";
import cors from "cors";
import { config } from "./config";
import { analysesRouter } from "./routes/analyses";
import { errorHandler } from "./middleware/errorHandler";
import "./db/client"; // ensures schema is created on boot

const app = express();

app.use(cors({ origin: config.frontendOrigin }));
app.use(express.json());

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.use("/api/analyses", analysesRouter);

app.use(errorHandler);

app.listen(config.port, () => {
  // eslint-disable-next-line no-console
  console.log(`Backend listening on http://localhost:${config.port}`);
});
