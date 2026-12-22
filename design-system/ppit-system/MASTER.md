# PPIT System Design System (MASTER)

Generated using **UI/UX Pro Max** + **PPIT UI Design** (`client/src/index.css`).

## 1. Visual Direction & Palette
- **Style:** Clean Enterprise ERP & Accounting Studio (High-contrast Light Canvas, zero clutter, WCAG AA 4.5:1+ contrast)
- **Canvas & Surfaces:**
  - App Canvas: `#f4f6fa` (`bg-[#f4f6fa] text-slate-900`)
  - Executive Sidebar: `bg-gradient-to-b from-[#0b132b] via-[#111c3a] to-[#0f172a] text-slate-100`
  - Card Surface: `bg-white rounded-2xl border border-slate-200 shadow-xs`
  - Sub-surface / Table Header: `bg-slate-50/80 border-slate-200`
- **Brand & Semantic Accents:**
  - Primary Brand: Indigo `#4f46e5` (`bg-indigo-600 hover:bg-indigo-700 text-white`)
  - Accounting / Document Center Accent: Teal `#0f766e` (`text-teal-700 bg-teal-50 border-teal-200`)
  - Success / Posted / Paid: Emerald (`bg-emerald-50 text-emerald-700 border-emerald-200`)
  - Warning / Pending Approval: Amber (`bg-amber-50 text-amber-700 border-amber-200`)
  - Danger / Void / Delete: Rose (`bg-rose-50 text-rose-700 border-rose-200`)
  - Government vs Private: Sky (`bg-sky-50 text-sky-700`) / Violet (`bg-violet-50 text-violet-700`)

## 2. Typography & Numbers
- **UI Font:** `Plus Jakarta Sans`, `Noto Sans Thai` (smooth Thai diacritics, `leading-relaxed`)
- **A4 Print Font:** `Sarabun` / `TH SarabunPSK` / `Tahoma`
- **Numeric Precision:** `font-mono tabular-nums` right-aligned for all currency, tax, debit/credit, quantities, and document codes.

## 3. Core Layout & Interaction Guardrails
- **Top-Aligned Modals:** All modals use `modal-backdrop-hd` / `fixed inset-0 z-50 flex items-start justify-center pt-3 sm:pt-6 overflow-y-auto` with sticky headers & sticky footers (`saving` lock on submit).
- **Table Density & Overflow:** Wrap tables in `overflow-x-auto` + `PaginationBar` or `overflow-y-auto` inside `card-fit-hd`.
- **KPI Cards:** Left-border color accent (`border-l-4`) + icon + `tabular-nums`.
- **Print Safety:** Hide all navigation, floating widgets, and action chrome with `print:hidden`.
- **Micro-interactions:** `transition duration-150`, `cursor-pointer` on all interactive controls, visible `focus-visible:ring-2` rings.
