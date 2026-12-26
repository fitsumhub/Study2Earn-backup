/**
 * Failed loads: what the admin screens show and allow when a request fails.
 */
import assert from "node:assert/strict";
import { panelState, promptEditorState, requestErrorText } from "../src/lib/admin-load-state.ts";
import { setLinkState } from "../src/lib/study-set-link.ts";

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.log(`  ✗ ${name}\n    ${String(err.message).split("\n").join("\n    ")}`);
  }
}

console.log("\n[1] Failed requests");

test("a network failure reads as a connection problem, never as 'Failed to fetch'", () => {
  for (const message of [
    "Failed to fetch",
    "NetworkError when attempting to fetch resource.",
    "Load failed",
    "fetch failed",
  ])
    assert.equal(requestErrorText(new TypeError(message)), "Connection problem. Try again.");
});

test("a reply that is not data says so instead of a parser message", () => {
  assert.equal(
    requestErrorText(new SyntaxError(`Unexpected token '<', "<!DOCTYPE "... is not valid JSON`)),
    "The server sent an unreadable reply. Try again.",
  );
});

test("the server's own explanation is kept", () => {
  assert.equal(
    requestErrorText(new Error("You don't have permission to do that.")),
    "You don't have permission to do that.",
  );
  assert.equal(
    requestErrorText({ status: 500, message: "Database is busy." }),
    "Database is busy.",
  );
  assert.equal(requestErrorText(undefined), "Something went wrong. Try again.");
});

test("a server explanation that only mentions fetching or JSON is not rewritten", () => {
  for (const message of [
    "AI generation failed: could not reach the provider (fetch failed).",
    "AI generation failed: the reply is not valid JSON",
  ])
    assert.equal(requestErrorText(new Error(message)), message);
  assert.equal(
    requestErrorText(new TypeError("Failed to fetch (study2earn.vercel.app)")),
    "Connection problem. Try again.",
  );
});

console.log("\n[2] Loading, failed, stale and ready");

test("a failed load is an error when there is nothing to show, a notice over old data otherwise", () => {
  const state = (o) => panelState({ hasData: false, loading: false, error: null, ...o });
  assert.equal(state({ loading: true }), "loading");
  assert.equal(state({}), "loading");
  assert.equal(state({ error: "x" }), "failed");
  assert.equal(state({ error: "x", loading: true }), "loading");
  assert.equal(state({ hasData: true }), "ready");
  assert.equal(state({ hasData: true, error: "x" }), "stale");
  assert.equal(state({ hasData: true, loading: true }), "ready");
});

test("the prompt editor stays locked until the selected prompt itself has loaded", () => {
  const state = (o) =>
    promptEditorState({ selected: "a", loaded: null, loading: false, failed: false, ...o });
  assert.equal(state({}), "loading");
  assert.equal(state({ loading: true }), "loading");
  assert.equal(state({ failed: true }), "failed");
  assert.equal(state({ loaded: "a" }), "ready");
  assert.equal(state({ loaded: "a", loading: true }), "loading");
  // switched prompts: the editor still holds the other prompt's text
  assert.equal(state({ loaded: "b" }), "loading");
  assert.equal(state({ loaded: "b", failed: true }), "failed");
});

console.log("\n[3] Links to a study set");

test("an unknown set link says not found only once the account's sets have loaded", () => {
  const state = (o) =>
    setLinkState({
      requested: "x",
      found: false,
      openedBefore: false,
      ready: true,
      loggedIn: true,
      serverSets: "loaded",
      ...o,
    });
  assert.equal(state({ ready: false }), "loading");
  assert.equal(state({ serverSets: "pending" }), "loading");
  assert.equal(state({}), "missing");
  assert.equal(state({ loggedIn: false, serverSets: "pending" }), "missing");
  assert.equal(state({ serverSets: "failed" }), "load-failed");
  assert.equal(state({ found: true }), null);
  assert.equal(state({ requested: null }), null);
  // deleted while it was open: the workspace behaves as before
  assert.equal(state({ openedBefore: true }), null);
});

console.log(`\n${passed} passed, ${failed} failed.`);
process.exit(failed ? 1 : 0);
