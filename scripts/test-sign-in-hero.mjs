/**
 * Sign-in page hero check (spec: docs/superpowers/specs/2026-12-19-sign-in-hero-design.md, revision 2).
 *
 * Measures the real page in headless Chrome at seven window sizes, in light and dark mode, with
 * reduced motion and with Google Fonts blocked. It runs against the dev server that is already up
 * (default http://localhost:3002, override with S2E_BASE_URL). It never starts a second server:
 * that would fail to open the local PGlite database, which only one process may hold.
 *
 * Contrast is measured on the pixels behind each line of text: the hero's text is hidden in a
 * screenshot, and the background is sampled where each line sits. Gradient-filled text (the italic
 * accent line) has no single colour, so it is not measured here; check it by eye in the screenshots.
 *
 * Usage: npm run test:sign-in-hero
 */
import { launchHeadlessChrome, wait } from "./lib/headless-chrome.mjs";
import { makeHarness } from "./lib/test-kit.mjs";

const BASE = (process.env.S2E_BASE_URL ?? "http://localhost:3002").replace(/\/$/, "");
const SIGN_IN = "/login?redirect=%2Fprofile";
const OWNER_WINDOW = [1201, 743];
const SIZES = [
  OWNER_WINDOW,
  [1440, 900],
  [1024, 768],
  [768, 1024],
  [390, 844],
  [360, 740],
  [320, 640],
];
const DESKTOP_MIN = 1024;

/**
 * The hero's copy, as its text reads once whitespace is collapsed (see heroText). Updated for the
 * 2026-12-19 rework: the unverified claims (student count, instant 0% fee payouts, "Official MoE")
 * were removed from the hero, and the paragraph is the core message shared with the homepage.
 */
const COPY = [
  "2017 E.C. freshman exam prep",
  "Based on the MoE freshman curriculum",
  "Master Your Freshman Exams.",
  "Earn Real Ethiopian Birr.",
  "For Ethiopian university freshmen",
  "Read freshman course books, practise timed chapter exams, and earn XP you can withdraw as Ethiopian Birr.",
  "Free to join",
  "+50 XP when you sign up",
];

/** Claims that must stay off the hero (see the trust rules in the rework brief). */
const BANNED = [
  "14,800",
  "Official MoE",
  "0% Fee",
  "Instant",
  "Blueprint",
  "verified MoE",
  "Ministry of Education",
];

/** Colours as Chrome reports them, RGB 0-255. The page is #F6F8F4; the headline is slate-900. */
const LIGHT_PAGE = [246, 248, 244];
const LIGHT_HEADLINE = [15, 23, 42];
const DARK_HEADLINE = [255, 255, 255];

/**
 * Runs inside the page (serialised with toString), so it may only use browser APIs. Exposed as
 * window.__h after every page load.
 */
function pageHelpers() {
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => [...document.querySelectorAll(sel)];
  const need = (name) => {
    const el = $(`[data-hero="${name}"]`);
    if (!el) throw new Error(`missing [data-hero="${name}"]`);
    return el;
  };
  const box = (el) => el.getBoundingClientRect();
  const hit = (a, b) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  /** Any CSS colour (rgb, oklch, color-mix...) as [r, g, b, alpha], with r, g, b from 0 to 255. */
  const rgba = (color) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "rgba(0, 0, 0, 0)";
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  /** A throwaway element in the given font class, to read the font stack that class resolves to. */
  const probe = (cls) => {
    const s = document.createElement("span");
    s.className = cls;
    s.textContent = "Aa";
    document.body.appendChild(s);
    const family = getComputedStyle(s).fontFamily;
    s.remove();
    return family;
  };

  return {
    hero: () => !!$('[data-hero="root"]'),
    heroText: () => need("root").textContent.replace(/\s+/g, " "),
    overflow: () => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }),
    oldHero: () => ({
      photo: !!$('img[src*="ethiopian-campus-library"]'),
      voucher: /verified settlement/i.test(document.body.innerText),
    }),
    /** Each block's box: overlaps with another block, blocks outside the panel, text wider than its box. */
    blocks() {
      const names = ["eyebrow", "headline", "amharic-row", "paragraph", "trust"];
      const panel = box(need("root"));
      const rects = {};
      for (const name of names) rects[name] = box(need(name));
      const overlaps = [];
      for (let i = 0; i < names.length; i++) {
        for (let j = i + 1; j < names.length; j++) {
          if (hit(rects[names[i]], rects[names[j]])) overlaps.push(`${names[i]} / ${names[j]}`);
        }
      }
      const outside = names.filter((n) => {
        const r = rects[n];
        return r.left < panel.left - 1 || r.right > panel.right + 1 || r.bottom > panel.bottom + 1;
      });
      const overflow = ["headline", "paragraph", "amharic-row"].filter((n) => {
        const el = need(n);
        return el.scrollWidth > el.clientWidth + 1;
      });
      return { overlaps, outside, overflow };
    },
    order() {
      const form = $('[data-auth="form-column"]');
      if (!form) throw new Error('missing [data-auth="form-column"]');
      const h = box(need("root"));
      const f = box(form);
      return { heroLeft: h.left, heroTop: h.top, formLeft: f.left, formTop: f.top };
    },
    previewBottom: () => box(need("root")).bottom,
    signInBottom() {
      const btn = $$('button[type="submit"]').find((b) => b.innerText.trim().startsWith("Sign in"));
      if (!btn) throw new Error("no Sign in submit button");
      return { bottom: box(btn).bottom, viewport: innerHeight };
    },
    colours() {
      let page = need("root").parentElement;
      while (page && rgba(getComputedStyle(page).backgroundColor)[3] === 0)
        page = page.parentElement;
      return {
        page: page ? rgba(getComputedStyle(page).backgroundColor) : null,
        headline: rgba(getComputedStyle(need("headline")).color),
      };
    },
    fonts() {
      const family = (name) => getComputedStyle(need(name)).fontFamily;
      return {
        headline: family("headline"),
        paragraph: family("paragraph"),
        amharic: family("amharic"),
        serif: probe("font-serif"),
        sans: probe("font-sans"),
        frauncesLoaded: [...document.fonts].some(
          (f) => f.family.replace(/["']/g, "") === "Fraunces" && f.status === "loaded",
        ),
      };
    },
    /** The font-family of every text node in the hero, in document order. */
    fontMap() {
      const out = {};
      const walker = document.createTreeWalker(need("root"), NodeFilter.SHOW_TEXT);
      let i = 0;
      while (walker.nextNode()) {
        const text = walker.currentNode.textContent.trim();
        if (!text) continue;
        out[`${i++} "${text.slice(0, 24)}"`] = getComputedStyle(
          walker.currentNode.parentElement,
        ).fontFamily;
      }
      return out;
    },
    /** fontMap() with <html lang="am">, as the site sets it when the interface is in Amharic. */
    fontMapAmharic() {
      const html = document.documentElement;
      const was = html.getAttribute("lang");
      html.setAttribute("lang", "am");
      try {
        return this.fontMap();
      } finally {
        if (was === null) html.removeAttribute("lang");
        else html.setAttribute("lang", was);
      }
    },
    sizes() {
      const para = getComputedStyle(need("paragraph"));
      return {
        headline: parseFloat(getComputedStyle(need("headline")).fontSize),
        paragraph: parseFloat(para.fontSize),
      };
    },
    /**
     * Every text line in the hero, with its box relative to the hero's top-left corner and the
     * colour it is set in. The hero's box is returned in document coordinates for the screenshot.
     */
    contrastTargets() {
      const root = need("root");
      const rr = box(root);
      const items = [];
      const seen = new Set();
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = walker.currentNode.textContent.trim();
        const el = walker.currentNode.parentElement;
        if (!text || seen.has(el)) continue;
        seen.add(el);
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || el.getClientRects().length === 0) continue;
        const r = box(el);
        const size = parseFloat(cs.fontSize);
        const weight = parseInt(cs.fontWeight, 10);
        items.push({
          text: text.slice(0, 32),
          gradient: cs.backgroundClip === "text" || cs.webkitBackgroundClip === "text",
          color: rgba(cs.color),
          large: size >= 24 || (weight >= 700 && size >= 18.66),
          x: r.left - rr.left,
          y: r.top - rr.top,
          w: r.width,
          h: r.height,
        });
      }
      return {
        root: { x: rr.left + scrollX, y: rr.top + scrollY, w: rr.width, h: rr.height },
        items,
      };
    },
    animations: () =>
      $$("[data-hero-anim]").map((el) => {
        const cs = getComputedStyle(el);
        return { name: cs.animationName, opacity: cs.opacity };
      }),
    /** Animations still running on anything in the hero (infinite ones included). */
    heroAnimationCount: () =>
      document.getAnimations().filter((a) => a.effect?.target?.closest?.('[data-hero="root"]'))
        .length,
    redirectPanel() {
      const panel = $('[data-auth="redirect-panel"]');
      return {
        panel: panel ? panel.textContent.replace(/\s+/g, " ") : null,
        hero: !!$('[data-hero="root"]'),
      };
    },
    /** Demo or one-click sign-in left on the page (none is expected without VITE_ENABLE_DEMO). */
    demoSignIn() {
      return {
        buttons: $$("button")
          .map((b) => b.innerText.trim())
          .filter((label) => /demo|^(Abebe|Selamawit|Yonas)\b/i.test(label)),
        wording: /quick demo|demo workspace|demo student/i.test(document.body.innerText),
      };
    },
  };
}

/**
 * Runs inside the page after the hero has been screenshotted with its text hidden. Samples the
 * screenshot behind each measured line and returns the worst contrast ratio found there.
 */
async function sampleContrast() {
  const img = new Image();
  img.src = window.__ctShot;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const lum = (r, g, b) => {
    const f = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  let checked = 0;
  const issues = [];
  for (const item of window.__ctItems) {
    if (item.gradient) continue;
    const [tr, tg, tb, ta] = item.color;
    let worst = Infinity;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const x = Math.round(item.x + ((i + 0.5) / 3) * item.w);
        const y = Math.round(item.y + ((j + 0.5) / 3) * item.h);
        if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) continue;
        const k = (y * canvas.width + x) * 4;
        const br = px[k];
        const bg = px[k + 1];
        const bb = px[k + 2];
        const fr = tr * ta + br * (1 - ta);
        const fg = tg * ta + bg * (1 - ta);
        const fb = tb * ta + bb * (1 - ta);
        worst = Math.min(worst, ratio(lum(fr, fg, fb), lum(br, bg, bb)));
      }
    }
    if (worst === Infinity) continue;
    checked++;
    const min = item.large ? 3 : 4.5;
    if (worst < min) issues.push(`"${item.text}" ${worst.toFixed(2)} < ${min}`);
  }
  return { checked, issues };
}

const t = makeHarness();
const consoleProblems = [];

async function waitFor(cdp, expression, timeoutMs, what) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      if (await cdp.eval(expression)) return;
    } catch {
      // The page is between documents.
    }
    await wait(150);
  }
  throw new Error(`timed out after ${timeoutMs} ms waiting for ${what}`);
}

/** Load a page at a window size and wait until React has hydrated and the fade-up has finished. */
async function open(cdp, pathname, [width, height]) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 768,
  });
  await cdp.eval("window.__stale = true");
  await cdp.send("Page.navigate", { url: BASE + pathname });
  await waitFor(
    cdp,
    `!window.__stale && document.readyState === "complete" &&
      !!document.querySelector("main") &&
      Object.keys(document.querySelector("main")).some((k) => k.startsWith("__reactProps"))`,
    60000,
    `${pathname} to hydrate`,
  );
  await cdp.eval("document.fonts.ready.then(() => true)");
  await wait(900);
  // Measure only once the hero's own fade-up has finished: mid-animation the text is half
  // transparent and the blocks sit lower. Infinite animations are skipped; 5 s is the ceiling.
  await cdp.eval(`Promise.race([
    Promise.all(
      document
        .getAnimations()
        .filter(
          (a) =>
            a.effect?.target?.closest?.('[data-hero="root"]') &&
            Number.isFinite(a.effect.getComputedTiming().endTime),
        )
        .map((a) => a.finished.catch(() => null)),
    ),
    new Promise((resolve) => setTimeout(resolve, 5000)),
  ]).then(() => true)`);
  await cdp.eval(`window.__h = (${pageHelpers.toString()})(); true`);
}

const h = (cdp, call) => cdp.eval(`window.__h.${call}`);
const same = (got, want) =>
  !!got && got[3] === 1 && want.every((v, i) => Math.abs(got[i] - v) <= 2);

async function checkNoSideScroll(cdp, label) {
  await t.check(label, async () => {
    const o = await h(cdp, "overflow()");
    t.assert(o.scroll <= o.client, `page is ${o.scroll}px wide in a ${o.client}px window`);
  });
}

async function checkBlocks(cdp, label) {
  await t.check(label, async () => {
    const b = await h(cdp, "blocks()");
    t.eq(b.overlaps.join("; "), "", "hero blocks overlapping");
    t.eq(b.outside.join("; "), "", "hero blocks outside the panel");
    t.eq(b.overflow.join("; "), "", "text wider than its box");
  });
}

/** Contrast of every measured line, from the pixels behind it (see sampleContrast). */
async function checkContrast(cdp, label) {
  await t.check(label, async () => {
    const { root, items } = await h(cdp, "contrastTargets()");
    await cdp.eval(`(() => {
      const s = document.createElement("style");
      s.id = "contrast-hide";
      s.textContent = '[data-hero="root"] *{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important}[data-hero="root"] svg{visibility:hidden!important}[data-hero="root"] .bg-clip-text{background-image:none!important}';
      document.head.appendChild(s);
      return true;
    })()`);
    let png;
    try {
      await wait(60);
      ({ data: png } = await cdp.send("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: true,
        clip: { x: root.x, y: root.y, width: root.w, height: root.h, scale: 1 },
      }));
    } finally {
      await cdp.eval(
        `(() => { document.getElementById("contrast-hide")?.remove(); return true; })()`,
      );
    }
    await cdp.eval(
      `window.__ctShot = "data:image/png;base64,${png}"; window.__ctItems = ${JSON.stringify(items)}; true`,
    );
    const c = await cdp.eval(`(${sampleContrast.toString()})()`);
    t.assert(c.checked >= 10, `only ${c.checked} text lines measured in the hero`);
    t.eq(c.issues.join("; "), "", "low-contrast text");
  });
}

async function run() {
  try {
    const res = await fetch(`${BASE}/login`);
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
  } catch (e) {
    console.error(
      `No dev server at ${BASE}/login (${e.message}). Start it with npm run dev first.`,
    );
    process.exit(1);
  }

  const { cdp, close } = await launchHeadlessChrome({
    width: OWNER_WINDOW[0],
    height: OWNER_WINDOW[1],
  });
  await cdp.send("Log.enable");
  cdp.on("Runtime.consoleAPICalled", (p) => {
    if (p.type === "error" || p.type === "warning") {
      consoleProblems.push(p.args.map((a) => a.value ?? a.description ?? "").join(" "));
    }
  });
  cdp.on("Runtime.exceptionThrown", (p) =>
    consoleProblems.push(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text),
  );
  cdp.on("Log.entryAdded", (p) => {
    if (p.entry.level === "error" || p.entry.level === "warning")
      consoleProblems.push(p.entry.text);
  });

  try {
    for (const size of SIZES) {
      const [w, hgt] = size;
      const tag = `${w}x${hgt}`;
      await open(cdp, SIGN_IN, size);

      await checkNoSideScroll(cdp, `${tag} no side scroll`);
      await checkBlocks(cdp, `${tag} hero blocks sit inside the panel`);
      await t.check(`${tag} old hero gone`, async () => {
        const old = await h(cdp, "oldHero()");
        t.assert(!old.photo, "library photo still on the page");
        t.assert(!old.voucher, "payout voucher still on the page");
      });
      await t.check(`${tag} order`, async () => {
        const o = await h(cdp, "order()");
        if (w >= DESKTOP_MIN) {
          t.assert(o.heroLeft < o.formLeft, "hero should be left of the sign-in card");
          t.assert(o.formTop <= 140, `sign-in card starts at ${o.formTop}px, want <= 140`);
        } else {
          t.assert(
            o.formTop < o.heroTop,
            "sign-in card should come before the hero on small screens",
          );
        }
      });
      await t.check(`${tag} fonts`, async () => {
        const f = await h(cdp, "fonts()");
        t.eq(f.headline, f.serif, "headline font (should be the site's serif)");
        t.eq(f.paragraph, f.sans, "paragraph font (should be the site's sans)");
        t.assert(f.amharic.includes("Noto Sans Ethiopic"), `Amharic line font is ${f.amharic}`);
      });
      await t.check(`${tag} fonts unchanged when the interface is in Amharic`, async () => {
        const before = await h(cdp, "fontMap()");
        const after = await h(cdp, "fontMapAmharic()");
        const keys = Object.keys(before);
        t.assert(keys.length >= 10, `only ${keys.length} text nodes found in the hero`);
        const changed = keys
          .filter((k) => before[k] !== after[k])
          .map((k) => `${k}: ${before[k]} -> ${after[k]}`);
        t.eq(changed.join("; "), "", 'fonts that change under <html lang="am">');
      });
      await t.check(`${tag} sizes`, async () => {
        const s = await h(cdp, "sizes()");
        t.assert(
          s.headline >= 34 && s.headline <= 58,
          `headline is ${s.headline}px, want 34 to 58`,
        );
        t.assert(s.paragraph >= 16, `paragraph is ${s.paragraph}px, want at least 16`);
      });

      await checkContrast(cdp, `${tag} contrast (light)`);
      await cdp.eval("document.documentElement.classList.add('dark'); true");
      await wait(200);
      await checkContrast(cdp, `${tag} contrast (dark)`);
      await t.check(`${tag} headline is white in dark mode`, async () => {
        const c = await h(cdp, "colours()");
        t.assert(same(c.headline, DARK_HEADLINE), `headline is ${c.headline}`);
      });
      await cdp.eval("document.documentElement.classList.remove('dark'); true");

      if (w !== OWNER_WINDOW[0]) continue;

      await t.check("sign in visible without scrolling", async () => {
        const s = await h(cdp, "signInBottom()");
        t.assert(s.bottom <= s.viewport, `Sign in button ends at ${s.bottom}px of ${s.viewport}px`);
      });
      await t.check("hero fits the window without scrolling", async () => {
        const bottom = await h(cdp, "previewBottom()");
        t.assert(bottom <= OWNER_WINDOW[1], `hero ends at ${bottom}px of ${OWNER_WINDOW[1]}px`);
      });
      await t.check("copy", async () => {
        const text = await h(cdp, "heroText()");
        const missing = COPY.filter((c) => !text.includes(c));
        t.eq(missing.join(" | "), "", "missing copy");
        const banned = BANNED.filter((c) => text.toLowerCase().includes(c.toLowerCase()));
        t.eq(banned.join(" | "), "", "unverified claims in the hero");
        t.assert(/[ሀ-፿]/.test(text), "no Amharic line in the hero");
      });
      await t.check("no emoji", async () => {
        const text = await h(cdp, "heroText()");
        t.assert(!/\p{Extended_Pictographic}/u.test(text), "emoji found in the hero");
      });
      await t.check("colours (light)", async () => {
        const c = await h(cdp, "colours()");
        t.assert(same(c.page, LIGHT_PAGE), `page is ${c.page}, want ${LIGHT_PAGE}`);
        t.assert(same(c.headline, LIGHT_HEADLINE), `headline is ${c.headline}`);
      });
      await t.check("motion on", async () => {
        const anims = await h(cdp, "animations()");
        t.assert(anims.length >= 5, `only ${anims.length} fading blocks`);
        t.assert(
          anims.every((a) => a.name !== "none"),
          "some hero blocks do not fade up",
        );
      });
    }

    await t.check("no hydration errors", async () => {
      const bad = consoleProblems.filter((m) => /hydrat|did not match/i.test(m ?? ""));
      t.eq(bad.map((m) => m.slice(0, 160)).join(" || "), "", "hydration messages");
    });

    await cdp.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    await open(cdp, SIGN_IN, OWNER_WINDOW);
    await t.check("reduced motion: nothing animates, everything visible", async () => {
      const anims = await h(cdp, "animations()");
      t.assert(anims.length >= 5, `only ${anims.length} fading blocks`);
      const moving = anims.filter((a) => a.name !== "none" || a.opacity !== "1");
      t.eq(moving.length, 0, "blocks still animating or not fully visible");
      const running = await h(cdp, "heroAnimationCount()");
      t.eq(running, 0, "animations still running in the hero");
    });
    await cdp.send("Emulation.setEmulatedMedia", { features: [] });

    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await cdp.send("Network.setBlockedURLs", {
      urls: ["*fonts.googleapis.com*", "*fonts.gstatic.com*"],
    });
    for (const size of [OWNER_WINDOW, [320, 640]]) {
      const tag = `fonts blocked ${size.join("x")}`;
      await open(cdp, SIGN_IN, size);
      await t.check(`${tag}: web fonts really blocked`, async () => {
        const f = await h(cdp, "fonts()");
        t.assert(!f.frauncesLoaded, "Fraunces still loaded, so the block did not work");
      });
      await checkBlocks(cdp, `${tag}: hero blocks sit inside the panel`);
      await checkNoSideScroll(cdp, `${tag}: no side scroll`);
    }
    await cdp.send("Network.setBlockedURLs", { urls: [] });
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: false });

    await open(cdp, "/login?redirect=%2Fleaderboard", OWNER_WINDOW);
    await t.check("leaderboard redirect keeps its own panel", async () => {
      const r = await h(cdp, "redirectPanel()");
      t.assert(
        r.panel && r.panel.includes("See where you rank nationally"),
        "leaderboard panel missing",
      );
      t.assert(!r.hero, "new hero should not replace the leaderboard panel");
    });

    await open(cdp, "/register", OWNER_WINDOW);
    await t.check("create account page has the hero", async () => {
      t.assert(await h(cdp, "hero()"), "no hero on /register");
    });

    await open(cdp, SIGN_IN, OWNER_WINDOW);
    await t.check("no demo sign-in is offered", async () => {
      const r = await h(cdp, "demoSignIn()");
      t.assert(r.buttons.length === 0, `demo buttons: ${r.buttons.join(", ")}`);
      t.assert(!r.wording, "demo wording is on the page");
    });
  } finally {
    await close();
  }

  console.log(t.results.join("\n"));
  console.log(`\n${t.results.length - t.failed} passed, ${t.failed} failed`);
  process.exit(t.failed ? 1 : 0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
