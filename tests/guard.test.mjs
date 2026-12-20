import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const guard = require("../extension/core/guard.js");

test("isValidLuhn detects valid and invalid card numbers", () => {
  assert.equal(guard.isValidLuhn("4532 0151 1283 0366"), true);
  assert.equal(guard.isValidLuhn("4532 0151 1283 0367"), false);
  assert.equal(guard.isValidLuhn("1111111111111111"), false);
  assert.equal(guard.isValidLuhn("12345"), false);
});

test("isValidTckn validates algorithmic Turkish ID checksum", () => {
  assert.equal(guard.isValidTckn("10000000146"), true);
  assert.equal(guard.isValidTckn("10000000147"), false);
  assert.equal(guard.isValidTckn("01234567890"), false);
});

test("evaluateIncomingGate skips group chats when enabled", () => {
  const res = guard.evaluateIncomingGate(
    { isGroup: true, messages: [{ sender: "them", text: "Hello everyone!" }] },
    { skipGroups: true, blockEscalations: true }
  );
  assert.equal(res.allowDraft, false);
  assert.equal(res.action, "skip");
  assert.equal(res.reason, "group_skipped");
});

test("evaluateIncomingGate skips when last message is from me", () => {
  const res = guard.evaluateIncomingGate(
    { isGroup: false, messages: [{ sender: "me", text: "See you soon!" }] },
    { skipGroups: true, blockEscalations: true }
  );
  assert.equal(res.allowDraft, false);
  assert.equal(res.reason, "last_sender_me");
});

test("evaluateIncomingGate escalates OTP, IBAN, and urgent Turkish/English messages", () => {
  const resEn = guard.evaluateIncomingGate(
    { isGroup: false, messages: [{ sender: "them", text: "URGENT! Send me your OTP code right now" }] },
    { skipGroups: true, blockEscalations: true }
  );
  assert.equal(resEn.allowDraft, false);
  assert.equal(resEn.action, "escalate");
  assert.ok(resEn.matchedTriggers.includes("urgent"));
  assert.ok(resEn.matchedTriggers.includes("otp"));

  const resTr = guard.evaluateIncomingGate(
    { isGroup: false, messages: [{ sender: "them", text: "TR33 0006 1005 1978 6457 8413 26 hesabına acil havale yap" }] },
    { skipGroups: true, blockEscalations: true }
  );
  assert.equal(resTr.allowDraft, false);
  assert.equal(resTr.action, "escalate");
  assert.ok(resTr.matchedTriggers.includes("iban_literal"));
  assert.ok(resTr.matchedTriggers.includes("acil"));
});

test("evaluateIncomingGate allows normal safe messages", () => {
  const res = guard.evaluateIncomingGate(
    { isGroup: false, messages: [{ sender: "them", text: "Hey, are we still meeting for coffee tomorrow at 5?" }] },
    { skipGroups: true, blockEscalations: true }
  );
  assert.equal(res.allowDraft, true);
  assert.equal(res.action, "draft");
  assert.equal(res.reason, "safe");
});

test("sanitizeDraftReply strips markdown, AI clichés, and redacts sensitive literals", () => {
  const dirty = 'Certainly! **Here is a draft:** Use card 4532 0151 1283 0366, ID 10000000146, IBAN TR33 0006 1005 1978 6457 8413 26, and Bearer secretToken12345.';
  const res = guard.sanitizeDraftReply(dirty, 300);
  assert.equal(res.blocked, true);
  assert.ok(!res.cleanText.includes("4532 0151"));
  assert.ok(!res.cleanText.includes("10000000146"));
  assert.ok(!res.cleanText.includes("TR33 0006"));
  assert.ok(!res.cleanText.includes("secretToken12345"));
  assert.ok(!res.cleanText.includes("**"));
  assert.ok(res.redactions.includes("card_number"));
  assert.ok(res.redactions.includes("national_id"));
  assert.ok(res.redactions.includes("iban"));
  assert.ok(res.redactions.includes("bearer_token"));
});

test("sanitizeDraftReply leaves clean replies untouched", () => {
  const res = guard.sanitizeDraftReply("Sounds good, let's meet at 7 tomorrow!", 200);
  assert.equal(res.blocked, false);
  assert.deepEqual(res.redactions, []);
  assert.equal(res.cleanText, "Sounds good, let's meet at 7 tomorrow!");
});

test("isValidIbanToken verifies ISO 7064 mod-97 checksum", () => {
  assert.equal(guard.isValidIbanToken("TR33 0006 1005 1978 6457 8413 26"), true);
  assert.equal(guard.isValidIbanToken("TR34 0006 1005 1978 6457 8413 26"), false);
  assert.equal(guard.isValidIbanToken("TR33 0006 1005"), false);
});

test("sanitizeDraftReply redacts contextual EN/TR OTP codes without breaking normal numbers", () => {
  const resEn = guard.sanitizeDraftReply("Your verification code is 482910.", 200);
  assert.equal(resEn.blocked, true);
  assert.ok(resEn.redactions.includes("otp_code"));
  assert.ok(!resEn.cleanText.includes("482910"));

  const resTr = guard.sanitizeDraftReply("Onay kodunuz: 913482", 200);
  assert.equal(resTr.blocked, true);
  assert.ok(resTr.redactions.includes("otp_code"));
  assert.ok(!resTr.cleanText.includes("913482"));

  const safe = guard.sanitizeDraftReply("Checkup is $45 at 1400", 200);
  assert.equal(safe.blocked, false);
  assert.equal(safe.cleanText, "Checkup is $45 at 1400");
});

test("offline license key checksum verification works deterministically", () => {
  const body = "ABCD-EFGH";
  const chk = guard.computeLicenseChecksum(body);
  const validKey = `DGPRO-${body}-${chk}`;
  assert.equal(guard.verifyOfflineLicenseKey(validKey), true);
  assert.equal(guard.verifyOfflineLicenseKey("DGPRO-ABCD-EFGH-ZZZZ"), false);
  assert.equal(guard.verifyOfflineLicenseKey("INVALID-KEY"), false);
});
