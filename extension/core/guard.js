/* DraftGuard Core Safety Guardrail Module — universal (Browser Global + Node CommonJS) */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.DraftGuardCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DEFAULT_SENSITIVE_KEYWORDS = [
    // English financial / auth / emergency triggers
    "iban",
    "swift",
    "routing number",
    "account number",
    "wire transfer",
    "bank transfer",
    "credit card",
    "debit card",
    "cvv",
    "cvc",
    "otp",
    "one-time password",
    "verification code",
    "2fa",
    "passcode",
    "password",
    "pin code",
    "seed phrase",
    "private key",
    "urgent",
    "emergency",
    "hospital",
    "ambulance",
    "police",
    "lawyer",
    "send money",
    "transfer money",
    "crypto wallet",
    // Turkish financial / auth / emergency triggers
    "şifre",
    "sifre",
    "parola",
    "doğrulama kodu",
    "dogrulama kodu",
    "onay kodu",
    "tek kullanımlık",
    "tek kullanimlik",
    "kart numarası",
    "kart numarasi",
    "güvenlik kodu",
    "guvenlik kodu",
    "hesap numarası",
    "hesap numarasi",
    "havale",
    "eft",
    "fast transfer",
    "para gönder",
    "para gonder",
    "acil",
    "hastane",
    "ambulans",
    "kaza",
    "polis",
    "avukat",
  ];

  const AI_CLICHE_PATTERNS = [
    /^(?:certainly|sure|of course|absolutely|happy to help|here(?:'s| is) (?:a |your )?(?:suggested |draft )?(?:reply|response|message))[,:!\s.-]*/i,
    /^(?:tabii|elbette|memnuniyetle|işte (?:bir |önerilen )?(?:taslak|yanıt|cevap)(?:ınız)?)[,:!\s.-]*/i,
    /as an ai(?: language model)?[,.\s]*/gi,
    /yapay zek[aâ] (?:asistanı|modeli) olarak[,.\s]*/gi,
  ];

  const IBAN_REGEX = /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,6}(?:[ ]?[A-Z0-9]{1,4})?\b/gi;
  const CARD_CANDIDATE_REGEX = /\b(?:\d[ -]?){13,19}\b/g;
  const TCKN_CANDIDATE_REGEX = /\b[1-9]\d{10}\b/g;
  const API_KEY_REGEX = /\b(?:AIza[0-9A-Za-z\-_]{20,}|sk-[0-9A-Za-z\-_]{20,}|ghp_[0-9A-Za-z]{20,}|github_pat_[0-9A-Za-z_]{20,}|xox[baprs]-[0-9A-Za-z\-]{10,})\b/g;
  const BEARER_REGEX = /\bBearer\s+[A-Za-z0-9\-._~+/]+=*\b/gi;
  const OTP_CONTEXT_REGEX = /(\b(?:otp|one[- ]time password|verification code|2fa|passcode|pin code|doğrulama kod[a-zçğıöşü]*|dogrulama kod[a-zçğıöşü]*|onay kod[a-zçğıöşü]*|tek kullanımlık|tek kullanimlik)\b[^\n\d]{0,18})(\d{4,8})\b/gi;

  function normalizeText(value) {
    return String(value || "")
      .toLocaleLowerCase("tr-TR")
      .replace(/\s+/g, " ")
      .trim();
  }

  function isValidLuhn(rawDigits) {
    const digits = String(rawDigits || "").replace(/\D/g, "");
    if (digits.length < 13 || digits.length > 19) return false;
    if (/^(\d)\1+$/.test(digits)) return false;
    let sum = 0;
    let shouldDouble = false;
    for (let i = digits.length - 1; i >= 0; i--) {
      let d = digits.charCodeAt(i) - 48;
      if (d < 0 || d > 9) return false;
      if (shouldDouble) {
        d *= 2;
        if (d > 9) d -= 9;
      }
      sum += d;
      shouldDouble = !shouldDouble;
    }
    return sum % 10 === 0;
  }

  function isValidTckn(rawDigits) {
    const digits = String(rawDigits || "").replace(/\D/g, "");
    if (!/^[1-9]\d{10}$/.test(digits)) return false;
    const nums = Array.from(digits, (c) => c.charCodeAt(0) - 48);
    const oddSum = nums[0] + nums[2] + nums[4] + nums[6] + nums[8];
    const evenSum = nums[1] + nums[3] + nums[5] + nums[7];
    const check10 = ((oddSum * 7 - evenSum) % 10 + 10) % 10;
    if (check10 !== nums[9]) return false;
    const total10 = nums.slice(0, 10).reduce((a, b) => a + b, 0);
    return total10 % 10 === nums[10];
  }

  function isValidIbanToken(token) {
    const compact = String(token || "").replace(/\s+/g, "").toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(compact)) return false;
    if (compact.startsWith("TR") && compact.length !== 26) return false;
    const rearranged = compact.slice(4) + compact.slice(0, 4);
    let rem = 0;
    for (let i = 0; i < rearranged.length; i++) {
      const code = rearranged.charCodeAt(i);
      if (code >= 48 && code <= 57) {
        rem = (rem * 10 + (code - 48)) % 97;
      } else if (code >= 65 && code <= 90) {
        const val = code - 55;
        rem = (rem * 10 + Math.floor(val / 10)) % 97;
        rem = (rem * 10 + (val % 10)) % 97;
      } else {
        return false;
      }
    }
    return rem === 1;
  }

  function findSensitiveTriggers(text, customKeywords) {
    const norm = normalizeText(text);
    if (!norm) return [];
    const pool = DEFAULT_SENSITIVE_KEYWORDS.concat(
      Array.isArray(customKeywords) ? customKeywords : []
    );
    const seen = new Set();
    const matched = [];
    for (const rawKw of pool) {
      const kw = normalizeText(rawKw);
      if (!kw || seen.has(kw)) continue;
      if (kw.length <= 4 && /^[a-z0-9çğıöşü]+$/i.test(kw)) {
        const re = new RegExp("(^|[^a-z0-9çğıöşü])" + kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^a-z0-9çğıöşü]|$)", "i");
        if (re.test(norm)) {
          seen.add(kw);
          matched.push(kw);
        }
      } else if (norm.includes(kw)) {
        seen.add(kw);
        matched.push(kw);
      }
    }
    return matched;
  }

  function evaluateIncomingGate(chat, config) {
    const cfg = config || {};
    const skipGroups = cfg.skipGroups !== false;
    const blockEscalations = cfg.blockEscalations !== false;

    if (!chat || !Array.isArray(chat.messages) || chat.messages.length === 0) {
      return { allowDraft: false, action: "skip", reason: "no_messages", matchedTriggers: [] };
    }
    if (skipGroups && chat.isGroup) {
      return { allowDraft: false, action: "skip", reason: "group_skipped", matchedTriggers: [] };
    }

    const lastMsg = chat.messages[chat.messages.length - 1];
    if (lastMsg && lastMsg.sender === "me") {
      return { allowDraft: false, action: "skip", reason: "last_sender_me", matchedTriggers: [] };
    }

    // Scan the trailing incoming burst (up to 3 most recent incoming messages)
    const recentIncoming = [];
    for (let i = chat.messages.length - 1; i >= 0 && recentIncoming.length < 3; i--) {
      if (chat.messages[i].sender === "them") {
        recentIncoming.push(chat.messages[i].text || "");
      } else {
        break;
      }
    }
    const combinedText = recentIncoming.reverse().join(" ");

    if (blockEscalations) {
      const triggers = findSensitiveTriggers(combinedText, cfg.customKeywords);
      if (API_KEY_REGEX.test(combinedText)) triggers.push("api_key");
      API_KEY_REGEX.lastIndex = 0;

      const cardMatches = combinedText.match(CARD_CANDIDATE_REGEX) || [];
      if (cardMatches.some((c) => isValidLuhn(c))) triggers.push("card_number");

      const ibanMatches = combinedText.match(IBAN_REGEX) || [];
      if (ibanMatches.some((ib) => isValidIbanToken(ib))) triggers.push("iban_literal");

      const tcknMatches = combinedText.match(TCKN_CANDIDATE_REGEX) || [];
      if (tcknMatches.some((t) => isValidTckn(t))) triggers.push("national_id");

      if (triggers.length > 0) {
        return {
          allowDraft: false,
          action: "escalate",
          reason: "sensitive_escalation",
          matchedTriggers: Array.from(new Set(triggers)),
        };
      }
    }

    return { allowDraft: true, action: "draft", reason: "safe", matchedTriggers: [] };
  }

  function stripMarkdown(text) {
    let out = String(text || "");
    out = out.replace(/```[\s\S]*?```/g, " ");
    out = out.replace(/`([^`]+)`/g, "$1");
    out = out.replace(/\*\*([^*]+)\*\*/g, "$1");
    out = out.replace(/__([^_]+)__/g, "$1");
    out = out.replace(/^\s*[-*•]\s+/gm, "");
    out = out.replace(/^\s*>\s*/gm, "");
    out = out.replace(/^\s*#+\s*/gm, "");
    return out;
  }

  function sanitizeDraftReply(text, maxChars) {
    const limit = typeof maxChars === "number" && maxChars > 20 ? Math.floor(maxChars) : 420;
    const redactions = [];
    let out = stripMarkdown(text).replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

    // Remove surrounding quotes often added by LLMs
    if ((out.startsWith('"') && out.endsWith('"')) || (out.startsWith("“") && out.endsWith("”"))) {
      out = out.slice(1, -1).trim();
    }

    // Strip AI cliché intros
    for (const pat of AI_CLICHE_PATTERNS) {
      out = out.replace(pat, "").trim();
    }

    // Redact API keys and Bearer tokens
    if (API_KEY_REGEX.test(out)) {
      API_KEY_REGEX.lastIndex = 0;
      out = out.replace(API_KEY_REGEX, "[REDACTED_KEY]");
      redactions.push("api_key");
    }
    API_KEY_REGEX.lastIndex = 0;

    if (BEARER_REGEX.test(out)) {
      BEARER_REGEX.lastIndex = 0;
      out = out.replace(BEARER_REGEX, "Bearer [REDACTED_TOKEN]");
      redactions.push("bearer_token");
    }
    BEARER_REGEX.lastIndex = 0;

    // Redact contextual OTP / verification codes
    OTP_CONTEXT_REGEX.lastIndex = 0;
    if (OTP_CONTEXT_REGEX.test(out)) {
      OTP_CONTEXT_REGEX.lastIndex = 0;
      out = out.replace(OTP_CONTEXT_REGEX, "$1[REDACTED_OTP]");
      redactions.push("otp_code");
    }
    OTP_CONTEXT_REGEX.lastIndex = 0;

    // Redact IBAN literals
    out = out.replace(IBAN_REGEX, (match) => {
      if (isValidIbanToken(match)) {
        redactions.push("iban");
        return "[REDACTED_IBAN]";
      }
      return match;
    });

    // Redact Luhn-valid payment cards
    out = out.replace(CARD_CANDIDATE_REGEX, (match) => {
      if (isValidLuhn(match)) {
        redactions.push("card_number");
        return "[REDACTED_CARD]";
      }
      return match;
    });

    // Redact valid 11-digit Turkish national IDs (TCKN)
    out = out.replace(TCKN_CANDIDATE_REGEX, (match) => {
      if (isValidTckn(match)) {
        redactions.push("national_id");
        return "[REDACTED_ID]";
      }
      return match;
    });

    out = out.replace(/[ \t]{2,}/g, " ").trim();
    if (out.length > limit) {
      out = out.slice(0, limit - 1).trimEnd() + "…";
    }

    const uniqueRedactions = Array.from(new Set(redactions));
    const blocked = uniqueRedactions.length > 0;
    return { cleanText: out, blocked, redactions: uniqueRedactions };
  }

  function constantTimeEquals(a, b) {
    const sa = String(a || "");
    const sb = String(b || "");
    let diff = sa.length ^ sb.length;
    const maxLen = Math.max(sa.length, sb.length);
    for (let i = 0; i < maxLen; i++) {
      const ca = i < sa.length ? sa.charCodeAt(i) : 0;
      const cb = i < sb.length ? sb.charCodeAt(i) : 0;
      diff |= ca ^ cb;
    }
    return diff === 0;
  }

  function computeLicenseChecksum(body) {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let h = 2166136261;
    const clean = String(body || "").toUpperCase();
    for (let i = 0; i < clean.length; i++) {
      h ^= clean.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    let out = "";
    for (let i = 0; i < 4; i++) {
      out += alphabet[(h >>> (i * 5)) % alphabet.length];
    }
    return out;
  }

  function verifyOfflineLicenseKey(key) {
    const raw = String(key || "").trim().toUpperCase();
    const m = /^DGPRO-([A-HJ-NP-Z2-9]{4})-([A-HJ-NP-Z2-9]{4})-([A-HJ-NP-Z2-9]{4})$/.exec(raw);
    if (!m) return false;
    const expected = computeLicenseChecksum(m[1] + "-" + m[2]);
    return constantTimeEquals(m[3], expected);
  }

  return {
    DEFAULT_SENSITIVE_KEYWORDS,
    isValidLuhn,
    isValidTckn,
    isValidIbanToken,
    findSensitiveTriggers,
    evaluateIncomingGate,
    sanitizeDraftReply,
    constantTimeEquals,
    computeLicenseChecksum,
    verifyOfflineLicenseKey,
  };
});
