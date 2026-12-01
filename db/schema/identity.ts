import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { NOW_MS, bool, createdAt, id, oneOf, timestamp, updatedAt } from "./columns";
import { branches } from "./branches";


export const userStatus = ["active", "disabled"] as const;

/** Staff accounts. Customers are a separate table: staff and shoppers never share credentials or sessions. */
export const users = sqliteTable(
  "users",
  {
    id: id(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    displayName: text("display_name").notNull(),
    locale: text("locale").notNull().default("ar"),
    status: text("status", { enum: userStatus }).notNull().default("active"),
    /** AES-GCM encrypted TOTP secret (base64). Null until the user enrols. */
    mfaSecretEnc: text("mfa_secret_enc"),
    mfaEnrolledAt: timestamp("mfa_enrolled_at"),
    /** Last accepted TOTP time-step; blocks replay of the same code. */
    mfaLastStep: integer("mfa_last_step"),
    failedLogins: integer("failed_logins").notNull().default(0),
    lockedUntil: timestamp("locked_until"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    oneOf("users_status_chk", t.status, userStatus),
    uniqueIndex("users_email_lower_uq").on(sql`lower(${t.email})`),
    check("users_locale_chk", sql`${t.locale} in ('ar','en')`),
  ],
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** SHA-256 of the cookie token; the token itself is never stored. */
    tokenHash: text("token_hash").notNull().unique(),
    /** Null until the second factor is verified; an unverified session grants nothing. */
    mfaVerifiedAt: timestamp("mfa_verified_at"),
    createdAt: createdAt(),
    lastSeenAt: timestamp("last_seen_at").notNull().default(NOW_MS),
    expiresAt: timestamp("expires_at").notNull(),
    revokedAt: timestamp("revoked_at"),
    userAgent: text("user_agent"),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const roles = sqliteTable("roles", {
  id: id(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  /** System roles cannot be deleted or have their permissions edited. */
  system: bool("system").notNull().default(false),
  createdAt: createdAt(),
});

export const permissions = sqliteTable("permissions", {
  key: text("key").primaryKey(),
  description: text("description").notNull(),
});

export const rolePermissions = sqliteTable(
  "role_permissions",
  {
    roleId: text("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permissionKey: text("permission_key")
      .notNull()
      .references(() => permissions.key, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.roleId, t.permissionKey] })],
);

/** `branchId` null means the role applies to every branch. */
export const roleAssignments = sqliteTable(
  "role_assignments",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roleId: text("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "restrict" }),
    branchId: text("branch_id").references(() => branches.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("role_assignments_branch_uq")
      .on(t.userId, t.roleId, t.branchId)
      .where(sql`${t.branchId} is not null`),
    uniqueIndex("role_assignments_global_uq")
      .on(t.userId, t.roleId)
      .where(sql`${t.branchId} is null`),
    index("role_assignments_user_idx").on(t.userId),
  ],
);

export const invites = sqliteTable("invites", {
  id: id(),
  email: text("email").notNull(),
  roleId: text("role_id")
    .notNull()
    .references(() => roles.id, { onDelete: "restrict" }),
  branchId: text("branch_id").references(() => branches.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  invitedBy: text("invited_by").references(() => users.id, { onDelete: "set null" }),
  expiresAt: timestamp("expires_at").notNull(),
  acceptedAt: timestamp("accepted_at"),
  createdAt: createdAt(),
});

export const customers = sqliteTable(
  "customers",
  {
    id: id(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    name: text("name").notNull(),
    phone: text("phone"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("customers_email_lower_uq").on(sql`lower(${t.email})`)],
);

export const customerSessions = sqliteTable(
  "customer_sessions",
  {
    id: id(),
    customerId: text("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    createdAt: createdAt(),
    lastSeenAt: timestamp("last_seen_at").notNull().default(NOW_MS),
    expiresAt: timestamp("expires_at").notNull(),
    revokedAt: timestamp("revoked_at"),
  },
  (t) => [index("customer_sessions_customer_idx").on(t.customerId)],
);

/** Fixed-window counters for login/invite/upload throttling. Key examples: `login:ip:1.2.3.4`. */
export const rateLimits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: timestamp("reset_at").notNull(),
});

export const auditEntries = sqliteTable(
  "audit_entries",
  {
    id: id(),
    actorType: text("actor_type").notNull().default("staff"),
    actorId: text("actor_id"),
    action: text("action").notNull(),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    branchId: text("branch_id"),
    /** Small, sanitised facts only (never secrets, card data or full PII). */
    detail: text("detail"),
    correlationId: text("correlation_id"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_entity_idx").on(t.entityType, t.entityId), index("audit_created_idx").on(t.createdAt)],
);
