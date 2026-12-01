import { getPlatformProxy } from "wrangler";
import { createDb } from "../server/db";

/** The same local D1 database that `npm run dev` uses (state under `.wrangler/`). */
export async function openLocalDb() {
  // SEED_ENV=staging targets that environment's remote D1 instead (its binding is marked "remote": true).
  const proxy = await getPlatformProxy<{ DB: D1Database }>({ environment: process.env.SEED_ENV });
  return { db: createDb(proxy.env.DB), close: () => proxy.dispose() };
}
