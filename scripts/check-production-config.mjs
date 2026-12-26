/**
 * Is this tree ready to deploy to Cloudflare Workers? Checks the Worker settings, the build, the
 * files that would be published as public, and that no secret slipped into the build or into git.
 * It only reads files; nothing is sent anywhere.
 *
 *   npm run build && npm run check:production
 *
 * Exits with 1 when something must be fixed first. Lines starting with "!" are warnings.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import ts from "typescript";

const root = fileURLToPath(new URL("..", import.meta.url));
const at = (...parts) => path.join(root, ...parts);
const read = (file) => fs.readFileSync(at(file), "utf8");
const exists = (file) => fs.existsSync(at(file));

const MiB = 1024 * 1024;
// https://developers.cloudflare.com/workers/platform/limits/ (Workers Free, December 2026)
const LIMITS = { assetFiles: 20_000, assetBytes: 25 * MiB, workerBytes: 64 * MiB };
const REQUIRED_SECRETS = [
  "APP_SECRET",
  "SITE_URL",
  "S3_ENDPOINT",
  "S3_BUCKET",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
];

let failed = 0;
const fail = (message) => {
  failed++;
  console.log(`✗ ${message}`);
};
const warn = (message) => console.log(`! ${message}`);
function section(title, check) {
  const before = failed;
  check();
  if (failed === before) console.log(`✓ ${title}`);
}

/** Every file under `dir`, as forward-slash paths relative to it. */
function walk(dir, prefix = "") {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const name = prefix + entry.name;
    if (entry.isDirectory()) return walk(path.join(dir, entry.name), `${name}/`);
    return [name];
  });
}
const lines = (text) =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));

/** The subset of .gitignore rules .assetsignore uses: names, paths, `*`, `**` and `!`. */
function ignoreMatcher(rules) {
  const compiled = rules.map((rule) => {
    const negated = rule.startsWith("!");
    let pattern = negated ? rule.slice(1) : rule;
    pattern = pattern.replace(/\/$/, "").replace(/^\//, "");
    const source = pattern
      .split(/(\*\*|\*|\?)/)
      .map((part) =>
        part === "**"
          ? ".*"
          : part === "*"
            ? "[^/]*"
            : part === "?"
              ? "[^/]"
              : part.replace(/[.+^${}()|[\]\\]/g, "\\$&"),
      )
      .join("");
    const anywhere = !pattern.includes("/");
    return { negated, regex: new RegExp(`${anywhere ? "(^|/)" : "^"}${source}($|/)`) };
  });
  return (file) =>
    compiled.reduce((ignored, rule) => (rule.regex.test(file) ? !rule.negated : ignored), false);
}

// ── wrangler.jsonc ─────────────────────────────────────────────────────────
const parsed = ts.parseConfigFileTextToJson("wrangler.jsonc", read("wrangler.jsonc"));
if (parsed.error) {
  console.log(`✗ wrangler.jsonc does not parse: ${parsed.error.messageText}`);
  process.exit(1);
}
const wrangler = parsed.config;

section("wrangler.jsonc: Hyperdrive, Node compatibility and required secrets", () => {
  const hyperdrive = wrangler.hyperdrive?.find((h) => h.binding === "HYPERDRIVE");
  if (!hyperdrive) fail("wrangler.jsonc has no HYPERDRIVE binding.");
  else if (!hyperdrive.id || /replace|your|placeholder/i.test(hyperdrive.id))
    fail(
      "The Hyperdrive id is still the placeholder: run `wrangler hyperdrive create` and paste the id into wrangler.jsonc.",
    );
  if (!wrangler.compatibility_flags?.includes("nodejs_compat"))
    fail("compatibility_flags must include nodejs_compat.");
  if (wrangler.vars?.NODE_ENV !== "production") fail('vars.NODE_ENV must be "production".');
  for (const name of Object.keys(wrangler.vars ?? {}))
    if (/SECRET|KEY|PASSWORD|TOKEN|DATABASE_URL/.test(name))
      fail(`vars.${name} looks like a secret: set it with \`wrangler secret put ${name}\`.`);
  for (const name of REQUIRED_SECRETS)
    if (!wrangler.secrets?.required?.includes(name)) fail(`secrets.required lacks ${name}.`);
});

// ── the build ──────────────────────────────────────────────────────────────
const builtFile = ".output/server/wrangler.json";
const built = exists(builtFile) ? JSON.parse(read(builtFile)) : null;

section("build output matches wrangler.jsonc", () => {
  if (!built) return fail("No build found: run `npm run build` first.");
  for (const key of [
    "name",
    "compatibility_date",
    "compatibility_flags",
    "vars",
    "secrets",
    "hyperdrive",
  ])
    if (!isDeepStrictEqual(built[key], wrangler[key]))
      fail(`The build has another "${key}" than wrangler.jsonc: run \`npm run build\` again.`);
  const builtAt = fs.statSync(at(builtFile)).mtimeMs;
  const newer = ["src", "public"]
    .flatMap((dir) => walk(at(dir)).map((file) => `${dir}/${file}`))
    .concat("vite.config.ts", "package.json", "wrangler.jsonc")
    .filter((file) => exists(file) && fs.statSync(at(file)).mtimeMs > builtAt);
  if (newer.length)
    warn(`${newer.length} source files changed after the last build (e.g. ${newer[0]}).`);
});

if (built) {
  const serverDir = at(".output/server");
  const assetsDir = path.resolve(serverDir, String(built.assets?.directory).replaceAll("\\", "/"));

  section("public files fit Cloudflare's limits", () => {
    const ignoreFile = path.join(assetsDir, ".assetsignore");
    if (!fs.existsSync(ignoreFile))
      return fail("The build has no .assetsignore: the excluded files would be published.");
    const ignored = ignoreMatcher(lines(fs.readFileSync(ignoreFile, "utf8")));
    const published = walk(assetsDir).filter(
      (file) => ![".assetsignore", "_headers", "_redirects"].includes(file) && !ignored(file),
    );
    let total = 0;
    for (const file of published) {
      const size = fs.statSync(path.join(assetsDir, file)).size;
      total += size;
      if (size > LIMITS.assetBytes)
        fail(`${file} is ${(size / MiB).toFixed(1)} MiB; the limit per file is 25 MiB.`);
      if (/(^|\/)(\.env|\.dev\.vars|\.admin-api-config)|\.(pem|key|sql|log)$/i.test(file))
        fail(`${file} would be published: keep it out of public/.`);
    }
    if (published.length > LIMITS.assetFiles)
      fail(`${published.length} public files; the limit is ${LIMITS.assetFiles}.`);
    console.log(`  ${published.length} public files, ${(total / MiB).toFixed(1)} MiB`);
  });

  section("Worker code fits Cloudflare's 64 MiB limit", () => {
    const bytes = walk(serverDir)
      .filter((file) => /\.(mjs|js|json|wasm)$/.test(file))
      .reduce((sum, file) => sum + fs.statSync(path.join(serverDir, file)).size, 0);
    console.log(`  ${(bytes / MiB).toFixed(1)} MiB uncompressed`);
    if (bytes > LIMITS.workerBytes) fail("The Worker is larger than 64 MiB.");
  });
}

section(".assetsignore excludes the same public files as .vercelignore", () => {
  const vercel = lines(read(".vercelignore"))
    .filter((line) => line.replace(/^!/, "").startsWith("public/"))
    .map((line) => line.replace("public/", ""));
  const cloudflare = lines(read("public/.assetsignore"));
  for (const rule of vercel.filter((r) => !cloudflare.includes(r)))
    fail(`public/.assetsignore lacks "${rule}" (it is in .vercelignore).`);
  for (const rule of cloudflare.filter((r) => !vercel.includes(r)))
    fail(`.vercelignore lacks "public/${rule.replace(/^!/, "")}" (it is in public/.assetsignore).`);
});

// Course books are static files; a missing or excluded one is "not found" on the site.
const catalog = read("src/lib/pdf-catalog.ts");
const catalogued = [...catalog.matchAll(/\bfilename:\s*"([^"]+\.pdf)"/g)];
// Books marked `withheld` (no right to publish them) are left out on purpose.
const withheld = new Set(
  [...catalog.matchAll(/\{[^{}]*\bfilename:\s*"([^"]+\.pdf)"[^{}]*\bwithheld:\s*true\b/g)].map(
    (m) => m[1],
  ),
);
const books = [...new Set(catalogued.map((m) => m[1]))].filter((name) => !withheld.has(name));
const isExcluded = ignoreMatcher(lines(read("public/.assetsignore")));
section("books withheld in the catalog are never published", () => {
  for (const name of withheld)
    if (!isExcluded(`pdfs/${name}`))
      fail(`"${name}" is withheld in the catalog, but public/.assetsignore would publish it.`);
});
const missing = books.filter((name) => !exists(`public/pdfs/${name}`));
const excluded = books.filter(
  (name) => exists(`public/pdfs/${name}`) && isExcluded(`pdfs/${name}`),
);
if (missing.length)
  warn(
    `${missing.length} of ${books.length} library PDFs are not in public/pdfs (e.g. "${missing[0]}").`,
  );
if (excluded.length)
  warn(`${excluded.length} library PDFs are kept off the site by .assetsignore.`);

// ── secrets ────────────────────────────────────────────────────────────────
const PATTERNS = [
  ["a Google API key", /AIza[0-9A-Za-z_-]{35}/g],
  ["an AI provider key", /\bsk-(?:proj-|ant-|or-v1-)?[A-Za-z0-9_-]{32,}/g],
  ["a Groq key", /\bgsk_[A-Za-z0-9]{40,}/g],
  ["a private key", /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----\s+[A-Za-z0-9+/]{40}/g],
];
/** Made-up keys in the test suites say so in their name. */
const FAKE = /test|fake|dummy|example/i;
const DATABASE_URL = /\bpostgres(?:ql)?:\/\/[^\s:"'`/@]+:([^\s@"'`/]+)@([^\s:/"'`?]+)/g;
const PLACEHOLDER = /^(\*+|x+|\.\.\.|…|password|postgres|secret|pass|p|x|\$\{.*|<.*|\[.*|your.*)$/i;

/** Values set on this computer; they are searched for, never printed. */
const localValues = [".env", ".env.local", ".dev.vars"]
  .filter(exists)
  .flatMap((file) => lines(read(file)))
  .map((line) => /^(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line))
  .filter(Boolean)
  .map(([, name, value]) => [name, value.replace(/^["']|["']$/g, "")])
  .filter(
    ([name, value]) =>
      /KEY|SECRET|PASSWORD|TOKEN|DATABASE_URL|POSTGRES_URL/.test(name) && value.length >= 8,
  );

function findSecrets(files) {
  const found = [];
  for (const file of files) {
    if (!/\.(m?[jt]sx?|jsonc?|html|css|txt|md|sql|ya?ml|toml|env|example|sh|ps1|xml)$/i.test(file))
      continue;
    const full = at(file);
    if (!fs.existsSync(full) || fs.statSync(full).size > 8 * MiB) continue;
    const text = fs.readFileSync(full, "utf8");
    for (const [what, pattern] of PATTERNS)
      if ([...text.matchAll(pattern)].some(([key]) => !FAKE.test(key)))
        found.push(`${file} contains ${what}`);
    for (const [, password, host] of text.matchAll(DATABASE_URL))
      if (
        password.length >= 6 && // test fixtures use shorter ones
        !PLACEHOLDER.test(password) &&
        !/^(127\.|localhost|\[|<|db\.example)|example|\.test$|…/.test(host)
      )
        found.push(`${file} contains a database address with a password`);
    for (const [name, value] of localValues)
      if (text.includes(value)) found.push(`${file} contains the value of ${name}`);
  }
  return [...new Set(found)];
}

section("no secrets in the build", () => {
  for (const problem of findSecrets(walk(at(".output")).map((f) => `.output/${f}`))) fail(problem);
});

section("no secrets in files tracked by git, and local secret files are ignored", () => {
  const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
  for (const problem of findSecrets(tracked)) fail(problem);
  for (const file of [".env", ".env.local", ".dev.vars", ".admin-api-config.json"])
    try {
      execFileSync("git", ["check-ignore", "-q", "--no-index", file], { cwd: root });
    } catch {
      fail(`${file} is not ignored by git.`);
    }
});

// ── environment variables ──────────────────────────────────────────────────
section("every environment variable the app reads is in .env.example", () => {
  const sources = walk(at("src"))
    .filter((file) => /\.(ts|tsx)$/.test(file))
    .map((file) => `src/${file}`)
    .concat("vite.config.ts", "scripts/db-migrate.mjs", "scripts/admin.mjs")
    .filter(exists);
  const readers = [
    /\benv\(\s*["']([A-Z][A-Z0-9_]+)["']/g,
    /process\.env\.([A-Z][A-Z0-9_]+)/g,
    /process\.env\[\s*["']([A-Z][A-Z0-9_]+)["']\s*\]/g,
    /import\.meta\.env\??\.([A-Z][A-Z0-9_]+)/g,
    /\benvVar:\s*["']([A-Z][A-Z0-9_]+)["']/g,
  ];
  const builtIn = new Set(["DEV", "PROD", "MODE", "SSR", "BASE_URL"]);
  const names = new Set();
  for (const file of sources) {
    const code = read(file)
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|\s)\/\/.*$/gm, "$1");
    for (const reader of readers)
      for (const [, name] of code.matchAll(reader)) if (!builtIn.has(name)) names.add(name);
  }
  const example = read(".env.example");
  for (const name of [...names].sort())
    if (!new RegExp(`^\\s*(#\\s*)?${name}=`, "m").test(example))
      fail(`${name} is read by the app but not described in .env.example.`);
});

// ── database ───────────────────────────────────────────────────────────────
section("every table added after 010 has row-level security on", () => {
  const dir = "src/server/db/migrations";
  const files = fs
    .readdirSync(at(dir))
    .filter((file) => /^\d{3}_.*\.ts$/.test(file))
    .sort();
  files.forEach((file, i) => {
    if (Number(file.slice(0, 3)) <= 10) return; // 010 turns it on for every table before it
    const later = files.slice(i).map((f) => read(`${dir}/${f}`));
    const created = read(`${dir}/${file}`).matchAll(
      /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?([a-z_0-9]+)"?/gi,
    );
    for (const [, table] of created) {
      const enables = new RegExp(
        `alter\\s+table\\s+(?:if\\s+exists\\s+)?(?:public\\.)?"?${table}"?\\s+enable\\s+row\\s+level\\s+security`,
        "i",
      );
      if (!later.some((sql) => enables.test(sql)))
        fail(
          `${file} creates "${table}" without enabling row-level security (Supabase exposes it).`,
        );
    }
  });
});

console.log(
  failed
    ? `\n${failed} problem(s) to fix before deploying.`
    : "\nReady to deploy (the warnings above, if any, are worth reading).",
);
process.exit(failed ? 1 : 0);
