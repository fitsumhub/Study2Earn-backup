import fs from "fs";

// A debugging aid, not a standalone test: it replays a raw model reply saved by
// debug-exact-error.mjs, so there is nothing to check until that file exists.
if (!fs.existsSync("scripts/gemini-raw-out.json")) {
  console.log("SKIPPED: scripts/gemini-raw-out.json not present (see debug-exact-error.mjs)");
  process.exit(0);
}
let txt = fs.readFileSync("scripts/gemini-raw-out.json", "utf8");
txt = txt.replace(/\r\n/g, "\n");

// Repair unquoted property names like: explanation: or modelAnswer":
txt = txt.replace(/([{\[,\n]\s*)([a-zA-Z0-9_$]+)\s*:/g, '$1"$2":');
txt = txt.replace(/([{\[,\n]\s*)"?([a-zA-Z0-9_$]+)"?\s*:/g, '$1"$2":');
// Repair trailing commas
txt = txt.replace(/,\s*([}\]])/g, "$1");

const parsed = JSON.parse(txt);
console.log("FIXED! Parsed title:", parsed.title);
console.log("Keys count:", Object.keys(parsed).length);
console.log("Flashcards:", parsed.flashcards?.length);
console.log("Quizzes:", parsed.quizzes?.length);
console.log("Written tests:", parsed.writtenTests?.length);
