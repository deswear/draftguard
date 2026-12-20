import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const providers = require("../extension/core/providers.js");

test("buildPromptMessages keeps at most last 6 messages and includes contact note", () => {
  const msgs = Array.from({ length: 10 }, (_, i) => ({
    sender: i % 2 === 0 ? "them" : "me",
    text: `msg-${i}`,
  }));
  const built = providers.buildPromptMessages(
    { contactName: "Alex", messages: msgs },
    "polite",
    "Keep it warm and friendly",
    "en"
  );
  assert.equal(built.length, 2);
  assert.ok(built[0].content.includes("Keep it warm and friendly"));
  assert.ok(!built[1].content.includes("msg-0"));
  assert.ok(built[1].content.includes("msg-9"));
});

test("generateLocalDemoDraft returns concise EN and TR drafts across tones", () => {
  const enQuote = providers.generateLocalDemoDraft(
    { messages: [{ sender: "them", text: "Could you send a quote?" }] },
    "executive",
    "en"
  );
  assert.ok(enQuote.toLowerCase().includes("quote"));

  const trMeet = providers.generateLocalDemoDraft(
    { messages: [{ sender: "them", text: "Yarın akşam müsait misin?" }] },
    "natural",
    "tr"
  );
  assert.ok(trMeet.length > 10);
});

test("generateDraft enforces Pro gating for BYOK providers and Pro tones", async () => {
  const r1 = await providers.generateDraft(
    { messages: [{ sender: "them", text: "Hi!" }] },
    { provider: "gemini", apiKey: "dummy", proUnlocked: false }
  );
  assert.equal(r1.ok, false);
  assert.equal(r1.error, "pro_required_provider");

  const r2 = await providers.generateDraft(
    { messages: [{ sender: "them", text: "Hi!" }] },
    { provider: "local_demo", tonePreset: "executive", proUnlocked: false }
  );
  assert.equal(r2.ok, false);
  assert.equal(r2.error, "pro_required_tone");
});

test("generateDraft works end-to-end with mocked Ollama fetch", async () => {
  const mockFetch = async () => ({
    ok: true,
    json: async () => ({ message: { content: "See you at 7!" } }),
  });
  const res = await providers.generateDraft(
    { contactName: "Alex", messages: [{ sender: "them", text: "Meet at 7?" }] },
    { provider: "ollama", ollamaUrl: "http://localhost:11434", ollamaModel: "llama3.2:3b", proUnlocked: false },
    mockFetch
  );
  assert.equal(res.ok, true);
  assert.equal(res.rawText, "See you at 7!");
  assert.equal(res.provider, "ollama");
});
