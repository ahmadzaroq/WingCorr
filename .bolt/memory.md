# Project memory

## Product intent & audience

- Multi-module web app behind an authentication gate (Supabase). Modules are separate tools with their own screens and data:
  - **WingCorr** — corrosion/inspection data-entry tool for wing sections (form with wing-section field) plus related drawing pages (zoom/pan). Currently the only active module.
  - **DoorCorr** — next module, focused on doors. User-confirmed: it must follow the exact same principles as WingCorr — aircraft selection before working with records, admin-managed reference data and drawings, interactive drawings with zoom/pan and marked inspection areas, corrosion/inspection evaluation workflow, data saved in Supabase. Door-specific content (door types, locations, drawings, inspection fields) still to be defined. Must live alongside WingCorr without altering it.
- In-app admin User Management screen: list, create, edit, delete users; all user management must happen in-app, never via the Supabase dashboard.
- Deployed via hosted preview where environment configuration may be incomplete; app must degrade gracefully.

## Brand personality & voice

- Not strongly evidenced; error messaging should be clear and user-friendly (e.g., "temporarily unavailable" notices rather than raw errors).

## Visual design & UX direction

- Login screen renders independently of backend connectivity; auth unavailability is communicated inline, not via crashes.
- Modules are distinct routes/views sharing common chrome (login, navigation, permissions); DoorCorr should visually and behaviorally mirror WingCorr's patterns (aircraft selection → drawings → inspection records).

## Decisions, constraints & rationale

- Framework: Next.js.
- Auth uses Supabase; lazy client initialization (not during render) to avoid browser-only crashes. Both `NEXT_PUBLIC_`-prefixed and non-prefixed variable names supported.
- Missing Supabase settings tolerated at build/render time; sign-in surfaces a temporary-unavailable message instead of a runtime error.
- Service-role key configured and active (server-side secret only).
- `user_profiles` lookup treats a missing row as "no profile yet", not an error; profiles are never auto-created (access revocation is the goal).
- Confirmed (user-verified): in-app User Management deletion removes both the `auth.users` account and matching `user_profiles` row via the database relationship, blocking sign-in. Create/edit manage account + profile together. Safeguard: an admin cannot delete their own account.
- Module structure: DoorCorr is a separate module area (own screens/data), sharing only login, navigation, and user permissions with WingCorr; WingCorr stays unchanged.
- Server functions folder excluded from type checking; zoom/pan component API usage corrected on drawing pages.
- Full production builds fail on an environment resource limit (compiler OOM) — infrastructure constraint, not code; type check is the reliable verification gate.
- Credentials/keys live in secure environment configuration only — never in code or this memory.

## Open questions & assumptions

- Define DoorCorr's door-specific content before implementation: door types/locations, drawings, and required inspection fields.
- Cleanup still pending for the two earlier profile-less auth accounts (via Supabase Authentication dashboard or an offered in-app admin cleanup action — not yet approved).
- Profile-dependent flows (admin role, employee ID, username display) remain unverified end-to-end.
- Assumption: hosted environment will eventually supply valid Supabase settings under the standard names.