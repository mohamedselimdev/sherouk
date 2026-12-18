import { getPlatformProxy } from "wrangler";
import { createDb } from "../server/db";

/** The same local D1 database that `npm run dev` uses (state under `.wrangler/`). */
export async function openLocalDb() {
  const proxy = await getPlatformProxy<{ DB: D1Database }>();
  return { db: createDb(proxy.env.DB), close: () => proxy.dispose() };
}
