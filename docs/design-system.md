# Chillow Design System (CDS) v1.0

CDS is the shared visual and interaction language for Chillow. It is a foundation, not a requirement to make every surface look identical: owner operations, guest ordering, kitchen, waitstaff, and accommodation workflows may use different information densities while sharing the same semantic tokens and accessible interaction rules.

## Principles

- Clarity over decoration; an owner should understand business state within five seconds.
- Preserve existing hospitality workflows, permissions, tenant boundaries, and backend authority.
- Prefer shared primitives and semantic tokens over page-specific styling.
- Make responsive behavior, keyboard access, focus visibility, and reduced motion defaults.
- Use progressive disclosure for dense operational information.

### Information tooltips / progressive disclosure

Use the shared `MetricInfoTooltip` beside a KPI label only when a metric has a non-obvious calculation, inclusion/exclusion rule, or Chillow-specific meaning. Keep obvious metrics such as Orders, Customers, Reservations, Staff, Total Feedback, and Active Orders simple. Do not hide errors, warnings, action-required information, empty-state guidance, setup instructions, permission restrictions, or operational alerts in a tooltip. Tooltip copy should be one concise sentence and work with keyboard focus and touch as well as hover.

The governing rule is: visible text communicates current state, context, or an
available action; tooltips provide definitions, calculations, or concise
clarification on demand. Do not remove useful interpretation such as how a
table is ranked, and do not use tooltips for empty states or operational
guidance.

Metric cards show the value and actionable business context. Definitions,
calculations, and eligibility rules belong in optional tooltips; obvious
metrics do not need explanatory text or an information icon.

## Foundations

The active source of truth is `app/globals.css`, with Tailwind v4 mappings in its `@theme` block. `Plus Jakarta Sans` is loaded by `app/layout.tsx` as `--font-product-sans` and is the product font.

### Typography

Use the semantic classes below where a matching shared component does not already provide the role:

| Role | Size / line height | Weight |
| --- | --- | --- |
| Page title | 24px / 32px | 700 |
| Page description | 14px / 20px | 400 |
| Section heading | 18px / 26px | 700 |
| Card heading | 16px / 24px | 600 |
| KPI value | 24–28px / 32px | 700 |
| KPI label | 14px / 20px | 500 |
| Supporting text, timestamp | 12px / 18px | 400 |
| Buttons, form labels | 14px / 20px | 600 / 500 |
| Status badges | 12px / 16px | 600 |

Available helpers include `cds-page-title`, `cds-page-description`, `cds-section-heading`, `cds-card-heading`, `cds-kpi-value`, `cds-kpi-label`, `cds-supporting-text`, and `cds-tabular`. Avoid `font-black` for semantic text; retain it only where an existing dense operational surface has a documented reason.

### Colour

Existing Chillow warm-neutral and orange brand tokens remain authoritative: `background`, `foreground`, `card`, `primary`, `secondary`, `muted`, `accent`, `border`, `input`, `ring`, and chart tokens. CDS adds semantic roles for `success`, `warning`, `info`, `disabled`, `selected`, `hover`, and `active`, each with light/dark foreground variants. Use semantic roles for meaning; do not substitute arbitrary red/green/blue values when a token applies.

### Spacing, shape, and elevation

Use the existing Tailwind 4px spacing scale. Preferred rhythm is 4, 8, 12, 16, 20, 24, 32, 40, 48, and 64px. Use `rounded-md` (~6px), `rounded-lg` (~8px), `rounded-xl` (~12px), `rounded-2xl` (~16px), and `rounded-full` for pills. `shadow-card` and `shadow-popover` are the approved restrained elevation levels. Avoid arbitrary shadows and radii unless a surface has an explicit interaction or platform constraint.

## Component standards

Reuse existing shared primitives before adding a component: `Button`, `Input`, `Popover`, `Select`, `PageHeader`, `Skeleton`, `ErrorState`, dialogs, sheets, tabs, and dashboard primitives. Extend variants when a genuine shared behavior is missing; do not create page-local copies of an existing pattern.

- Buttons use the shared `Button` variants and have visible focus, disabled state, and reduced-motion behavior.
- Page headers use `PageHeader`; title and description roles are semantic and consistent.
- Forms use explicit labels, validation text, and keyboard-operable controls.
- Tables must preserve readable headers, row focus/interaction, and mobile overflow or an intentional mobile alternative.
- Status must not rely on color alone; pair color with text or an icon/shape.
- Loading, empty, error, and success states should explain what happened and what the user can do next.
- Realtime updates must communicate connected, reconnecting, and disconnected states without blocking existing workflows.

## Responsive and accessibility rules

Use existing Tailwind breakpoints. Keep page gutters and card gaps on the spacing scale, allow filter bars to scroll or wrap on narrow screens, and maintain touch targets of at least 44px for primary interactive controls. Use semantic HTML, labels, `aria-pressed` for selectable controls, `role="alert"` for validation/errors, `:focus-visible` styles, and `motion-reduce` variants. Validate WCAG 2.2 AA contrast and browser zoom/text scaling for new shared components.

## Approved usage example

```tsx
<PageHeader title="Orders" description="Review current and completed orders." />
<section className="rounded-xl border border-border bg-card p-4 shadow-card">
  <h2 className="cds-card-heading">Today&apos;s activity</h2>
  <p className="cds-supporting-text text-muted-foreground">Updated just now</p>
</section>
```

## Anti-patterns

- Do not add a second token file, CSS framework, or duplicate component library.
- Do not hardcode brand colors, arbitrary font weights, or one-off interaction states when a CDS token exists.
- Do not redesign guest, kitchen, waitstaff, or hotel workflows solely to make their layouts identical.
- Do not change backend contracts, permissions, tenant isolation, or business logic for visual consistency.
- Do not use mock data to demonstrate a visual state.

## Extending CDS

Add a token or component only when the need is shared by at least two surfaces or represents a real semantic role. Preserve backward-compatible component APIs, document intentional deviations here, and add focused accessibility/regression coverage. Future adoption should proceed through the owner portal first, then be evaluated separately for guest-facing, kitchen, waitstaff, cashier, and accommodation surfaces.

## Migration roadmap

1. Owner portal: adopt `PageHeader`, shared form/table/status primitives, and semantic typography during normal feature work.
2. Operational displays: validate density and contrast for kitchen, waitstaff, cashier, and housekeeping before migration.
3. Guest surfaces: apply shared tokens while preserving their touch-first layouts and business branding.
4. Remove page-local duplication only after focused tests and visual checks confirm behavior is unchanged.

## Owner portal adoption and governance

The first adoption batch covers the owner shell, Dashboard, Orders, Transactions, Customer Feedback, Guests/CRM, Staff, Menu, and Inventory. Their shared headers, KPI cards, tables, semantic status colors, and primary controls should use CDS classes or existing shared primitives.

Reservations remain composed from separate restaurant and hotel operational dashboards because their workflows and density differ. Analytics remains intentionally independent and must continue using `AnalyticsRangeSelector` and its analytics-specific metric components. Dense Staff permission dialogs and Menu item editing sheets may retain local layout details when those details support their multi-step operational workflows, but their typography, colors, focus states, and buttons must still use CDS tokens.

Before extending CDS, perform a browser-rendered check at representative desktop, tablet, and mobile widths in light and dark themes. Verify computed font family, size, weight, line height, contrast, focus visibility, overflow, and touch targets. Record genuine exceptions here instead of silently adding one-off styles.

Practical safeguards:

- Keep `docs/design-system.md` referenced by `AGENTS.md` and review it before frontend changes.
- Add focused source-level regression tests when a shared primitive or owner-wide convention changes.
- Run TypeScript, lint, focused owner tests, and the production build before merging.
- Treat lint warnings as a separate backlog; do not hide them or weaken rules for CDS adoption.
- Do not modify Analytics or non-owner surfaces as part of owner portal migration.

## CDS Guest theming

Guest appearance is an application-level Light/Dark preference. Merchants control identity through Primary, Secondary, Accent, logos, and imagery; Chillow controls structural backgrounds, foregrounds, cards, borders, forms, navigation surfaces, overlays, and neutral states. Merchant `backgroundColor` remains a deprecated compatibility field and must not drive guest structural surfaces. Existing records default safely to Light, while `guestAppearance` persists as `light` or `dark`.

Guest components should consume semantic CDS tokens (`--background`, `--foreground`, `--card`, `--border`, and related tokens) rather than adding component-local dark-mode colors or reintroducing merchant-controlled structural backgrounds. The merchant Primary contrast resolver remains responsible for readable text and icons on branded controls in both appearances.
