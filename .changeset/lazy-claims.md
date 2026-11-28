---
"@softistx/limix": minor
"@softistx/limix-alxia": patch
"@softistx/limix-graxia": patch
---

Read the claims only when the matched rule needs the caller. `evaluateRest`, `evaluateField` and `explain` take `claims` as a `ClaimsInput`, an object or a function (sync or async), called at most once per evaluation and never for a rule that is `public` and nothing else, nor under `unmatched: allow`. A function that resolves to a non-object throws a `TypeError`. `limixGuard` and `guardSchema` pass their `claims` option this way, so a public route or field no longer runs it.

Behaviour change: a `claims` function that refused (a `TenancyError` for an unknown tenant) on a public route or under `unmatched: allow` no longer runs there. A tenant check that must hold on public routes too belongs in a middleware before the guard.

Fixes #84.
