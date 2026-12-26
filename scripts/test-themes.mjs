/**
 * Theme system tests: colour tokens of every built-in theme (contrast in both modes), config
 * validation, calendar arithmetic, the scheduling rules, and the studio service on an in-memory
 * database (permissions, activation, customisation, duplicates, schedules, history).
 *
 *   npm run test:themes
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.S2E_DB = "memory";
process.env.NODE_ENV = "development";
process.env.S2E_DATA_DIR = mkdtempSync(join(tmpdir(), "s2e-themes-"));

const { makeHarness } = await import("./lib/test-kit.mjs");
const { check, assert, eq, rejects, finish } = makeHarness();

const { BUILTIN_THEMES, CLASSIC, DEFAULT_THEME_SLUG } = await import("@/lib/theme/builtin-themes");
const E = await import("@/lib/theme/engine");
const C = await import("@/lib/theme/color");
const Cal = await import("@/lib/theme/calendar");
const S = await import("@/lib/theme/schedule");

const iso = (ms) => new Date(ms).toISOString();
const startedAt = Date.now();

// ── Themes ──────────────────────────────────────────────────────────────────

await check("there are at least 16 requested themes plus classic, with unique ids", async () => {
  const slugs = BUILTIN_THEMES.map((t) => t.slug);
  eq(new Set(slugs).size, slugs.length, "unique");
  for (const wanted of [
    "genna",
    "enkutatash",
    "meskel",
    "timkat",
    "fasika",
    "coffee",
    "heritage",
    "christmas",
    "new-year",
    "ramadan",
    "eid",
    "valentine",
    "academic",
    "minimal",
    "dark-pro",
    "nature",
    "classic",
  ]) {
    assert(slugs.includes(wanted), `missing ${wanted}`);
  }
});

await check("classic adds no CSS; every other theme adds light and dark tokens", async () => {
  eq(E.buildThemeCss(CLASSIC.config), "");
  for (const t of BUILTIN_THEMES) {
    if (t.slug === "classic") continue;
    const css = E.buildThemeCss(t.config);
    assert(
      css.includes("html:not(.dark){") && css.includes("html.dark{"),
      `${t.slug} lacks a mode`,
    );
    assert(!/undefined|NaN|\[object/.test(css), `${t.slug} has a broken value`);
    assert(!css.includes("</"), `${t.slug} could break out of a <style> tag`);
  }
});

await check("every theme stays readable in light and dark mode", async () => {
  const bad = [];
  for (const t of BUILTIN_THEMES) {
    for (const mode of ["light", "dark"]) {
      const v = E.modeVars(t.config, mode);
      const pairs = [
        ["--foreground", "--background", 7],
        ["--card-foreground", "--card", 7],
        ["--muted-foreground", "--card", 3.4],
        ["--primary-foreground", "--primary", 4.5],
        ["--accent-foreground", "--accent", 3],
        ["--color-slate-600", "--card", 4.5],
        ["--color-slate-900", "--color-white", 7],
      ];
      for (const [fg, bg, min] of pairs) {
        // In dark mode styles.css repaints slate text utilities, so these scale steps are surfaces there.
        if (mode === "dark" && (fg.startsWith("--color-slate-") || bg === "--color-white"))
          continue;
        const ratio = C.contrast(v[fg], v[bg]);
        if (ratio < min)
          bad.push(`${t.slug}/${mode} ${fg} on ${bg} = ${ratio.toFixed(2)} (< ${min})`);
      }
      // White button text on the brand colour and on both ends of button gradients.
      for (const key of [
        "--brand-navy",
        "--color-sky-600",
        "--color-blue-600",
        "--color-blue-700",
      ]) {
        const ratio = C.contrast("#ffffff", v[key]);
        if (ratio < 4.1) bad.push(`${t.slug}/${mode} white on ${key} = ${ratio.toFixed(2)}`);
      }
    }
  }
  eq(bad.join("\n"), "");
});

await check("built-in themes raise no contrast warnings", async () => {
  const warnings = BUILTIN_THEMES.flatMap((t) =>
    E.themeWarnings(t.config).map((w) => `${t.slug}: ${w}`),
  );
  eq(warnings.join("\n"), "");
});

await check("customisations are validated field by field", async () => {
  const merged = E.mergeConfig(CLASSIC.config, {
    colors: { primary: "red", accent: "#ABC", surface: "url(x)" },
    radius: 999,
    pattern: "nope",
    shadow: "deep",
    banner: { title: "<script>x</script>", linkUrl: "javascript:alert(1)", countdownTo: "soon" },
    decorations: { hanging: { enabled: "yes", intensity: "extreme" }, corners: { enabled: true } },
  });
  eq(merged.colors.primary, CLASSIC.config.colors.primary, "bad colour ignored");
  eq(merged.colors.accent, "#aabbcc", "short hex expanded");
  eq(merged.colors.surface, CLASSIC.config.colors.surface);
  eq(merged.radius, 24, "clamped");
  eq(merged.pattern, "none");
  eq(merged.shadow, "deep");
  assert(!merged.banner.title.includes("<"), "tags removed");
  eq(merged.banner.linkUrl, "", "script link dropped");
  eq(merged.banner.countdownTo, "");
  eq(merged.decorations.hanging.enabled, false);
  eq(merged.decorations.corners.enabled, true);
  eq(E.safeLink("/rewards"), "/rewards");
  eq(E.safeLink("//evil.example"), "");
  eq(E.safeLink("https://t.me/x"), "https://t.me/x");
});

await check("diffConfig keeps only what changed and merges back", async () => {
  const genna = BUILTIN_THEMES.find((t) => t.slug === "genna").config;
  const changed = E.mergeConfig(genna, { colors: { primary: "#225522" }, radius: 4 });
  const diff = E.diffConfig(genna, changed);
  eq(JSON.stringify(diff), JSON.stringify({ colors: { primary: "#225522" }, radius: 4 }));
  eq(JSON.stringify(E.mergeConfig(genna, diff)), JSON.stringify(changed));
});

await check("a custom theme emits CSS even when based on classic", async () => {
  assert(
    E.buildThemeCss(E.mergeConfig(CLASSIC.config, { colors: { primary: "#7c3aed" } })).includes(
      "--brand-navy",
    ),
  );
});

// ── Calendar ────────────────────────────────────────────────────────────────

const ymd = (g) =>
  `${g.year}-${String(g.month).padStart(2, "0")}-${String(g.day).padStart(2, "0")}`;
const eth = (y, m, d) => ymd(Cal.jdnToGregorian(Cal.ethiopianToJdn(y, m, d)));

await check("Ethiopian calendar matches known dates", async () => {
  eq(eth(2017, 1, 1), "2024-09-11", "Enkutatash 2017");
  eq(eth(2016, 1, 1), "2023-09-12", "Enkutatash after a leap Pagume");
  eq(eth(2017, 4, 29), "2025-01-07", "Genna 2017");
  eq(eth(2017, 1, 17), "2024-09-27", "Meskel 2017");
  eq(eth(2017, 5, 11), "2025-01-19", "Timkat 2017");
  for (let jdn = Cal.gregorianToJdn(2020, 1, 1); jdn < Cal.gregorianToJdn(2033, 1, 1); jdn++) {
    const e = Cal.jdnToEthiopian(jdn);
    assert(e.month >= 1 && e.month <= 13 && e.day >= 1 && e.day <= 30, "range");
    eq(Cal.ethiopianToJdn(e.year, e.month, e.day), jdn, "round trip");
  }
});

await check("Orthodox Easter and the tabular Islamic calendar", async () => {
  eq(ymd(Cal.orthodoxEaster(2024)), "2024-05-05");
  eq(ymd(Cal.orthodoxEaster(2025)), "2025-04-20");
  eq(ymd(Cal.orthodoxEaster(2026)), "2026-04-12");
  eq(ymd(Cal.orthodoxEaster(2027)), "2027-05-02");
  const ramadan = Cal.jdnToGregorian(Cal.hijriToJdn(1447, 9, 1));
  assert(
    ramadan.year === 2026 && ramadan.month === 2 && ramadan.day >= 17 && ramadan.day <= 20,
    ymd(ramadan),
  );
  for (let jdn = Cal.gregorianToJdn(2024, 1, 1); jdn < Cal.gregorianToJdn(2031, 1, 1); jdn += 7) {
    const h = Cal.jdnToHijri(jdn);
    eq(Cal.hijriToJdn(h.year, h.month, h.day), jdn, "hijri round trip");
  }
});

await check("wall-clock times convert in any timezone, including daylight saving", async () => {
  eq(
    iso(Cal.zonedToUtc({ year: 2026, month: 1, day: 1, hour: 0, minute: 0 }, "Africa/Addis_Ababa")),
    "2025-12-31T21:00:00.000Z",
  );
  eq(
    iso(Cal.zonedToUtc({ year: 2026, month: 7, day: 1, hour: 12, minute: 30 }, "America/New_York")),
    "2026-07-01T16:30:00.000Z",
  );
  eq(
    iso(Cal.zonedToUtc({ year: 2026, month: 1, day: 1, hour: 12, minute: 30 }, "America/New_York")),
    "2026-01-01T17:30:00.000Z",
  );
  eq(Cal.isValidTimezone("Mars/Olympus"), false);
  eq(Cal.parseLocalDateTime("2026-02-30T10:00"), null);
});

// ── Scheduling ──────────────────────────────────────────────────────────────

const sched = (id, themeSlug, rule, over = {}) => ({
  id,
  themeSlug,
  title: id,
  rule,
  timezone: "Africa/Addis_Ababa",
  priority: 10,
  enabled: true,
  createdAt: "2020-01-01T00:00:00.000Z",
  updatedAt: "2020-01-01T00:00:00.000Z",
  ...over,
});
const available = () => true;
const noManual = { slug: "academic", activatedAt: null, activatedBy: null };
const at = (s) => Date.parse(s);

await check("rules are validated", async () => {
  const tz = "Africa/Addis_Ababa";
  assert(
    S.validateRule(
      { recurrence: "once", startsAt: "2026-01-02T00:00", endsAt: "2026-01-01T00:00" },
      tz,
    ),
  );
  assert(S.validateRule({ recurrence: "gregorian", month: 2, day: 30, durationDays: 2 }, tz));
  assert(S.validateRule({ recurrence: "ethiopian", month: 13, day: 9, durationDays: 2 }, tz));
  assert(S.validateRule({ recurrence: "gregorian", month: 2, day: 2, durationDays: 500 }, tz));
  assert(
    S.validateRule({ recurrence: "gregorian", month: 2, day: 2, durationDays: 2 }, "Nope/Zone"),
  );
  eq(S.validateRule({ recurrence: "ethiopian", month: 13, day: 1, durationDays: 14 }, tz), null);
});

await check("a one-time schedule runs in its window, then the default returns", async () => {
  const s = sched("a", "genna", {
    recurrence: "once",
    startsAt: "2026-03-01T08:00",
    endsAt: "2026-03-03T08:00",
  });
  const before = S.resolveTheme({
    activation: noManual,
    schedules: [s],
    isAvailable: available,
    now: at("2026-03-01T04:59:00Z"),
  });
  eq(before.slug, "academic");
  eq(before.nextChangeAt, "2026-03-01T05:00:00.000Z");
  const during = S.resolveTheme({
    activation: noManual,
    schedules: [s],
    isAvailable: available,
    now: at("2026-03-02T00:00:00Z"),
  });
  eq(during.slug, "genna");
  eq(during.source, "schedule");
  eq(during.nextChangeAt, "2026-03-03T05:00:00.000Z");
  const after = S.resolveTheme({
    activation: noManual,
    schedules: [s],
    isAvailable: available,
    now: at("2026-03-03T05:00:00Z"),
  });
  eq(after.slug, "academic");
  eq(after.source, "default");
});

await check("yearly rules repeat in both calendars and around Fasika", async () => {
  const enk = sched("e", "enkutatash", {
    recurrence: "ethiopian",
    month: 13,
    day: 1,
    durationDays: 14,
  });
  const years = S.occurrencesFor(enk, at("2024-01-01T00:00:00Z"), at("2027-01-01T00:00:00Z")).map(
    (o) => o.start.slice(0, 10),
  );
  eq(
    years.join(","),
    "2024-09-05,2025-09-05,2026-09-05",
    "local midnight is 21:00 UTC the day before",
  );
  const fas = sched("f", "fasika", { recurrence: "fasika", offsetDays: -2, durationDays: 9 });
  eq(
    S.resolveTheme({
      activation: noManual,
      schedules: [fas],
      isAvailable: available,
      now: at("2026-04-12T09:00:00Z"),
    }).slug,
    "fasika",
  );
  eq(
    S.resolveTheme({
      activation: noManual,
      schedules: [fas],
      isAvailable: available,
      now: at("2026-04-20T09:00:00Z"),
    }).slug,
    "academic",
  );
  const ny = sched("n", "new-year", {
    recurrence: "gregorian",
    month: 12,
    day: 27,
    durationDays: 8,
  });
  eq(
    S.resolveTheme({
      activation: noManual,
      schedules: [ny],
      isAvailable: available,
      now: at("2027-01-02T09:00:00Z"),
    }).slug,
    "new-year",
    "spans the year end",
  );
  const eid = sched("q", "eid", {
    recurrence: "hijri",
    month: 10,
    day: 1,
    durationDays: 4,
    adjustDays: 1,
  });
  const first = S.occurrencesFor(eid, at("2026-01-01T00:00:00Z"), at("2026-12-31T00:00:00Z"))[0];
  assert(first && first.start >= "2026-03-18" && first.start <= "2026-03-23", first?.start);
});

await check("priority decides overlaps; ties go to the later start", async () => {
  const low = sched(
    "low",
    "minimal",
    { recurrence: "once", startsAt: "2026-05-01T00:00", endsAt: "2026-05-20T00:00" },
    { priority: 5 },
  );
  const high = sched(
    "high",
    "genna",
    { recurrence: "once", startsAt: "2026-05-05T00:00", endsAt: "2026-05-06T00:00" },
    { priority: 50 },
  );
  const tie = sched(
    "tie",
    "eid",
    { recurrence: "once", startsAt: "2026-05-10T00:00", endsAt: "2026-05-12T00:00" },
    { priority: 5 },
  );
  const run = (t) =>
    S.resolveTheme({
      activation: noManual,
      schedules: [low, high, tie],
      isAvailable: available,
      now: at(t),
    }).slug;
  eq(run("2026-05-05T12:00:00Z"), "genna");
  eq(run("2026-05-07T12:00:00Z"), "minimal");
  eq(run("2026-05-11T12:00:00Z"), "eid");
});

await check("a manual activation beats a running schedule, not the next one", async () => {
  const s = sched("a", "genna", { recurrence: "gregorian", month: 6, day: 1, durationDays: 10 });
  const manual = { slug: "nature", activatedAt: "2026-06-03T00:00:00.000Z", activatedBy: "x" };
  eq(
    S.resolveTheme({
      activation: manual,
      schedules: [s],
      isAvailable: available,
      now: at("2026-06-04T00:00:00Z"),
    }).slug,
    "nature",
  );
  eq(
    S.resolveTheme({
      activation: manual,
      schedules: [s],
      isAvailable: available,
      now: at("2027-06-04T00:00:00Z"),
    }).slug,
    "genna",
    "next year it applies",
  );
  const edited = { ...s, updatedAt: "2026-06-05T00:00:00.000Z" };
  eq(
    S.resolveTheme({
      activation: manual,
      schedules: [edited],
      isAvailable: available,
      now: at("2026-06-06T00:00:00Z"),
    }).slug,
    "genna",
    "a newer schedule edit is a newer decision",
  );
});

await check("disabled schedules and unavailable themes are ignored", async () => {
  const s = sched("a", "genna", { recurrence: "gregorian", month: 6, day: 1, durationDays: 10 });
  const now = at("2026-06-02T00:00:00Z");
  eq(
    S.resolveTheme({
      activation: noManual,
      schedules: [{ ...s, enabled: false }],
      isAvailable: available,
      now,
    }).slug,
    "academic",
  );
  eq(
    S.resolveTheme({ activation: noManual, schedules: [s], isAvailable: (x) => x !== "genna", now })
      .slug,
    "academic",
  );
  eq(
    S.resolveTheme({
      activation: { ...noManual, slug: "ghost" },
      schedules: [],
      isAvailable: (x) => x !== "ghost",
      now,
    }).slug,
    DEFAULT_THEME_SLUG,
  );
});

// ── Studio service ──────────────────────────────────────────────────────────

const users = await import("@/server/services/users.server");
const T = await import("@/server/services/themes.server");
const { q } = await import("@/server/db/client.server");
const { resetRateLimits } = await import("@/server/security/ratelimit.server");

let n = 0;
const ctx = (who) => {
  resetRateLimits();
  return {
    user: who?.user ?? null,
    ip: "10.0.0.7",
    ipHash: `ip-${++n}`,
    userAgent: "test",
    token: who?.token ?? null,
    secure: false,
    origin: "http://localhost:3002",
  };
};
const login = (email, password) => users.login(ctx(null), { email, password });
const admin = await login("admin@study2earn.et", "admin123");
const editor = await login("editor@study2earn.et", "editor123");
const student = await login("selamawit@aau.edu.et", "student123");

await check("only administrators may change themes; anyone may read the current one", async () => {
  eq((await T.getPublicTheme()).slug, DEFAULT_THEME_SLUG);
  for (const who of [null, student, editor]) {
    const code = who ? "forbidden" : "unauthenticated";
    const status = who ? 403 : 401;
    await rejects(() => T.getThemeStudio(ctx(who)), code, status);
    await rejects(() => T.activateTheme(ctx(who), "genna"), code, status);
    await rejects(() => T.saveTheme(ctx(who), { slug: "genna", config: {} }), code, status);
    await rejects(
      () =>
        T.saveSchedule(ctx(who), {
          themeSlug: "genna",
          title: "x",
          rule: { recurrence: "gregorian", month: 1, day: 1, durationDays: 1 },
          timezone: "UTC",
          priority: 1,
          enabled: true,
        }),
      code,
      status,
    );
    await rejects(() => T.duplicateTheme(ctx(who), { slug: "genna", name: "Mine" }), code, status);
    await rejects(() => T.resetToDefault(ctx(who)), code, status);
    await rejects(() => T.listThemeEvents(ctx(who)), code, status);
  }
});

await check("activating a theme reaches everyone and is recorded", async () => {
  const before = await T.getPublicTheme();
  const after = await T.activateTheme(ctx(admin), "genna");
  eq(after.slug, "genna");
  eq((await T.getPublicTheme()).slug, "genna");
  assert(after.version !== before.version, "version changes");
  const studio = await T.getThemeStudio(ctx(admin));
  eq(studio.activation.slug, "genna");
  eq(studio.current.source, "default");
  eq(studio.events[0].kind, "activate");
  assert(studio.events[0].actorLabel.includes("admin@study2earn.et"));
  const audit = await q(`select action from audit_logs where action like 'theme.%'`);
  assert(audit.length >= 1, "audited");
  await rejects(() => T.activateTheme(ctx(admin), "no-such-theme"), "not_found", 404);
});

await check("customising a built-in stores only the changes and can be undone", async () => {
  await T.saveTheme(ctx(admin), {
    slug: "genna",
    config: { colors: { primary: "#14532d" }, radius: 20 },
  });
  let studio = await T.getThemeStudio(ctx(admin));
  let genna = studio.themes.find((t) => t.slug === "genna");
  eq(genna.customized, true);
  eq(genna.config.radius, 20);
  eq((await T.getPublicTheme()).config.colors.primary, "#14532d");
  const stored = await q(`select overrides from theme_custom where slug = 'genna'`);
  eq(
    JSON.stringify(stored[0].overrides),
    JSON.stringify({ colors: { primary: "#14532d" }, radius: 20 }),
  );
  await T.resetThemeCustomisation(ctx(admin), "genna");
  studio = await T.getThemeStudio(ctx(admin));
  genna = studio.themes.find((t) => t.slug === "genna");
  eq(genna.customized, false);
  eq(genna.config.radius, 12);
});

await check("duplicates are independent copies that can be renamed and deleted", async () => {
  const copy = await T.duplicateTheme(ctx(admin), { slug: "nature", name: "Campus Green" });
  eq(copy.slug, "campus-green");
  eq(copy.builtin, false);
  eq(copy.category, "custom");
  eq(copy.sourceSlug, "nature");
  const second = await T.duplicateTheme(ctx(admin), { slug: "nature", name: "Campus Green" });
  eq(second.slug, "campus-green-2");
  await T.saveTheme(ctx(admin), {
    slug: copy.slug,
    config: { colors: { primary: "#0b5d3b" } },
    name: "Campus Forest",
  });
  const studio = await T.getThemeStudio(ctx(admin));
  const saved = studio.themes.find((t) => t.slug === "campus-green");
  eq(saved.name, "Campus Forest");
  eq(saved.config.colors.primary, "#0b5d3b");
  eq(
    studio.themes.find((t) => t.slug === "nature").config.colors.primary,
    "#05714f",
    "source untouched",
  );
  await T.deleteTheme(ctx(admin), second.slug);
  await rejects(() => T.deleteTheme(ctx(admin), "nature"), "builtin_theme", 409);
  await T.activateTheme(ctx(admin), "campus-green");
  await rejects(() => T.deleteTheme(ctx(admin), "campus-green"), "theme_active", 409);
  await rejects(() => T.setThemeEnabled(ctx(admin), "campus-green", false), "theme_active", 409);
});

await check(
  "disabling rules: classic stays, disabled themes can't be activated or scheduled",
  async () => {
    await rejects(() => T.setThemeEnabled(ctx(admin), "classic", false), "classic_required", 409);
    await T.setThemeEnabled(ctx(admin), "valentine", false);
    await rejects(() => T.activateTheme(ctx(admin), "valentine"), "theme_disabled", 409);
    await rejects(
      () =>
        T.saveSchedule(ctx(admin), {
          themeSlug: "valentine",
          title: "Feb",
          rule: { recurrence: "gregorian", month: 2, day: 12, durationDays: 3 },
          timezone: "Africa/Addis_Ababa",
          priority: 10,
          enabled: true,
        }),
      "theme_disabled",
      409,
    );
    await T.setThemeEnabled(ctx(admin), "valentine", true);
  },
);

await check(
  "schedules apply, expire back to the default, and both changes are logged",
  async () => {
    await T.resetToDefault(ctx(admin));
    const start = Date.now() + 3_600_000;
    const local = (ms) => new Date(ms + 3 * 3_600_000).toISOString().slice(0, 16); // Addis Ababa is UTC+3
    const saved = await T.saveSchedule(ctx(admin), {
      themeSlug: "timkat",
      title: "Timkat week",
      rule: { recurrence: "once", startsAt: local(start), endsAt: local(start + 2 * 86_400_000) },
      timezone: "Africa/Addis_Ababa",
      priority: 20,
      enabled: true,
    });
    eq((await T.getPublicTheme()).slug, DEFAULT_THEME_SLUG);
    const during = await T.getPublicTheme(start + 60_000);
    eq(during.slug, "timkat");
    eq(during.source, "schedule");
    assert(during.until, "says when it ends");
    await T.getPublicTheme(start + 120_000); // a second visitor must not log it twice
    const after = await T.getPublicTheme(start + 3 * 86_400_000);
    eq(after.slug, DEFAULT_THEME_SLUG);
    const events = await T.listThemeEvents(ctx(admin), 100);
    eq(events.filter((e) => e.kind === "schedule_start" && e.themeSlug === "timkat").length, 1);
    eq(events.filter((e) => e.kind === "schedule_end" && e.themeSlug === "timkat").length, 1);
    await rejects(
      () =>
        T.saveSchedule(ctx(admin), {
          themeSlug: "timkat",
          title: "bad",
          rule: { recurrence: "once", startsAt: "2026-01-02T00:00", endsAt: "2026-01-01T00:00" },
          timezone: "UTC",
          priority: 1,
          enabled: true,
        }),
      "invalid_rule",
      400,
    );
    await T.deleteSchedule(ctx(admin), saved.id);
    await rejects(() => T.deleteSchedule(ctx(admin), saved.id), "not_found", 404);
  },
);

await check("expanded built-in themes and harmony helpers produce readable palettes", async () => {
  for (const extraSlug of [
    "adwa",
    "axum",
    "tana",
    "midnight-gold",
    "addis-sunrise",
    "aau-campus",
    "astu-campus",
    "jimma-campus",
    "bdu-campus",
    "simien-peaks",
    "bale-forest",
    "danakil-gold",
    "rift-valley",
    "natural-stem",
    "health-clinical",
  ]) {
    assert(
      BUILTIN_THEMES.some((t) => t.slug === extraSlug),
      `missing expanded theme ${extraSlug}`,
    );
  }
  eq(
    BUILTIN_THEMES.filter((t) => t.category === "campuses").length,
    5,
    "campuses category has 5 themes",
  );
  eq(
    BUILTIN_THEMES.filter((t) => t.category === "regions").length,
    4,
    "regions category has 4 themes",
  );
  eq(
    BUILTIN_THEMES.filter((t) => t.category === "academic").length,
    4,
    "academic category has 4 themes",
  );
  for (const [seed, accent] of [
    ["#8d1c2b", "#d49a16"],
    ["#0b588c", "#c48b1b"],
    ["#1e4fa3", "#d8a328"],
    ["#16a34a", "#f59e0b"],
  ]) {
    const colors = C.harmonizePalette(seed, accent);
    const cfg = E.mergeConfig(CLASSIC.config, { colors });
    const report = E.evaluateContrast(cfg);
    eq(report.warnings.join("\n"), "", `harmonized ${seed}`);
    assert(report.grade !== "Needs review", `grade for ${seed}: ${report.grade}`);
  }
  const broken = E.mergeConfig(CLASSIC.config, {
    colors: {
      ...CLASSIC.config.colors,
      text: "#9ca3af",
      mutedText: "#cbd5e1",
      darkText: "#334155",
      button: "#bae6fd",
    },
  });
  assert(E.evaluateContrast(broken).warnings.length > 0, "broken palette warns");
  const fixed = E.mergeConfig(broken, { colors: C.autoFixColors(broken.colors) });
  eq(E.evaluateContrast(fixed).warnings.join("\n"), "", "autoFixColors clears contrast issues");
});

await check(
  "Ethiopian themes carry the skyline, unique motifs, threads and an Amharic greeting",
  async () => {
    const ethiopian = BUILTIN_THEMES.filter((t) => t.category === "ethiopian");
    eq(ethiopian.length, 12, "all 12 Ethiopian culture themes present");
    const motifs = ethiopian.map((t) => t.config.motif);
    eq(new Set(motifs).size, ethiopian.length, "every Ethiopian theme has a distinct motif");
    for (const slug of ["habesha", "genna", "irreecha", "adwa", "axum", "tana"]) {
      assert(
        ethiopian.some((t) => t.slug === slug),
        `missing ${slug}`,
      );
    }
    for (const t of ethiopian) {
      assert(t.config.decorations.skyline.enabled, `${t.slug} lacks the skyline`);
      assert(
        t.description.length > 0 && t.description.length <= 96,
        `${t.slug} description length (${t.description.length}) fits 2 lines cleanly`,
      );
      const css = E.buildThemeCss(t.config);
      for (const n of [1, 2, 3]) {
        assert(css.includes(`--s2e-tibeb-${n}:`), `${t.slug} lacks thread ${n}`);
      }
      if (!t.config.banner.enabled) continue;
      assert(t.config.banner.bilingual, `${t.slug} banner does not lead with Amharic`);
      assert(/[ሀ-፿]/.test(t.config.banner.titleAm), `${t.slug} has no Ge'ez title`);
      assert(E.fontsHref(t.config).includes("Noto+Serif+Ethiopic"), `${t.slug} lacks the font`);
    }
  },
);

await check(
  "thread colours and the Amharic switch are validated like any other field",
  async () => {
    const genna = BUILTIN_THEMES.find((t) => t.slug === "genna").config;
    const merged = E.mergeConfig(genna, {
      colors: { tibeb1: "#123456", tibeb2: "javascript:x" },
      banner: { bilingual: "yes" },
      decorations: { skyline: { enabled: false } },
    });
    eq(merged.colors.tibeb1, "#123456");
    eq(merged.colors.tibeb2, genna.colors.tibeb2, "bad colour ignored");
    eq(merged.banner.bilingual, true, "non-boolean ignored");
    eq(merged.decorations.skyline.enabled, false, "skyline can be switched off");
    assert(E.buildThemeCss(merged).includes("--s2e-tibeb-1:#123456"), "new thread emitted");
    eq(E.mergeConfig(genna, { banner: { bilingual: false } }).banner.bilingual, false);
  },
);

await check(
  "flat and vivid gradient overrides target saturated button stops, not soft light tints",
  async () => {
    const paper = BUILTIN_THEMES.find((t) => t.slug === "minimal").config;
    const css = E.buildThemeCss(paper);
    assert(css.includes('[class*="from-sky-500"][class*="to-blue-"]'), "overrides sky-500 buttons");
    assert(
      !css.includes('[class*="from-sky-"][class*="to-blue-"]'),
      "does not hijack sky-50/100 tints",
    );
  },
);

await check("there is one default theme and no per-visitor theme override", async () => {
  eq(DEFAULT_THEME_SLUG, "addis-sunrise");
  assert(
    BUILTIN_THEMES.some((t) => t.slug === DEFAULT_THEME_SLUG),
    "default theme exists",
  );
  eq(BUILTIN_THEMES.filter((t) => t.slug.startsWith("study-")).length, 0, "no study themes");
  await T.resetToDefault(ctx(admin));
  await rejects(
    () =>
      T.setThemeEnabled(ctx(admin), "campus-green", true).then(() =>
        T.setThemeEnabled(ctx(admin), DEFAULT_THEME_SLUG, false),
      ),
    "theme_required",
    409,
  );
});

await check("users can only pick the themes an admin offers", async () => {
  await T.resetToDefault(ctx(admin));
  eq((await T.getPublicTheme()).choices.length, 0, "nothing offered at first");
  eq((await T.getPublicTheme(Date.now(), "meskel")).slug, DEFAULT_THEME_SLUG);
  for (const who of [null, student, editor]) {
    const code = who ? "forbidden" : "unauthenticated";
    const status = who ? 403 : 401;
    await rejects(() => T.setThemeOffered(ctx(who), "meskel", true), code, status);
    await rejects(() => T.setScheduleOverrides(ctx(who), false), code, status);
  }
  await T.setThemeOffered(ctx(admin), "meskel", true);
  const mine = await T.getPublicTheme(Date.now(), "meskel");
  eq(mine.slug, "meskel");
  eq(mine.source, "personal");
  eq(mine.choices.map((c) => c.slug).join(), "meskel");
  eq((await T.getPublicTheme()).slug, DEFAULT_THEME_SLUG, "everyone else is unaffected");
  eq((await T.getPublicTheme(Date.now(), "timkat")).slug, DEFAULT_THEME_SLUG, "not offered");
  eq((await T.getPublicTheme(Date.now(), "../x")).slug, DEFAULT_THEME_SLUG, "junk");
  await T.setThemeEnabled(ctx(admin), "meskel", false);
  eq((await T.getPublicTheme(Date.now(), "meskel")).slug, DEFAULT_THEME_SLUG, "disabled");
  await rejects(() => T.setThemeOffered(ctx(admin), "meskel", true), "theme_disabled", 409);
  await T.setThemeEnabled(ctx(admin), "meskel", true);
  await T.setThemeOffered(ctx(admin), "meskel", false);
  eq((await T.getPublicTheme(Date.now(), "meskel")).slug, DEFAULT_THEME_SLUG, "withdrawn");
});

await check("a scheduled theme beats user picks unless the admin says otherwise", async () => {
  await T.setThemeOffered(ctx(admin), "meskel", true);
  const start = Date.now() + 10 * 86_400_000;
  const local = (ms) => new Date(ms + 3 * 3_600_000).toISOString().slice(0, 16);
  await T.saveSchedule(ctx(admin), {
    themeSlug: "genna",
    title: "Holiday",
    rule: { recurrence: "once", startsAt: local(start), endsAt: local(start + 86_400_000) },
    timezone: "Africa/Addis_Ababa",
    priority: 50,
    enabled: true,
  });
  const locked = await T.getPublicTheme(start + 60_000, "meskel");
  eq(locked.slug, "genna");
  eq(locked.locked, true);
  await T.setScheduleOverrides(ctx(admin), false);
  const free = await T.getPublicTheme(start + 60_000, "meskel");
  eq(free.slug, "meskel");
  eq(free.locked, false);
  eq((await T.getPublicTheme(start + 60_000)).slug, "genna", "no pick follows the schedule");
});

finish(startedAt);
