# DraftGuard v2.0 for WhatsApp Web

![DraftGuard for WhatsApp Web](screenshot.png)

Open-core, local-first WhatsApp Web reply workspace for solo service sellers, clinics, and freelancers. Built with zero backend servers, zero auto-send, zero telemetry, and full MIT-auditable code.

- **Live Simulator & Product Page:** https://deswear.github.io/draftguard/
- **Privacy Policy:** https://deswear.github.io/draftguard/privacy.html
- **Optional Pro Lifetime ($19 one-time):** https://berkehan8.gumroad.com/l/tlsckc

## What v2.0 Includes
- **Local Business Knowledge Base (`extension/core/kb.js`):** Save prices, hours, address, and booking rules locally; deterministic EN/TR keyword matches ground drafts directly (Free: 3, Pro: unlimited).
- **Follow-Up Queue CRM + JSON Backup (`extension/core/crm.js`):** 1-click `Quote`, `Follow Up`, `Payment`, and `Done` tags with local export/restore (Free: 3, Pro: unlimited; Free imports cap to the 3 most recently updated leads).
- **Sample-Based Style Profile (`extension/core/style.js`):** Analyze 3–10 pasted sent replies plus short/formal/emoji toggles (no DOM scraping).
- **Deterministic Guardrails (`extension/core/guard.js`):** Input/output Luhn card, Turkish ID (TCKN) checksum, ISO 7064 IBAN mod-97 checksum, API key, Bearer token, contextual OTP digit redaction, and EN/TR urgent keyword blockers.
- **CI Network-Allowlist Audit (`tests/v2_workflow.test.mjs`):** Fails if any unexpected host URL, `<all_urls>`, or auto-send code appears.

## Quick Start (2-Minute First Draft)
- **Chrome / Edge / Brave (unpacked):** Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `extension/`.
- **Firefox (temporary):** Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on...**, and select `extension/manifest.json`.
- **First draft:** Open WhatsApp Web, click the DraftGuard panel, keep **Demo** (offline) or connect local **Ollama** (`http://localhost:11434`), open any safe chat, and click generate. You review and click Send.
- **Using Ollama:** Ollama rejects browser extensions with HTTP 403 until you allow them. Quit Ollama, set `OLLAMA_ORIGINS` to `chrome-extension://*,moz-extension://*`, and start it again with `ollama serve`. Commands for Windows, macOS and Linux are in the [local Ollama guide](https://deswear.github.io/draftguard/guides/whatsapp-web-local-ollama.html).
- **Store status:** Chrome Web Store v2.0.0 is published; Firefox AMO availability may vary.

## Limits & Security Model
- **Guardrails reduce accidental leaks; they are not a guarantee.** Regex and checksum checks catch formatted cards, TCKN, ISO 7064 IBANs, contextual OTP digits, and common API/Bearer tokens, but unusual phrasing or obfuscated values can bypass them.
- **Data flow depends on engine choice.** Offline Demo and Ollama running on your own device keep draft-generation data on-device. When you choose **Gemini** or **OpenAI** and generate a draft, the browser sends a prompt containing up to six recent messages, the contact display name, and any included contact notes, business facts or style guidance directly to the selected provider. Provider privacy and data-processing terms apply.
- **Keyword matching, not semantic search.** The Knowledge Base uses deterministic EN/TR keyword matching, not embeddings or vector retrieval.
- **WhatsApp Web DOM fragility.** Meta can change WhatsApp Web selectors without notice. If a selector breaks, DraftGuard fails safe and never presses Send.
- **Human-in-the-loop only.** Zero auto-send, zero background automation, zero analytics.
- **Honor-system open-core licensing.** The MIT code is fully auditable. Optional Gumroad Pro license checks (`api.gumroad.com/v2/licenses/verify`) time out cleanly after 8 seconds when offline and do not phone home after activation.

## Verify & Build Locally
```bash
node --test tests/guard.test.mjs tests/providers.test.mjs tests/v2_workflow.test.mjs
python3 build.py
```

Outputs:
- `dist/draftguard-chrome-mv3.zip`
- `dist/draftguard-firefox.zip`

## License
MIT License — see [LICENSE](LICENSE).
