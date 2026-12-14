# Project memory

## Product intent & audience

- Web app with authentication gate (login screen) leading to feature screens: a data-entry tool (aircraft/record form with wing-section field) and a drawing tool (two drawing pages with zoom/pan).
- In-app admin User Management screen: list, create, edit, and delete users. The user wants all user management done in-app, never via the Supabase dashboard.
- Deployed via hosted preview where environment configuration may be incomplete; app must degrade gracefully.

## Brand personality & voice

- Not strongly evidenced; error messaging should be clear and user-friendly (e.g., "temporarily unavailable" notices rather than raw errors).

## Visual design & UX direction

- Login screen renders independently of backend connectivity; auth unavailability is communicated inline, not via crashes.
- Feature screens are distinct routes/views; no strong visual system inferred yet.

## Decisions, constraints & rationale

- Framework: Next.js.
- Auth uses Supabase; client initialization is lazy (not during render) to prevent crashes in browser-only contexts. Both `NEXT_PUBLIC_`-prefixed and non-prefixed variable names are supported.
- Missing Supabase settings are tolerated at build/render time; sign-in surfaces a temporary-unavailable message instead of a runtime error.
- A service-role key is configured and active (server-side secret; value never stored in code or memory).
- `user_profiles` lookup treats a missing row as "no profile yet" rather than an error.
- Profiles must NOT be auto-created for accounts missing one — explicitly rejected. Access revocation is the goal; profile deletion is deliberate.
- **Confirmed workflow (user-verified): deleting a user in the app's User Management screen removes both the Supabase `auth.users` account and the matching `user_profiles` row via the database relationship, blocking sign-in.** Create/edit in the app likewise manage account + profile together. Safeguard present: an admin cannot delete their own account.
- Earlier confusion resolved: the user had deleted only profile rows in the Supabase dashboard (sign-in accounts remained); in-app deletion is the correct path.
- Server functions folder is excluded from type checking; wing-section field added to record form; zoom/pan component API usage corrected on drawing pages.
- Full production builds fail on an environment resource limit (compiler out of memory) — infrastructure constraint, not a code problem; type check is the reliable verification gate.
- Credentials/keys live in secure environment configuration only — never in code or this memory.

## Open questions & assumptions

- The two earlier profile-less auth accounts still need cleanup (delete via Supabase Authentication dashboard, or an in-app admin cleanup action for accounts without profiles — offered, not yet approved).
- Profile-dependent flows (admin role, employee ID, username display) remain unverified end-to-end.
- Assumption: hosted environment will eventually supply valid Supabase settings under the standard names.