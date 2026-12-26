# Revendo

Revendo is a Chrome extension for Vinted sellers: it tracks item costs, real profit per sale, a monthly summary and ready-made replies.

This repository holds the public website **and the full source code**, so anyone can check what the extension does.

- `codigo/extensao/` – the extension exactly as published (Manifest V3, no remote code).
- `codigo/servidor/revendo-license.ts` – the licence server (Supabase Edge Function). Secrets are read from environment variables and are never in this repository.
- `seguranca.html` – what Revendo does and never does: https://raidex81.github.io/revendo-site/seguranca.html

## Permissions

| Permission | Why |
|---|---|
| `storage` | Keep the user's items, replies and licence state in their own browser. |
| Content script on `vinted.*/items/*` | Show the "Save to Revendo" button and, only on click, read that item's title, price and link. |

No login, no password access, no automation on Vinted, no analytics, no tracking.

## Reporting a security issue

Please use the contact email on the Chrome Web Store listing.
