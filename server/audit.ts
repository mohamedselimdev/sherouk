import type { Db } from "./db";
import { auditEntries } from "../db/schema";

export type AuditInput = {
  actorId: string | null;
  actorType?: "staff" | "customer" | "system";
  action: string;
  entityType?: string;
  entityId?: string;
  branchId?: string | null;
  /** Keep it short and free of secrets or personal data. */
  detail?: string;
  correlationId?: string;
};

/** The insert as a statement, so it can join the batch it records. */
export function auditStatement(db: Db, entry: AuditInput) {
  return db.insert(auditEntries).values({
    actorId: entry.actorId,
    actorType: entry.actorType ?? "staff",
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    branchId: entry.branchId ?? null,
    detail: entry.detail?.slice(0, 500),
    correlationId: entry.correlationId,
  });
}

export async function audit(db: Db, entry: AuditInput): Promise<void> {
  await auditStatement(db, entry);
}
