import fs from "fs";
import path from "path";
import Database from "better-sqlite3";
import { config } from "../config";
import { SCHEMA_SQL } from "./schema";

fs.mkdirSync(path.dirname(config.databasePath), { recursive: true });

export const db = new Database(config.databasePath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(SCHEMA_SQL);
