import "server-only";
import { openDb, type Db } from "./connection";

// One connection per server process; survives dev hot reloads.
const globalForDb = globalThis as unknown as { __db?: Db };

export const db: Db = globalForDb.__db ?? openDb();
if (process.env.NODE_ENV !== "production") globalForDb.__db = db;
