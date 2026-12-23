// Run: node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/test-session-expiry.mjs
//
// The server session is the only way to be signed in. When the server says it is gone, the browser
// clears its copy, sends the person to sign in, and brings them back to where they were.
import assert from "node:assert/strict";

let failures = 0;
let passes = 0;
async function check(name, fn) {
  try {
    await fn();
    passes++;
    console.log(`  ok  ${name}`);
  } catch (error) {
    failures++;
    console.log(`FAIL  ${name}\n      ${error.message}`);
  }
}

const { isSessionExpired, safeRedirect, expiredLoginTarget } =
  await import("@/lib/platform/session-expiry");

const failure = (status, code) => ({ ok: false, error: { status, code, message: "x" } });

await check("an 'unauthenticated' answer means the session ended", () => {
  assert.equal(isSessionExpired(failure(401, "unauthenticated")), true);
});
await check("a wrong password, a refusal or a success does not", () => {
  assert.equal(isSessionExpired(failure(401, "invalid_credentials")), false);
  assert.equal(isSessionExpired(failure(403, "forbidden")), false);
  assert.equal(isSessionExpired({ ok: true, data: { user: null } }), false);
  assert.equal(isSessionExpired(null), false);
  assert.equal(isSessionExpired("unauthenticated"), false);
});

await check("only same-site paths are kept as a place to return to", () => {
  assert.equal(safeRedirect("/ai-study?set=1"), "/ai-study?set=1");
  assert.equal(safeRedirect("/admin?section=ads"), "/admin?section=ads");
  for (const bad of [
    "//evil.example",
    "/\\evil.example",
    "https://evil.example",
    "javascript:alert(1)",
    "evil",
    "/login?redirect=/x",
    "/register",
    "",
    undefined,
    null,
  ]) {
    assert.equal(safeRedirect(bad), null, `accepted ${String(bad)}`);
  }
});

await check("a student page goes to /login and comes back", () => {
  assert.deepEqual(expiredLoginTarget("/ai-study", "/ai-study?set=1"), {
    to: "/login",
    redirect: "/ai-study?set=1",
  });
});
await check("an admin page goes to the admin sign-in and comes back", () => {
  assert.deepEqual(expiredLoginTarget("/admin", "/admin?section=ads"), {
    to: "/admin/login",
    redirect: "/admin?section=ads",
  });
});
await check("nobody is redirected away from a sign-in page", () => {
  for (const path of ["/login", "/register", "/admin/login"])
    assert.equal(expiredLoginTarget(path, path), null);
});

console.log(`\n${passes} passed, ${failures} failed`);
if (failures) process.exit(1);
