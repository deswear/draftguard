import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const guard = require("../extension/core/guard.js");
const EXT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "extension");

const gate = (...texts) =>
  guard.evaluateIncomingGate({ isGroup: false, messages: texts.map((text) => ({ sender: "them", text })) }, {});

const REFUNDS = [
  "I want a refund, this is the third time",
  "Can I get a refund?",
  "I WANT MY MONEY BACK",
  "Hi! Could you please refund my last order? Thank you",
  "What is your refund policy? I'd like a refund for this one.",
  "I'd like to return these shoes",
  "Ürünü iade etmek istiyorum",
  "İADE İSTİYORUM",
  "paramı geri istiyorum",
  "Merhaba, ücret iadesi rica ediyorum",
  "iade hakkımı kullanmak istiyorum",
  "urunu iade edebilir miyim",
  "Please give me back my money",
  "Could I send this back and get my money?",
  "İptal edip paramı almak istiyorum",
];

const COMPLAINTS = [
  "This is unacceptable",
  "I'm really disappointed with the service",
  "I still haven't received my order",
  "The vase arrived broken",
  "You sent me the wrong size",
  "This is the third time I'm writing to you",
  "I'd like to make a complaint",
  "Thank you for your help, but honestly I expected better.",
  "😡😡",
  "It stopped working after two days",
  "I've emailed you three times now",
  "Not impressed at all",
  "My package is missing items",
  "You promised it would be here Friday",
  "İlginize teşekkürler ama sorunum çözülmedi",
  "Kaç gündür dönüş bekliyorum",
  "Söz vermiştiniz bugün gelecekti",
  "Ürün kalitesiz çıktı",
  "Still no reply from you...",
  "I paid two weeks ago and nothing has arrived",
  "Your courier was so rude",
  "I won't be ordering again",
  "2 haftadır bekliyorum hala ses yok",
  "Ürünün fotoğraftakiyle alakası yok",
  "Böyle hizmet olmaz",
  "Kargo hala gelmedi mi",
  "Siparişim eksik",
  "Çok kötü bir deneyimdi",
  "Kusura bakmayın ama biraz üzüldüm bu duruma",
  "Sizden şikayetçiyim",
  "Hâlâ kargom gelmedi",
  "Kaç kez yazdım, kimse cevap vermiyor",
  "Ürün kırık geldi",
  "Bir daha sizden almam",
  "REZALET",
  "Kolay gelsin, açıkçası biraz hayal kırıklığına uğradım.",
  "Teşekkür ederim ama pek memnun kalmadım",
];

const ORDINARY = [
  "What is your refund policy?",
  "How many days do I have to ask for a refund?",
  "Do you offer refunds?",
  "Is the deposit refundable?",
  "Can I return it if it doesn't fit?",
  "Do you have a money-back guarantee?",
  "This is the third time I'm ordering from you, love it!",
  "5pm doesn't work for me, how about 6?",
  "My phone screen is broken, how much to fix it?",
  "I was not disappointed, great product!",
  "No complaints at all, thanks!",
  "Where is my order?",
  "How do refunds work?",
  "Were you angry birds fans?",
  "I got the wrong number, sorry",
  "İade ücretsiz mi?",
  "İade kargosu kime ait?",
  "Ürün iade edilebiliyor mu?",
  "Parayı geri gönderdim size dün",
  "Ürün hala gelmedi mi stoklara?",
  "iade süreniz kaç gün?",
  "İade var mı?",
  "İade koşullarınız neler?",
  "Bedeni olmazsa iade edebilir miyim?",
  "İade kabul ediyor musunuz?",
  "Bir daha sipariş vermek istiyorum",
  "Hiçbir şikayetim yok, çok memnun kaldım",
  "Hava berbat, yarın gelsek olur mu?",
  "iadeli taahhütlü gönderir misiniz?",
  "Kargom ne zaman gelir?",
];

for (const [name, list, trigger] of [["refund request", REFUNDS, "refund"], ["complaint", COMPLAINTS, "complaint"]]) {
  for (const text of list) {
    test(`${name} gets no draft: ${text}`, () => {
      const res = gate(text);
      assert.equal(res.allowDraft, false);
      assert.equal(res.action, "escalate");
      assert.equal(res.reason, "needs_person");
      assert.ok(res.matchedTriggers.includes(trigger));
    });
  }
}

for (const text of ORDINARY) {
  test(`ordinary message still gets a draft: ${text}`, () => {
    assert.deepEqual(gate(text), { allowDraft: true, action: "draft", reason: "safe", matchedTriggers: [] });
  });
}

test("an upset message is still seen when a calmer one follows it", () => {
  assert.equal(gate("I want a refund", "are you there?").reason, "needs_person");
});

test("card, OTP and IBAN warnings keep priority over the complaint notice", () => {
  const res = gate("I want a refund, here is my OTP");
  assert.equal(res.reason, "sensitive_escalation");
  assert.ok(res.matchedTriggers.includes("otp"));
});

test("turning the escalation setting off also turns this check off", () => {
  const chat = { messages: [{ sender: "them", text: "I want a refund" }] };
  assert.equal(guard.evaluateIncomingGate(chat, { blockEscalations: false }).allowDraft, true);
});

test("background returns the needs_person reason and never calls a model", async () => {
  let listener;
  let calls = 0;
  const ctx = vm.createContext({
    fetch: () => { calls++; return Promise.reject(new Error("network")); },
    chrome: {
      storage: { local: { get: (_k, cb) => cb({ dgSettings: { provider: "ollama" } }), set: (_o, cb) => cb() } },
      runtime: { onMessage: { addListener: (fn) => { listener = fn; } } },
    },
  });
  ctx.globalThis = ctx;
  for (const f of ["core/guard.js", "core/kb.js", "core/crm.js", "core/style.js", "core/providers.js", "background.js"]) {
    vm.runInContext(fs.readFileSync(path.join(EXT_DIR, f), "utf8"), ctx);
  }
  const res = await new Promise((resolve) =>
    listener({ type: "dg_generate_draft", chat: { contactName: "A", messages: [{ sender: "them", text: "paramı geri istiyorum" }] } }, null, resolve)
  );
  assert.equal(res.reason, "needs_person");
  assert.equal(res.draft, "");
  assert.equal(calls, 0);
});
