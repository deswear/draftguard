/* DraftGuard Local Business Knowledge Base — universal (Browser Global + Node CommonJS) */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.DraftGuardKB = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const FREE_KB_LIMIT = 3;

  function normalizeText(value) {
    return String(value || "")
      .toLocaleLowerCase("tr-TR")
      .replace(/ı/g, "i")
      .replace(/ğ/g, "g")
      .replace(/ü/g, "u")
      .replace(/ş/g, "s")
      .replace(/ö/g, "o")
      .replace(/ç/g, "c")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function tokenize(value) {
    const norm = normalizeText(value);
    if (!norm) return [];
    return norm.split(" ").filter((tok) => tok.length >= 2);
  }

  function normalizeSnippet(raw) {
    if (!raw || typeof raw !== "object") return null;
    const title = String(raw.title || "").trim().slice(0, 80);
    const content = String(raw.content || "").trim().slice(0, 600);
    if (!title || !content) return null;

    let kwList = [];
    if (Array.isArray(raw.keywords)) {
      kwList = raw.keywords;
    } else if (typeof raw.keywords === "string") {
      kwList = raw.keywords.split(/[,;\n]+/);
    }
    const keywords = Array.from(
      new Set(kwList.map((k) => String(k || "").trim().slice(0, 40)).filter(Boolean))
    ).slice(0, 20);

    const id =
      String(raw.id || "").trim().slice(0, 48) ||
      "kb_" + normalizeText(title).replace(/\s+/g, "_").slice(0, 24) + "_" + content.length;

    return { id, title, keywords, content };
  }

  function matchKnowledgeSnippets(queryText, snippets, maxResults) {
    const limit = typeof maxResults === "number" && maxResults > 0 ? Math.min(maxResults, 5) : 2;
    const normQuery = normalizeText(queryText);
    const queryTokens = new Set(tokenize(queryText));
    if (!normQuery || !Array.isArray(snippets) || snippets.length === 0) return [];

    const scored = [];
    for (const raw of snippets) {
      const sn = normalizeSnippet(raw);
      if (!sn) continue;
      let score = 0;

      for (const kw of sn.keywords) {
        const nkw = normalizeText(kw);
        if (!nkw) continue;
        if (normQuery.includes(nkw)) {
          score += nkw.includes(" ") ? 5 : 4;
        }
      }
      for (const tok of tokenize(sn.title)) {
        if (queryTokens.has(tok)) score += 2;
      }
      for (const tok of tokenize(sn.content)) {
        if (tok.length >= 4 && queryTokens.has(tok)) score += 1;
      }

      if (score >= 2) {
        scored.push({ snippet: sn, score });
      }
    }

    scored.sort((a, b) => b.score - a.score || a.snippet.title.localeCompare(b.snippet.title));
    return scored.slice(0, limit).map((item) => item.snippet);
  }

  function formatSnippetContext(snippets) {
    if (!Array.isArray(snippets) || snippets.length === 0) return "";
    return snippets
      .map((s) => "- " + s.title + ": " + s.content)
      .join("\n");
  }

  return {
    FREE_KB_LIMIT,
    normalizeText,
    tokenize,
    normalizeSnippet,
    matchKnowledgeSnippets,
    formatSnippetContext,
  };
});
