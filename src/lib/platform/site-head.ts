/**
 * Site-wide <head> additions driven by studio settings: search-engine verification tags and the
 * Google Analytics 4 loader. Values are validated when saved (see cms-schemas) and re-checked
 * here before anything reaches the page.
 */
export type PublicSiteConfig = {
  ga4MeasurementId: string | null;
  googleSiteVerification: string | null;
  bingSiteVerification: string | null;
  adsensePublisherId: string | null;
  siteName: string;
  /** Share image used when a page has none of its own (a /path or an https:// address). */
  defaultOgImage?: string | null;
  /** "@handle" for twitter:site, or null. */
  twitterHandle?: string | null;
};

const GA4 = /^G-[A-Z0-9]{4,16}$/;
const TOKEN = /^[A-Za-z0-9_\-=.]{1,120}$/;

/** Absolute share-image URL from the studio setting, or the built-in default. */
export function defaultShareImage(c: PublicSiteConfig | null | undefined, siteUrl: string): string {
  const v = c?.defaultOgImage?.trim();
  if (v && /^https:\/\//i.test(v)) return v;
  if (v && v.startsWith("/") && !v.startsWith("//")) return `${siteUrl}${v}`;
  return `${siteUrl}/og-image.jpg`;
}

export function twitterHandle(c: PublicSiteConfig | null | undefined): string {
  const h = c?.twitterHandle?.trim().replace(/^@?/, "@");
  return h && /^@[A-Za-z0-9_]{1,30}$/.test(h) ? h : "@Study2EarnET";
}

export function validGa4Id(id: string | null | undefined): string | null {
  return id && GA4.test(id) ? id : null;
}

export function siteVerificationMeta(
  c: PublicSiteConfig | null | undefined,
): Array<{ name: string; content: string }> {
  const out: Array<{ name: string; content: string }> = [];
  if (c?.googleSiteVerification && TOKEN.test(c.googleSiteVerification))
    out.push({ name: "google-site-verification", content: c.googleSiteVerification });
  if (c?.bingSiteVerification && TOKEN.test(c.bingSiteVerification))
    out.push({ name: "msvalidate.01", content: c.bingSiteVerification });
  return out;
}

/** gtag.js + its bootstrap. Page views are sent by <SiteAnalytics/> (also on client-side navigation). */
export function ga4HeadScripts(
  c: PublicSiteConfig | null | undefined,
): Array<{ src?: string; async?: boolean; children?: string }> {
  const id = validGa4Id(c?.ga4MeasurementId);
  if (!id) return [];
  return [
    { src: `https://www.googletagmanager.com/gtag/js?id=${id}`, async: true },
    {
      children: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${id}',{send_page_view:false,anonymize_ip:true});`,
    },
  ];
}

/** Pages that never report to analytics (staff tools). */
export const UNTRACKED_PATHS = [/^\/cms(\/|$)/, /^\/admin(\/|$)/];
