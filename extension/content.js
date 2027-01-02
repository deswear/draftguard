/* DraftGuard v2.0 Content Script — Draft-Only Workspace (NEVER auto-sends) */
"use strict";

(() => {
  const ROOT_ID = "draftguard-wa-panel";
  if (document.getElementById(ROOT_ID)) return;

  const I18N = {
    en: {
      brand: "DraftGuard",
      draftOnly: "DRAFT ONLY",
      safe: "SAFE",
      escalation: "ESCALATION",
      needsPerson: "NEEDS YOU",
      group: "GROUP",
      error: "ERROR",
      generating: "DRAFTING…",
      generateBtn: "Generate Draft",
      insertBtn: "Insert into Chat",
      dismissBtn: "Dismiss",
      kbAuto: "KB: Auto-match snippet",
      kbGrounded: (titles) => "Grounded in KB: " + titles.join(", "),
      crmLabel: "Queue:",
      crmWaiting: (n) => "Waiting: " + n,
      crmSaved: (st) => "Tagged as " + st + ".",
      crmStatuses: {
        needs_quote: "Quote",
        follow_up: "Follow Up",
        waiting_payment: "Payment",
        done: "Done",
      },
      toneNotePh: "Tone note for this contact (saved locally)…",
      saveNote: "Save",
      noteSaved: "Tone note saved locally.",
      insertedOk: "Draft inserted. Review & press Send yourself.",
      insertFail: "Open a WhatsApp chat box first.",
      noChat: "Open a 1:1 WhatsApp chat first.",
      lastMe: "Last message is from you — no draft needed.",
      groupSkipped: "Group chat skipped by your safety setting.",
      escalated: (t) => "Sensitive trigger (" + t.join(", ") + ") — reply manually.",
      needsPersonLine: "Looks like a refund request or a complaint. No draft: this one needs your own reply.",
      redacted: (r) => "Safety filter redacted: " + r.join(", "),
      proProv: "Unlock Pro in the popup to use Gemini/OpenAI BYOK (or pick Demo / Ollama).",
      proTone: "This tone is a Pro preset. Unlock Pro or pick Natural / Short / Polite.",
      proNotes: "Free tier saves up to 3 contact notes. Upgrade to Pro for unlimited.",
      proCrm: "Free tier tracks up to 3 active chats. Upgrade to Pro for unlimited.",
      toneNames: {
        natural: "Natural",
        short: "Short",
        polite: "Polite",
        executive: "Executive ★",
        warm_support: "Support ★",
      },
      draftPh: "Your editable reply draft will appear here…",
      footer: "Zero auto-send · Auditable MIT core · Local storage only",
    },
    tr: {
      brand: "DraftGuard",
      draftOnly: "YALNIZ TASLAK",
      safe: "GÜVENLİ",
      escalation: "HASSAS",
      needsPerson: "SANA DÜŞÜYOR",
      group: "GRUP",
      error: "HATA",
      generating: "HAZIRLANIYOR…",
      generateBtn: "Taslak Üret",
      insertBtn: "Kutuya Yaz",
      dismissBtn: "Temizle",
      kbAuto: "Bilgi Bankası: Otomatik eşleştir",
      kbGrounded: (titles) => "Kaynak (Bilgi Bankası): " + titles.join(", "),
      crmLabel: "Takip:",
      crmWaiting: (n) => "Bekleyen: " + n,
      crmSaved: (st) => "Etiket güncellendi: " + st,
      crmStatuses: {
        needs_quote: "Teklif",
        follow_up: "Dönüş",
        waiting_payment: "Ödeme",
        done: "Tamam",
      },
      toneNotePh: "Bu kişi için ton notu (yerelde saklanır)…",
      saveNote: "Kaydet",
      noteSaved: "Kişi ton notu yerele kaydedildi.",
      insertedOk: "Taslak yazıldı. Kontrol edip kendin gönder.",
      insertFail: "Önce açık bir sohbet metin kutusu seç.",
      noChat: "Önce birebir bir WhatsApp sohbeti aç.",
      lastMe: "Son mesaj senden — taslak gerekmedi.",
      groupSkipped: "Grup sohbeti güvenlik ayarı gereği atlandı.",
      escalated: (t) => "Hassas kelime (" + t.join(", ") + ") — manuel yanıtla.",
      needsPersonLine: "İade talebi ya da şikâyet gibi görünüyor. Taslak yazılmadı, bunu kendin yanıtla.",
      redacted: (r) => "Güvenlik filtresi maskeledi: " + r.join(", "),
      proProv: "Gemini/OpenAI için popup'tan Pro aç (veya Demo / Ollama seç).",
      proTone: "Bu ton Pro pakette. Doğal / Kısa / Nazik seç veya Pro aç.",
      proNotes: "Ücretsiz sürüm 3 kişi notu kaydeder. Sınırsız için Pro aç.",
      proCrm: "Ücretsiz sürüm 3 aktif takip tutar. Sınırsız için Pro aç.",
      toneNames: {
        natural: "Doğal",
        short: "Kısa",
        polite: "Nazik",
        executive: "Kurumsal ★",
        warm_support: "Destek ★",
      },
      draftPh: "Düzenlenebilir yanıt taslağın burada görünecek…",
      footer: "Otomatik gönderim yok · MIT açık çekirdek · Yalnız yerel",
    },
  };

  const state = {
    lang: "en",
    tone: "natural",
    collapsed: false,
    proUnlocked: false,
    busy: false,
    activeContact: "",
    activeCrmStatus: "",
    pendingCount: 0,
    kbSnippets: [],
  };

  function T() {
    return I18N[state.lang === "tr" ? "tr" : "en"];
  }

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

  function readActiveChat() {
    const main = document.querySelector("#main");
    if (!main) return null;
    const header = main.querySelector("header");
    let contactName = "";
    if (header) {
      const titleEl = header.querySelector(
        'span[dir="auto"][title], [data-testid="conversation-info-header-chat-title"]'
      );
      if (titleEl) {
        contactName = (titleEl.getAttribute("title") || titleEl.textContent || "").trim();
      }
    }
    const headerText = header ? header.innerText || "" : "";
    const groupIcon = header ? header.querySelector('[data-icon="default-group"], [data-icon="group"]') : null;
    const subLines = headerText.split("\n").map((s) => s.trim()).filter(Boolean);
    const subLine = subLines.length > 1 ? subLines.slice(1).join(" ") : "";
    const hasComma = (subLine.match(/,/g) || []).length >= 1;
    const hasGroupWord = /\b(katılımcı|participants?|sen,|you,)\b/i.test(subLine);

    const nodes = Array.from(main.querySelectorAll("div.message-in, div.message-out")).slice(-10);
    const messages = [];
    let hasAuthor = false;
    for (const node of nodes) {
      const isOut = node.classList.contains("message-out");
      const textEls = node.querySelectorAll("span.selectable-text");
      const text = Array.from(textEls).map((el) => el.innerText || "").join(" ").trim();
      if (!isOut && node.querySelector('[data-testid="author"]')) hasAuthor = true;
      if (text) {
        messages.push({ sender: isOut ? "me" : "them", text });
      }
    }
    return {
      contactName,
      isGroup: Boolean(groupIcon || hasComma || hasGroupWord || hasAuthor),
      messages,
    };
  }

  // Safe composer insertion ONLY — NEVER presses Send or dispatches Enter
  function insertIntoComposer(text) {
    const composer = document.querySelector('#main footer div[contenteditable="true"][role="textbox"]');
    if (!composer) return false;
    composer.focus();
    let inserted = false;
    try {
      inserted = document.execCommand("insertText", false, text);
    } catch (_err) {
      inserted = false;
    }
    const sample = text.slice(0, Math.min(8, text.length));
    if (!inserted || !(composer.innerText || "").includes(sample)) {
      try {
        const dt = new DataTransfer();
        dt.setData("text/plain", text);
        composer.dispatchEvent(
          new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt })
        );
      } catch (_err) {
        return false;
      }
    }
    return (composer.innerText || "").trim().length > 0;
  }

  const panel = document.createElement("aside");
  panel.id = ROOT_ID;

  const header = document.createElement("div");
  header.className = "dg-header";
  const brandWrap = document.createElement("div");
  brandWrap.className = "dg-brand";
  const brandTitle = document.createElement("strong");
  brandTitle.textContent = "DraftGuard";
  const waitingBadge = document.createElement("span");
  waitingBadge.className = "dg-pill dg-pill-muted";
  const statusBadge = document.createElement("span");
  statusBadge.className = "dg-pill dg-pill-safe";
  brandWrap.append(brandTitle, waitingBadge, statusBadge);

  const collapseBtn = document.createElement("button");
  collapseBtn.type = "button";
  collapseBtn.className = "dg-icon-btn";
  collapseBtn.textContent = "—";
  collapseBtn.setAttribute("aria-label", "Toggle panel");
  header.append(brandWrap, collapseBtn);

  const body = document.createElement("div");
  body.className = "dg-body";

  // 1-Click CRM status row
  const crmRow = document.createElement("div");
  crmRow.className = "dg-crm-row";
  const crmButtons = {};
  ["needs_quote", "follow_up", "waiting_payment", "done"].forEach((stKey) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "dg-crm-btn";
    b.dataset.status = stKey;
    b.addEventListener("click", async () => {
      const chat = readActiveChat();
      if (!chat || !chat.contactName) {
        statusLine.textContent = T().noChat;
        return;
      }
      const res = await sendMsg({
        type: "dg_crm_set",
        contactName: chat.contactName,
        status: stKey,
      });
      if (res && res.ok && res.settings) {
        state.activeCrmStatus = stKey;
        state.pendingCount = res.settings.crmPendingCount || 0;
        syncCrmButtons();
        statusLine.textContent = T().crmSaved(T().crmStatuses[stKey]);
      } else if (res && res.error === "pro_required_crm_limit") {
        setStatusBadge("PRO", "warn");
        statusLine.textContent = T().proCrm;
      }
    });
    crmButtons[stKey] = b;
    crmRow.appendChild(b);
  });

  const toneRow = document.createElement("div");
  toneRow.className = "dg-tones";
  const toneButtons = {};
  ["natural", "short", "polite", "executive", "warm_support"].forEach((key) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "dg-tone-btn";
    b.dataset.tone = key;
    b.addEventListener("click", () => {
      state.tone = key;
      syncToneButtons();
    });
    toneButtons[key] = b;
    toneRow.appendChild(b);
  });

  // KB manual selector / auto-match dropdown
  const kbSelect = document.createElement("select");
  kbSelect.className = "dg-kb-select";

  const noteRow = document.createElement("div");
  noteRow.className = "dg-note-row";
  const noteInput = document.createElement("input");
  noteInput.type = "text";
  noteInput.className = "dg-note-input";
  const noteSaveBtn = document.createElement("button");
  noteSaveBtn.type = "button";
  noteSaveBtn.className = "dg-btn dg-btn-sec dg-btn-sm";
  noteRow.append(noteInput, noteSaveBtn);

  const kbPreview = document.createElement("div");
  kbPreview.className = "dg-kb-preview";
  kbPreview.style.display = "none";

  const statusLine = document.createElement("div");
  statusLine.className = "dg-status";

  const draftArea = document.createElement("textarea");
  draftArea.className = "dg-draft";
  draftArea.rows = 3;

  const actions = document.createElement("div");
  actions.className = "dg-actions";
  const genBtn = document.createElement("button");
  genBtn.type = "button";
  genBtn.className = "dg-btn dg-btn-primary";
  const insertBtn = document.createElement("button");
  insertBtn.type = "button";
  insertBtn.className = "dg-btn dg-btn-emerald";
  insertBtn.disabled = true;
  const dismissBtn = document.createElement("button");
  dismissBtn.type = "button";
  dismissBtn.className = "dg-btn dg-btn-sec";
  actions.append(genBtn, insertBtn, dismissBtn);

  const footer = document.createElement("div");
  footer.className = "dg-footer";

  body.append(crmRow, toneRow, kbSelect, noteRow, kbPreview, statusLine, draftArea, actions, footer);
  panel.append(header, body);
  document.body.appendChild(panel);

  function setStatusBadge(label, kind) {
    statusBadge.textContent = label;
    statusBadge.className = "dg-pill dg-pill-" + kind;
  }

  function syncToneButtons() {
    const tr = T();
    Object.entries(toneButtons).forEach(([key, btn]) => {
      btn.textContent = tr.toneNames[key];
      btn.classList.toggle("active", state.tone === key);
    });
  }

  function syncCrmButtons() {
    const tr = T();
    waitingBadge.textContent = tr.crmWaiting(state.pendingCount);
    Object.entries(crmButtons).forEach(([key, btn]) => {
      btn.textContent = tr.crmStatuses[key];
      btn.classList.toggle("active", state.activeCrmStatus === key);
    });
  }

  function syncKbSelect() {
    const prev = kbSelect.value || "auto";
    kbSelect.textContent = "";
    const autoOpt = document.createElement("option");
    autoOpt.value = "auto";
    autoOpt.textContent = T().kbAuto;
    kbSelect.appendChild(autoOpt);
    for (const sn of state.kbSnippets) {
      const opt = document.createElement("option");
      opt.value = sn.id;
      opt.textContent = "KB: " + sn.title;
      kbSelect.appendChild(opt);
    }
    if (Array.from(kbSelect.options).some((o) => o.value === prev)) {
      kbSelect.value = prev;
    }
  }

  function applyLabels() {
    const tr = T();
    brandTitle.textContent = tr.brand;
    noteInput.placeholder = tr.toneNotePh;
    noteSaveBtn.textContent = tr.saveNote;
    draftArea.placeholder = tr.draftPh;
    genBtn.textContent = state.busy ? tr.generating : tr.generateBtn;
    insertBtn.textContent = tr.insertBtn;
    dismissBtn.textContent = tr.dismissBtn;
    footer.textContent = tr.footer;
    syncToneButtons();
    syncCrmButtons();
    syncKbSelect();
  }

  async function syncSettings() {
    const chat = readActiveChat();
    const cName = chat ? chat.contactName : "";
    const res = await sendMsg({ type: "dg_get_settings", contactName: cName });
    if (res && res.ok && res.settings) {
      state.lang = res.settings.lang === "tr" ? "tr" : "en";
      state.proUnlocked = Boolean(res.settings.proUnlocked);
      state.pendingCount = Number(res.settings.crmPendingCount || 0);
      state.kbSnippets = Array.isArray(res.settings.kbSnippets) ? res.settings.kbSnippets : [];
      if (cName !== state.activeContact) {
        state.activeContact = cName;
        noteInput.value = res.contactNote || "";
        state.activeCrmStatus = res.crmLead ? res.crmLead.status : "";
      } else if (res.crmLead) {
        state.activeCrmStatus = res.crmLead.status;
      }
      applyLabels();
    }
  }

  collapseBtn.addEventListener("click", () => {
    state.collapsed = !state.collapsed;
    body.style.display = state.collapsed ? "none" : "flex";
    collapseBtn.textContent = state.collapsed ? "+" : "—";
  });

  noteSaveBtn.addEventListener("click", async () => {
    const chat = readActiveChat();
    if (!chat || !chat.contactName) {
      statusLine.textContent = T().noChat;
      return;
    }
    const res = await sendMsg({
      type: "dg_save_contact_note",
      contactName: chat.contactName,
      note: noteInput.value,
    });
    if (res && res.ok) {
      statusLine.textContent = T().noteSaved;
    } else if (res && res.error === "pro_required_notes_limit") {
      setStatusBadge("PRO", "warn");
      statusLine.textContent = T().proNotes;
    }
  });

  genBtn.addEventListener("click", async () => {
    if (state.busy) return;
    await syncSettings();
    const chat = readActiveChat();
    if (!chat || !chat.contactName || !chat.messages.length) {
      setStatusBadge(T().safe, "safe");
      statusLine.textContent = T().noChat;
      return;
    }
    state.busy = true;
    genBtn.disabled = true;
    kbPreview.style.display = "none";
    applyLabels();
    try {
      const res = await sendMsg({
        type: "dg_generate_draft",
        chat,
        tonePreset: state.tone,
        selectedSnippetId: kbSelect.value || "auto",
      });
      if (!res || !res.ok) {
        setStatusBadge(T().error, "danger");
        if (res && res.error === "pro_required_provider") statusLine.textContent = T().proProv;
        else if (res && res.error === "pro_required_tone") statusLine.textContent = T().proTone;
        else statusLine.textContent = (res && res.error) || "Error";
        return;
      }
      if (res.action === "skip") {
        if (res.reason === "group_skipped") {
          setStatusBadge(T().group, "warn");
          statusLine.textContent = T().groupSkipped;
        } else if (res.reason === "last_sender_me") {
          setStatusBadge(T().safe, "safe");
          statusLine.textContent = T().lastMe;
        } else {
          statusLine.textContent = T().noChat;
        }
        return;
      }
      if (res.action === "escalate") {
        draftArea.value = "";
        insertBtn.disabled = true;
        if (res.reason === "needs_person") {
          setStatusBadge(T().needsPerson, "danger");
          statusLine.textContent = T().needsPersonLine;
          return;
        }
        setStatusBadge(T().escalation, "danger");
        statusLine.textContent = T().escalated(res.matchedTriggers || ["sensitive"]);
        return;
      }
      if (Array.isArray(res.matchedSnippets) && res.matchedSnippets.length > 0) {
        kbPreview.textContent = T().kbGrounded(res.matchedSnippets.map((s) => s.title));
        kbPreview.style.display = "block";
      }
      draftArea.value = res.draft || "";
      insertBtn.disabled = !draftArea.value.trim();
      if (res.action === "draft_redacted") {
        setStatusBadge(T().escalation, "warn");
        statusLine.textContent = T().redacted(res.redactions || []);
      } else {
        setStatusBadge(T().safe, "safe");
        statusLine.textContent = "[" + (res.provider || "demo") + "] ✓";
      }
    } finally {
      state.busy = false;
      genBtn.disabled = false;
      applyLabels();
    }
  });

  insertBtn.addEventListener("click", () => {
    const text = draftArea.value.trim();
    if (!text) return;
    const ok = insertIntoComposer(text);
    statusLine.textContent = ok ? T().insertedOk : T().insertFail;
  });

  dismissBtn.addEventListener("click", () => {
    draftArea.value = "";
    kbPreview.style.display = "none";
    insertBtn.disabled = true;
    statusLine.textContent = "";
    setStatusBadge(T().safe, "safe");
  });

  draftArea.addEventListener("input", () => {
    insertBtn.disabled = !draftArea.value.trim();
  });

  chrome.storage.onChanged.addListener(() => {
    syncSettings();
  });

  setStatusBadge("SAFE", "safe");
  applyLabels();
  syncSettings();
})();
