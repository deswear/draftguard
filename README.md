# DraftGuard v2.0 for WhatsApp Web

![DraftGuard v2.0 Screenshot](screenshot.png)

Open-core, local-first WhatsApp Web reply workspace for solo service sellers, clinics, and freelancers. Built with zero backend servers, zero auto-send, zero telemetry, and full MIT-auditable code.

- **Live Simulator & Product Page:** https://deswear.github.io/draftguard/
- **Privacy Policy:** https://deswear.github.io/draftguard/privacy.html
- **Pro Lifetime Pre-Built Package ($19 one-time):** https://berkehan8.gumroad.com/l/tlsckc

## What v2.0 Includes
- **Local Business Knowledge Base (`extension/core/kb.js`):** Save prices, hours, address, and booking rules locally; matching snippets ground drafts directly.
- **Follow-Up Queue CRM + JSON Backup (`extension/core/crm.js`):** 1-click `Quote`, `Follow Up`, `Payment`, and `Done` tags with local export/restore.
- **Sample-Based Style Profile (`extension/core/style.js`):** Analyze 3–10 pasted sent replies (no brittle DOM scraping).
- **Deterministic Guardrails (`extension/core/guard.js`):** Input/output Luhn card, Turkish ID checksum, IBAN block matching, API key, OTP, and urgent keyword blockers.
- **CI Network-Allowlist Audit (`tests/v2_workflow.test.mjs`):** Fails if any unexpected host URL, `<all_urls>`, or auto-send code appears.

## Verify & Build Locally
```bash
node --test tests/guard.test.mjs tests/providers.test.mjs tests/v2_workflow.test.mjs
python3 build.py
```

## License
MIT License — see [LICENSE](LICENSE).
