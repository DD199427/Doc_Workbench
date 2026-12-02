import fs from "fs";
import path from "path";
import { v4 as uuid } from "uuid";
import multer from "multer";
import { config } from "../config";

fs.mkdirSync(config.uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, config.uploadDir),
  filename: (_req, file, cb) => {
    // Never trust the original filename for the on-disk name (path traversal,
    // collisions, odd characters) — original name is kept only as metadata.
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uuid()}${ext}`);
  },
});

export const upload = multer({
  storage,
  limits: {
    fileSize: config.maxFileSizeBytes,
    files: config.maxFilesPerRequest,
  },
});
