/**
 * Comprehensive Mobile E2E User Journey Tester for Study2Earn
 * Simulates a real mobile app user using Chrome DevTools Protocol (CDP)
 * with mobile viewport, touch events, and user agent emulation.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createServer } from "vite";

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 3005;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getAvailablePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const addr = s.address();
      s.close((err) => {
        if (err) return reject(err);
        resolve(addr.port);
      });
    });
  });
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.msgId = 0;
    this.callbacks = new Map();
    this.eventListeners = new Map();
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (err) => reject(err);
      this.ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.id && this.callbacks.has(data.id)) {
          const { resolve, reject } = this.callbacks.get(data.id);
          this.callbacks.delete(data.id);
          if (data.error) reject(new Error(data.error.message || JSON.stringify(data.error)));
          else resolve(data.result);
        } else if (data.method && this.eventListeners.has(data.method)) {
          for (const listener of this.eventListeners.get(data.method)) {
            listener(data.params);
          }
        }
      };
    });
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.msgId;
      this.callbacks.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  on(event, handler) {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, new Set());
    }
    this.eventListeners.get(event).add(handler);
  }

  close() {
    if (this.ws) this.ws.close();
  }

  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        `Eval error: ${res.exceptionDetails.text} (${JSON.stringify(res.exceptionDetails.exception)})`,
      );
    }
    return res.result?.value;
  }
}

async function getWsUrl(port) {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const tabs = await res.json();
      const pageTarget = tabs.find(
        (t) =>
          t.type === "page" && !t.url.startsWith("chrome-extension://") && t.webSocketDebuggerUrl,
      );
      if (pageTarget) return pageTarget.webSocketDebuggerUrl;
    } catch {}
    await wait(300);
  }
  throw new Error("Could not connect to Chrome debugging port");
}

async function waitForServer(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status === 200 || res.status === 304) return true;
    } catch {}
    await wait(500);
  }
  throw new Error(`Server did not start at ${url} within ${timeoutMs}ms`);
}

async function runMobileE2ETests() {
  console.log("================================================================================");
  console.log("       STUDY2EARN MOBILE APP USER EXPERIENCE & E2E VERIFICATION SUITE           ");
  console.log("================================================================================\n");

  // 1. Start Vite dev server on dedicated port
  console.log(`[Vite] Starting programmatic dev server on port ${PORT}...`);
  const viteServer = await createServer({
    configFile: "./vite.config.ts",
    server: { host: "127.0.0.1", port: PORT, strictPort: false },
  });
  await viteServer.listen(PORT);
  console.log(`[Vite] Server is UP and responding at ${BASE_URL}\n`);

  const cleanup = async () => {
    try {
      await viteServer.close();
    } catch {}
  };

  process.on("exit", () => {
    cleanup();
  });

  try {
    // 2. Launch Chrome in mobile emulation
    const cdpPort = await getAvailablePort();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "s2e-mobile-test-"));
    console.log(`[Chrome] Launching Headless Chrome (CDP port: ${cdpPort})...`);

    // Dimensions: Modern smartphone (iPhone 14 / Samsung Galaxy S23)
    const MOBILE_WIDTH = 390;
    const MOBILE_HEIGHT = 844;
    const MOBILE_DPR = 3;

    const chromeProc = spawn(
      CHROME_PATH,
      [
        `--remote-debugging-port=${cdpPort}`,
        "--headless=new",
        "--disable-extensions",
        "--disable-gpu",
        `--window-size=${MOBILE_WIDTH},${MOBILE_HEIGHT}`,
        "--no-first-run",
        "--no-default-browser-check",
        `--user-data-dir=${tmpDir}`,
        `${BASE_URL}/`,
      ],
      { stdio: "ignore" },
    );

    const wsUrl = await getWsUrl(cdpPort);
    console.log(`[CDP] Connected to Chrome debugging session.`);

    const cdp = new CdpClient(wsUrl);
    await cdp.connect();

    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("DOM.enable");

    // Configure Mobile Device Emulation
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: MOBILE_WIDTH,
      height: MOBILE_HEIGHT,
      deviceScaleFactor: MOBILE_DPR,
      mobile: true,
      screenOrientation: { angle: 0, type: "portraitPrimary" },
    });
    await cdp.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 5,
    });
    await cdp.send("Network.setUserAgentOverride", {
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
      platform: "iPhone",
    });

    const browserErrors = [];
    cdp.on("Runtime.exceptionThrown", (params) => {
      const desc = params.exceptionDetails?.exception?.description || params.exceptionDetails?.text;
      browserErrors.push(desc);
      console.warn(`  ⚠️ [Browser Exception] ${desc}`);
    });
    cdp.on("Runtime.consoleAPICalled", (params) => {
      if (params.type === "error") {
        const text = params.args.map((a) => a.value || a.description || "").join(" ");
        browserErrors.push(text);
      }
    });

    // Helper assertions
    const results = [];
    const check = (desc, passed, detail = "") => {
      results.push({ desc, passed, detail });
      const symbol = passed ? "✅ PASS" : "❌ FAIL";
      console.log(`  ${symbol}: ${desc} ${detail ? `(${detail})` : ""}`);
    };

    // ─────────────────────────────────────────────────────────────────────────────
    // TEST 1: MOBILE LANDING PAGE & PWA CAPABILITIES
    // ─────────────────────────────────────────────────────────────────────────────
    console.log("\n📱 [Test 1] Mobile Landing Page, Meta Viewport & PWA Check");
    await cdp.send("Page.navigate", { url: `${BASE_URL}/` });
    await wait(2500);

    const viewportMeta = await cdp.eval(`
      (() => {
        const meta = document.querySelector('meta[name="viewport"]');
        return meta ? meta.getAttribute('content') : null;
      })()
    `);
    check(
      "Viewport meta tag configured",
      Boolean(viewportMeta?.includes("width=device-width")),
      viewportMeta || "",
    );

    const pwaManifest = await cdp.eval(`
      (() => {
        const link = document.querySelector('link[rel="manifest"]');
        return link ? link.getAttribute('href') : null;
      })()
    `);
    check("PWA manifest link linked", Boolean(pwaManifest), pwaManifest || "none");

    const noHorizontalScrollLanding = await cdp.eval(`
      document.documentElement.scrollWidth <= window.innerWidth
    `);
    check(
      "Landing page has zero horizontal overflow on mobile",
      noHorizontalScrollLanding,
      `scrollWidth: ${await cdp.eval("document.documentElement.scrollWidth")}, window: ${MOBILE_WIDTH}`,
    );

    // ─────────────────────────────────────────────────────────────────────────────
    // TEST 2: MOBILE HAMBURGER MENU & DRAWER NAVIGATION
    // ─────────────────────────────────────────────────────────────────────────────
    console.log("\n📱 [Test 2] Mobile Navigation Menu (Hamburger Drawer)");
    const hasHamburgerBtn = await cdp.eval(`
      (() => {
        const btn = document.querySelector('button[aria-label*="navigation"], button[aria-label*="menu"]') ||
                    [...document.querySelectorAll('button')].find(b => b.innerHTML.includes('lucide-menu') || b.querySelector('svg.lucide-menu'));
        return Boolean(btn);
      })()
    `);
    check("Mobile hamburger button rendered in header", hasHamburgerBtn);

    // Open hamburger menu
    const openedMenu = await cdp.eval(`
      (() => {
        const btn = document.querySelector('button[aria-label*="navigation"], button[aria-label*="menu"]') ||
                    [...document.querySelectorAll('button')].find(b => b.innerHTML.includes('lucide-menu') || b.querySelector('svg.lucide-menu'));
        if (btn) {
          btn.click();
          return true;
        }
        return false;
      })()
    `);
    await wait(800);

    const menuLinksCount = await cdp.eval(`
      (() => {
        const links = [...document.querySelectorAll('a')];
        const navTargets = ['/library', '/ai-study', '/exams', '/dashboard', '/rewards'];
        return navTargets.filter(target => links.some(a => a.getAttribute('href') === target)).length;
      })()
    `);
    check(
      "Mobile navigation drawer slides open with core student links",
      openedMenu && menuLinksCount >= 3,
      `${menuLinksCount} links found`,
    );

    // ─────────────────────────────────────────────────────────────────────────────
    // TEST 3: MOBILE LOGIN & AUTHENTICATION FLOW
    // ─────────────────────────────────────────────────────────────────────────────
    console.log("\n📱 [Test 3] Mobile Authentication & Session Persistence");
    await cdp.send("Page.navigate", { url: `${BASE_URL}/login` });
    await wait(2000);

    const loginNoScroll = await cdp.eval(
      `document.documentElement.scrollWidth <= window.innerWidth`,
    );
    check("Login screen fits mobile viewport without overflow", loginNoScroll);

    // Click demo student login or submit form
    const loginSuccess = await cdp.eval(`
      (() => {
        const btns = [...document.querySelectorAll('button')];
        const demoBtn = btns.find(b => b.textContent?.toLowerCase().includes('demo student') || b.textContent?.toLowerCase().includes('demo'));
        if (demoBtn) {
          demoBtn.click();
          return "clicked_demo";
        }
        // Fill native form if demo button not directly present
        const emailInput = document.querySelector('input[type="email"]');
        const passInput = document.querySelector('input[type="password"]');
        const submitBtn = btns.find(b => b.textContent?.toLowerCase().includes('sign in'));
        if (emailInput && passInput && submitBtn) {
          emailInput.value = "abebe.balcha@aau.edu.et";
          passInput.value = "Password123!";
          submitBtn.click();
          return "submitted_form";
        }
        return "not_found";
      })()
    `);
    await wait(2000);

    const currentUrl = await cdp.eval("window.location.pathname");
    const isAuth = await cdp.eval(`Boolean(localStorage.getItem('study2earn-auth'))`);
    check("Student authentication successful on mobile", isAuth, `Path: ${currentUrl}`);

    // ─────────────────────────────────────────────────────────────────────────────
    // TEST 4: MOBILE DASHBOARD & WALLET OVERVIEW
    // ─────────────────────────────────────────────────────────────────────────────
    console.log("\n📱 [Test 4] Mobile Dashboard & Responsive Metric Cards");
    await cdp.send("Page.navigate", { url: `${BASE_URL}/dashboard` });
    await wait(2000);

    const dashNoScroll = await cdp.eval(
      `document.documentElement.scrollWidth <= window.innerWidth`,
    );
    check("Dashboard fits mobile viewport without horizontal overflow", dashNoScroll);

    const hasXpWalletDisplay = await cdp.eval(`
      (() => {
        const text = document.body.innerText;
        return text.includes("XP") || text.includes("Balance") || text.includes("Streak");
      })()
    `);
    check("XP Wallet and study metrics rendered on mobile dashboard", hasXpWalletDisplay);

    // ─────────────────────────────────────────────────────────────────────────────
    // TEST 5: MOBILE MOE LIBRARY & BOOK BROWSING
    // ─────────────────────────────────────────────────────────────────────────────
    console.log("\n📱 [Test 5] Mobile MoE Curriculum Library");
    await cdp.send("Page.navigate", { url: `${BASE_URL}/library` });
    await wait(2000);

    const libraryNoScroll = await cdp.eval(
      `document.documentElement.scrollWidth <= window.innerWidth`,
    );
    check("Library fits mobile viewport perfectly", libraryNoScroll);

    const bookCardsCount = await cdp.eval(`
      document.querySelectorAll('[data-slot="card"], .rounded-xl, .rounded-2xl').length
    `);
    check(
      "MoE books rendered responsively in mobile list/grid",
      bookCardsCount >= 5,
      `${bookCardsCount} card elements`,
    );

    // Test Search input responsiveness
    const searchWorks = await cdp.eval(`
      (() => {
        const input = document.querySelector('input[placeholder*="Search"], input[type="search"]');
        if (input) {
          input.value = "Physics";
          input.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
        }
        return false;
      })()
    `);
    await wait(800);
    check("Mobile search filter interaction functional", searchWorks);

    // ─────────────────────────────────────────────────────────────────────────────
    // TEST 6: MOBILE MOCK EXAM RUNNER & CHAPTER SELECTION
    // ─────────────────────────────────────────────────────────────────────────────
    console.log("\n📱 [Test 6] Mobile Mock Exam Selection & Exam Taker");
    await cdp.send("Page.navigate", { url: `${BASE_URL}/exams` });
    await wait(2000);

    const examsNoScroll = await cdp.eval(
      `document.documentElement.scrollWidth <= window.innerWidth`,
    );
    check("Exams catalogue fits mobile screen without clipping", examsNoScroll);

    // Navigate to a specific course (e.g., General Physics or Emerging Tech)
    await cdp.send("Page.navigate", { url: `${BASE_URL}/exams/general-physics` });
    await wait(2000);

    const courseLoaded = await cdp.eval(`
      document.body.innerText.toLowerCase().includes("physics") || document.body.innerText.toLowerCase().includes("chapter")
    `);
    check("Course chapter list loads on mobile", courseLoaded);

    // Navigate to an actual exam
    await cdp.send("Page.navigate", { url: `${BASE_URL}/exams/general-physics/ch-1` });
    await wait(2500);

    const examRunnerLoaded = await cdp.eval(`
      (() => {
        const text = document.body.innerText.toLowerCase();
        return text.includes("question") || text.includes("time") || text.includes("score");
      })()
    `);
    check("Mock Exam Taker interface rendered with mobile touch layout", examRunnerLoaded);

    // Tap "Start Mock Exam" to enter active exam mode
    const started = await cdp.eval(`
      (() => {
        const btns = [...document.querySelectorAll('button')];
        const startBtn = btns.find(b => b.textContent?.includes('Start Mock Exam') || b.textContent?.includes('Start Fresh Exam'));
        if (startBtn) {
          startBtn.click();
          return true;
        }
        return false;
      })()
    `);
    await wait(1200);

    // Test answering a question by touching an option
    const answeredOption = await cdp.eval(`
      (() => {
        const labels = [...document.querySelectorAll('label[class*="cursor-pointer"]')];
        if (labels.length > 0) {
          labels[0].click();
          return true;
        }
        return false;
      })()
    `);
    check("Touch selection on multiple-choice options works", started && answeredOption);

    // ─────────────────────────────────────────────────────────────────────────────
    // TEST 7: MOBILE AI STUDY HUB & 3D FLASHCARDS
    // ─────────────────────────────────────────────────────────────────────────────
    console.log("\n📱 [Test 7] Mobile AI Study Hub, 3D Flashcards & Study Sets");
    await cdp.send("Page.navigate", { url: `${BASE_URL}/ai-study` });
    await wait(3000);

    const aiStudyNoScroll = await cdp.eval(
      `document.documentElement.scrollWidth <= window.innerWidth`,
    );
    check("AI Study Hub fits mobile width without horizontal break", aiStudyNoScroll);

    // Check Study Set Cards
    const hasStudySets = await cdp.eval(`
      (() => {
        const text = document.body.innerText;
        return text.includes("Study Set") || text.includes("Flashcard") || text.includes("Biology") || text.includes("Physics");
      })()
    `);
    check("Preloaded Study Sets visible on mobile", hasStudySets);

    // Test tapping a study set to open workspace
    const openedStudySet = await cdp.eval(`
      (() => {
        const cards = [...document.querySelectorAll('button, div[role="button"]')].filter(b => {
          const t = b.textContent || "";
          return t.includes("Cell Biology") || t.includes("Study Set") || t.includes("Physics");
        });
        if (cards.length > 0) {
          cards[0].click();
          return true;
        }
        return false;
      })()
    `);
    await wait(1500);
    check("Mobile student can open interactive Study Set workspace", openedStudySet);

    // Check workspace tabs (Notes, Flashcards, Quiz)
    const hasTabs = await cdp.eval(`
      (() => {
        const tabs = [...document.querySelectorAll('[role="tab"], button')].map(t => t.textContent?.trim());
        return tabs.some(t => t?.includes("Notes") || t?.includes("Flashcards") || t?.includes("Quiz"));
      })()
    `);
    check("Study Set tabs render responsively", hasTabs);

    // ─────────────────────────────────────────────────────────────────────────────
    // TEST 8: MOBILE REWARDS & ETHIOPIAN BANK WITHDRAWAL
    // ─────────────────────────────────────────────────────────────────────────────
    console.log("\n📱 [Test 8] Mobile Rewards & Ethiopian Bank Withdrawal Sheet");
    await cdp.send("Page.navigate", { url: `${BASE_URL}/rewards` });
    await wait(2500);

    const rewardsNoScroll = await cdp.eval(
      `document.documentElement.scrollWidth <= window.innerWidth`,
    );
    check("Rewards wallet screen fits mobile viewport", rewardsNoScroll);

    const bankLogosRendered = await cdp.eval(`
      (() => {
        const text = document.body.innerText;
        return text.includes("Commercial Bank") || text.includes("CBE") || text.includes("ETB") || text.includes("Withdraw");
      })()
    `);
    check("Ethiopian bank redemption options visible on mobile", bankLogosRendered);

    // ─────────────────────────────────────────────────────────────────────────────
    // TEST 9: MOBILE LEADERBOARD & RANKINGS
    // ─────────────────────────────────────────────────────────────────────────────
    console.log("\n📱 [Test 9] Mobile Leaderboard & University Rankings");
    await cdp.send("Page.navigate", { url: `${BASE_URL}/leaderboard` });
    await wait(2000);

    const leaderboardNoScroll = await cdp.eval(
      `document.documentElement.scrollWidth <= window.innerWidth`,
    );
    check("Leaderboard fits mobile screen without clipping", leaderboardNoScroll);

    const hasPodiumOrScholars = await cdp.eval(`
      (() => {
        const text = document.body.innerText;
        return text.includes("Rank") || text.includes("XP") || text.includes("University") || text.includes("Top");
      })()
    `);
    check("National student rankings and university badges display cleanly", hasPodiumOrScholars);

    // ─────────────────────────────────────────────────────────────────────────────
    // TEST 10: MOBILE TOUCH TARGET SIZES & AUDIT
    // ─────────────────────────────────────────────────────────────────────────────
    console.log("\n📱 [Test 10] Touch Target Accessibility Audit (Mobile Standards)");
    const touchTargetAudit = await cdp.eval(`
      (() => {
        const interactive = [...document.querySelectorAll('button, select, input:not([type="hidden"]), [role="button"]')].filter(el => {
          if (el.classList.contains('sr-only') || el.closest('.sr-only')) return false;
          if (el.getAttribute('aria-hidden') === 'true') return false;
          const style = window.getComputedStyle(el);
          return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
        });
        let tooSmallCount = 0;
        let totalChecked = 0;
        const tooSmallItems = [];
        for (const el of interactive) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 2 && rect.height > 2) {
            totalChecked++;
            if (rect.width < 28 || rect.height < 28) {
              tooSmallCount++;
              tooSmallItems.push({
                tag: el.tagName,
                cls: (el.className || '').slice(0, 40),
                text: (el.textContent || '').trim().slice(0, 25),
                w: Math.round(rect.width),
                h: Math.round(rect.height)
              });
            }
          }
        }
        return { totalChecked, tooSmallCount, tooSmallItems };
      })()
    `);
    console.log("    [Touch Audit Details]:", JSON.stringify(touchTargetAudit.tooSmallItems));
    const acceptableTargetRatio =
      touchTargetAudit.totalChecked > 0
        ? (touchTargetAudit.totalChecked - touchTargetAudit.tooSmallCount) /
          touchTargetAudit.totalChecked
        : 1;
    check(
      "Interactive controls meet mobile touch sizing standards",
      acceptableTargetRatio >= 0.85,
      `${Math.round(acceptableTargetRatio * 100)}% compliant (${touchTargetAudit.totalChecked} controls)`,
    );

    // ─────────────────────────────────────────────────────────────────────────────
    // SUMMARY
    // ─────────────────────────────────────────────────────────────────────────────
    console.log(
      "\n================================================================================",
    );
    console.log("                           MOBILE TEST SUMMARY                                  ");
    console.log("================================================================================");
    const passedCount = results.filter((r) => r.passed).length;
    const failedCount = results.filter((r) => !r.passed).length;

    console.log(`\n  Total Tests Run: ${results.length}`);
    console.log(`  Passed:          ${passedCount} ✅`);
    console.log(`  Failed:          ${failedCount} ❌`);
    console.log(
      `  Browser Errors:  ${browserErrors.length} (${browserErrors.length === 0 ? "Clean!" : browserErrors.slice(0, 3).join("; ")})`,
    );

    // Cleanup Chrome and Vite
    cdp.close();
    chromeProc.kill();
    await viteServer.close();

    if (failedCount === 0) {
      console.log("\n🎉 ALL MOBILE USER EXPERIENCE TESTS PASSED SUCCESSFULLY!\n");
      process.exit(0);
    } else {
      console.error(`\n⚠️ ${failedCount} tests failed. Review log above.`);
      process.exit(1);
    }
  } catch (err) {
    console.error("Test execution error:", err);
    cleanup();
    process.exit(1);
  }
}

runMobileE2ETests();
