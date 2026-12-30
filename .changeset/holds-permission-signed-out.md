---
"@softistx/limix": patch
---

`holdsPermission(claims)` holds nothing when `claims.authenticated` is not
`true`; it used to answer from `scope` and `permissions` alone. Evaluations are
unchanged. A check of `authenticated` before the call is no longer needed.
