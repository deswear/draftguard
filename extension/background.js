/* DraftGuard v2.0 MV3 Service Worker — Draft-Only, Zero Telemetry, Local Storage Only */
"use strict";

if (typeof importScripts === "function") {
  importScripts("core/guard.js", "core/kb.js", "core/crm.js", "core/style.js", "core/providers.js");
}

const DEFAULT_SETTINGS = {
  provider: "local_demo",
  ollamaUrl: "http://localhost:11434",
  ollamaModel: "llama3.2:3b",
  geminiModel: "gemini-2.5-flash",
  openaiModel: "gpt-4o-mini",
  apiKey: "",
  defaultTone: "natural",
  skipGroups: true,
  blockEscalations: true,
  lang: "en",
  contactNotes: {},
  customKeywords: [],
  kbSnippets: [],
  crmLeads: {},
  styleProfile: null,
  licenseKey: "",
  proUnlocked: false,
  maxDraftChars: 420,
};

const FREE_CONTACT_NOTE_LIMIT = 3;
const GUMROAD_LICENSE_ENDPOINT = "https://api.gumroad.com/v2/licenses/verify";
const GUMROAD_PRODUCT_ID = "hSUgsy_-GzGGI-I45KC_Tg==";

function storageGet(keys) {
  return new Promise((resolve) => {
    chrome.storage.local.get(keys, (res) => resolve(res || {}));
  });
}

function storageSet(obj) {
  return new Promise((resolve) => {
    chrome.storage.local.set(obj, () => resolve());
  });
}

async function getSettings() {
  const stored = await storageGet(["dgSettings"]);
  const raw = stored && stored.dgSettings ? stored.dgSettings : {};
  return Object.assign({}, DEFAULT_SETTINGS, raw, {
    contactNotes: raw && typeof raw.contactNotes === "object" && raw.contactNotes ? raw.contactNotes : {},
    customKeywords: Array.isArray(raw && raw.customKeywords) ? raw.customKeywords : [],
    kbSnippets: Array.isArray(raw && raw.kbSnippets) ? raw.kbSnippets : [],
    crmLeads: raw && typeof raw.crmLeads === "object" && raw.crmLeads ? raw.crmLeads : {},
    styleProfile: raw && typeof raw.styleProfile === "object" && raw.styleProfile ? raw.styleProfile : null,
  });
}

function normalizeContactKey(name) {
  return String(name || "")
    .toLocaleLowerCase("tr-TR")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeSettingsPatch(patch, current) {
  const next = Object.assign({}, current);
  if (!patch || typeof patch !== "object") return next;

  const allowedProviders = new Set(["local_demo", "ollama", "gemini", "openai"]);
  if (typeof patch.provider === "string" && allowedProviders.has(patch.provider)) {
    next.provider = patch.provider;
  }
  if (typeof patch.ollamaUrl === "string") {
    const u = patch.ollamaUrl.trim();
    if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(u)) {
      next.ollamaUrl = u.replace(/\/+$/, "");
    }
  }
  if (typeof patch.ollamaModel === "string" && patch.ollamaModel.trim()) {
    next.ollamaModel = patch.ollamaModel.trim().slice(0, 80);
  }
  if (typeof patch.geminiModel === "string" && patch.geminiModel.trim()) {
    next.geminiModel = patch.geminiModel.trim().slice(0, 80);
  }
  if (typeof patch.openaiModel === "string" && patch.openaiModel.trim()) {
    next.openaiModel = patch.openaiModel.trim().slice(0, 80);
  }
  if (typeof patch.apiKey === "string") {
    next.apiKey = patch.apiKey.trim().slice(0, 200);
  }
  const allowedTones = new Set(["natural", "short", "polite", "executive", "warm_support"]);
  if (typeof patch.defaultTone === "string" && allowedTones.has(patch.defaultTone)) {
    next.defaultTone = patch.defaultTone;
  }
  if (typeof patch.skipGroups === "boolean") next.skipGroups = patch.skipGroups;
  if (typeof patch.blockEscalations === "boolean") next.blockEscalations = patch.blockEscalations;
  if (patch.lang === "en" || patch.lang === "tr") next.lang = patch.lang;
  if (Array.isArray(patch.customKeywords)) {
    next.customKeywords = patch.customKeywords
      .map((k) => String(k || "").trim().slice(0, 48))
      .filter(Boolean)
      .slice(0, 50);
  }
  return next;
}

async function verifyLicenseOnlineIfConfigured(key) {
  if (!GUMROAD_LICENSE_ENDPOINT || !GUMROAD_PRODUCT_ID) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const body = new URLSearchParams({
      product_id: GUMROAD_PRODUCT_ID,
      license_key: String(key || "").trim(),
      increment_uses_count: "false",
    });
    const res = await fetch(GUMROAD_LICENSE_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: ctrl.signal,
    });
    if (!res.ok) return false;
    const data = await res.json();
    if (!data || data.success !== true) return false;
    if (data.purchase && (data.purchase.refunded || data.purchase.chargebacked)) return false;
    return true;
  } catch (_err) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function publicSettingsView(settings) {
  const pendingQueue = globalThis.DraftGuardCRM.getPendingQueue(settings.crmLeads);
  return {
    provider: settings.provider,
    ollamaUrl: settings.ollamaUrl,
    ollamaModel: settings.ollamaModel,
    geminiModel: settings.geminiModel,
    openaiModel: settings.openaiModel,
    hasApiKey: Boolean(settings.apiKey && settings.apiKey.trim()),
    defaultTone: settings.defaultTone,
    skipGroups: settings.skipGroups,
    blockEscalations: settings.blockEscalations,
    lang: settings.lang,
    contactNotesCount: Object.keys(settings.contactNotes || {}).length,
    customKeywords: settings.customKeywords || [],
    kbSnippets: settings.kbSnippets || [],
    crmPendingCount: pendingQueue.length,
    crmPending: pendingQueue,
    crmLeads: settings.crmLeads || {},
    styleProfile: settings.styleProfile || null,
    proUnlocked: Boolean(settings.proUnlocked),
    licenseMasked: settings.licenseKey ? settings.licenseKey.slice(0, 10) + "…" : "",
    freeNoteLimit: FREE_CONTACT_NOTE_LIMIT,
    freeKbLimit: globalThis.DraftGuardKB.FREE_KB_LIMIT,
    freeCrmLimit: globalThis.DraftGuardCRM.FREE_CRM_LIMIT,
  };
}

async function handleMessage(msg) {
  if (!msg || typeof msg.type !== "string") {
    return { ok: false, error: "invalid_message" };
  }

  if (msg.type === "dg_get_settings") {
    const settings = await getSettings();
    const contactKey = normalizeContactKey(msg.contactName || "");
    const contactNote = contactKey ? settings.contactNotes[contactKey] || "" : "";
    const crmLead = contactKey ? settings.crmLeads[contactKey] || null : null;
    return { ok: true, settings: publicSettingsView(settings), contactNote, crmLead };
  }

  if (msg.type === "dg_save_settings") {
    const current = await getSettings();
    const next = sanitizeSettingsPatch(msg.patch, current);
    await storageSet({ dgSettings: next });
    return { ok: true, settings: publicSettingsView(next) };
  }

  if (msg.type === "dg_save_contact_note") {
    const settings = await getSettings();
    const key = normalizeContactKey(msg.contactName);
    if (!key) return { ok: false, error: "empty_contact" };
    const note = String(msg.note || "").trim().slice(0, 180);
    const notes = Object.assign({}, settings.contactNotes);
    if (!note) {
      delete notes[key];
    } else {
      const exists = Object.prototype.hasOwnProperty.call(notes, key);
      if (!exists && !settings.proUnlocked && Object.keys(notes).length >= FREE_CONTACT_NOTE_LIMIT) {
        return { ok: false, error: "pro_required_notes_limit", limit: FREE_CONTACT_NOTE_LIMIT };
      }
      notes[key] = note;
    }
    const next = Object.assign({}, settings, { contactNotes: notes });
    await storageSet({ dgSettings: next });
    return { ok: true, contactNote: notes[key] || "", contactNotesCount: Object.keys(notes).length };
  }

  if (msg.type === "dg_kb_save") {
    const settings = await getSettings();
    const sn = globalThis.DraftGuardKB.normalizeSnippet(msg.snippet);
    if (!sn) return { ok: false, error: "invalid_snippet" };
    const list = settings.kbSnippets.slice();
    const idx = list.findIndex((item) => item && item.id === sn.id);
    if (idx >= 0) {
      list[idx] = sn;
    } else {
      if (!settings.proUnlocked && list.length >= globalThis.DraftGuardKB.FREE_KB_LIMIT) {
        return { ok: false, error: "pro_required_kb_limit", limit: globalThis.DraftGuardKB.FREE_KB_LIMIT };
      }
      list.push(sn);
    }
    const next = Object.assign({}, settings, { kbSnippets: list });
    await storageSet({ dgSettings: next });
    return { ok: true, snippet: sn, settings: publicSettingsView(next) };
  }

  if (msg.type === "dg_kb_delete") {
    const settings = await getSettings();
    const id = String(msg.id || "").trim();
    const list = settings.kbSnippets.filter((item) => item && item.id !== id);
    const next = Object.assign({}, settings, { kbSnippets: list });
    await storageSet({ dgSettings: next });
    return { ok: true, settings: publicSettingsView(next) };
  }

  if (msg.type === "dg_crm_set") {
    const settings = await getSettings();
    const key = globalThis.DraftGuardCRM.normalizeChatKey(msg.contactName);
    if (!key) return { ok: false, error: "empty_contact" };
    const exists = Object.prototype.hasOwnProperty.call(settings.crmLeads, key);
    const activeCount = globalThis.DraftGuardCRM.getPendingQueue(settings.crmLeads).length;
    if (!exists && msg.status !== "done" && !settings.proUnlocked && activeCount >= globalThis.DraftGuardCRM.FREE_CRM_LIMIT) {
      return { ok: false, error: "pro_required_crm_limit", limit: globalThis.DraftGuardCRM.FREE_CRM_LIMIT };
    }
    const res = globalThis.DraftGuardCRM.upsertLead(settings.crmLeads, msg.contactName, msg.status, msg.note);
    if (!res.ok) return res;
    const next = Object.assign({}, settings, { crmLeads: res.leads });
    await storageSet({ dgSettings: next });
    return { ok: true, crmLead: res.lead, settings: publicSettingsView(next) };
  }

  if (msg.type === "dg_crm_delete") {
    const settings = await getSettings();
    const leads = globalThis.DraftGuardCRM.removeLead(settings.crmLeads, msg.contactName);
    const next = Object.assign({}, settings, { crmLeads: leads });
    await storageSet({ dgSettings: next });
    return { ok: true, settings: publicSettingsView(next) };
  }

  if (msg.type === "dg_style_save") {
    const settings = await getSettings();
    const profile = globalThis.DraftGuardStyle.analyzeStyleSamples(msg.samplesText, msg.toggles);
    const next = Object.assign({}, settings, { styleProfile: profile });
    await storageSet({ dgSettings: next });
    return { ok: true, styleProfile: profile, styleHint: globalThis.DraftGuardStyle.buildStyleHint(profile), settings: publicSettingsView(next) };
  }

  if (msg.type === "dg_export_backup") {
    const settings = await getSettings();
    return { ok: true, json: globalThis.DraftGuardCRM.exportBackupJson(settings) };
  }

  if (msg.type === "dg_import_backup") {
    const settings = await getSettings();
    const parsed = globalThis.DraftGuardCRM.parseBackupJson(msg.json);
    if (!parsed.ok) return parsed;
    const kbList = settings.proUnlocked
      ? parsed.data.kbSnippets
      : parsed.data.kbSnippets.slice(0, globalThis.DraftGuardKB.FREE_KB_LIMIT);
    let crmLeads = parsed.data.crmLeads;
    let contactNotes = parsed.data.contactNotes;
    if (!settings.proUnlocked) {
      const entries = Object.entries(crmLeads || {}).sort((a, b) =>
        String((b[1] && b[1].updatedAt) || "").localeCompare(String((a[1] && a[1].updatedAt) || ""))
      );
      const capped = entries.slice(0, globalThis.DraftGuardCRM.FREE_CRM_LIMIT);
      crmLeads = Object.fromEntries(capped);
      const filteredNotes = {};
      for (const [k] of capped) {
        if (contactNotes && Object.prototype.hasOwnProperty.call(contactNotes, k)) {
          filteredNotes[k] = contactNotes[k];
        }
      }
      contactNotes = filteredNotes;
    }
    const next = Object.assign({}, settings, {
      kbSnippets: kbList,
      crmLeads,
      contactNotes,
      styleProfile: parsed.data.styleProfile,
      customKeywords: parsed.data.customKeywords,
    });
    await storageSet({ dgSettings: next });
    return { ok: true, settings: publicSettingsView(next) };
  }

  if (msg.type === "dg_activate_license") {
    const settings = await getSettings();
    const rawKey = String(msg.licenseKey || "").trim().toUpperCase();
    if (!rawKey) {
      const next = Object.assign({}, settings, { licenseKey: "", proUnlocked: false });
      await storageSet({ dgSettings: next });
      return { ok: true, proUnlocked: false, settings: publicSettingsView(next) };
    }
    let valid = globalThis.DraftGuardCore.verifyOfflineLicenseKey(rawKey);
    if (!valid) {
      const online = await verifyLicenseOnlineIfConfigured(rawKey);
      valid = online === true;
    }
    if (!valid) {
      return { ok: false, error: "invalid_license" };
    }
    const next = Object.assign({}, settings, { licenseKey: rawKey, proUnlocked: true });
    await storageSet({ dgSettings: next });
    return { ok: true, proUnlocked: true, settings: publicSettingsView(next) };
  }

  if (msg.type === "dg_generate_draft") {
    const settings = await getSettings();
    const chat = msg.chat || {};
    const gate = globalThis.DraftGuardCore.evaluateIncomingGate(chat, {
      skipGroups: settings.skipGroups,
      blockEscalations: settings.blockEscalations,
      customKeywords: settings.customKeywords,
    });
    if (!gate.allowDraft) {
      return {
        ok: true,
        action: gate.action,
        reason: gate.reason,
        matchedTriggers: gate.matchedTriggers,
        matchedSnippets: [],
        draft: "",
        redactions: [],
        provider: settings.provider,
      };
    }

    // Match Knowledge Base snippets (manual override OR automatic keyword match)
    let matchedSnippets = [];
    const selectedId = String(msg.selectedSnippetId || "").trim();
    if (selectedId && selectedId !== "auto") {
      const found = settings.kbSnippets.find((s) => s && s.id === selectedId);
      if (found) matchedSnippets = [found];
    } else {
      const recentText = (Array.isArray(chat.messages) ? chat.messages : [])
        .slice(-3)
        .filter((m) => m.sender === "them")
        .map((m) => m.text || "")
        .join(" ");
      matchedSnippets = globalThis.DraftGuardKB.matchKnowledgeSnippets(recentText, settings.kbSnippets, 2);
    }

    const styleHint = settings.proUnlocked && settings.styleProfile
      ? globalThis.DraftGuardStyle.buildStyleHint(settings.styleProfile)
      : "";

    const contactKey = normalizeContactKey(chat.contactName);
    const savedNote = contactKey ? settings.contactNotes[contactKey] || "" : "";
    const gen = await globalThis.DraftGuardProviders.generateDraft(chat, {
      provider: settings.provider,
      ollamaUrl: settings.ollamaUrl,
      ollamaModel: settings.ollamaModel,
      geminiModel: settings.geminiModel,
      openaiModel: settings.openaiModel,
      apiKey: settings.apiKey,
      tonePreset: msg.tonePreset || settings.defaultTone,
      lang: settings.lang,
      contactNote: savedNote,
      kbSnippets: matchedSnippets,
      styleHint,
      proUnlocked: settings.proUnlocked,
    });

    if (!gen.ok) {
      return { ok: false, action: "error", error: gen.error, provider: gen.provider, matchedSnippets };
    }

    const sanitized = globalThis.DraftGuardCore.sanitizeDraftReply(gen.rawText, settings.maxDraftChars);
    return {
      ok: true,
      action: sanitized.blocked ? "draft_redacted" : "draft",
      reason: sanitized.blocked ? "redacted_sensitive_output" : "safe",
      matchedTriggers: [],
      matchedSnippets: matchedSnippets.map((s) => ({ id: s.id, title: s.title, content: s.content })),
      draft: sanitized.cleanText,
      redactions: sanitized.redactions,
      provider: gen.provider,
    };
  }

  return { ok: false, error: "unknown_type" };
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  handleMessage(msg)
    .then((result) => sendResponse(result))
    .catch(() => sendResponse({ ok: false, error: "internal_error" }));
  return true;
});
