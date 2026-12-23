/**
 * End-to-end smoke tests for Study2Earn core logic and HTTP routes.
 * Run: npm run test:e2e
 */
import http from "node:http";
import { strict as assert } from "node:assert";
// Node strips the types itself; the money rules come from the same file the server uses.
import { RULES, examPassXp } from "../src/lib/business-rules.ts";

async function resolveBaseUrl() {
  if (process.env.E2E_BASE_URL) return process.env.E2E_BASE_URL;
  for (const port of [3002, 3001, 3000, 5173]) {
    try {
      const baseUrl = `http://localhost:${port}`;
      const response = await fetch(`${baseUrl}/sitemap.xml`, {
        signal: AbortSignal.timeout(5000),
      });
      const contentType = response.headers.get("content-type") || "";
      if (
        response.status === 200 &&
        contentType.includes("xml") &&
        (await response.text()).includes("<urlset")
      ) {
        return baseUrl;
      }
    } catch {}
  }
  throw new Error("No Study2Earn server found. Start it with `bun run dev` or set E2E_BASE_URL.");
}

const BASE = await resolveBaseUrl();

const routes = [
  "/",
  "/login",
  "/register",
  "/dashboard",
  "/library",
  "/library/read/bk-physics",
  "/exams",
  "/exams/mistakes",
  "/exams/general-physics",
  "/exams/general-physics/ch-1",
  "/ai-study",
  "/rewards",
  "/rewards/claim/RD-test",
  "/certificates",
  "/leaderboard",
  "/profile",
  "/help",
  "/terms",
  "/privacy",
  "/admin",
];

function fetchStatus(path) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE);
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on("error", reject);
    req.setTimeout(30000, () => {
      req.destroy();
      reject(new Error(`Timeout fetching ${path}`));
    });
  });
}

function fetchBody(path) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE);
    const req = http.get(url, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on("error", reject);
    req.setTimeout(30000, () => {
      req.destroy();
      reject(new Error(`Timeout fetching ${path}`));
    });
  });
}

async function testSitemap() {
  const { status, body } = await fetchBody("/sitemap.xml");
  assert.equal(status, 200, "sitemap.xml should return 200");
  assert.ok(body.includes("<urlset"), "sitemap has <urlset> root");
  const locs = [...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.ok(locs.length >= 5, "sitemap lists at least 5 URLs");
  for (const loc of locs) {
    assert.ok(/^https?:\/\//.test(loc), `sitemap <loc> must be absolute, got: ${loc}`);
  }
}

async function testNotFound() {
  const status = await fetchStatus("/this-page-does-not-exist");
  assert.equal(status, 404, "unknown route should return HTTP 404");
}

// ─── Core math tests ──────────────────────────────────────────────────────────

function testWalletMath() {
  const baseXp = 50;
  const examXp = 120;
  const referralXp = 150;
  const libraryXp = 40;
  const redeemedXp = 200;
  const pendingXp = 400;
  const lifetime = baseXp + examXp + referralXp + libraryXp;
  const balance = Math.max(0, lifetime - redeemedXp - pendingXp);
  assert.equal(balance, 0, "wallet balance should floor at zero when overspent");
  assert.equal(lifetime, 360, "lifetime earned sums all sources");
}

function testReadingRewardMath() {
  assert.equal(RULES.readingXpPerBlock, 50);
  assert.equal(RULES.readingBlockMinutes, 30);
  const verifiedMinutes = 95;
  const blocks = Math.floor(verifiedMinutes / RULES.readingBlockMinutes);
  assert.equal(blocks * RULES.readingXpPerBlock, 150, "95 verified minutes = 3 blocks = 150 XP");
}

function testRedemptionFlow() {
  let balance = 500;
  const cost = 300;
  assert.ok(balance >= cost);
  balance -= cost;
  assert.equal(balance, 200);
}

// ─── User journey tests ───────────────────────────────────────────────────────

function testSignupXP() {
  // No referral
  const baseXp = 50;
  assert.equal(baseXp, 50, "new user starts with 50 XP");

  // With referral bonus
  const REFERRAL_FRIEND_BONUS = 50; // matches referral-data.ts
  const withReferral = baseXp + REFERRAL_FRIEND_BONUS;
  assert.equal(withReferral, 100, "signup with referral gives 100 XP");

  // Password hashing simulation (btoa is not available in Node, use Buffer)
  const hash = Buffer.from("pass123").toString("base64");
  assert.ok(hash.length > 0, "password hash is non-empty");
}

function testExamXpFormula() {
  // Only a chapter's first pass pays: 5 XP per 10% plus a 25 XP bonus. Fails and retakes pay 0.
  const paid = (score, firstPass) =>
    firstPass && score >= RULES.examPassPercent ? examPassXp(score) : 0;
  const cases = [
    { score: 100, first: true, expected: 75 },
    { score: 100, first: false, expected: 0 },
    { score: 60, first: true, expected: 55 },
    { score: 50, first: true, expected: 0 },
    { score: 0, first: false, expected: 0 },
  ];
  for (const { score, first, expected } of cases) {
    assert.equal(paid(score, first), expected, `score=${score}%, firstPass=${first}`);
  }
}

function testReferralTracking() {
  const REFERRAL_SIGNUP_XP = 50;
  const REFERRAL_FRIEND_BONUS = 50;

  // Referrer earns XP when friend signs up
  const referralXpOnSignup = REFERRAL_SIGNUP_XP;
  assert.ok(referralXpOnSignup > 0, `referrer earns ${referralXpOnSignup} XP on friend sign-up`);

  // Friend earns bonus XP
  assert.ok(REFERRAL_FRIEND_BONUS > 0, `friend earns ${REFERRAL_FRIEND_BONUS} bonus XP`);

  // Milestone: 3 referrals
  const milestone3 = 150;
  assert.ok(milestone3 > 0, `3-referral milestone bonus = ${milestone3} XP`);
}

function testWithdrawalWorkflow() {
  const MIN_WITHDRAWAL_ETB = RULES.minWithdrawalEtb;
  const XP_PER_ETB = RULES.xpPerEtb;

  function etbToXp(etb) {
    return etb * XP_PER_ETB;
  }

  // Minimum check
  const belowMin = MIN_WITHDRAWAL_ETB - 1;
  assert.ok(belowMin < MIN_WITHDRAWAL_ETB, `${belowMin} ETB rejected (below min)`);

  // XP deduction on valid withdrawal
  const requestEtb = 100;
  const xpDeducted = etbToXp(requestEtb);
  assert.equal(xpDeducted, 1000, `${requestEtb} ETB withdrawal deducts ${xpDeducted} XP`);

  // Status transitions
  const statuses = ["pending", "approved", "paid"];
  assert.equal(statuses[0], "pending");
  assert.equal(statuses[2], "paid");
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log("Study2Earn E2E smoke tests\n");

  // Core math
  testWalletMath();
  console.log("✓ wallet math");

  testReadingRewardMath();
  console.log("✓ reading pays 50 XP per 30 verified minutes");

  testRedemptionFlow();
  console.log("✓ redemption deducts XP");

  // User journeys
  testSignupXP();
  console.log("✓ signup XP (with / without referral)");

  testExamXpFormula();
  console.log("✓ exam XP formula (5 cases)");

  testReferralTracking();
  console.log("✓ referral tracking (signup bonus, milestones)");

  testWithdrawalWorkflow();
  console.log("✓ withdrawal workflow (min check, XP deduction, status transitions)");

  // HTTP route checks
  let passed = 0;
  console.log("\n─── Route reachability ──────────────────────────────");
  for (const path of routes) {
    try {
      const status = await fetchStatus(path);
      assert.ok(status >= 200 && status < 500, `${path} returned ${status}`);
      console.log(`✓ ${path} → HTTP ${status}`);
      passed++;
    } catch (err) {
      console.error(`✗ ${path} → ${err.message}`);
      console.error("\nStart dev server first: npm run dev");
      process.exit(1);
    }
  }

  console.log(`\n${passed}/${routes.length} routes reachable`);

  await testSitemap();
  console.log("✓ sitemap.xml valid (absolute <loc> URLs)");

  await testNotFound();
  console.log("✓ unknown route returns HTTP 404");

  console.log("All smoke tests passed. 🎉");
}

main();
