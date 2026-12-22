import { Form, useActionData, useOutletContext } from "react-router";
import { ZodError } from "zod";
import type { Route } from "./+types/admin-shipping";
import type { AdminOutletContext } from "~/layouts/admin";
import { useT } from "~/i18n/context";
import { FormError, FormOk, inputCls } from "~/components/form";
import { btnPrimary } from "~/components/ui";
import { ForbiddenError } from "../../server/auth/rbac";
import { listShippingRates, saveShippingRates } from "../../server/orders/shipping-admin";
import { requireStaff, requireStaffAction } from "../../server/http/session";

export async function loader({ request, context, params }: Route.LoaderArgs) {
  const { principal, scope } = await requireStaff(request, context, {
    lang: params.lang,
    permission: "shipping:manage",
  });
  return { rates: await listShippingRates(scope.db, principal) };
}

export async function action({ request, context, params }: Route.ActionArgs) {
  const { auth, form } = await requireStaffAction(request, context, { lang: params.lang });
  try {
    await saveShippingRates(auth.scope.db, auth.principal, form);
    return { ok: true as const };
  } catch (e) {
    if (e instanceof ForbiddenError) return { error: "forbidden" as const };
    if (e instanceof ZodError) return { error: "invalid" as const };
    throw e;
  }
}

const egp = (piasters: number | null | undefined) => (piasters == null ? "" : String(piasters / 100));

export default function AdminShipping({ loaderData }: Route.ComponentProps) {
  const { a, lang } = useT();
  const m = a.modules;
  const result = useActionData<typeof action>();
  const { csrf } = useOutletContext<AdminOutletContext>();
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{m.shipping}</h1>
      <p className="text-sm text-muted">{m.shippingNote}</p>
      <FormError>{result && "error" in result && result.error ? m[result.error] : null}</FormError>
      <FormOk>{result && "ok" in result ? m.saved : null}</FormOk>
      <Form method="post" className="space-y-4">
        <input type="hidden" name="_csrf" value={csrf} />
        <div className="overflow-x-auto rounded-[2rem_1rem_2rem_1rem] bg-surface shadow-sm">
          <table className="w-full min-w-[480px] text-sm">
            <thead className="text-start text-muted">
              <tr>
                <th className="p-3 text-start">{m.governorate}</th>
                <th className="p-3 text-start">{m.shippingFee}</th>
                <th className="p-3 text-start">{m.freeOver}</th>
                <th className="p-3 text-start">{m.activeCol}</th>
              </tr>
            </thead>
            <tbody>
              {loaderData.rates.map((g) => (
                <tr key={g.key} className="border-t border-sand">
                  <td className="p-3 font-semibold">{lang === "ar" ? g.ar : g.en}</td>
                  <td className="p-3">
                    <input
                      name={`fee_${g.key}`}
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      defaultValue={egp(g.rate?.feePiasters) || "0"}
                      className={`${inputCls} w-28`}
                      aria-label={`${m.shippingFee} ${lang === "ar" ? g.ar : g.en}`}
                    />
                  </td>
                  <td className="p-3">
                    <input
                      name={`free_${g.key}`}
                      type="number"
                      step="0.01"
                      min="0"
                      defaultValue={egp(g.rate?.freeOverPiasters)}
                      className={`${inputCls} w-28`}
                      aria-label={`${m.freeOver} ${lang === "ar" ? g.ar : g.en}`}
                    />
                  </td>
                  <td className="p-3">
                    <input
                      name={`active_${g.key}`}
                      type="checkbox"
                      defaultChecked={g.rate?.active ?? false}
                      className="size-5"
                      aria-label={`${m.activeCol} ${lang === "ar" ? g.ar : g.en}`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button type="submit" className={btnPrimary}>
          {m.saveShipping}
        </button>
      </Form>
    </div>
  );
}
