---
name: ppit-ui-design
description: >-
  Use this skill when designing, restyling, polishing, or building frontend pages,
  layouts, tables, forms, cards, navigation, or modals in the PPIT Doc React +
  Tailwind CSS application.
---

# PPIT Doc UI Design Skill

Standardizes visual design, responsive layout, Thai readability, and modern web UX across all pages and modals in `client/src/`.

## Steps

1. **Consult Modern Web Guidance first** before editing CSS, layout, tables, forms, tabs, or dialogs:
   ```powershell
   npx.cmd -y modern-web-guidance@latest search "<2-5 word UI primitive>"
   npx.cmd -y modern-web-guidance@latest retrieve "<guide-id>"
   ```
   Useful IDs already verified for this repo: `dialog`, `responsive-table`, `sortable-table`, `css-layout`, `form-factor-adaptation`, `accessibility`, `tabs`, `navbar`.
2. **Load PPIT Doc design tokens & patterns:**
   Read [Design Tokens & Component Patterns](./references/design-tokens.md) before writing UI markup.
3. **Enforce PPIT Doc UI Guardrails:**
   - **Never trap `position: fixed` modals:** Do NOT apply `transform`, `filter`, or `perspective` with `animation-fill-mode: forwards` on `<main>` or page containers (`animate-page-in` in `client/src/index.css` animates `opacity` only).
   - **Top-aligned modals always:** Every modal overlay MUST use `fixed inset-0 z-50 flex items-start justify-center pt-3 sm:pt-6 overflow-y-auto` so pop-ups always appear pinned near the top of the current viewport, never stranded below fold on tall pages.
   - **Strict domain boundaries:** Keep each page focused strictly on its domain (e.g., `PartnersPage.jsx` displays partner/customer master data only—never mix in contract values or document metrics unless requested).
   - **Thai typography & print safety:** Keep UI in `Plus Jakarta Sans` + `Noto Sans Thai`, reserve `Sarabun` / `TH SarabunPSK` for official A4/envelope print views (`OfficialLetterPrintModal.jsx`), and add `print:hidden` to floating widgets/chrome.
   - **Responsive mobile support:** Wrap wide tables in `overflow-x-auto`, keep tap targets comfortable (`py-2 px-3` minimum), and maintain collapsible desktop sidebar + mobile drawer parity in `App.jsx`.
4. **Verify & Ship:**
   - Build frontend: `npm run build:client`
   - Run isolated test suite: `npm test` (never run tests directly against live DB)
   - When deploying to Production: `npm run deploy`
