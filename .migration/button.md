# button

2026-11-30 — golden pair via CLI — `bunx shadcn@latest add <component> --overwrite` against the current base-nova registry, after flipping `components.json` style to `base-nova`. Local wrappers were stock radix-nova from an older registry version; the visual refresh made the current upstream base-nova variants the new baseline. Consumer call sites were hand-migrated. Verdict: migrated and building.

## Changed

`components/ui/button.tsx` rewritten onto `@base-ui/react` primitives with the project's lucide icons and `@/` aliases.

Consumer call sites: app/page.tsx (sign-in), app/(app)/dashboard/page.tsx, app/(app)/new/page.tsx, app/(app)/scans/page.tsx, app/(app)/scans/[id]/page.tsx, components/site-header.tsx, components/app-sidebar.tsx, components/scan-terminal.tsx.

Leftover scan is clean: `grep -n "radix-ui|@radix-ui|IconPlaceholder"` on this component's files returns no matches.

## Left alone

Radix is removed project-wide. Non-Radix libraries (cmdk, vaul, sonner, recharts) were never touched. `input.tsx` and `skeleton.tsx` were refreshed by the CLI only because the new wrappers import them; neither was ever a Radix wrapper. The new `accordion.tsx` was added (not a migration).

## Behavior changes

render=<Link/> replaces asChild; nativeButton={false} is required so Base UI does not render nested buttons.

## Verify by hand

Click every button-link (scan new, back to dashboard, empty-state CTA) and confirm navigation and styling.
