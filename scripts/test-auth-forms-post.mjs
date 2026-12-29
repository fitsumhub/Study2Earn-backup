/**
 * Regression check for SEC-1: every form that takes an email or password must submit with
 * method="post", so credentials never reach the address bar, history or query logs.
 */
import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";

const FILES = [
  "src/components/auth-shell.tsx",
  "src/routes/admin.login.tsx",
  "src/routes/forgot-password.tsx",
  "src/routes/reset-password.tsx",
  "src/components/platform/account-panels.tsx",
];

let forms = 0;
for (const file of FILES) {
  const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  const tags = source.match(/<form\b[^>]*>/g) ?? [];
  // The tag can span lines, so match up to the closing '>' that starts the children.
  const multi = source.match(/<form\b[\s\S]*?>/g) ?? [];
  assert.ok(multi.length > 0, `${file} has no <form>`);
  for (const tag of multi) {
    forms += 1;
    assert.ok(/\smethod="post"/.test(tag), `${file}: form without method="post": ${tag.slice(0, 80)}`);
  }
  void tags;
  console.log(`  ok  ${file} (${multi.length} form${multi.length === 1 ? "" : "s"})`);
}
console.log(`\n${forms} auth forms submit with POST`);
