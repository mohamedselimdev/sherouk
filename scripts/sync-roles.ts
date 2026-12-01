/**
 * Makes the permissions and system roles in code the source of truth in the database. Idempotent and safe in any
 * environment: it never touches users, assignments or data. Run it after deploying a release that changes roles.
 *   npm run db:sync-roles   (local D1; staging uses the same sync on deploy)
 */
import { openLocalDb } from "./local-db";
import { PERMISSIONS, ROLE_DEFS, syncRolesAndPermissions } from "../server/auth/rbac";

const { db, close } = await openLocalDb();
await syncRolesAndPermissions(db);
console.log(
  `synced ${Object.keys(PERMISSIONS).length} permissions and ${Object.keys(ROLE_DEFS).length} roles`,
);
await close();
