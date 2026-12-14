# Project memory

## Product intent & audience

- Web app with authentication gate (login screen) leading to feature screens: a data-entry tool (aircraft/record form with wing-section field) and a drawing tool (two drawing pages with zoom/pan).
- In-app admin User Management screen: list, create, edit, and delete users (removes both auth account and profile together). The user wants all user management done in-app, never via the Supabase dashboard.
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
- **User's intent for deleting the two profile rows: access revocation.** The user deleted them deliberately to keep those people out of the app. Do NOT auto-create profiles for accounts missing one — explicitly rejected.
- Caveat communicated to user: profile deletion alone doesn't block sign-in (auth account still exists). Recommended path: delete users via the app's User Management screen (removes account + profile together). The two profile-less auth accounts should be cleaned up separately.
- Server functions folder is excluded from type checking; wing-section field added to record form; zoom/pan component API usage corrected on drawing pages.
- Full production builds fail on an environment resource limit (compiler out of memory) — infrastructure constraint, not a code problem; type check is the reliable verification gate.
- Credentials/keys live in secure environment configuration only — never in code or this memory.

## Open questions & assumptions

- Awaiting user's choice on the two profile-less accounts: user deletes them once in Supabase Authentication, OR an in-app admin cleanup action for accounts without profiles is added (offered, not yet approved).
- Profile-dependent flows (admin role, employee ID, username display) remain unverified end-to-end.
- Assumption: hosted environment will eventually supply valid Supabase settings under the standard names.