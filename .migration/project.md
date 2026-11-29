# project

2026-11-30 — whole-project Radix → Base UI migration plus visual refresh. Verdict: complete, typecheck and production build pass.

## Changed

- `components.json`: style `radix-nova` → `base-nova`. The base is derived from style by the CLI.
- `bun add @base-ui/react` (1.9.0) installed alongside Radix; `bun remove radix-ui` after the last wrapper was converted. Lockfile updated.
- All 20 Radix UI wrappers replaced one-by-one with the current base-nova registry variants via `shadcn add --overwrite`: avatar, badge, breadcrumb, button, button-group, checkbox, dialog, dropdown-menu, item, label, progress, scroll-area, select, separator, sheet, sidebar, tabs, toggle, toggle-group, tooltip.
- Consumer sweep: every `asChild` → `render` (with `nativeButton={false}` where the rendered element is a Next.js `Link`), `data-state=open` → `data-popup-open`, and ToggleGroup value wrapped in an array. No other Radix-only call-site props were in use.
- `components/ui/accordion.tsx` added (base-nova) and the report page's `<details>` list replaced with an Accordion.
- Visual refresh: `app/globals.css` palette moved to a deeper ink slate / brighter amber, radius 0.625rem, severity tokens re-tuned; Badge gained semantic `critical/high/medium/low/unknown` variants; dashboard, scan history, new-scan form, report page, landing page, terminal preview and header/sidebar recomposed with Card, Badge, FieldGroup, InputGroup, ToggleGroup, Empty, Spinner and data-icon conventions.
- Leftover scan: `grep -rn "radix-ui|@radix-ui" components/ui app components` returns no matches.

## Left alone

cmdk, vaul/drawer, sonner, recharts and better-auth are not Radix primitives and were not migrated. Fonts remain IBM Plex Sans Thai + IBM Plex Mono so Thai text keeps its glyph coverage; no preset was applied because it would have replaced them.

## Behavior changes

- Base UI tabs are manual-activation by default (arrow keys move focus, Enter/Space activates) versus Radix automatic activation. Flagged, not patched.
- Menu items now use onClick/closeOnClick; regular items still close on click.
- Tooltip hover timing follows Base UI defaults rather than Radix delayDuration/skipDelayDuration.
- See per-component reports for details.

## Verify

- Baseline `bun run typecheck` was clean before any dependency change.
- Final `bun run typecheck` clean; `bun run build` succeeds (all routes compiled).
- Runtime smoke test: `next start`, GET / → 200 with refreshed landing copy, GET /dashboard → 307 redirect to / for signed-out users. No browser tool was available, so interactive QA still needs a human pass.

0 wrappers remain on Radix.
