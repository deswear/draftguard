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

  // Refund requests and upset customers go to the person. These patterns run on
  // foldText() output: lower case, plain a-z letters, no apostrophes or punctuation.
  // Ordinary questions are removed first, so "what is your refund policy" stays draftable
  // while "what is your refund policy, I want a refund" does not.
  const ORDINARY_PHRASES = [
    /\brefund (?:policy|policies|period|window|terms|conditions|rules)\b/g,
    /\b(?:do|does|can) (?:you|your \w+|the \w+) (?:offer|give|accept|provide|do|have) (?:(?:a|any|full|partial) )*(?:refunds?|money back)\b/g,
    /\bhow (?:many days|long)(?: \w+){0,7} refunds?\b/g,
    /\bmoney back guarantee\b/g,
    /\bhow (?:do|does) (?:a |your )?refunds? work\b/g,
    /\b(?:no|any|zero|without) complaints?\b/g,
    /\biade (?:sure|politika|kosul|sart|prosedur|surec)(?:\w*[^m\s])?(?= |$)/g,
    /\biade hakk\w* (?:var mi|kac)\b/g,
    /\biade (?:var mi|oluyor mu|ucretsiz mi|edil\w+ m[iu]|kac gun)\b/g,
    /\biade (?:kabul )?(?:ediyor|yapiyor|aliyor) mu\w*/g,
    /\biade kargo\w* (?:ucret\w* )?(?:kime|kim|ucretsiz)\b/g,
    /\b(?:olmazsa|uymazsa|begenmezsem|begenmezsek) (?:\w+ )?iade\b/g,
    /\b(?:sikayetim|sikayetimiz|sikayet) (?:yok|olmadi)\b/g,
    /\bhava (?:\w+ )?berbat\b|\bberbat (?:bir )?hava\b/g,
  ];

  const REFUND_PATTERNS = [
    /\brefund(?!able)\w*/,
    /\bmoney back\b|\b(?:give|get) (?:me |us )?(?:back )?(?:my|our) money\b/,
    /\bcharge ?back\b/,
    /\b(?:want|need|like|have|going) to (?:return|send back) (?:this|it|these|them|my|the (?:item|order|product|package))\b/,
    /\biade(?!li\b)\w*/,
    /\b(?:para|ucret)\w* geri\b(?! (?:gonderdim|yatirdim))/,
    /\bparami al(?:mak|abilir|ayim)\b/,
    /\bgeri odeme (?:istiyor|talep|yap|al)\w*/,
  ];

  const COMPLAINT_PATTERNS = [
    // English
    /\bcomplain\w*/,
    /\b(?:unacceptable|ridiculous|disgraceful|disappointing|dissatisfied|fed up|ripped off|rip off|scam|scammed|scammers?)\b/,
    /\b(?:im|i am|we are|were(?! you)|i feel|i was|getting|got) (?:(?!not\b|never\b)\w+ ){0,3}(?:angry|upset|furious|frustrated|disappointed|unhappy|annoyed)\b/,
    /\bnot (?:\w+ )?(?:happy|satisfied|pleased) with\b|\bnot (?:\w+ )?impressed\b/,
    /\b(?:emailed|messaged|called|written|texted|asked)(?: \w+){0,2} (?:twice|(?:three|four|five|several|many|\d) times)\b/,
    /\b(?:order|package|parcel|box) (?:is|was|has) (?:\w+ )?missing\b/,
    /\byou (?:\w+ )?promised\b/,
    /\b(?:terrible|horrible|awful|worst|poor) (?:customer )?(?:service|experience|quality|support)\b/,
    /\bwaste of (?:my )?(?:money|time)\b/,
    /\bexpected (?:better|more from)\b|\blet(?:ting)? (?:me|us) down\b/,
    /\bnot (?:what (?:i|we) (?:ordered|expected|paid for)|as described)\b/,
    /\b(?:arrived|came|delivered|received|sent)(?: \w+){0,4} (?:broken|damaged|defective|faulty)\b/,
    /\b(?:sent|got|received|delivered|gave)(?: \w+){0,3} wrong\b(?! number)/,
    /\bstill (?:havent|have not|hasnt|has not|didnt|did not) (?:received|arrived|got|gotten|heard|come|replied|answered)\b/,
    /\bstill no (?:reply|response|answer|news)\b|\bnothing (?:has )?arrived\b/,
    /\b(?:it|this) (?:has )?stopped working\b/,
    /\brude\b/,
    /\bstill waiting (?:for|on) (?:my|our|an?|the|your) (?:order|package|parcel|delivery|reply|response|answer|item|money)\b/,
    /\bnever (?:arrived|came|showed up|received|replied|responded|answered)\b/,
    /\b(?:no one|nobody) (?:\w+ )?(?:answer|repl|respond|help)\w*/,
    /\bignor\w* (?:me|us|my)\b/,
    /\b(?:second|third|fourth|fifth|2nd|3rd|\dth) time (?:im|ive|i am|i have|i|were|weve|we) (?:\w+ )?(?:ask|writ|wrote|messag|contact|call|email|tell|told|explain|report)\w*/,
    /\b(?:charged (?:me )?twice|overcharged|double charged)\b/,
    /\bnever (?:order|buy|shop|com)\w* (?:from |with )?(?:you|here|again)\b/,
    /\b(?:wont|will not) (?:be )?(?:order|buy|shop|com)\w* (?:\w+ ){0,3}again\b/,
    /\b(?:speak|talk) (?:to|with) (?:a|the|your) (?:manager|supervisor)\b/,
    /\b(?:bad|negative|1 star|one star) review\b/,
    // Turkish
    /\bsikayet\w*/,
    /\b(?:rezalet|rezil\w*|berbat|kepazelik|skandal|magdur\w*|biktim|biktik|yeter artik|yaziklar olsun|cok ayip|ayip (?:ettiniz|ediyorsunuz))\b/,
    /\b(?:dolandir|kandirildi|sahtekar|kaziklan)\w*/,
    /\bhayal kirikli\w*/,
    /\bmemnun (?:degil|kalmad|olmad)\w*/,
    /\b(?:cok|gercekten|biraz) uzuldum\b|\b(?:sinirlendim|sinirliyim|kizginim|ofkeliyim|cildiracagim)\b/,
    /\bhala (?:\w+ ){0,4}(?:gelmedi|ulasmadi|almadim|alamadim|donmediniz|donulmedi|yapilmadi|cozulmedi|gonderilmedi|gondermediniz|bekliyor(?:um|uz))\b(?! mi\b)/,
    /\bhala (?:\w+ ){0,2}(?:ses|cevap|yanit|donus|haber) yok\b/,
    /\b(?:kargo|siparis|paket)\w* (?:\w+ )?hala (?:gelmedi|ulasmadi)\b/,
    /\b(?:urun|siparis|paket)\w* (?:\w+ )?(?:bozuk|kirik|hasarli|defolu|eksik)\b/,
    /\balakasi yok\b|\bboyle (?:bir )?(?:hizmet|sey) olmaz\b/,
    /\b(?:cozulmedi|kalitesiz)\b|\bsoz vermisti\w*/,
    /\bkac (?:gundur|haftadir|aydir)\b/,
    /\bkotu (?:bir )?(?:deneyim|hizmet|kalite)\w*/,
    /\b(?:cevap|yanit|donus|haber) (?:alamiyor|alamadi|vermiyor|vermedi|yapmiyor|yapmadi|veren yok)\w*/,
    /\bkimse (?:\w+ )?(?:ilgilenm|bakmi|acmi|donm)\w*/,
    /\b(?:kirik|bozuk|hasarli|defolu|kusurlu|ayipli|yanlis|eksik) (?:\w+ ){0,2}(?:geldi|gelmis|cikti|gonderdiniz|gondermissiniz|gonderilmis|yollamissiniz)\b/,
    /\b(?:kac|kacinci|ikinci|ucuncu|dorduncu|besinci|\d+) (?:kez|kere|defa|kezdir|keredir|defadir) (?:\w+ ){0,2}(?:yaziyor|yazdi|ariyor|aradi|soyluyor|soyledi|soruyor|sordu|anlatiyor|mesaj at)\w*/,
    /\bbir daha (?:\w+ ){0,3}(?:almam|almayacagi\w|vermem|vermeyecegi\w|gelmem|gelmeyecegi\w|yapmam|yapmayacagi\w|calismam)\b/,
    /\b(?:iki|2) (?:kez|kere|defa) (?:\w+ )?(?:cekildi|cekilmis|cekmissiniz|tahsil)\b/,
    /\bbekledigim gibi (?:degil|cikmadi|gelmedi)\b|\baciklamadaki gibi degil\b/,
    /\btuketici (?:mahkeme|hakem|haklari)\w*/,
    /\b(?:mudur|yetkili)\w* (?:ile )?gorus(?:mek|ebilir)\b/,
  ];

  const ANGRY_EMOJI_REGEX = /[😠😡🤬]/u;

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

  function foldText(value) {
    return normalizeText(value)
      .normalize("NFD")
      .replace(/[\u0300-\u036f'’‘`]/g, "")
      .replace(/ı/g, "i")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function findUpsetTriggers(text) {
    let folded = foldText(text);
    for (const pat of ORDINARY_PHRASES) folded = folded.replace(pat, " ");
    folded = folded.replace(/ +/g, " ");
    const matched = [];
    if (REFUND_PATTERNS.some((pat) => pat.test(folded))) matched.push("refund");
    if (ANGRY_EMOJI_REGEX.test(String(text || "")) || COMPLAINT_PATTERNS.some((pat) => pat.test(folded))) {
      matched.push("complaint");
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

      const upset = findUpsetTriggers(combinedText);
      if (upset.length > 0) {
        return { allowDraft: false, action: "escalate", reason: "needs_person", matchedTriggers: upset };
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
    findUpsetTriggers,
    evaluateIncomingGate,
    sanitizeDraftReply,
    constantTimeEquals,
    computeLicenseChecksum,
    verifyOfflineLicenseKey,
  };
});
