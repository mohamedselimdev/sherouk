/**
 * Backup and restore drill for the local D1 database (the one `npm run dev` uses), no external tools needed.
 *
 *   npm run db:backup-drill
 *
 * Exports every table to NDJSON, restores the export into a scratch in-memory D1 built from the checked-in
 * migrations, then compares row counts and a content checksum per table. The scratch database is discarded at the end.
 * The export contains personal data and password hashes: it is written under artifacts/ (gitignored) and deleted
 * unless KEEP_DUMP=1. For staging and production use D1 Time Travel (`wrangler d1 time-travel`) or
 * `wrangler d1 export`, and run this drill against a restored copy, never against the live database.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { migrate } from "drizzle-orm/d1/migrator";
import { getPlatformProxy } from "wrangler";
import { createDb } from "../server/db";

const dir = `artifacts/backup/${new Date().toISOString().replace(/[:.]/g, "-")}`;
const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

type Row = Record<string, unknown>;
type Report = { table: string; rows: number; restored: number; sameChecksum: boolean };
const reports: Report[] = [];

async function tablesParentFirst(db: D1Database): Promise<string[]> {
  const names = (
    await db
      .prepare(
        "select name from sqlite_master where type = 'table' and name not like 'sqlite_%' and name not like '_cf_%' and name not like '%migrations' order by name",
      )
      .all<{ name: string }>()
  ).results.map((r) => r.name);
  const parents = new Map<string, Set<string>>();
  for (const t of names) {
    const fks = await db.prepare("select \"table\" as p from pragma_foreign_key_list(?)").bind(t).all<{ p: string }>();
    parents.set(t, new Set(fks.results.map((r) => r.p).filter((p) => p !== t)));
  }
  const order: string[] = [];
  const left = new Set(names);
  while (left.size) {
    const ready = [...left].filter((t) => [...parents.get(t)!].every((p) => !left.has(p)));
    if (!ready.length) throw new Error("Circular foreign keys: cannot order the restore");
    for (const t of ready) {
      order.push(t);
      left.delete(t);
    }
  }
  return order;
}

const readAll = async (db: D1Database, t: string) => (await db.prepare(`select * from ${quote(t)}`).all<Row>()).results;
const checksum = (rows: Row[]) =>
  createHash("sha256")
    .update(rows.map((r) => JSON.stringify(r)).sort().join("\n"))
    .digest("hex");

const source = await getPlatformProxy<{ DB: D1Database }>();
const scratch = await getPlatformProxy<{ DB: D1Database }>({ persist: false });
try {
  const src = source.env.DB;
  const tables = await tablesParentFirst(src);
  mkdirSync(dir, { recursive: true });
  const sums = new Map<string, { rows: number; sum: string }>();
  for (const t of tables) {
    const rows = await readAll(src, t);
    writeFileSync(`${dir}/${t}.ndjson`, rows.map((r) => JSON.stringify(r)).join("\n"));
    sums.set(t, { rows: rows.length, sum: checksum(rows) });
  }

  const dst = scratch.env.DB;
  await migrate(createDb(dst), { migrationsFolder: "db/migrations" });
  for (const t of tables) {
    const rows = readFileSync(`${dir}/${t}.ndjson`, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Row);
    if (rows.length) {
      // Parent tables load first; deferral covers self-references inside one table.
      // shortcut: one batch per table, fine for local data sizes; chunk the batch if a table grows past ~10k rows.
      const statements = rows.map((r) => {
        const cols = Object.keys(r);
        return dst
          .prepare(`insert into ${quote(t)} (${cols.map(quote).join(", ")}) values (${cols.map(() => "?").join(", ")})`)
          .bind(...cols.map((c) => r[c]));
      });
      await dst.batch([dst.prepare("PRAGMA defer_foreign_keys = ON"), ...statements]);
    }
    const restored = await readAll(dst, t);
    reports.push({
      table: t,
      rows: sums.get(t)!.rows,
      restored: restored.length,
      sameChecksum: checksum(restored) === sums.get(t)!.sum,
    });
  }
} finally {
  await source.dispose();
  await scratch.dispose();
  if (process.env.KEEP_DUMP !== "1") rmSync(dir, { recursive: true, force: true });
}

const bad = reports.filter((r) => r.rows !== r.restored || !r.sameChecksum);
for (const r of reports) {
  console.log(`${r.rows === r.restored && r.sameChecksum ? "ok " : "BAD"} ${r.table.padEnd(28)} ${r.rows} -> ${r.restored}`);
}
console.log(
  bad.length
    ? `restore drill FAILED for ${bad.length} table(s)`
    : `restore drill passed: ${reports.length} tables, ${reports.reduce((s, r) => s + r.rows, 0)} rows`,
);
process.exit(bad.length ? 1 : 0);
