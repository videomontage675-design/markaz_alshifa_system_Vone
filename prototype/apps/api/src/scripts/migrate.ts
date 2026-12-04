import { openDb } from "../config";
import { migrate } from "../db/migrate";

const { db, kind } = await openDb();
const applied = await migrate(db);
console.log(applied.length ? `طُبّقت على ${kind}: ${applied.join("، ")}` : `لا ترحيلات جديدة (${kind}).`);
await db.close();
