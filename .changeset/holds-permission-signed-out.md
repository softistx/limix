---
"@softistx/limix": minor
---

Behaviour change: `holdsPermission(claims)` answers `false` for every permission
when `claims.authenticated` is not `true`; it used to answer from `scope` and
`permissions` alone. A caller that checked `authenticated` before the call can
drop that check. A caller that relied on the grants of claims it had not marked
authenticated must set `authenticated: true` on them. Evaluations are unchanged.
