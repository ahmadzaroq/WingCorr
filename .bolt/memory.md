# Project memory

## Product intent & audience

- Multi-module web app behind an authentication gate (Supabase). Modules are separate tools with their own screens and data:
  - **WingCorr** — corrosion/inspection tool for wing sections. Currently the only active module.
  - **DoorCorr** — next module, focused on doors; must follow the exact same principles as WingCorr (MSN selection before records, admin-managed reference data/drawings, interactive drawings with zoom/pan and marked inspection areas, corrosion/inspection evaluation workflow, Supabase storage). Must live alongside WingCorr without altering it.
  - Planned for DoorCorr: interactive browser-based Embraer E190 3D model (rotate, zoom, select doors/areas) linked to inspection records. Recommendation (unconfirmed): simplified inspection-focused model, not CAD-derived.
- In-app admin User Management screen: list, create, edit, delete users; all user management in-app, never via the Supabase dashboard.

## Brand personality & voice

- Error messaging should be clear and user-friendly (e.g., "temporarily unavailable" notices rather than raw errors).

## Visual design & UX direction

- **Confirmed app flow (hub-first):**
  1. Hub is the starting base; user selects aircraft by **MSN**.
  2. Module cards become selectable only after MSN selection.
  3. Selecting WingCorr opens an overview page with the aircraft drawing and zone set.
  4. Selecting a zone drills down: **Level 1** (broader zone) → **Level 2** (specific area within the zone) → detailed drawing / inspection workflow.
- DoorCorr should mirror this path: Hub → MSN → DoorCorr card → overview → door/zone selection → detailed inspection area.
- Zoom/pan is the established drawing interaction; the E190 3D model should extend it with selectable door/zone hotspots tied to records.
- Login screen renders independently of backend connectivity; auth unavailability communicated inline.

## Decisions, constraints & rationale

- Framework: Next.js. Auth via Supabase; lazy client initialization (not during render) to avoid browser-only crashes; both `NEXT_PUBLIC_`-prefixed and non-prefixed variable names supported. Missing Supabase settings tolerated at build/render; sign-in shows temporary-unavailable message. Service-role key is server-side secret only.
- `user_profiles` lookup treats missing row as "no profile yet", not an error; profiles never auto-created (access revocation is the goal).
- Confirmed: in-app user deletion removes both `auth.users` account and matching `user_profiles` row via database relationship, blocking sign-in; create/edit manage account + profile together; admin cannot delete own account.
- Module structure: DoorCorr is a separate module area sharing only login, navigation, and permissions with WingCorr.
- Server functions folder excluded from type checking; zoom/pan component API usage corrected on drawing pages.
- Full production builds fail on an environment resource limit (compiler OOM) — infrastructure constraint; type check is the reliable verification gate. Keep the E190 model lightweight.
- Credentials/keys live in secure environment configuration only — never in code or this memory.

## Open questions & assumptions

- Define DoorCorr's door-specific content: door types/locations, drawings, required inspection fields; confirm how Level 1/Level 2 hierarchy maps to door zones.
- E190 3D model scope pending: full exterior vs. fuselage/doors focus (recommended: inspection-first); whether user will supply detailed CAD/reference files or the simplified built model suffices.
- Cleanup pending for two earlier profile-less auth accounts (Supabase dashboard or an in-app admin cleanup action — not yet approved).
- Profile-dependent flows (admin role, employee ID, username display) unverified end-to-end.
- Assumption: hosted environment will eventually supply valid Supabase settings under standard names.