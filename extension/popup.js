"use strict";

(() => {
  const I18N = {
    en: {
      subtitle: "Local WhatsApp Web Workspace",
      tabs: { engine: "Engine", kb: "KB", crm: "Queue", style: "Style" },
      trust: "Local-only · Zero auto-send · MIT auditable core",
      provider: "AI Provider",
      ollamaUrl: "Ollama URL",
      ollamaModel: "Ollama Model",
      apiKey: "API Key (stored locally on this device)",
      apiKeySaved: "Key saved (leave blank to keep)",
      tone: "Default Tone",
      skipGroups: "Skip group chats",
      blockEsc: "Block IBAN / OTP / card / urgent triggers",
      save: "Save Settings",
      saved: "Settings saved locally.",
      proTitle: "Pro License",
      activate: "Activate",
      proActive: "Pro unlocked — BYOK, unlimited KB/Queue & Style active.",
      proInvalid: "Invalid license key format or checksum.",
      proCleared: "License cleared (Free tier).",
      kbTitle: "Business Knowledge Base",
      kbHint: "Paste prices, hours, address, or booking rules once. Matching snippets ground your drafts accurately.",
      kbSaved: "Snippet saved locally.",
      kbLimit: "Free tier saves up to 3 snippets. Unlock Pro for unlimited.",
      kbEmpty: "No snippets yet. Add your first price list or hours above.",
      crmTitle: "Follow-Up Queue",
      crmEmpty: "All caught up — no pending chats right now.",
      markDone: "Done",
      del: "Delete",
      backupTitle: "Local JSON Backup",
      exported: "Backup JSON generated below — copy to save safely.",
      imported: "Backup restored locally.",
      importErr: "Invalid backup JSON.",
      styleTitle: "Style Profile (Pro)",
      styleHint: "Paste 3–10 of your own sent replies (one per line). No DOM scraping.",
      styleSaved: (p) => `Saved: ${p.sampleCount} samples, ~${p.avgWords} words/reply.`,
    },
    tr: {
      subtitle: "Yerel WhatsApp Web Çalışma Alanı",
      tabs: { engine: "Motor", kb: "Bilgi", crm: "Takip", style: "Stil" },
      trust: "Tamamen yerel · Otomatik gönderim yok · MIT açık kod",
      provider: "Yapay Zekâ Sağlayıcı",
      ollamaUrl: "Ollama Adresi",
      ollamaModel: "Ollama Modeli",
      apiKey: "API Anahtarı (yalnız bu cihazda saklanır)",
      apiKeySaved: "Anahtar kayıtlı (korumak için boş bırak)",
      tone: "Varsayılan Ton",
      skipGroups: "Grup sohbetlerini atla",
      blockEsc: "IBAN / OTP / kart / acil mesajları engelle",
      save: "Ayarları Kaydet",
      saved: "Ayarlar yerele kaydedildi.",
      proTitle: "Pro Lisans",
      activate: "Etkinleştir",
      proActive: "Pro aktif — BYOK, sınırsız Bilgi/Takip ve Stil açık.",
      proInvalid: "Lisans anahtarı biçimi veya doğrulama kodu geçersiz.",
      proCleared: "Lisans kaldırıldı (Ücretsiz paket).",
      kbTitle: "İş Bilgi Bankası",
      kbHint: "Fiyat, çalışma saati, adres veya randevu kurallarını bir kez ekle; eşleşen bilgi taslağa otomatik eklenir.",
      kbSaved: "Bilgi kartı yerele kaydedildi.",
      kbLimit: "Ücretsiz sürüm 3 kart kaydeder. Sınırsız için Pro aç.",
      kbEmpty: "Henüz kart yok. Yukarıdan ilk fiyat veya saat bilgisini ekle.",
      crmTitle: "Takip Kuyruğu",
      crmEmpty: "Bekleyen sohbet yok — hepsi tamamlandı.",
      markDone: "Tamam",
      del: "Sil",
      backupTitle: "Yerel JSON Yedek",
      exported: "Yedek JSON aşağıda hazır — kopyalayıp güvenle sakla.",
      imported: "Yedek yerele geri yüklendi.",
      importErr: "Geçersiz yedek JSON formatı.",
      styleTitle: "Stil Profili (Pro)",
      styleHint: "Kendi gönderdiğin 3–10 mesajı satır satır yapıştır. Kırılgan DOM tarama yok.",
      styleSaved: (p) => `Kaydedildi: ${p.sampleCount} örnek, ort. ${p.avgWords} kelime.`,
    },
  };

  const CRM_LABELS = {
    needs_quote: { en: "Needs Quote", tr: "Teklif Bekliyor" },
    follow_up: { en: "Follow Up", tr: "Dönüş Yap" },
    waiting_payment: { en: "Waiting Payment", tr: "Ödeme Bekliyor" },
  };

  let lang = "en";
  let hasApiKey = false;
  let currentSettings = {};

  const $ = (id) => document.getElementById(id);

  function sendMsg(payload) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(payload, (res) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(res || { ok: false, error: "empty_response" });
      });
    });
  }

  function applyLang() {
    const tr = I18N[lang];
    $("lblSubtitle").textContent = tr.subtitle;
    $("tabEngine").textContent = tr.tabs.engine;
    $("tabKb").textContent = tr.tabs.kb;
    $("tabCrm").textContent = tr.tabs.crm;
    $("tabStyle").textContent = tr.tabs.style;
    $("lblTrust").textContent = tr.trust;
    $("lblProvider").textContent = tr.provider;
    $("lblOllamaUrl").textContent = tr.ollamaUrl;
    $("lblOllamaModel").textContent = tr.ollamaModel;
    $("lblApiKey").textContent = tr.apiKey;
    $("inpApiKey").placeholder = hasApiKey ? tr.apiKeySaved : "Enter your API key…";
    $("lblTone").textContent = tr.tone;
    $("lblSkipGroups").textContent = tr.skipGroups;
    $("lblBlockEsc").textContent = tr.blockEsc;
    $("btnSave").textContent = tr.save;
    $("lblProTitle").textContent = tr.proTitle;
    $("btnActivate").textContent = tr.activate;
    $("lblKbTitle").textContent = tr.kbTitle;
    $("lblKbHint").textContent = tr.kbHint;
    $("lblCrmTitle").textContent = tr.crmTitle;
    $("lblBackupTitle").textContent = tr.backupTitle;
    $("lblStyleTitle").textContent = tr.styleTitle;
    $("lblStyleHint").textContent = tr.styleHint;
  }

  function syncProviderFields() {
    const p = $("selProvider").value;
    $("ollamaFields").classList.toggle("hidden", p !== "ollama");
    const isByok = p === "gemini" || p === "openai";
    $("byokFields").classList.toggle("hidden", !isByok);
    $("geminiModelRow").classList.toggle("hidden", p !== "gemini");
    $("openaiModelRow").classList.toggle("hidden", p !== "openai");
  }

  function renderKbList(s) {
    const list = Array.isArray(s.kbSnippets) ? s.kbSnippets : [];
    const limitTxt = s.proUnlocked ? `${list.length} / ∞` : `${list.length} / ${s.freeKbLimit || 3}`;
    $("kbCountPill").textContent = limitTxt;
    $("kbCountPill").className = "pill " + (s.proUnlocked ? "pro" : "free");
    const box = $("kbList");
    box.textContent = "";
    if (!list.length) {
      const empty = document.createElement("div");
      empty.className = "hint";
      empty.textContent = I18N[lang].kbEmpty;
      box.appendChild(empty);
      return;
    }
    for (const sn of list) {
      const card = document.createElement("div");
      card.className = "item-card";
      const top = document.createElement("div");
      top.className = "item-top";
      const title = document.createElement("span");
      title.className = "item-title";
      title.textContent = sn.title;
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn danger sm";
      delBtn.textContent = I18N[lang].del;
      delBtn.addEventListener("click", async () => {
        const res = await sendMsg({ type: "dg_kb_delete", id: sn.id });
        if (res && res.ok && res.settings) applySettingsToForm(res.settings);
      });
      top.append(title, delBtn);
      const meta = document.createElement("div");
      meta.className = "item-meta";
      meta.textContent = (sn.keywords || []).join(", ") + " — " + sn.content;
      card.append(top, meta);
      box.appendChild(card);
    }
  }

  function renderCrmList(s) {
    const pending = Array.isArray(s.crmPending) ? s.crmPending : [];
    const limitTxt = s.proUnlocked ? `${pending.length} / ∞` : `${pending.length} / ${s.freeCrmLimit || 3}`;
    $("crmCountPill").textContent = limitTxt;
    $("crmCountPill").className = "pill " + (s.proUnlocked ? "pro" : "free");
    const box = $("crmList");
    box.textContent = "";
    if (!pending.length) {
      const empty = document.createElement("div");
      empty.className = "hint";
      empty.textContent = I18N[lang].crmEmpty;
      box.appendChild(empty);
      return;
    }
    for (const lead of pending) {
      const card = document.createElement("div");
      card.className = "item-card";
      const top = document.createElement("div");
      top.className = "item-top";
      const title = document.createElement("span");
      title.className = "item-title";
      title.textContent = lead.name;
      const doneBtn = document.createElement("button");
      doneBtn.type = "button";
      doneBtn.className = "btn primary sm";
      doneBtn.textContent = I18N[lang].markDone;
      doneBtn.addEventListener("click", async () => {
        const res = await sendMsg({ type: "dg_crm_set", contactName: lead.name, status: "done" });
        if (res && res.ok && res.settings) applySettingsToForm(res.settings);
      });
      top.append(title, doneBtn);
      const meta = document.createElement("div");
      meta.className = "item-meta";
      const lbl = CRM_LABELS[lead.status] ? CRM_LABELS[lead.status][lang] : lead.status;
      meta.textContent = lbl + (lead.note ? " · " + lead.note : "");
      card.append(top, meta);
      box.appendChild(card);
    }
  }

  function applySettingsToForm(s) {
    currentSettings = s;
    lang = s.lang === "tr" ? "tr" : "en";
    hasApiKey = Boolean(s.hasApiKey);
    $("selProvider").value = s.provider || "local_demo";
    $("inpOllamaUrl").value = s.ollamaUrl || "http://localhost:11434";
    $("inpOllamaModel").value = s.ollamaModel || "llama3.2:3b";
    $("inpGeminiModel").value = s.geminiModel || "gemini-2.5-flash";
    $("inpOpenaiModel").value = s.openaiModel || "gpt-4o-mini";
    $("selTone").value = s.defaultTone || "natural";
    $("chkSkipGroups").checked = s.skipGroups !== false;
    $("chkBlockEsc").checked = s.blockEscalations !== false;

    const pill = $("proPill");
    pill.textContent = s.proUnlocked ? "PRO" : "FREE";
    pill.className = "pill " + (s.proUnlocked ? "pro" : "free");
    $("proStatus").textContent = s.proUnlocked ? I18N[lang].proActive : "";

    if (s.styleProfile) {
      $("txtStyleSamples").value = s.styleProfile.samplesText || "";
      $("chkStyleShort").checked = Boolean(s.styleProfile.shortPref);
      $("chkStyleFormal").checked = Boolean(s.styleProfile.formalPref);
      $("chkStyleEmoji").checked = Boolean(s.styleProfile.emojiPref);
      $("styleBadge").textContent = `${s.styleProfile.sampleCount || 0} EX`;
    }

    applyLang();
    syncProviderFields();
    renderKbList(s);
    renderCrmList(s);
  }

  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.tab;
      document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b === btn));
      document.querySelectorAll(".pane").forEach((p) => p.classList.toggle("hidden", p.id !== "pane-" + target));
    });
  });

  $("selProvider").addEventListener("change", syncProviderFields);

  $("btnLang").addEventListener("click", async () => {
    lang = lang === "en" ? "tr" : "en";
    applyLang();
    renderKbList(currentSettings);
    renderCrmList(currentSettings);
    await sendMsg({ type: "dg_save_settings", patch: { lang } });
  });

  $("btnSave").addEventListener("click", async () => {
    const patch = {
      lang,
      provider: $("selProvider").value,
      ollamaUrl: $("inpOllamaUrl").value.trim(),
      ollamaModel: $("inpOllamaModel").value.trim(),
      geminiModel: $("inpGeminiModel").value.trim(),
      openaiModel: $("inpOpenaiModel").value.trim(),
      defaultTone: $("selTone").value,
      skipGroups: $("chkSkipGroups").checked,
      blockEscalations: $("chkBlockEsc").checked,
    };
    const typedKey = $("inpApiKey").value.trim();
    if (typedKey) patch.apiKey = typedKey;

    const res = await sendMsg({ type: "dg_save_settings", patch });
    if (res && res.ok && res.settings) {
      $("inpApiKey").value = "";
      applySettingsToForm(res.settings);
      $("saveStatus").textContent = I18N[lang].saved;
    }
  });

  $("btnActivate").addEventListener("click", async () => {
    const licenseKey = $("inpLicense").value.trim();
    const res = await sendMsg({ type: "dg_activate_license", licenseKey });
    if (res && res.ok && res.settings) {
      applySettingsToForm(res.settings);
      $("proStatus").textContent = res.proUnlocked ? I18N[lang].proActive : I18N[lang].proCleared;
    } else {
      $("proStatus").textContent = I18N[lang].proInvalid;
    }
  });

  $("btnKbAdd").addEventListener("click", async () => {
    const title = $("inpKbTitle").value.trim();
    const keywords = $("inpKbKeywords").value.trim();
    const content = $("inpKbContent").value.trim();
    if (!title || !content) return;
    const res = await sendMsg({ type: "dg_kb_save", snippet: { title, keywords, content } });
    if (res && res.ok && res.settings) {
      $("inpKbTitle").value = "";
      $("inpKbKeywords").value = "";
      $("inpKbContent").value = "";
      applySettingsToForm(res.settings);
      $("kbStatus").textContent = I18N[lang].kbSaved;
    } else if (res && res.error === "pro_required_kb_limit") {
      $("kbStatus").textContent = I18N[lang].kbLimit;
    }
  });

  $("btnExport").addEventListener("click", async () => {
    const res = await sendMsg({ type: "dg_export_backup" });
    if (res && res.ok && res.json) {
      $("txtBackup").value = res.json;
      $("crmStatus").textContent = I18N[lang].exported;
    }
  });

  $("btnImport").addEventListener("click", async () => {
    const raw = $("txtBackup").value.trim();
    if (!raw) return;
    const res = await sendMsg({ type: "dg_import_backup", json: raw });
    if (res && res.ok && res.settings) {
      applySettingsToForm(res.settings);
      $("crmStatus").textContent = I18N[lang].imported;
    } else {
      $("crmStatus").textContent = I18N[lang].importErr;
    }
  });

  $("btnStyleSave").addEventListener("click", async () => {
    const res = await sendMsg({
      type: "dg_style_save",
      samplesText: $("txtStyleSamples").value,
      toggles: {
        short: $("chkStyleShort").checked,
        formal: $("chkStyleFormal").checked,
        emoji: $("chkStyleEmoji").checked,
      },
    });
    if (res && res.ok && res.settings) {
      applySettingsToForm(res.settings);
      $("styleStatus").textContent = I18N[lang].styleSaved(res.styleProfile);
    }
  });

  async function init() {
    const res = await sendMsg({ type: "dg_get_settings" });
    if (res && res.ok && res.settings) applySettingsToForm(res.settings);
  }

  init();
})();
