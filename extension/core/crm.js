/* DraftGuard Slim Local Follow-Up CRM & JSON Backup — universal (Browser Global + Node CommonJS) */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.DraftGuardCRM = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const FREE_CRM_LIMIT = 3;

  const STATUS_META = {
    needs_quote: { en: "Needs Quote", tr: "Teklif Bekliyor" },
    follow_up: { en: "Follow Up", tr: "Dönüş Yap" },
    waiting_payment: { en: "Waiting Payment", tr: "Ödeme Bekliyor" },
    done: { en: "Done", tr: "Tamam" },
  };

  const VALID_STATUSES = new Set(Object.keys(STATUS_META));

  function normalizeChatKey(contactName) {
    return String(contactName || "")
      .toLocaleLowerCase("tr-TR")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120);
  }

  function upsertLead(leads, contactName, status, note, nowIso) {
    const key = normalizeChatKey(contactName);
    if (!key) return { ok: false, error: "empty_contact", leads: leads || {} };
    if (!VALID_STATUSES.has(status)) return { ok: false, error: "invalid_status", leads: leads || {} };

    const next = Object.assign({}, leads && typeof leads === "object" ? leads : {});
    const prev = next[key] || {};
    next[key] = {
      key,
      name: String(contactName || "").trim().slice(0, 80),
      status,
      note: note !== undefined ? String(note || "").trim().slice(0, 180) : String(prev.note || ""),
      updatedAt: nowIso || new Date().toISOString(),
    };
    return { ok: true, lead: next[key], leads: next };
  }

  function removeLead(leads, contactName) {
    const key = normalizeChatKey(contactName);
    const next = Object.assign({}, leads && typeof leads === "object" ? leads : {});
    delete next[key];
    return next;
  }

  function getPendingQueue(leads, statusFilter) {
    const src = leads && typeof leads === "object" ? leads : {};
    const items = [];
    for (const k of Object.keys(src)) {
      const lead = src[k];
      if (!lead || !VALID_STATUSES.has(lead.status)) continue;
      if (lead.status === "done") continue;
      if (statusFilter && statusFilter !== "all" && lead.status !== statusFilter) continue;
      items.push(lead);
    }
    items.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
    return items;
  }

  function exportBackupJson(state) {
    const src = state && typeof state === "object" ? state : {};
    const payload = {
      app: "DraftGuard",
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      kbSnippets: Array.isArray(src.kbSnippets) ? src.kbSnippets : [],
      crmLeads: src.crmLeads && typeof src.crmLeads === "object" ? src.crmLeads : {},
      contactNotes: src.contactNotes && typeof src.contactNotes === "object" ? src.contactNotes : {},
      styleProfile: src.styleProfile && typeof src.styleProfile === "object" ? src.styleProfile : null,
      customKeywords: Array.isArray(src.customKeywords) ? src.customKeywords : [],
    };
    return JSON.stringify(payload, null, 2);
  }

  function parseBackupJson(rawJson) {
    let parsed;
    try {
      parsed = JSON.parse(String(rawJson || ""));
    } catch (_err) {
      return { ok: false, error: "invalid_json" };
    }
    if (!parsed || typeof parsed !== "object" || parsed.app !== "DraftGuard") {
      return { ok: false, error: "invalid_backup_schema" };
    }
    const cleanLeads = {};
    if (parsed.crmLeads && typeof parsed.crmLeads === "object") {
      for (const k of Object.keys(parsed.crmLeads)) {
        const it = parsed.crmLeads[k];
        if (!it || !VALID_STATUSES.has(it.status) || !it.name) continue;
        const key = normalizeChatKey(it.name);
        if (!key) continue;
        cleanLeads[key] = {
          key,
          name: String(it.name).trim().slice(0, 80),
          status: it.status,
          note: String(it.note || "").trim().slice(0, 180),
          updatedAt: String(it.updatedAt || new Date().toISOString()),
        };
      }
    }
    return {
      ok: true,
      data: {
        kbSnippets: Array.isArray(parsed.kbSnippets) ? parsed.kbSnippets.slice(0, 100) : [],
        crmLeads: cleanLeads,
        contactNotes: parsed.contactNotes && typeof parsed.contactNotes === "object" ? parsed.contactNotes : {},
        styleProfile: parsed.styleProfile && typeof parsed.styleProfile === "object" ? parsed.styleProfile : null,
        customKeywords: Array.isArray(parsed.customKeywords)
          ? parsed.customKeywords.map((x) => String(x || "").trim().slice(0, 48)).filter(Boolean).slice(0, 50)
          : [],
      },
    };
  }

  return {
    FREE_CRM_LIMIT,
    STATUS_META,
    VALID_STATUSES,
    normalizeChatKey,
    upsertLead,
    removeLead,
    getPendingQueue,
    exportBackupJson,
    parseBackupJson,
  };
});
