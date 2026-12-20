/* DraftGuard Sample-Based Style Profile (no brittle DOM scraping) — universal */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.DraftGuardStyle = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const FORMAL_WORD_RE = /\b(please|thank you|regards|kindly|available|merhaba|teşekkür ederim|saygılar|müsait|efendim|siz|sizin|memnuniyetle)\b/i;
  const CASUAL_WORD_RE = /\b(hey|yeah|yep|cool|kanka|selam|naber|olur|aynen|hadi|sen|sana|tm|slm)\b/i;
  const GREETING_RE = /^(hey|hi|hello|dear|selam|merhaba|iyi günler|günaydın|slm)\b/i;

  function analyzeStyleSamples(samplesText, toggles) {
    const tgl = toggles && typeof toggles === "object" ? toggles : {};
    const rawLines = String(samplesText || "").split(/\r?\n/);
    const lines = rawLines
      .map((s) => s.trim())
      .filter((s) => s.length >= 6) // drop trivial "ok", "tamam", "yes"
      .slice(0, 12);

    let totalWords = 0;
    let emojiCount = 0;
    let greetingCount = 0;
    let exclCount = 0;
    let formalHits = 0;
    let casualHits = 0;

    for (const line of lines) {
      const words = line.split(/\s+/).filter(Boolean);
      totalWords += words.length;
      if (EMOJI_RE.test(line)) emojiCount++;
      if (GREETING_RE.test(line)) greetingCount++;
      if (line.includes("!")) exclCount++;
      if (FORMAL_WORD_RE.test(line)) formalHits++;
      if (CASUAL_WORD_RE.test(line)) casualHits++;
    }

    const n = lines.length;
    const avgWords = n > 0 ? Math.round((totalWords / n) * 10) / 10 : 0;
    const detectedEmoji = n > 0 && emojiCount / n >= 0.3;
    const detectedGreeting = n > 0 && greetingCount / n >= 0.35;
    const detectedFormal = formalHits > casualHits;
    const detectedShort = n > 0 && avgWords <= 8;

    return {
      sampleCount: n,
      samplesText: lines.join("\n"),
      avgWords,
      shortPref: typeof tgl.short === "boolean" ? tgl.short : detectedShort,
      formalPref: typeof tgl.formal === "boolean" ? tgl.formal : detectedFormal,
      emojiPref: typeof tgl.emoji === "boolean" ? tgl.emoji : detectedEmoji,
      usesGreeting: detectedGreeting,
      usesExclamation: n > 0 && exclCount / n >= 0.4,
    };
  }

  function buildStyleHint(profile) {
    if (!profile || typeof profile !== "object") return "";
    const hints = [];
    if (profile.shortPref) hints.push("Keep replies under 10 words.");
    else if (profile.avgWords > 0) hints.push("Target roughly " + Math.max(6, Math.round(profile.avgWords)) + " words.");
    hints.push(profile.formalPref ? "Use polite formal phrasing." : "Use natural casual phrasing.");
    hints.push(profile.emojiPref ? "At most one subtle emoji when natural." : "Do not use emojis.");
    if (profile.usesGreeting) hints.push("Start with a brief greeting when appropriate.");
    return hints.join(" ");
  }

  return {
    analyzeStyleSamples,
    buildStyleHint,
  };
});
