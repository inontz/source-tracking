# dropdown-menu

2026-11-30 — golden pair via CLI — `bunx shadcn@latest add <component> --overwrite` against the current base-nova registry, after flipping `components.json` style to `base-nova`. Local wrappers were stock radix-nova from an older registry version; the visual refresh made the current upstream base-nova variants the new baseline. Consumer call sites were hand-migrated. Verdict: migrated and building.

## Changed

`components/ui/dropdown-menu.tsx` rewritten onto `@base-ui/react` primitives with the project's lucide icons and `@/` aliases.

Consumer call sites: components/user-menu.tsx (trigger render + open-state class).

Leftover scan is clean: `grep -n "radix-ui|@radix-ui|IconPlaceholder"` on this component's files returns no matches.

## Left alone

Radix is removed project-wide. Non-Radix libraries (cmdk, vaul, sonner, recharts) were never touched. `input.tsx` and `skeleton.tsx` were refreshed by the CLI only because the new wrappers import them; neither was ever a Radix wrapper. The new `accordion.tsx` was added (not a migration).

## Behavior changes

Menu items now use onClick + closeOnClick instead of onSelect. Regular items still close on click; CheckboxItem/RadioItem (unused here) would default to staying open.

## Verify by hand

Open the user menu in the sidebar footer, keyboard-navigate it, sign out, and confirm focus return.
