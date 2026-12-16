# Project memory

## Product intent & audience

- Multi-module web app behind an authentication gate (Supabase). Modules are separate tools with their own screens and data:
  - **WingCorr** — corrosion/inspection tool for wing sections. The only active module and now the sole development focus.
  - **DoorCorr** — module creation is **on hold** (user decision); planned future module focused on doors. The E190 3D model concept is disregarded entirely.
- In-app admin User Management screen: list, create, edit, delete users; all user management in-app, never via the Supabase dashboard.

## Brand personality & voice

- Error messaging should be clear and user-friendly (e.g., "temporarily unavailable" notices rather than raw errors).

## Visual design & UX direction

- **Confirmed app flow (hub-first):**
  1. Hub is the starting base; user selects aircraft by **MSN**.
  2. Module cards become selectable only after MSN selection.
  3. Selecting WingCorr opens an overview page with the aircraft drawing and zone set.
  4. Selecting a zone drills down: **Level 1** (broader zone) → **Level 2** (specific area within the zone) → detailed drawing / inspection workflow.
- Zoom/pan is the established drawing interaction.
- Login screen renders independently of backend connectivity; auth unavailability communicated inline.
- When improving WingCorr, preserve its existing workflow, data, and interaction patterns.

## Decisions, constraints & rationale

- Framework: Next.js. Auth via Supabase; lazy client initialization (not during render) to avoid browser-only crashes; both `NEXT_PUBLIC_`-prefixed and non-prefixed variable names supported. Missing Supabase settings tolerated at build/render; sign-in shows temporary-unavailable message. Service-role key is server-side secret only.
- `user_profiles` lookup treats missing row as "no profile yet", not an error; profiles never auto-created (access revocation is the goal).
- In-app user deletion removes both `auth.users` account and matching `user_profiles` row via database relationship, blocking sign-in; create/edit manage account + profile together; admin cannot delete own account.
- Server functions folder excluded from type checking; zoom/pan component API usage corrected on drawing pages.
- Full production builds fail on an environment resource limit (compiler OOM) — infrastructure constraint; type check is the reliable verification gate.
- Credentials/keys live in secure environment configuration only — never in code or this memory.
- Priority decision: DoorCorr deferred and E190 3D model dropped so effort concentrates on improving WingCorr without altering its current behavior.

## Open questions & assumptions

- Which WingCorr areas to improve first (Hub/MSN selection, overview/zone navigation, Level 1/Level 2 drawings, inspection evaluation, admin data entry, visual polish) — not yet specified by user.
- Cleanup pending for two earlier profile-less auth accounts (Supabase dashboard or an in-app admin cleanup action — not yet approved).
- Profile-dependent flows (admin role, employee ID, username display) unverified end-to-end.
- Assumption: hosted environment will eventually supply valid Supabase settings under standard names.