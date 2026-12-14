# Project memory

## Product intent & audience

- Web app with authentication gate (login screen) leading to feature screens including a data-entry tool and a drawing tool.
- Deployed via hosted preview where environment configuration may be incomplete; app must degrade gracefully.

## Brand personality & voice

- Not yet strongly evidenced; error messaging should be clear and user-friendly (e.g., "temporarily unavailable" notices rather than raw errors).

## Visual design & UX direction

- Login screen must render independently of backend connectivity; auth unavailability is communicated inline, not via crashes.
- Feature screens (data entry, drawing) are distinct routes/views; no strong visual system inferred yet.

## Decisions, constraints & rationale

- Framework: Next.js.
- Auth uses Supabase; client initialization was moved to be lazy (not during render) to prevent crashes when browser-only settings are unavailable during preview/build.
- Supabase configuration is read from standard project variable names; both `NEXT_PUBLIC_`-prefixed and non-prefixed names are supported for compatibility across hosting environments.
- Missing Supabase settings are tolerated at build/render time; sign-in surfaces a temporary-unavailable message instead of a runtime error.
- Authentication credentials/keys live in secure environment configuration only — never in code or this memory.

## Open questions & assumptions

- Pre-existing TypeScript type errors in the data-entry and drawing screens remain unresolved; they don't block the preview but should be cleaned up.
- Assumption: hosted environment will eventually supply valid Supabase settings under the standard names; login flow should be verified once configured.
- Full auth end-to-end behavior (session persistence, redirects after login) not yet observed.