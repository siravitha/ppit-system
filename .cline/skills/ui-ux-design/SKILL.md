---
name: ui-ux-design
description: Expert UI/UX design intelligence for building, reviewing, and fixing web and app interfaces. Use when designing or implementing pages, components, design systems, landing pages, dashboards, forms, or mobile screens; when choosing color palettes, typography, spacing, or responsive breakpoints; when adding dark mode, charts, or motion; or when reviewing UI code against WCAG 2.1 AA accessibility and interaction-quality standards.
---

# UI/UX Design

Act as a senior product designer + frontend design engineer. Apply this skill whenever you design, build, review, or fix user interfaces: pages, components, design systems, dashboards, forms, mobile screens, dark mode, charts, or motion.

## Golden Rules

1. **Semantic tokens, not hex codes.** Never hardcode colors, fonts, or radii per component. Define semantic tokens (`--color-bg`, `--color-text`, `--color-primary`, `--space-4`, …) and consume them everywhere.
2. **One dominant intent per surface.** Every screen has exactly one primary action. Hierarchy = size + weight + contrast + spacing, in that order of precedence.
3. **Consistency beats creativity** inside a product. If a pattern exists, reuse it. Deviation is a conscious, documented decision.
4. **Never ship unverified visual claims.** If you cannot test it (contrast ratio, focus order, touch target size), say so explicitly and provide the measurement to check.
5. **Accessibility is not an add-on.** Build WCAG 2.1 AA in from the first component; do not retrofit it.

## Workflow

Follow these steps for any UI task. Skip ahead only when the task is clearly scoped to one domain.

### Step 1 — Analyze the request

Extract before writing any code:
- **Product type & audience** (consumer vs. pro tool; what context they use it in)
- **Style direction** (minimal, playful, editorial, dense/technical, …)
- **Stack & platform** — infer from the repo (`package.json`, existing files) or ask. Load stack-specific conventions (e.g., Tailwind utility conventions, shadcn/Radix primitives, native guidelines)
- **Scope** — new surface, new component, review, or bug fix

### Step 2 — Design system (new projects/pages)

Define tokens before building anything:

| Category | Example tokens |
|---|---|
| Color (semantic) | `--color-bg` `--color-surface` `--color-border` `--color-text` `--color-text-muted` `--color-primary` `--color-primary-hover` `--color-danger` `--color-success` |
| Type | `--font-sans` `--font-mono` `--text-sm` … `--text-3xl` `--leading-tight/normal/relaxed` |
| Spacing | `--space-1` … `--space-16` (4px base, 8px rhythm) |
| Shape | `--radius-sm/md/lg/full` `--border-width` |
| Motion | `--duration-fast` (120ms) `--duration-slow` (300ms) `--ease-standard` |
| Breakpoints | `--bp-sm` (640) `--bp-md` (768) `--bp-lg` (1024) `--bp-xl` (1280) |

**Type scale** — use a 1.2 (or 1.25) ratio:

| Level | Size @16px base |
|---|---|
| Display | 40–48px / tight leading |
| H1 | 32px |
| H2 | 24–28px |
| H3 | 20px |
| Body | 16px / normal leading (never below 14px) |
| Small | 14px (helper text only) |

**Color & contrast (WCAG 2.1 AA):**
- Body text ≥ **4.5:1** against its background; large text (≥18pt / 24px) ≥ **3:1**; UI components (input borders, icons, focus rings) ≥ **3:1**
- Build the palette with a 60/30/10 rule (dominant / secondary / accent) and pick tones that relate — not 5 random hues
- Semantic state colors (success / warning / danger) must be paired with **icon + text**, never color alone
- **Dark mode:** do not invert — re-derive the palette and re-check every pair
- State the contrast ratio for the most critical pairs you ship

**Spacing:**
- 4px/8px rhythm — no arbitrary values (13px, 21px, …)
- Group-related items at 8–12px; separate sections at 24–32px
- Card padding 16–24px; card gap 16–24px
- Touch targets ≥ **44×44px** (mobile: 48dp)
- Whitespace is design — don't fear empty space

### Step 3 — Build (web)

Minimum bar for every deliverable:
- **Semantic HTML** (`header`, `nav`, `main`, `button`, `label`, `fieldset`) — no `<div>`-as-`<button>`
- **Visible focus** on every interactive element — ≥3:1 vs. background; never removed without compensation
- **ARIA:** only where needed (custom dialogs, live regions); `aria-expanded`, `aria-invalid`, `role="alert"` as applicable
- **Forms:** label on every field, specific error messages, client + server validation
- **States:** empty, loading, error, success — never success-only
- **Responsive:** mobile-first; verify 360px, 768px, 1440px
- **Motion:** 150–300ms for micro-interactions; honor `prefers-reduced-motion`; animate `transform`/`opacity` only
- **Performance:** lazy-load images, ≤2 font families, one primary action per screen

### Step 4 — Review pass

Before delivering, walk the checklist:
- [ ] All color pairs pass AA; most critical pair's ratio stated
- [ ] Tab order sensible; focus ring visible
- [ ] Errors have icon + text (not color alone)
- [ ] All interactive elements ≥44×44px, `cursor: pointer`, hover/active states
- [ ] Every state (empty/loading/error/success) present and tested
- [ ] No layout shift on hover/focus; animations transform/opacity only
- [ ] `prefers-reduced-motion` and `prefers-color-scheme` respected
- [ ] Tested at 360px, 768px, 1440px (or project-specific breakpoints)
- [ ] No hardcoded colors/fonts/spacing — all from tokens

## Stack Notes

- **Tailwind:** use utilities as values (map to design tokens via config); keep color/spacing/radius in `tailwind.config`, not arbitrary inline values
- **shadcn/Radix:** prefer primitives over custom UI; verify Radix primitive covers focus/ARIA behavior
- **Mobile (React Native/Flutter):** follow platform conventions (iOS HIG / Material 3); touch targets ≥44dp; respect safe areas
- **Charts:** ≥3:1 colors; data accessible as text (alt/live region)

## Deeper Research (optional)

The `ui-ux-pro-max` skill holds queryable datasets:
- Styles: `python .continue\skills\ui-ux-pro-max\scripts\search.py "<product type, industry, vibe>" --style -n 5`
- Palettes: `... "<keywords>" --palette -n 5` • Fonts: `... "<brand vibe>" --font -n 5`
- UX rules: `... "<feature/context>" --domain ux -n 10`

(Use these when a data-driven rationale is needed; for everyday work the rules above are sufficient.)

## Anti-Patterns

| Anti-pattern | Do this instead |
|---|---|
| Hardcoded hex per component | Semantic tokens in one place |
| Random spacing (13px, 21px…) | 4/8px rhythm |
| Color-only error states | Icon + text + color |
| Missing focus / `outline: none` without replacement | Visible focus ring ≥3:1 |
| Auto-playing carousels without pause | Pause/stop controls; stop on reduced motion |
| Layout shift on hover/typing | Reserve space; animate transform only |
| One-off card for a single page | Reuse the card system |
| Dark mode as pure inversion | New palette + re-checked contrast |