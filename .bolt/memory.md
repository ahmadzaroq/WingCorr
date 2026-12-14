# Project memory

## Product intent & audience

- Web app with authentication gate (login screen) leading to feature screens including a data-entry tool (aircraft/record form with wing-section field) and a drawing tool (two drawing pages with zoom/pan).
- Includes an in-app admin User Management screen: list, create, edit, and delete users (creates/removes both auth account and profile together).
- User goal: manage users entirely inside the app — never touch Supabase dashboard (Authentication or tables) for user tasks.
- Deployed via hosted preview where environment configuration may be incomplete; app must degrade gracefully.

## Brand personality & voice

- Not yet strongly evidenced; error messaging should be clear and user-friendly (e.g., "temporarily unavailable" notices rather than raw errors).

## Visual design & UX direction

- Login screen renders independently of backend connectivity; auth unavailability is communicated inline, not via crashes.
- Feature screens (data entry, drawing, user management) are distinct routes/views; no strong visual system inferred yet.

## Decisions, constraints & rationale

- Framework: Next.js.
- Auth uses Supabase; client initialization is lazy (not during render) to prevent crashes in browser-only contexts. Both `NEXT_PUBLIC_`-prefixed and non-prefixed variable names are supported.
- Missing Supabase settings are tolerated at build/render time; sign-in surfaces a temporary-unavailable message instead of a runtime error.
- A service-role key is configured and active (server-side secret; value never stored in code or memory).
- `user_profiles` lookup treats a missing row as "no profile yet" rather than an error — confirmed cause of a console error after the user deleted two profile rows directly in Supabase; auth accounts survive independently of profile rows.
- Server functions folder is excluded from type checking; a previously missing wing-section field was added to the record form; zoom/pan component API usage corrected on the drawing pages.
- Full production builds fail on an environment resource limit (compiler out of memory while scanning pages) — treated as an infrastructure constraint, not a code problem; type check is the reliable verification gate.
- Authentication credentials/keys live in secure environment configuration only — never in code or this memory.

## Open questions & assumptions

- Pending user confirmation: add auto-create of a basic profile at sign-in when one is missing (self-heals the two broken accounts, with blank username/role to be re-entered via the app's user editor). Proposal made; not yet approved.
- Profile-dependent flows (admin role, employee ID, username display) remain unverified end-to-end.
- Hosted environment may not support full production builds due to resource limits; verify if build reliability is needed.
- Assumption: hosted environment will eventually supply valid Supabase settings under the standard names.