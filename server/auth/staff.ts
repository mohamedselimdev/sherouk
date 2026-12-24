import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { Db } from "../db";
import { atomically, guard } from "../atomic";
import { invites, roleAssignments, roles, sessions, users } from "../../db/schema";
import { audit, auditStatement } from "../audit";
import {
  dummyPasswordHash,
  hashPassword,
  hmacHex,
  randomToken,
  safeEqual,
  sha256Hex,
  verifyPassword,
} from "../security/crypto";
import { hit, TooManyRequestsError } from "../security/throttle";

export type AuthConfig = { sessionSecret: string };

export class AuthError extends Error {
  constructor(
    public code:
      "invalid_credentials" | "locked" | "invalid_code" | "invalid_invite" | "weak_password" | "no_session",
    message?: string,
  ) {
    super(message ?? code);
    this.name = "AuthError";
  }
}

const ABSOLUTE_MS = 12 * 3600_000;
const IDLE_MS = 2 * 3600_000;
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60_000;
const INVITE_MS = 72 * 3600_000;

export type StaffSession = {
  sessionId: string;
  tokenHash: string;
  user: { id: string; email: string; displayName: string; locale: string };
};

/** Minimum bar for staff passwords: length beats composition rules. */
export function assertStrongPassword(password: string): void {
  if (password.length < 12 || password.length > 200)
    throw new AuthError("weak_password", "Password must be 12 to 200 characters");
}

export async function loginWithPassword(
  db: Db,
  input: { email: string; password: string; ip: string; userAgent?: string },
): Promise<{ token: string }> {
  const email = input.email.trim().toLowerCase();
  await hit(db, `staff-login:ip:${input.ip}`, 20, 600);
  await hit(db, `staff-login:acct:${email}`, 10, 600);

  const [user] = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${email}`)
    .limit(1);
  const hash = user?.passwordHash ?? (await dummyPasswordHash());
  const passwordOk = await verifyPassword(input.password, hash);

  if (!user || user.status !== "active" || !passwordOk) {
    if (user && !passwordOk) {
      const fails = user.failedLogins + 1;
      await db
        .update(users)
        .set({
          failedLogins: fails,
          lockedUntil: fails >= MAX_FAILS ? new Date(Date.now() + LOCK_MS) : user.lockedUntil,
        })
        .where(eq(users.id, user.id));
      await audit(db, { actorId: user.id, action: "auth.login_failed" });
    }
    throw new AuthError("invalid_credentials");
  }
  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) throw new AuthError("invalid_credentials");

  await db.update(users).set({ failedLogins: 0, lockedUntil: null }).where(eq(users.id, user.id));
  const token = randomToken();
  await db.insert(sessions).values({
    userId: user.id,
    tokenHash: await sha256Hex(token),
    expiresAt: new Date(Date.now() + ABSOLUTE_MS),
    // Column kept from the removed second factor; it now marks a fully signed-in session.
    mfaVerifiedAt: new Date(),
    lastSeenAt: new Date(),
    userAgent: input.userAgent?.slice(0, 200),
  });
  await audit(db, { actorId: user.id, action: "auth.password_ok" });
  return { token };
}

export async function getStaffSession(db: Db, token: string | undefined): Promise<StaffSession | null> {
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const [row] = await db
    .select({ s: sessions, u: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.tokenHash, tokenHash))
    .limit(1);
  if (!row) return null;
  const now = Date.now();
  const { s, u } = row;
  // No mfaVerifiedAt = a leftover half-finished login from the old two-step flow.
  if (s.revokedAt || !s.mfaVerifiedAt || s.expiresAt.getTime() <= now || u.status !== "active") return null;
  if (now - s.lastSeenAt.getTime() > IDLE_MS) return null;
  if (now - s.lastSeenAt.getTime() > 60_000) {
    await db
      .update(sessions)
      .set({ lastSeenAt: new Date(now) })
      .where(eq(sessions.id, s.id));
  }
  return {
    sessionId: s.id,
    tokenHash,
    user: {
      id: u.id,
      email: u.email,
      displayName: u.displayName,
      locale: u.locale,
    },
  };
}
export async function logoutStaff(db: Db, session: StaffSession): Promise<void> {
  await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, session.sessionId));
}

export async function revokeAllSessions(db: Db, userId: string, actorId: string | null): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
  await audit(db, { actorId, action: "staff.sessions_revoked", entityType: "user", entityId: userId });
}

/** CSRF token bound to the session; verified on every authenticated state-changing request. */
export function csrfToken(cfg: AuthConfig, session: Pick<StaffSession, "tokenHash">): Promise<string> {
  return hmacHex(cfg.sessionSecret, `csrf:${session.tokenHash}`);
}

export async function verifyCsrf(
  cfg: AuthConfig,
  session: Pick<StaffSession, "tokenHash">,
  submitted: string | null | undefined,
): Promise<boolean> {
  if (!submitted) return false;
  return safeEqual(await csrfToken(cfg, session), submitted);
}

export async function createInvite(
  db: Db,
  input: { actorId: string; email: string; roleKey: string; branchId: string | null },
): Promise<{ token: string; expiresAt: Date }> {
  const [role] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, input.roleKey)).limit(1);
  if (!role) throw new AuthError("invalid_invite", "Unknown role");
  const token = randomToken();
  const expiresAt = new Date(Date.now() + INVITE_MS);
  await db.insert(invites).values({
    email: input.email.trim().toLowerCase(),
    roleId: role.id,
    branchId: input.branchId,
    tokenHash: await sha256Hex(token),
    invitedBy: input.actorId,
    expiresAt,
  });
  await audit(db, {
    actorId: input.actorId,
    action: "staff.invited",
    entityType: "role",
    entityId: input.roleKey,
    branchId: input.branchId,
  });
  return { token, expiresAt };
}

export async function acceptInvite(
  db: Db,
  input: { token: string; displayName: string; password: string; locale: "ar" | "en" },
): Promise<{ userId: string }> {
  assertStrongPassword(input.password);
  const tokenHash = await sha256Hex(input.token);
  const passwordHash = await hashPassword(input.password);
  return atomically(db, async () => {
    const open = and(
      eq(invites.tokenHash, tokenHash),
      isNull(invites.acceptedAt),
      gt(invites.expiresAt, new Date()),
    );
    const [inv] = await db.select().from(invites).where(open).limit(1);
    if (!inv) throw new AuthError("invalid_invite");
    const userId = crypto.randomUUID();
    return {
      statements: [
        // The invite is single-use: two accepts at once cannot both pass this.
        guard(db, sql`exists (select 1 from ${invites} where ${open})`),
        db.update(invites).set({ acceptedAt: new Date() }).where(eq(invites.id, inv.id)),
        db.insert(users).values({
          id: userId,
          email: inv.email,
          displayName: input.displayName.trim().slice(0, 100),
          passwordHash,
          locale: input.locale,
        }),
        db.insert(roleAssignments).values({ userId, roleId: inv.roleId, branchId: inv.branchId }),
        auditStatement(db, {
          actorId: userId,
          action: "staff.invite_accepted",
          entityType: "user",
          entityId: userId,
        }),
      ],
      result: { userId },
    };
  });
}

export { TooManyRequestsError };
