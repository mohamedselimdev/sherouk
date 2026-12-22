import { Form, useActionData, useOutletContext } from "react-router";
import { ZodError } from "zod";
import type { Route } from "./+types/admin-branches";
import type { AdminOutletContext } from "~/layouts/admin";
import { useT } from "~/i18n/context";
import { FormError, FormOk, inputCls } from "~/components/form";
import { btnOutline, btnPrimary } from "~/components/ui";
import { can, ForbiddenError } from "../../server/auth/rbac";
import {
  archiveBranch,
  createBranch,
  listBranchDetails,
  setBranchHours,
  updateBranchContact,
} from "../../server/branches/service";
import { NotFoundError } from "../../server/catalog/admin";
import { requireStaff, requireStaffAction } from "../../server/http/session";

export async function loader({ request, context, params }: Route.LoaderArgs) {
  const { principal, scope } = await requireStaff(request, context, {
    lang: params.lang,
    permission: "branches:read",
    anyScope: true,
  });
  return {
    branches: await listBranchDetails(scope.db, principal, params.lang === "en" ? "en" : "ar"),
    canManage: can(principal, "branches:write", null),
  };
}

export async function action({ request, context, params }: Route.ActionArgs) {
  const { auth, form } = await requireStaffAction(request, context, { lang: params.lang, anyScope: true });
  const { scope, principal } = auth;
  const branchId = form.get("branchId")?.toString() ?? "";
  const field = (name: string) => form.get(name)?.toString().trim() ?? "";
  try {
    if (form.get("intent") === "add") {
      await createBranch(scope.db, principal, {
        slug: `branch-${crypto.randomUUID().slice(0, 8)}`,
        phone: field("phone") || null,
        pickupEnabled: form.get("pickupEnabled") === "on",
        ar: { name: field("nameAr"), city: field("cityAr"), address: field("addressAr") },
        en: { name: field("nameEn"), city: field("cityEn"), address: field("addressEn") },
      });
      return { ok: true as const };
    }
    if (form.get("intent") === "remove") {
      await archiveBranch(scope.db, principal, field("branchId"));
      return { ok: true as const };
    }
    await updateBranchContact(scope.db, principal, branchId, {
      phone: form.get("phone")?.toString().trim() || null,
      pickupEnabled: form.get("pickupEnabled") === "on",
      offersExams: form.get("offersExams") === "on",
    });
    const hours = Array.from({ length: 7 }, (_, weekday) => {
      const closed = form.get(`closed_${weekday}`) === "on";
      return {
        weekday,
        closed,
        opensAt: closed ? null : form.get(`open_${weekday}`)?.toString() || null,
        closesAt: closed ? null : form.get(`close_${weekday}`)?.toString() || null,
      };
    });
    await setBranchHours(scope.db, principal, branchId, hours);
    return { ok: true as const };
  } catch (e) {
    if (e instanceof ForbiddenError) return { error: "forbidden" as const };
    if (e instanceof ZodError || e instanceof NotFoundError) return { error: "invalid" as const };
    throw e;
  }
}

export default function AdminBranches({ loaderData }: Route.ComponentProps) {
  const { a } = useT();
  const m = a.modules;
  const result = useActionData<typeof action>();
  const { csrf } = useOutletContext<AdminOutletContext>();
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{m.branches}</h1>
      <FormError>{result?.error ? m[result.error] : null}</FormError>
      <FormOk>{result?.ok ? m.saved : null}</FormOk>
      {loaderData.canManage ? (
        <details key={loaderData.branches.length} className="rounded-[2rem_1rem_2rem_1rem] bg-surface shadow-sm p-4">
          <summary className="cursor-pointer font-semibold">{m.addBranch}</summary>
          <AddBranchForm />
        </details>
      ) : null}
      {loaderData.branches.length === 0 ? (
        <p className="rounded-2xl bg-panel p-6 text-center text-muted">{m.empty}</p>
      ) : (
        <ul className="grid gap-4">
          {loaderData.branches.map((b) => (
            <li key={b.id} className="rounded-[2rem_1rem_2rem_1rem] bg-surface shadow-sm p-4">
              <BranchForm branch={b} />
              {loaderData.canManage ? (
                <details className="mt-4 border-t border-sand pt-3 text-sm">
                  <summary className="cursor-pointer text-muted">{m.removeBranch}</summary>
                  <Form method="post" className="mt-2 flex flex-wrap items-center gap-3">
                    <input type="hidden" name="_csrf" value={csrf} />
                    <input type="hidden" name="intent" value="remove" />
                    <input type="hidden" name="branchId" value={b.id} />
                    <p>{m.removeBranchHint}</p>
                    <button type="submit" className={btnOutline}>
                      {m.removeBranchConfirm(b.name ?? b.slug)}
                    </button>
                  </Form>
                </details>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AddBranchForm() {
  const { a } = useT();
  const m = a.modules;
  const { csrf } = useOutletContext<AdminOutletContext>();
  const fields = [
    ["nameAr", m.branchNameAr, "rtl", 120],
    ["nameEn", m.branchNameEn, "ltr", 120],
    ["cityAr", m.cityAr, "rtl", 80],
    ["cityEn", m.cityEn, "ltr", 80],
    ["addressAr", m.addressAr, "rtl", 300],
    ["addressEn", m.addressEn, "ltr", 300],
  ] as const;
  return (
    <Form method="post" className="mt-3 grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="_csrf" value={csrf} />
      <input type="hidden" name="intent" value="add" />
      {fields.map(([name, label, dir, max]) => (
        <label key={name} className="text-sm">
          {label}
          <input name={name} required maxLength={max} dir={dir} className={inputCls} />
        </label>
      ))}
      <label className="text-sm">
        {m.branchPhone}
        <input name="phone" type="tel" dir="ltr" className={inputCls} />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="pickupEnabled" className="size-4 accent-[var(--cta)]" />
        {m.pickup}
      </label>
      <div className="sm:col-span-2">
        <button type="submit" className={btnPrimary}>
          {m.addBranch}
        </button>
      </div>
    </Form>
  );
}

function BranchForm({ branch: b }: { branch: Route.ComponentProps["loaderData"]["branches"][number] }) {
  const { a } = useT();
  const m = a.modules;
  const { csrf } = useOutletContext<AdminOutletContext>();
  const hourFor = (d: number) => b.hours.find((h) => h.weekday === d);
  return (
    <Form method="post" className="grid gap-3">
      <input type="hidden" name="_csrf" value={csrf} />
      <input type="hidden" name="branchId" value={b.id} />
      <p className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-lg font-bold">{b.name}</span>
        <span className="rounded-none bg-panel px-2 py-0.5 text-xs text-muted">
          {b.verified ? m.verified : m.unverified}
        </span>
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm">
          {m.branchPhone}
          <input name="phone" defaultValue={b.phone ?? ""} dir="ltr" className={inputCls} />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="pickupEnabled"
            defaultChecked={b.pickupEnabled}
            className="size-4 accent-[var(--cta)]"
          />
          {m.pickup}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="offersExams"
            defaultChecked={b.offersExams}
            className="size-4 accent-[var(--cta)]"
          />
          {m.exams}
        </label>
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">{m.hours}</legend>
        {m.days.map((day, d) => {
          const h = hourFor(d);
          return (
            <div key={day} className="grid grid-cols-[6rem_1fr_1fr_auto] items-center gap-2 text-sm">
              <span>{day}</span>
              <input
                type="time"
                name={`open_${d}`}
                aria-label={`${day} ${m.opens}`}
                defaultValue={h?.opensAt ?? ""}
                className={`${inputCls} !mt-0`}
              />
              <input
                type="time"
                name={`close_${d}`}
                aria-label={`${day} ${m.closes}`}
                defaultValue={h?.closesAt ?? ""}
                className={`${inputCls} !mt-0`}
              />
              <label className="flex items-center gap-1">
                <input
                  type="checkbox"
                  name={`closed_${d}`}
                  defaultChecked={h?.closed ?? false}
                  className="size-4 accent-[var(--cta)]"
                />
                {m.closed}
              </label>
            </div>
          );
        })}
      </fieldset>
      <div>
        <button type="submit" className={btnPrimary}>
          {m.save}
        </button>
      </div>
    </Form>
  );
}
