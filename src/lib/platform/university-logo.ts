/** Maps Ethiopian university names, slugs, or short names to verified logos in /public/universities/. */
export function getUniversityLogo(
  u: { name?: string | null; slug?: string | null; shortName?: string | null } | null | undefined,
): string | null {
  if (!u) return null;
  const hay = `${u.name ?? ""} ${u.slug ?? ""}`.toLowerCase();
  if (hay.includes("addis ababa science") || hay.includes("aastu"))
    return "/universities/aastu.png";
  if (hay.includes("addis ababa")) return "/universities/aau.png";
  if (hay.includes("haramaya") || hay.includes("hru")) return "/universities/hru.png";
  if (hay.includes("hawassa")) return "/universities/hu.png";
  if (hay.includes("jimma")) return "/universities/ju.png";
  if (hay.includes("bahir dar") || hay.includes("bdu")) return "/universities/bdu.png";
  if (hay.includes("mekelle")) return "/universities/mu.png";
  if (hay.includes("gondar") || hay.includes("uog")) return "/universities/uog.png";
  if (hay.includes("adama") || hay.includes("astu")) return "/universities/astu.png";
  if (hay.includes("arba minch") || hay.includes("amu")) return "/universities/amu.png";
  if (hay.includes("wolaita") || hay.includes("wsu")) return "/universities/wsu.png";
  if (hay.includes("debre markos") || hay.includes("dmu")) return "/universities/dmu.png";

  const abbr = (u.shortName ?? "").trim().toLowerCase();
  const byAbbr: Record<string, string> = {
    aau: "/universities/aau.png",
    aastu: "/universities/aastu.png",
    ju: "/universities/ju.png",
    bdu: "/universities/bdu.png",
    hru: "/universities/hru.png",
    mu: "/universities/mu.png",
    uog: "/universities/uog.png",
    astu: "/universities/astu.png",
    amu: "/universities/amu.png",
    wsu: "/universities/wsu.png",
    dmu: "/universities/dmu.png",
  };
  return byAbbr[abbr] ?? null;
}
