import { openDb } from "../main/config";
import { migrate } from "../shared/db/migrate";

const { db, kind } = await openDb();
const applied = await migrate(db);
console.log(applied.length ? `طُبّقت على ${kind}: ${applied.join("، ")}` : `لا ترحيلات جديدة (${kind}).`);
await db.close();
