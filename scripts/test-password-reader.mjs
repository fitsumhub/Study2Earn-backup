/** This version must accept bcrypt hashes written by the Cloudflare version, and keep writing scrypt. */
import { createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

// A database that has pgcrypto, as Supabase does, stands in for the app's own connection.
const pg = new PGlite({ extensions: { pgcrypto } });
await pg.query("create extension pgcrypto");
const db = {
  dialect: "pglite",
  query: async (sql, params) => {
    const r = await pg.query(sql, params ?? []);
    return { rows: r.rows, rowCount: r.rows.length };
  },
};
// Tell the app this handle needs no schema check.
globalThis.__s2eDbSync = Promise.resolve();
globalThis.__s2eDb = Promise.resolve(db);

const { hashPassword, verifyPassword } = await import("@/server/auth/password.server");

let failed = 0;
const check = (name, ok) => {
  if (!ok) failed++;
  console.log(`  ${ok ? "ok  " : "FAIL"} ${name}`);
};

// Exactly what the Cloudflare version writes.
const password = "correct horse battery";
const digest = createHash("sha256").update(password.normalize("NFKC")).digest("base64");
const [{ h }] = (await pg.query("select crypt($1, gen_salt('bf', 10)) as h", [digest])).rows;

check("a Cloudflare (bcrypt) account can sign in", await verifyPassword(password, `bcrypt$${h}`));
check("with the wrong password it cannot", !(await verifyPassword("wrong", `bcrypt$${h}`)));
check("a damaged bcrypt hash is refused", !(await verifyPassword(password, "bcrypt$nonsense")));
const own = await hashPassword(password);
check("new passwords are still scrypt", own.startsWith("scrypt$"));
check("scrypt accounts still sign in", await verifyPassword(password, own));
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
