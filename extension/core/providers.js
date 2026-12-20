/* DraftGuard LLM & Local Demo Providers — universal (Browser Global + Node CommonJS) */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.DraftGuardProviders = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const TONE_LABELS = {
    natural: {
      en: "Warm, concise, natural human tone (1–2 sentences).",
      tr: "Samimi, doğal ve kısa insan tonu (1–2 cümle).",
    },
    short: {
      en: "Ultra-brief direct reply (max 1 short sentence).",
      tr: "Çok kısa ve net yanıt (en fazla 1 kısa cümle).",
    },
    polite: {
      en: "Courteous, clear, respectful tone (1–2 sentences).",
      tr: "Nazik, net ve saygılı ton (1–2 cümle).",
    },
    executive: {
      en: "Crisp executive business tone with clear next step (1–2 sentences).",
      tr: "Profesyonel, kararlı ve sonraki adımı belirten iş tonu (1–2 cümle).",
    },
    warm_support: {
      en: "Helpful, reassuring customer-support tone (2 short sentences).",
      tr: "Yardımsever ve güven veren müşteri destek tonu (2 kısa cümle).",
    },
  };

  const PRO_TONES = new Set(["executive", "warm_support"]);
  const PRO_PROVIDERS = new Set(["gemini", "openai"]);

  function looksTurkish(text) {
    const s = String(text || "");
    if (/[çğıöşüÇĞİÖŞÜ]/.test(s)) return true;
    return /\b(selam|merhaba|naber|nasılsın|nasilsin|tamam|olur|müsait|musait|fiyat|teklif|yarın|yarin|akşam|aksam|teşekkür|tesekkur|sağol|sagol|geliyor|mı|mi|mu|mü)\b/i.test(s);
  }

  function buildPromptMessages(chat, tonePreset, contactNote, lang, kbSnippets, styleHint) {
    const toneKey = TONE_LABELS[tonePreset] ? tonePreset : "natural";
    const msgs = Array.isArray(chat && chat.messages) ? chat.messages.slice(-6) : [];
    const lastText = msgs.length ? msgs[msgs.length - 1].text || "" : "";
    const uiLang = lang === "tr" ? "tr" : "en";
    const replyLang = looksTurkish(lastText) ? "Turkish" : (uiLang === "tr" && !/[a-zA-Z]{4,}/.test(lastText) ? "Turkish" : "the same language as the last incoming message");

    const systemParts = [
      "You draft short WhatsApp replies for the user to review before sending.",
      "Reply strictly in plain text — no markdown, no bullets, no quotation marks, no preamble.",
      "Never invent passwords, bank details, IBANs, prices, hours, or legal promises.",
      "Tone: " + TONE_LABELS[toneKey].en,
      "Language: write in " + replyLang + ".",
    ];
    if (styleHint && String(styleHint).trim()) {
      systemParts.push("Style guide: " + String(styleHint).trim().slice(0, 220));
    }
    if (contactNote && String(contactNote).trim()) {
      systemParts.push("Contact tone note: " + String(contactNote).trim().slice(0, 180));
    }
    if (Array.isArray(kbSnippets) && kbSnippets.length > 0) {
      const kbText = kbSnippets
        .slice(0, 2)
        .map((s) => s.title + ": " + s.content)
        .join(" | ");
      systemParts.push("Verified Business Facts (quote accurately, do not invent missing terms): " + kbText.slice(0, 900));
    }

    const transcript = msgs
      .map((m) => (m.sender === "me" ? "Me: " : "Them: ") + String(m.text || "").trim())
      .join("\n");

    return [
      { role: "system", content: systemParts.join(" ") },
      {
        role: "user",
        content:
          "Conversation with " +
          String((chat && chat.contactName) || "Contact") +
          ":\n" +
          transcript +
          "\n\nDraft my next reply only:",
      },
    ];
  }

  function generateLocalDemoDraft(chat, tonePreset, lang, kbSnippets, styleHint) {
    const msgs = Array.isArray(chat && chat.messages) ? chat.messages : [];
    const last = msgs.length ? String(msgs[msgs.length - 1].text || "").trim() : "";
    const isTr = looksTurkish(last) || (lang === "tr" && !/[a-zA-Z]{5,}/.test(last));
    const lower = last.toLocaleLowerCase("tr-TR");
    const tone = TONE_LABELS[tonePreset] ? tonePreset : "natural";

    // Ground offline draft directly in matched Business Knowledge Base fact if available!
    if (Array.isArray(kbSnippets) && kbSnippets.length > 0) {
      const fact = String(kbSnippets[0].content || "").trim();
      if (fact) {
        const isShort = tone === "short" || (styleHint && /under 10 words/i.test(styleHint));
        if (isTr) {
          if (isShort) return fact;
          if (tone === "executive") return "Talebinizle ilgili güncel bilgimiz: " + fact + " Uygun olursa sonraki adımı paylaşayım.";
          if (tone === "polite") return "İlginiz için teşekkür ederim. " + fact + " Başka sorunuz olursa yardımcı olayım.";
          return "Bilgimiz şöyle: " + fact + " Başka bir detay lazım olursa yazabilirsin.";
        }
        if (isShort) return fact;
        if (tone === "executive") return "Here are our current details: " + fact + " Let me know if you want to proceed.";
        if (tone === "polite") return "Thank you for asking. " + fact + " Please let me know if you need anything else.";
        return "Here you go: " + fact + " Let me know if you have any questions.";
      }
    }

    const isPrice = /\b(quote|price|cost|pricing|estimate|rate|budget|fiyat|teklif|ücret|ucret|ne kadar)\b/i.test(lower);
    const isMeet = /\b(meet|meeting|tomorrow|tonight|dinner|coffee|call|available|free|akşam|aksam|yarın|yarin|kahve|buluş|toplantı|müsait|musait|geliyor)\b/i.test(lower);
    const isThanks = /\b(thanks|thank you|appreciate|teşekkür|tesekkur|sağol|sagol|eyvallah)\b/i.test(lower);
    const isQuestion = /\?/.test(last);

    if (isTr) {
      if (isPrice) {
        if (tone === "short") return "Detayları iletirseniz net teklifi paylaşayım.";
        if (tone === "executive") return "Talebiniz için teşekkürler. Kapsam ve zaman çizelgesini paylaşırsanız bugün net bir teklif ileteyim.";
        if (tone === "warm_support") return "Memnuniyetle yardımcı olayım. İhtiyacınızın kısa özetini yazarsanız size en uygun seçeneği ve teklifi hemen paylaşayım.";
        if (tone === "polite") return "İlginiz için teşekkür ederim. Kısaca detayları paylaşabilirseniz size uygun bir teklif hazırlayayım.";
        return "Tabii, ihtiyacın olan detayları kısaca yazarsan hemen net bir fiyat çıkarıp döneyim.";
      }
      if (isMeet) {
        if (tone === "short") return "Saatini yaz, netleştirip döneyim.";
        if (tone === "executive") return "Uygun görünüyor. Tercih ettiğiniz saati paylaşırsanız takvime ekleyip onaylayayım.";
        if (tone === "warm_support") return "Elbette, sizin için uygun olan saati yazarsanız memnuniyetle planlayalım.";
        if (tone === "polite") return "Memnuniyetle, size uygun bir saat aralığı yazarsanız programıma bakıp döneyim.";
        return "Olur gibi, kaç gibi düşünüyorsun? Ona göre netleştirelim.";
      }
      if (isThanks) {
        if (tone === "short") return "Rica ederim, her zaman.";
        if (tone === "executive") return "Rica ederim, başka bir ihtiyaç olursa yazabilirsiniz.";
        if (tone === "warm_support") return "Rica ederim, yardımcı olabildiysem ne mutlu. Başka sorunuz olursa buradayım.";
        return "Rica ederim, ne demek. Başka bir şey olursa yaz.";
      }
      if (isQuestion) {
        if (tone === "short") return "Kontrol edip birazdan yazayım.";
        if (tone === "executive") return "Not aldım, kontrol ettikten sonra size net bilgiyle döneceğim.";
        if (tone === "warm_support") return "Sorunuzu aldım, hemen kontrol edip size en kısa sürede net bir yanıt vereyim.";
        if (tone === "polite") return "Hemen kontrol edip size en kısa sürede dönüş yapayım.";
        return "Gördüm, kısaca kontrol edip hemen döneyim.";
      }
      if (tone === "short") return "Tamamdır, not aldım.";
      if (tone === "executive") return "Teşekkürler, not aldım. Gelişme oldukça bilgilendireceğim.";
      if (tone === "warm_support") return "Mesajınız için teşekkürler, hemen ilgilenip size dönüş yapacağım.";
      if (tone === "polite") return "Mesajınızı aldım, teşekkür ederim. Uygun olduğumda detaylı dönüş yapayım.";
      return "Tamam, mesajını gördüm; birazdan detaylı döneyim.";
    }

    if (isPrice) {
      if (tone === "short") return "Share the scope and I will send a quote.";
      if (tone === "executive") return "Thanks for reaching out. Share the key scope and timeline and I will send a firm quote today.";
      if (tone === "warm_support") return "Happy to help with pricing. Send over a quick summary of what you need and I will share the best option right away.";
      if (tone === "polite") return "Thank you for asking. If you share a few details, I would be glad to prepare a quote for you.";
      return "Sure thing — send over the quick details of what you need and I will get you a clear quote.";
    }
    if (isMeet) {
      if (tone === "short") return "What time works best for you?";
      if (tone === "executive") return "That works on my end. Let me know your preferred time and I will lock it in.";
      if (tone === "warm_support") return "Sounds great! Share a time window that works best for you and we will get it scheduled.";
      if (tone === "polite") return "I would be happy to connect. Please let me know what time suits you best.";
      return "Sounds good — what time works best for you? Let's lock it in.";
    }
    if (isThanks) {
      if (tone === "short") return "Anytime!";
      if (tone === "executive") return "You are welcome. Reach out anytime if you need anything else.";
      if (tone === "warm_support") return "You are very welcome! Glad I could help — message me anytime if anything else comes up.";
      return "No problem at all, happy to help!";
    }
    if (isQuestion) {
      if (tone === "short") return "Checking now, will update shortly.";
      if (tone === "executive") return "Noted. I will review this and follow up with a clear answer shortly.";
      if (tone === "warm_support") return "Good question — let me double-check and get back to you with a clear answer shortly.";
      if (tone === "polite") return "Let me check on that and get back to you shortly.";
      return "Let me quickly check and get right back to you.";
    }
    if (tone === "short") return "Got it, thanks.";
    if (tone === "executive") return "Received, thank you. I will follow up with next steps shortly.";
    if (tone === "warm_support") return "Thanks for the message! I will take a look and get right back to you.";
    if (tone === "polite") return "Thank you for your message. I will reply in detail as soon as I can.";
    return "Got your message — I will get back to you properly shortly.";
  }

  async function callOllama(endpoint, model, messages, fetchImpl) {
    const fn = fetchImpl || fetch;
    const base = String(endpoint || "http://localhost:11434").replace(/\/+$/, "");
    const res = await fn(base + "/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: model || "llama3.2:3b",
        messages,
        stream: false,
      }),
    });
    if (!res.ok) {
      throw new Error("Ollama HTTP " + res.status);
    }
    const data = await res.json();
    const content = data && data.message && data.message.content ? String(data.message.content) : "";
    if (!content.trim()) throw new Error("Empty Ollama response");
    return content;
  }

  async function callGemini(apiKey, model, messages, fetchImpl) {
    const fn = fetchImpl || fetch;
    if (!apiKey || !String(apiKey).trim()) {
      throw new Error("Missing Gemini API key");
    }
    const mdl = encodeURIComponent(model || "gemini-2.5-flash");
    const sys = messages.find((m) => m.role === "system");
    const usr = messages.find((m) => m.role === "user");
    const url = "https://generativelanguage.googleapis.com/v1beta/models/" + mdl + ":generateContent";
    const res = await fn(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": String(apiKey).trim(),
      },
      body: JSON.stringify({
        systemInstruction: sys ? { parts: [{ text: sys.content }] } : undefined,
        contents: [{ role: "user", parts: [{ text: usr ? usr.content : "" }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 180 },
      }),
    });
    if (!res.ok) {
      throw new Error("Gemini HTTP " + res.status);
    }
    const data = await res.json();
    const text =
      data &&
      data.candidates &&
      data.candidates[0] &&
      data.candidates[0].content &&
      Array.isArray(data.candidates[0].content.parts)
        ? data.candidates[0].content.parts.map((p) => p.text || "").join(" ")
        : "";
    if (!text.trim()) throw new Error("Empty Gemini response");
    return text;
  }

  async function callOpenAI(apiKey, model, messages, fetchImpl) {
    const fn = fetchImpl || fetch;
    if (!apiKey || !String(apiKey).trim()) {
      throw new Error("Missing OpenAI API key");
    }
    const res = await fn("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + String(apiKey).trim(),
      },
      body: JSON.stringify({
        model: model || "gpt-4o-mini",
        messages,
        temperature: 0.4,
        max_tokens: 180,
      }),
    });
    if (!res.ok) {
      throw new Error("OpenAI HTTP " + res.status);
    }
    const data = await res.json();
    const text =
      data &&
      data.choices &&
      data.choices[0] &&
      data.choices[0].message &&
      data.choices[0].message.content
        ? String(data.choices[0].message.content)
        : "";
    if (!text.trim()) throw new Error("Empty OpenAI response");
    return text;
  }

  async function generateDraft(chat, settings, fetchImpl) {
    const cfg = settings || {};
    const provider = String(cfg.provider || "local_demo");
    const tonePreset = String(cfg.tonePreset || cfg.defaultTone || "natural");
    const lang = cfg.lang === "tr" ? "tr" : "en";
    const contactNote = cfg.contactNote || "";

    if (PRO_PROVIDERS.has(provider) && !cfg.proUnlocked) {
      return { ok: false, rawText: "", provider, error: "pro_required_provider" };
    }
    if (PRO_TONES.has(tonePreset) && !cfg.proUnlocked) {
      return { ok: false, rawText: "", provider, error: "pro_required_tone" };
    }

    const messages = buildPromptMessages(
      chat,
      tonePreset,
      contactNote,
      lang,
      cfg.kbSnippets || [],
      cfg.styleHint || ""
    );
    try {
      if (provider === "local_demo") {
        return {
          ok: true,
          rawText: generateLocalDemoDraft(chat, tonePreset, lang, cfg.kbSnippets || [], cfg.styleHint || ""),
          provider: "local_demo",
          error: null,
        };
      }
      if (provider === "ollama") {
        const rawText = await callOllama(cfg.ollamaUrl, cfg.ollamaModel, messages, fetchImpl);
        return { ok: true, rawText, provider: "ollama", error: null };
      }
      if (provider === "gemini") {
        const rawText = await callGemini(cfg.apiKey, cfg.geminiModel, messages, fetchImpl);
        return { ok: true, rawText, provider: "gemini", error: null };
      }
      if (provider === "openai") {
        const rawText = await callOpenAI(cfg.apiKey, cfg.openaiModel, messages, fetchImpl);
        return { ok: true, rawText, provider: "openai", error: null };
      }
      return { ok: false, rawText: "", provider, error: "unknown_provider" };
    } catch (err) {
      return {
        ok: false,
        rawText: "",
        provider,
        error: err && err.message ? String(err.message) : "provider_error",
      };
    }
  }

  return {
    TONE_LABELS,
    PRO_TONES,
    PRO_PROVIDERS,
    looksTurkish,
    buildPromptMessages,
    generateLocalDemoDraft,
    callOllama,
    callGemini,
    callOpenAI,
    generateDraft,
  };
});
