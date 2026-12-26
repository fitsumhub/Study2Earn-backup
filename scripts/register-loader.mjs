import { register } from "node:module";
register("./ts-loader.mjs", import.meta.url);
// The test suites sign in with the development accounts, which are off unless asked for.
process.env.VITE_ENABLE_DEMO ??= "true";
