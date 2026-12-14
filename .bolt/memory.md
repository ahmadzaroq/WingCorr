# Project memory

## Product intent & audience

- Web app with authentication gate (login screen) leading to feature screens including a data-entry tool (aircraft/record form with wing-section field) and a drawing tool (two drawing pages with zoom/pan).
- Deployed via hosted preview where environment configuration may be incomplete; app must degrade gracefully.

## Brand personality & voice

- Not yet strongly evidenced; error messaging should be clear and user-friendly (e.g., "temporarily unavailable" notices rather than raw errors).

## Visual design & UX direction

- Login screen renders independently of backend connectivity; auth unavailability is communicated inline, not via crashes.
- Feature screens (data entry, drawing) are distinct routes/views; no strong visual system inferred yet.

## Decisions, constraints & rationale

- Framework: Next.js.
- Auth uses Supabase; client initialization is lazy (not during render) to prevent crashes in browser-only contexts. Both `NEXT_PUBLIC_`-prefixed and non-prefixed variable names are supported.
- Missing Supabase settings are tolerated at build/render time; sign-in surfaces a temporary-unavailable message instead of a runtime error.
- A service-role key is configured and active (server-side secret; value never stored in code or memory).
- `user_profiles` lookup treats a missing row as "no profile yet" rather than an error — this was (re)confirmed as the cause of a console error after the user deleted two profile rows from the published deployment; auth accounts survive independently of profile rows.
- Server functions folder is excluded from type checking; a previously missing wing-section field was added to the record form; zoom/pan component API usage corrected on the drawing pages.
- Full production builds fail on an environment resource limit (compiler out of memory while scanning pages) — treated as an infrastructure constraint, not a code problem; type check is the reliable verification gate.
- Authentication credentials/keys live in secure environment configuration only — never in code or this memory.

## Open questions & assumptions

- User deleted two `user_profiles` rows in the published deployment. Those users can still sign in but have no role/employee ID/username. Offered fixes: manual re-insert in Supabase dashboard, or app auto-creates a profile on first sign-in without one — awaiting the user's choice on auto-create behavior.
- If the deleted profiles were meant to remove the users entirely, the matching auth users also need deletion in Supabase Authentication; not yet confirmed whether that's the intent.
- Profile-dependent flows (admin role, employee ID, username display) remain unverified end-to-end.
- Hosted environment may not support full production builds due to resource limits; verify if build reliability is needed.
- Assumption: hosted environment will eventually supply valid Supabase settings under the standard names.