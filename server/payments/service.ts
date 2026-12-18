import { and, asc, eq, inArray, isNotNull, lt, sql } from "drizzle-orm";
import type { Db } from "../db";
import { atomically, guard, isUniqueViolation, type Plan, type Statement } from "../atomic";
import { ledgerEntries, orders, paymentAttempts, paymentEvents, refunds } from "../../db/schema";
import { audit, auditStatement } from "../audit";
import { requirePermission, type Principal } from "../auth/rbac";
import { findOrder, orderGuard, planOrderPaid, type PaidOutcome } from "../orders/service";
import { PaymentProviderError, type NormalizedEvent, type PaymentProvider } from "./provider";

export class PaymentStartError extends Error {
  constructor(
    public code: "not_payable" | "provider",
    message?: string,
  ) {
    super(message ?? code);
    this.name = "PaymentStartError";
  }
}

/**
 * Opens a new payment attempt for an unpaid online order and returns the provider's hosted-checkout URL.
 * The order and its stock hold are untouched; only a verified provider event can make it paid.
 */
export async function startOnlinePayment(
  db: Db,
  provider: PaymentProvider,
  ref: string,
  urls: { returnUrl: string; notificationUrl: string },
): Promise<{ redirectUrl: string }> {
  const prepared = await atomically(
    db,
    async () => {
      const o = await findOrder(db, { ref });
      const open =
        o.status === "pending_payment" && (o.paymentStatus === "unpaid" || o.paymentStatus === "failed");
      if (!open || o.paymentMethod !== "online" || (o.expiresAt && o.expiresAt.getTime() <= Date.now()))
        throw new PaymentStartError("not_payable");
      const [{ n }] = await db
        .select({ n: sql<number>`count(*)` })
        .from(paymentAttempts)
        .where(eq(paymentAttempts.orderId, o.id));
      const attempt = { id: crypto.randomUUID(), specialReference: `${o.ref}-${n! + 1}` };
      return {
        statements: [
          orderGuard(db, o),
          db.insert(paymentAttempts).values({
            ...attempt,
            orderId: o.id,
            provider: provider.name,
            amountPiasters: o.totalPiasters,
          }),
        ],
        result: { order: o, attempt },
      };
    },
    // Two starts at once drew the same attempt number: re-planning takes the next one.
    (e) => isUniqueViolation(e, "payment_attempts.special_reference"),
  );

  try {
    const checkout = await provider.createCheckout({
      reference: prepared.attempt.specialReference,
      amountPiasters: prepared.order.totalPiasters,
      description: `Order ${prepared.order.ref}`,
      customer: {
        name: prepared.order.contactName,
        phone: prepared.order.contactPhone,
        email: prepared.order.contactEmail,
      },
      returnUrl: urls.returnUrl,
      notificationUrl: urls.notificationUrl,
    });
    await db
      .update(paymentAttempts)
      .set({
        status: "pending",
        providerIntentionId: checkout.intentionId,
        providerOrderId: checkout.providerOrderId,
        updatedAt: new Date(),
      })
      .where(eq(paymentAttempts.id, prepared.attempt.id));
    return { redirectUrl: checkout.redirectUrl };
  } catch (e) {
    await db
      .update(paymentAttempts)
      .set({ status: "failed", failureReason: "provider_error", updatedAt: new Date() })
      .where(eq(paymentAttempts.id, prepared.attempt.id));
    if (e instanceof PaymentProviderError) throw new PaymentStartError("provider", e.message);
    throw e;
  }
}

export type EventOutcome =
  | "duplicate"
  | "unknown_order"
  | "amount_mismatch"
  | "pending"
  | "paid"
  | "already_paid"
  | "paid_needs_attention"
  | "failed"
  | "ignored_after_paid"
  | "refund_recorded"
  | "refund_ignored";

function eventKey(e: NormalizedEvent): string {
  return [
    e.transactionId,
    e.success,
    e.pending,
    e.errorOccurred,
    e.isVoided,
    e.isRefunded,
    e.isCaptured,
    e.refundedAmountPiasters,
  ].join(":");
}

/**
 * Applies a verified provider event. Safe to call any number of times, in any order:
 * - an identical replay is a no-op (unique event key);
 * - money moves only when the amount, currency and order match what we expected;
 * - a failure that arrives after a success never un-pays an order.
 */
export async function handleProviderEvent(
  db: Db,
  ev: NormalizedEvent,
): Promise<{ outcome: EventOutcome; orderRef?: string }> {
  return atomically(
    db,
    () => planEvent(db, ev),
    // The same callback delivered twice at once: re-planning reports it as a duplicate.
    (e) => isUniqueViolation(e, "payment_events."),
  );
}

type EventPlan = Plan<{ outcome: EventOutcome; orderRef?: string }>;

async function planEvent(db: Db, ev: NormalizedEvent): Promise<EventPlan> {
  const key = eventKey(ev);
  const [seen] = await db
    .select({ id: paymentEvents.id })
    .from(paymentEvents)
    .where(and(eq(paymentEvents.provider, ev.provider), eq(paymentEvents.eventKey, key)))
    .limit(1);
  if (seen) return { statements: [], result: { outcome: "duplicate" } };

  // One query, so the attempt and its order are read from the same moment.
  const [found] = await db
    .select({ attempt: paymentAttempts, order: orders })
    .from(paymentAttempts)
    .innerJoin(orders, eq(orders.id, paymentAttempts.orderId))
    .where(
      ev.providerOrderId
        ? and(
            eq(paymentAttempts.provider, ev.provider),
            eq(paymentAttempts.providerOrderId, ev.providerOrderId),
          )
        : eq(paymentAttempts.specialReference, ev.merchantReference ?? "\u0000"),
    )
    .limit(1);

  /** The event row is written in the same batch as its effects, so neither exists without the other. */
  const finish = (outcome: EventOutcome, effects: Statement[] = []): EventPlan => ({
    statements: [
      ...effects,
      db.insert(paymentEvents).values({
        provider: ev.provider,
        eventKey: key,
        providerTransactionId: ev.transactionId,
        amountPiasters: ev.amountPiasters,
        outcome,
        payload: ev.payload,
        attemptId: found?.attempt.id ?? null,
        orderId: found?.order.id ?? null,
      }),
    ],
    result: { outcome, orderRef: found?.order.ref },
  });
  if (!found) return finish("unknown_order");
  const { attempt, order } = found;

  if (ev.currency !== attempt.currency) return finish("amount_mismatch");

  if (ev.isRefunded || ev.isVoided) {
    const refund = await planRefundEvent(db, ev, attempt.id, order);
    return finish(refund.result, refund.statements);
  }
  if (ev.amountPiasters !== attempt.amountPiasters) return finish("amount_mismatch");
  if (ev.pending) return finish("pending");

  if (ev.success && !ev.errorOccurred) {
    if (attempt.status === "paid") return finish("already_paid");
    const paid = await planOrderPaid(db, order.ref, { type: "provider", providerRef: ev.transactionId });
    const mapped: Record<PaidOutcome, EventOutcome> = {
      paid: "paid",
      already_paid: "already_paid",
      reopened_after_late_payment: "paid",
      needs_attention: "paid_needs_attention",
    };
    return finish(mapped[paid.result.outcome], [
      orderGuard(db, order),
      db
        .update(paymentAttempts)
        .set({ status: "paid", providerTransactionId: ev.transactionId, updatedAt: new Date() })
        .where(eq(paymentAttempts.id, attempt.id)),
      ...(paid.statements.length ? paid.statements : [touchOrder(db, order.id)]),
    ]);
  }

  // A failed callback: never downgrade a payment that already succeeded.
  if (attempt.status === "paid" || order.paymentStatus === "paid") return finish("ignored_after_paid");
  return finish("failed", [
    orderGuard(db, order),
    db
      .update(paymentAttempts)
      .set({
        status: "failed",
        failureReason: "declined",
        providerTransactionId: ev.transactionId,
        updatedAt: new Date(),
      })
      .where(eq(paymentAttempts.id, attempt.id)),
    db
      .update(orders)
      .set({
        paymentStatus: order.paymentStatus === "unpaid" ? "failed" : order.paymentStatus,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id)),
  ]);
}

/** Bumps the order's `rev`, so any plan built from the older state is rebuilt. */
const touchOrder = (db: Db, orderId: string) =>
  db.update(orders).set({ updatedAt: new Date() }).where(eq(orders.id, orderId));

/**
 * Provider refund/void callbacks report the cumulative refunded amount for the transaction, so the delta against what
 * we already recorded is what is new. This makes a refund we executed ourselves and its later callback count once.
 */
async function planRefundEvent(
  db: Db,
  ev: NormalizedEvent,
  attemptId: string,
  order: typeof orders.$inferSelect,
): Promise<Plan<EventOutcome>> {
  const ignored: Plan<EventOutcome> = { statements: [], result: "refund_ignored" };
  if (order.paymentStatus !== "paid" && order.paymentStatus !== "refunded") return ignored;
  const cumulative = ev.isVoided
    ? ev.amountPiasters
    : ev.refundedAmountPiasters > 0
      ? ev.refundedAmountPiasters
      : ev.amountPiasters;
  const [{ recorded }] = await db
    .select({ recorded: sql<number>`coalesce(sum(${refunds.amountPiasters}), 0)` })
    .from(refunds)
    .where(and(eq(refunds.orderId, order.id), eq(refunds.status, "succeeded")));
  const delta = cumulative - recorded!;
  if (delta <= 0) return ignored;

  const [open] = await db
    .select()
    .from(refunds)
    .where(
      and(
        eq(refunds.orderId, order.id),
        inArray(refunds.status, ["approved", "requested"]),
        eq(refunds.amountPiasters, delta),
      ),
    )
    .limit(1);
  const refundId = open?.id ?? crypto.randomUUID();
  return {
    statements: [
      orderGuard(db, order),
      open
        ? db
            .update(refunds)
            .set({ status: "succeeded", providerRefundId: ev.transactionId, updatedAt: new Date() })
            .where(eq(refunds.id, open.id))
        : db.insert(refunds).values({
            id: refundId,
            orderId: order.id,
            attemptId,
            amountPiasters: delta,
            status: "succeeded",
            reason: "refund made at the provider",
            providerRefundId: ev.transactionId,
          }),
      refundLedgerStatement(db, order.id, refundId, delta),
      settleRefundsStatement(db, order.id),
    ],
    result: "refund_recorded",
  };
}

const refundLedgerStatement = (db: Db, orderId: string, refundId: string, amount: number) =>
  db
    .insert(ledgerEntries)
    .values({ orderId, type: "refund", amountPiasters: -amount, reference: `refund:${refundId}` })
    .onConflictDoNothing();

/** Marks the order refunded once succeeded refunds cover its total. Always bumps the order's `rev`. */
function settleRefundsStatement(db: Db, orderId: string) {
  const covered = sql`(select coalesce(sum(${refunds.amountPiasters}), 0) from ${refunds} where ${refunds.orderId} = ${orderId} and ${refunds.status} = 'succeeded') >= ${orders.totalPiasters}`;
  return db
    .update(orders)
    .set({
      paymentStatus: sql`case when ${covered} then 'refunded' else ${orders.paymentStatus} end`,
      needsRefund: sql`case when ${covered} then 0 else ${orders.needsRefund} end`,
      updatedAt: new Date(),
    })
    .where(eq(orders.id, orderId));
}

/** Recovers payments whose webhook never arrived by asking the provider, then applying the same logic as a webhook. */
export async function reconcilePendingPayments(
  db: Db,
  provider: PaymentProvider,
  opts: { olderThanMinutes?: number; limit?: number } = {},
): Promise<{ checked: number; changed: number }> {
  if (!provider.inquire) return { checked: 0, changed: 0 };
  const cutoff = new Date(Date.now() - (opts.olderThanMinutes ?? 10) * 60_000);
  const pending = await db
    .select()
    .from(paymentAttempts)
    .where(
      and(
        eq(paymentAttempts.status, "pending"),
        isNotNull(paymentAttempts.providerOrderId),
        lt(paymentAttempts.createdAt, cutoff),
      ),
    )
    .orderBy(asc(paymentAttempts.createdAt))
    .limit(opts.limit ?? 25);
  let changed = 0;
  for (const a of pending) {
    const ev = await provider
      .inquire({ reference: a.specialReference, providerOrderId: a.providerOrderId })
      .catch(() => null);
    if (!ev) continue;
    const { outcome } = await handleProviderEvent(db, ev);
    if (outcome !== "duplicate" && outcome !== "pending") changed++;
  }
  return { checked: pending.length, changed };
}

export class RefundError extends Error {
  constructor(
    public code: "not_paid" | "too_much" | "same_person" | "bad_state" | "provider",
    message?: string,
  ) {
    super(message ?? code);
    this.name = "RefundError";
  }
}

async function alreadyRefundedOrPending(db: Db, orderId: string): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`coalesce(sum(${refunds.amountPiasters}), 0)` })
    .from(refunds)
    .where(
      and(eq(refunds.orderId, orderId), inArray(refunds.status, ["requested", "approved", "succeeded"])),
    );
  return r!.n;
}

/** Support asks for a refund; it only becomes money movement after a different person with `refunds:approve` approves it. */
export async function requestRefund(
  db: Db,
  principal: Principal,
  ref: string,
  amountPiasters: number,
  reason: string,
): Promise<{ id: string }> {
  requirePermission(principal, "refunds:request");
  if (!Number.isInteger(amountPiasters) || amountPiasters <= 0)
    throw new RefundError("too_much", "amount must be a positive integer");
  if (reason.trim().length < 3) throw new RefundError("bad_state", "reason required");
  return atomically(db, async () => {
    const o = await findOrder(db, { ref });
    if (o.paymentStatus !== "paid") throw new RefundError("not_paid");
    if ((await alreadyRefundedOrPending(db, o.id)) + amountPiasters > o.totalPiasters)
      throw new RefundError("too_much");
    const [attempt] = await db
      .select()
      .from(paymentAttempts)
      .where(and(eq(paymentAttempts.orderId, o.id), eq(paymentAttempts.status, "paid")))
      .limit(1);
    const id = crypto.randomUUID();
    return {
      statements: [
        orderGuard(db, o),
        db.insert(refunds).values({
          id,
          orderId: o.id,
          attemptId: attempt?.id ?? null,
          amountPiasters,
          reason: reason.trim().slice(0, 300),
          requestedBy: principal.userId,
        }),
        touchOrder(db, o.id),
        auditStatement(db, {
          actorId: principal.userId,
          action: "refund.requested",
          entityType: "order",
          entityId: o.id,
          branchId: o.branchId,
          detail: `${amountPiasters}`,
        }),
      ],
      result: { id },
    };
  });
}

export async function rejectRefund(
  db: Db,
  principal: Principal,
  refundId: string,
  why: string,
): Promise<void> {
  requirePermission(principal, "refunds:approve");
  const [r] = await db
    .update(refunds)
    .set({
      status: "rejected",
      failureReason: why.slice(0, 200),
      approvedBy: principal.userId,
      updatedAt: new Date(),
    })
    .where(and(eq(refunds.id, refundId), eq(refunds.status, "requested")))
    .returning({ id: refunds.id });
  if (!r) throw new RefundError("bad_state");
  await audit(db, {
    actorId: principal.userId,
    action: "refund.rejected",
    entityType: "refund",
    entityId: refundId,
  });
}

/**
 * Four-eyes approval, then execution: card refunds go through the provider adapter; COD cash refunds are recorded as
 * manual. The order only becomes `refunded` when succeeded refunds cover the full total.
 */
export async function approveRefund(
  db: Db,
  principal: Principal,
  refundId: string,
  provider: PaymentProvider | null,
): Promise<{ status: "succeeded" | "failed" }> {
  requirePermission(principal, "refunds:approve");
  const claimed = await atomically(db, async () => {
    const [r] = await db.select().from(refunds).where(eq(refunds.id, refundId)).limit(1);
    if (!r || r.status !== "requested") throw new RefundError("bad_state");
    if (r.requestedBy === principal.userId) throw new RefundError("same_person");
    const o = await findOrder(db, { id: r.orderId });
    const [a] = r.attemptId
      ? await db.select().from(paymentAttempts).where(eq(paymentAttempts.id, r.attemptId)).limit(1)
      : [];
    return {
      statements: [
        guard(
          db,
          sql`exists (select 1 from ${refunds} where ${refunds.id} = ${refundId} and ${refunds.status} = 'requested')`,
        ),
        db
          .update(refunds)
          .set({ status: "approved", approvedBy: principal.userId, updatedAt: new Date() })
          .where(eq(refunds.id, refundId)),
        auditStatement(db, {
          actorId: principal.userId,
          action: "refund.approved",
          entityType: "refund",
          entityId: refundId,
          branchId: o.branchId,
        }),
      ],
      result: { refund: r, order: o, attempt: a },
    };
  });

  let providerRefundId: string;
  if (claimed.order.paymentMethod === "cod" || !claimed.attempt) {
    providerRefundId = `manual:${refundId}`;
  } else {
    try {
      if (!provider?.refund || !claimed.attempt.providerTransactionId)
        throw new PaymentProviderError("refund execution is not configured");
      providerRefundId = (
        await provider.refund({
          transactionId: claimed.attempt.providerTransactionId,
          amountPiasters: claimed.refund.amountPiasters,
        })
      ).providerRefundId;
    } catch (e) {
      await db
        .update(refunds)
        .set({ status: "failed", failureReason: (e as Error).message.slice(0, 200), updatedAt: new Date() })
        // The provider's callback may already have confirmed this refund; that answer wins.
        .where(and(eq(refunds.id, refundId), eq(refunds.status, "approved")));
      return { status: "failed" as const };
    }
  }
  await db.batch([
    db
      .update(refunds)
      .set({ status: "succeeded", providerRefundId, updatedAt: new Date() })
      .where(eq(refunds.id, refundId)),
    refundLedgerStatement(db, claimed.order.id, refundId, claimed.refund.amountPiasters),
    settleRefundsStatement(db, claimed.order.id),
  ]);
  return { status: "succeeded" as const };
}

/** Payment attempts, refunds and the ledger total for the admin order page. */
export async function getPaymentInfo(db: Db, orderId: string) {
  const [attempts, refundRows, ledger] = await Promise.all([
    db
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.orderId, orderId))
      .orderBy(asc(paymentAttempts.createdAt)),
    db.select().from(refunds).where(eq(refunds.orderId, orderId)).orderBy(asc(refunds.createdAt)),
    db
      .select({ total: sql<number>`coalesce(sum(${ledgerEntries.amountPiasters}), 0)` })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.orderId, orderId)),
  ]);
  return { attempts, refunds: refundRows, ledgerTotal: ledger[0]!.total };
}
