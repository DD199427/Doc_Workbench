import path from "path";
import dotenv from "dotenv";

dotenv.config();

const root = path.resolve(__dirname, "..");

export const config = {
  port: Number(process.env.PORT ?? 4000),
  databasePath: path.resolve(root, process.env.DATABASE_PATH ?? "./data/workbench.sqlite"),
  uploadDir: path.resolve(root, process.env.UPLOAD_DIR ?? "./uploads"),
  maxFileSizeBytes: Number(process.env.MAX_FILE_SIZE_BYTES ?? 10 * 1024 * 1024),
  maxFilesPerRequest: Number(process.env.MAX_FILES_PER_REQUEST ?? 10),
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? "http://localhost:5173",
};
