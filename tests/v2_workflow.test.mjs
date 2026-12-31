import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXT_DIR = path.resolve(__dirname, "..", "extension");

const kb = require("../extension/core/kb.js");
const crm = require("../extension/core/crm.js");
const style = require("../extension/core/style.js");
const providers = require("../extension/core/providers.js");

test("kb.matchKnowledgeSnippets matches English and Turkish keywords cleanly", () => {
  const snippets = [
    { id: "kb_hours", title: "Opening Hours", keywords: "hours, open, saat, açık", content: "Mon-Sat 09:00-19:00." },
    { id: "kb_price", title: "Standard Pricing", keywords: "price, quote, fiyat, teklif", content: "Initial checkup is $45." },
  ];
  const m1 = kb.matchKnowledgeSnippets("What are your opening hours?", snippets, 2);
  assert.equal(m1.length, 1);
  assert.equal(m1[0].id, "kb_hours");

  const m2 = kb.matchKnowledgeSnippets("Standart fiyat teklifi alabilir miyim?", snippets, 2);
  assert.equal(m2.length, 1);
  assert.equal(m2[0].id, "kb_price");

  const m3 = kb.matchKnowledgeSnippets("Unrelated weather chat", snippets, 2);
  assert.equal(m3.length, 0);
});

test("providers ground both LLM prompts and offline demo drafts in matched KB facts", () => {
  const snippets = [{ id: "kb_price", title: "Dental Checkup", content: "Standard checkup is $45." }];
  const prompt = providers.buildPromptMessages(
    { contactName: "Clinic Lead", messages: [{ sender: "them", text: "How much is a checkup?" }] },
    "polite",
    "Friendly desk",
    "en",
    snippets,
    "Keep replies under 10 words."
  );
  assert.ok(prompt[0].content.includes("Standard checkup is $45."));
  assert.ok(prompt[0].content.includes("Keep replies under 10 words."));

  const demo = providers.generateLocalDemoDraft(
    { messages: [{ sender: "them", text: "How much is a checkup?" }] },
    "natural",
    "en",
    snippets,
    ""
  );
  assert.ok(demo.includes("Standard checkup is $45."));
});

test("crm manages follow-up queue and validates JSON backup roundtrip", () => {
  let leads = {};
  const r1 = crm.upsertLead(leads, "Alice Clinic", "needs_quote", "Sent PDF?", "2026-12-20T10:00:00Z");
  assert.equal(r1.ok, true);
  leads = r1.leads;

  const r2 = crm.upsertLead(leads, "Bob Shop", "waiting_payment", "$120 invoice", "2026-12-20T11:00:00Z");
  leads = r2.leads;

  const pending = crm.getPendingQueue(leads);
  assert.equal(pending.length, 2);
  assert.equal(pending[0].name, "Bob Shop");

  leads = crm.upsertLead(leads, "Bob Shop", "done", "", "2026-12-20T12:00:00Z").leads;
  assert.equal(crm.getPendingQueue(leads).length, 1);

  const exported = crm.exportBackupJson({ kbSnippets: [{ id: "k1", title: "Hours", keywords: ["hours"], content: "9-5" }], crmLeads: leads });
  const parsed = crm.parseBackupJson(exported);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.data.kbSnippets.length, 1);
  assert.equal(Object.keys(parsed.data.crmLeads).length, 2);

  assert.equal(crm.parseBackupJson("{bad json").ok, false);
  assert.equal(crm.parseBackupJson('{"app":"OtherApp"}').ok, false);
});

test("style.analyzeStyleSamples ignores trivial replies and builds deterministic hints", () => {
  const sampleText = [
    "ok",
    "tamam",
    "Merhaba, talebiniz için teşekkür ederim.",
    "Yarın saat 14:00 müsait görünüyor, size uygun mu?",
  ].join("\n");
  const profile = style.analyzeStyleSamples(sampleText, { emoji: false });
  assert.equal(profile.sampleCount, 2);
  assert.equal(profile.formalPref, true);
  assert.equal(profile.emojiPref, false);
  const hint = style.buildStyleHint(profile);
  assert.ok(hint.includes("formal"));
  assert.ok(hint.includes("Do not use emojis"));
});

test("every feature is free, also for installs that stored proUnlocked: false", async () => {
  let store = { dgSettings: { proUnlocked: false, licenseKey: "" } };
  let listener;
  const ctx = vm.createContext({
    chrome: {
      storage: { local: { get: (_k, cb) => cb(store), set: (o, cb) => { store = { ...store, ...o }; cb(); } } },
      runtime: { onMessage: { addListener: (fn) => { listener = fn; } } },
    },
  });
  ctx.globalThis = ctx;
  for (const f of ["core/guard.js", "core/kb.js", "core/crm.js", "core/style.js", "core/providers.js", "background.js"]) {
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, f), "utf8"), ctx);
  }
  const send = (msg) => new Promise((resolve) => listener(msg, null, resolve));
  for (let i = 0; i < 5; i++) {
    const kb = await send({ type: "dg_kb_save", snippet: { id: "s" + i, title: "T" + i, keywords: "k" + i, content: "c" + i } });
    assert.equal(kb.ok, true, kb.error);
    const lead = await send({ type: "dg_crm_set", contactName: "Contact " + i, status: "follow_up" });
    assert.equal(lead.ok, true, lead.error);
    const note = await send({ type: "dg_save_contact_note", contactName: "Contact " + i, note: "n" });
    assert.equal(note.ok, true, note.error);
  }
  const res = await send({ type: "dg_get_settings" });
  assert.equal(res.settings.kbSnippets.length, 5);
  assert.equal(res.settings.proUnlocked, true);
});

test("CI static audit: zero auto-send, minimal permissions, allowlisted hosts only", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(EXT_DIR, "manifest.json"), "utf8"));
  assert.equal(manifest.version, "2.1.0");
  assert.ok(manifest.description.length <= 132, "CWS manifest description must be <= 132 chars");
  assert.deepEqual(manifest.permissions, ["storage"]);

  const allowedHosts = new Set([
    "web.whatsapp.com",
    "localhost",
    "127.0.0.1",
    "generativelanguage.googleapis.com",
    "api.openai.com",
  ]);
  for (const hp of manifest.host_permissions) {
    assert.ok(!hp.includes("<all_urls>"), "Forbidden <all_urls>");
    const u = new URL(hp.replace("/*", "/"));
    assert.ok(allowedHosts.has(u.hostname), `Unexpected host_permission: ${hp}`);
  }

  const walk = (dir) => {
    const out = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...walk(full));
      else if (/\.(js|html|css)$/i.test(ent.name)) out.push(full);
    }
    return out;
  };
  for (const fp of walk(EXT_DIR)) {
    const txt = fs.readFileSync(fp, "utf8");
    assert.ok(!/clickSendButton|auto_send|api\/send/i.test(txt), `Forbidden auto-send pattern in ${fp}`);
    const urls = txt.match(/https?:\/\/[a-z0-9.-]+/gi) || [];
    for (const rawUrl of urls) {
      const host = new URL(rawUrl).hostname;
      assert.ok(allowedHosts.has(host), `Non-allowlisted URL host ${host} in ${path.relative(EXT_DIR, fp)}`);
    }
  }
});
