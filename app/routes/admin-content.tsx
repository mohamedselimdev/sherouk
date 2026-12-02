import { Form, useActionData, useNavigation, useOutletContext } from "react-router";
import { ZodError } from "zod";
import type { Route } from "./+types/admin-content";
import type { AdminOutletContext } from "~/layouts/admin";
import { useT } from "~/i18n/context";
import { FormError, FormOk, inputCls } from "~/components/form";
import { btnPrimary } from "~/components/ui";
import { ForbiddenError } from "../../server/auth/rbac";
import { requireStaff, requireStaffAction } from "../../server/http/session";
import { getSiteSettings, saveSiteSettings, type SiteSettings } from "../../server/settings/site";

export async function loader({ request, context, params }: Route.LoaderArgs) {
  const { scope } = await requireStaff(request, context, { lang: params.lang, permission: "content:write" });
  return { settings: await getSiteSettings(scope.db) };
}

export async function action({ request, context, params }: Route.ActionArgs) {
  const { auth, form } = await requireStaffAction(request, context, { lang: params.lang });
  try {
    await saveSiteSettings(auth.scope.db, auth.principal, Object.fromEntries(form));
    return { ok: true as const };
  } catch (e) {
    if (e instanceof ForbiddenError) return { error: "forbidden" as const };
    if (e instanceof ZodError) return { error: "invalid" as const };
    throw e;
  }
}

export default function AdminContent({ loaderData }: Route.ComponentProps) {
  const { a } = useT();
  const m = a.modules;
  const result = useActionData<typeof action>();
  const { csrf } = useOutletContext<AdminOutletContext>();
  const busy = useNavigation().state !== "idle";
  const s = loaderData.settings;
  const field = (name: keyof SiteSettings, label: string, dir?: "ltr" | "rtl") => (
    <label className="grid gap-1 text-sm">
      {label}
      <input name={name} defaultValue={s[name]} dir={dir} maxLength={200} className={inputCls} />
    </label>
  );
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{m.siteContent}</h1>
      <p className="text-sm text-muted">{m.siteContentHint}</p>
      <FormError>{result && "error" in result && result.error ? m[result.error] : null}</FormError>
      <FormOk>{result && "ok" in result ? m.saved : null}</FormOk>
      <Form method="post" className="grid gap-5 rounded-card border border-sand bg-surface p-4">
        <input type="hidden" name="_csrf" value={csrf} />
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-1 font-semibold">{m.contactLinks}</legend>
          {field("whatsapp", m.whatsappNumber, "ltr")}
          {field("phone", m.footerPhone, "ltr")}
          {field("instagram", "Instagram", "ltr")}
          {field("facebook", "Facebook", "ltr")}
          {field("tiktok", "TikTok", "ltr")}
        </fieldset>
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-1 font-semibold">{m.announcementTitle}</legend>
          {field("announcementAr", m.arabicVersion, "rtl")}
          {field("announcementEn", m.englishVersion, "ltr")}
        </fieldset>
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-1 font-semibold">{m.bannerTitles}</legend>
          {field("banner1Ar", `1 - ${m.arabicVersion}`, "rtl")}
          {field("banner1En", `1 - ${m.englishVersion}`, "ltr")}
          {field("banner2Ar", `2 - ${m.arabicVersion}`, "rtl")}
          {field("banner2En", `2 - ${m.englishVersion}`, "ltr")}
        </fieldset>
        <div>
          <button type="submit" disabled={busy} className={btnPrimary}>
            {m.save}
          </button>
        </div>
      </Form>
    </div>
  );
}
