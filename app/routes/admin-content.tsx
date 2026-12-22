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
import { BANNER_SLOTS, getBanners, setBanner } from "../../server/settings/banners";
import { prepareImageUpload, UploadRejected } from "../../server/catalog/upload";

export async function loader({ request, context, params }: Route.LoaderArgs) {
  const { scope } = await requireStaff(request, context, { lang: params.lang, permission: "content:write" });
  const [settings, banners] = await Promise.all([getSiteSettings(scope.db), getBanners(scope.db)]);
  return { settings, banners };
}

export async function action({ request, context, params }: Route.ActionArgs) {
  // The permission is checked here, before anything is written to the bucket.
  const { auth, form } = await requireStaffAction(request, context, {
    lang: params.lang,
    permission: "content:write",
  });
  const { db, env } = auth.scope;
  const intent = form.get("intent");
  try {
    if (intent === "banner-upload") {
      const upload = await prepareImageUpload(form.get("file"));
      await env.MEDIA.put(upload.key, upload.body, { httpMetadata: { contentType: upload.contentType } });
      let old: string | null;
      try {
        old = await setBanner(db, auth.principal, form.get("slot"), {
          key: upload.key,
          altAr: String(form.get("altAr") ?? ""),
          altEn: String(form.get("altEn") ?? ""),
          link: String(form.get("link") ?? ""),
        });
      } catch (e) {
        await env.MEDIA.delete(upload.key);
        throw e;
      }
      if (old) await env.MEDIA.delete(old);
    } else if (intent === "banner-reset") {
      const old = await setBanner(db, auth.principal, form.get("slot"), null);
      if (old) await env.MEDIA.delete(old);
    } else {
      await saveSiteSettings(db, auth.principal, Object.fromEntries(form));
    }
    return { ok: true as const };
  } catch (e) {
    if (e instanceof ForbiddenError) return { error: "forbidden" as const };
    if (e instanceof ZodError) return { error: "invalid" as const };
    if (e instanceof UploadRejected) return { error: "badImage" as const };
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
      <Form method="post" className="grid gap-5 rounded-[2rem_1rem_2rem_1rem] bg-surface shadow-sm p-4">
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
          {field("announcementCtaAr", m.announcementCtaAr, "rtl")}
          {field("announcementCtaEn", m.announcementCtaEn, "ltr")}
          <label className="grid gap-1 text-sm sm:col-span-2">
            {m.announcementLink}
            <input
              name="announcementLink"
              defaultValue={s.announcementLink}
              dir="ltr"
              maxLength={200}
              placeholder="https://"
              className={inputCls}
            />
          </label>
          <label className="grid gap-1 text-sm">
            {m.announcementSpeed}
            <select name="announcementSpeed" defaultValue={s.announcementSpeed} className={inputCls}>
              <option value="slow">{m.speedSlow}</option>
              <option value="">{m.speedNormal}</option>
              <option value="fast">{m.speedFast}</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm sm:self-end sm:pb-2.5">
            <input
              type="checkbox"
              name="announcementOff"
              value="1"
              defaultChecked={s.announcementOff === "1"}
              className="size-4"
            />
            {m.announcementOff}
          </label>
        </fieldset>
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-1 font-semibold">{m.bannerCtaTitle}</legend>
          {field("bannerCtaAr", m.announcementCtaAr, "rtl")}
          {field("bannerCtaEn", m.announcementCtaEn, "ltr")}
          <label className="grid gap-1 text-sm sm:col-span-2">
            {m.bannerCtaLink}
            <input
              name="bannerCtaLink"
              defaultValue={s.bannerCtaLink}
              dir="ltr"
              maxLength={200}
              placeholder="/ar/shop"
              className={inputCls}
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="bannerCtaOff"
              value="1"
              defaultChecked={s.bannerCtaOff === "1"}
              className="size-4"
            />
            {m.bannerCtaOff}
          </label>
        </fieldset>
        <div>
          <button type="submit" disabled={busy} className={btnPrimary}>
            {m.save}
          </button>
        </div>
      </Form>

      <section className="grid gap-4 rounded-[2rem_1rem_2rem_1rem] bg-surface shadow-sm p-4">
        <div>
          <h2 className="font-semibold">{m.bannersTitle}</h2>
          <p className="text-sm text-muted">{m.bannersHint}</p>
        </div>
        {BANNER_SLOTS.map((slot, i) => {
          const banner = loaderData.banners[i];
          return (
            <div key={slot} className="grid gap-3 border-t border-sand pt-4 md:grid-cols-[16rem_1fr]">
              <img
                src={banner ? `/media/${banner.key}` : `/assets/banners/slide-${slot}-900.webp`}
                alt=""
                className="aspect-[2/1] w-full rounded-xl object-cover"
              />
              <div className="grid content-start gap-2">
                <Form method="post" encType="multipart/form-data">
                  <input type="hidden" name="_csrf" value={csrf} />
                  <input type="hidden" name="slot" value={slot} />
                  <fieldset className="grid gap-3 sm:grid-cols-2">
                    <legend className="mb-1 font-semibold">{m.bannerSlot(slot)}</legend>
                    <label className="grid gap-1 text-sm sm:col-span-2">
                      {m.bannerImage}
                      <input
                        name="file"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        required
                        className={inputCls}
                      />
                    </label>
                    <label className="grid gap-1 text-sm">
                      {m.bannerAltAr}
                      <input
                        name="altAr"
                        dir="rtl"
                        maxLength={160}
                        defaultValue={banner?.altAr}
                        className={inputCls}
                      />
                    </label>
                    <label className="grid gap-1 text-sm">
                      {m.bannerAltEn}
                      <input
                        name="altEn"
                        dir="ltr"
                        maxLength={160}
                        defaultValue={banner?.altEn}
                        className={inputCls}
                      />
                    </label>
                    <label className="grid gap-1 text-sm sm:col-span-2">
                      {m.bannerLink}
                      <input
                        name="link"
                        dir="ltr"
                        maxLength={200}
                        placeholder="/ar/c/sunglasses"
                        defaultValue={banner?.link}
                        className={inputCls}
                      />
                    </label>
                    <div>
                      <button
                        type="submit"
                        name="intent"
                        value="banner-upload"
                        disabled={busy}
                        className={btnPrimary}
                      >
                        {m.bannerUpload}
                      </button>
                    </div>
                  </fieldset>
                </Form>
                {banner ? (
                  <Form method="post">
                    <input type="hidden" name="_csrf" value={csrf} />
                    <input type="hidden" name="slot" value={slot} />
                    <button
                      type="submit"
                      name="intent"
                      value="banner-reset"
                      disabled={busy}
                      className="text-sm underline"
                    >
                      {m.bannerReset}
                    </button>
                  </Form>
                ) : null}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
