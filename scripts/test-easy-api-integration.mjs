import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as joinPath } from "node:path";
import assert from "node:assert/strict";
import { detectProviderFromKey } from "../src/lib/integrations-store.ts";
import {
  readAdminApiConfig,
  writeAdminApiConfig,
  resolveApiKey,
  resolveActiveProvider,
} from "../src/lib/admin-api-config.server.ts";

// Never read, overwrite or delete the developer's saved AI settings.
const scratchDir = mkdtempSync(joinPath(tmpdir(), "s2e-ai-test-"));
process.env.ADMIN_API_CONFIG_PATH = joinPath(scratchDir, "config.json");
process.env.AI_USAGE_LOG_PATH = joinPath(scratchDir, "usage.json");

console.log("\n============================================================");
console.log("   STUDY2EARN EASY API INTEGRATION VERIFICATION SUITE       ");
console.log("============================================================\n");

// [SUITE 1] Smart Provider Auto-Detection from Key Prefixes
console.log("[SUITE 1] Smart Provider Auto-Detection from Raw Key Signatures");

const testCases = [
  {
    input: "AIzaSyD-dummyGeminiApiKey12345",
    expectedProvider: "gemini",
    expectedConfidence: "high",
    expectedName: "Google Gemini",
  },
  {
    input: '  "AIzaSyD-quotedAndSpacedGeminiKey" \n',
    expectedProvider: "gemini",
    expectedConfidence: "high",
    cleanKey: "AIzaSyD-quotedAndSpacedGeminiKey",
  },
  {
    input: "gsk_dummyGroqCloudLpuKey987654321",
    expectedProvider: "groq",
    expectedConfidence: "high",
    expectedName: "Groq LPU",
  },
  {
    input: "sk-ant-dummyAnthropicClaudeKey123",
    expectedProvider: "anthropic",
    expectedConfidence: "high",
    expectedName: "Anthropic Claude",
  },
  {
    input: "sk-proj-dummyOpenAiProjectKeyABC",
    expectedProvider: "openai",
    expectedConfidence: "high",
    expectedName: "OpenAI GPT",
  },
  {
    input: "http://localhost:11434/v1",
    expectedProvider: "custom",
    expectedConfidence: "high",
    expectedName: "Custom / Ollama Gateway",
  },
  {
    input: "sk-deepseekGenericBearerKey999",
    expectedProvider: "deepseek",
    expectedConfidence: "medium",
  },
];

for (const tc of testCases) {
  const result = detectProviderFromKey(tc.input);
  assert.ok(result, `Failed to detect key for ${tc.input}`);
  assert.equal(
    result.provider,
    tc.expectedProvider,
    `Expected provider ${tc.expectedProvider}, got ${result.provider}`,
  );
  assert.equal(
    result.confidence,
    tc.expectedConfidence,
    `Expected confidence ${tc.expectedConfidence}, got ${result.confidence}`,
  );
  if (tc.cleanKey) {
    assert.equal(
      result.cleanKey,
      tc.cleanKey,
      `Expected clean key ${tc.cleanKey}, got ${result.cleanKey}`,
    );
  }
  if (tc.expectedName) {
    assert.equal(
      result.name,
      tc.expectedName,
      `Expected name ${tc.expectedName}, got ${result.name}`,
    );
  }
}
console.log("  ✓ [PASS] All 7 provider key signature patterns auto-detected with 100% precision");

// [SUITE 2] Sanitization and Trimming Resilience
console.log("\n[SUITE 2] Sanitization & Whitespace/Quote Stripping");
const dirtyKey = "  \t 'AIzaSyTestKeyWrappedInQuotes' \n ";
const sanitized = detectProviderFromKey(dirtyKey);
assert.ok(sanitized);
assert.equal(sanitized.cleanKey, "AIzaSyTestKeyWrappedInQuotes");
assert.equal(sanitized.provider, "gemini");
console.log("  ✓ [PASS] Strips leading/trailing quotes, tabs, and newlines automatically");

// [SUITE 3] Server-Side Direct Provider Resolution
console.log("\n[SUITE 3] Server-Side Direct Provider Resolution & Safe Persistence");
const originalConfig = readAdminApiConfig();
try {
  // Test writing a Gemini key
  const testGeminiKey = "AIzaSyLiveTestAdminConfigKey";
  writeAdminApiConfig({
    ...originalConfig,
    activeProvider: "gemini",
    providers: {
      ...originalConfig.providers,
      gemini: {
        ...originalConfig.providers.gemini,
        apiKey: testGeminiKey,
        model: "gemini-2.5-flash",
        enabled: true,
      },
    },
  });

  const resolved = resolveApiKey("gemini");
  assert.equal(resolved, testGeminiKey);
  const active = resolveActiveProvider();
  assert.equal(active.provider, "gemini");
  assert.equal(active.apiKey, testGeminiKey);
  assert.equal(active.model, "gemini-2.5-flash");

  console.log("  ✓ [PASS] Server resolved active provider & key with zero friction");
} finally {
  // Restore original config
  writeAdminApiConfig(originalConfig);
  console.log("  ✓ [PASS] Restored original server config state safely");
}

console.log("\n============================================================");
console.log("  🎉 ALL EASY API INTEGRATION SUITES PASSED!               ");
console.log("============================================================\n");
