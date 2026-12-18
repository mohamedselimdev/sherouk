import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db";
import { roleAssignments, roles, users } from "../../db/schema";
import { auditStatement } from "../audit";
import { hashPassword } from "../security/crypto";
import { syncRolesAndPermissions } from "./rbac";
import { assertStrongPassword } from "./staff";

export const emailInput = z.string().trim().toLowerCase().pipe(z.string().email().max(254));

/**
 * Creates an HQ admin for an operator who already controls the database (scripts/create-admin.ts).
 * Never called from a route. An existing account is left untouched.
 */
export async function createHqAdmin(db: Db, rawEmail: string, password: string): Promise<string> {
  const email = emailInput.parse(rawEmail);
  assertStrongPassword(password);
  await syncRolesAndPermissions(db);
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) throw new Error("An account with this email already exists; nothing was changed.");
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, "hq_admin"));
  const id = crypto.randomUUID();
  await db.batch([
    db
      .insert(users)
      .values({ id, email, displayName: "HQ Admin", passwordHash: await hashPassword(password) }),
    db.insert(roleAssignments).values({ userId: id, roleId: role!.id }),
    auditStatement(db, { actorId: id, action: "staff.bootstrap_admin", entityType: "user", entityId: id }),
  ]);
  return email;
}
