---
"@softistx/limix": minor
"@softistx/limix-alxia": patch
"@softistx/limix-graxia": patch
---

A `when` condition that throws a refusal (a string `code` under `auth.errors.` or
`tenancy.errors.` and an integer `status` from 400 to 599) now answers that
refusal, with its `code`, `status` and `params`, instead of 403
`auth.errors.forbidden`. The rule still does not pass, and any other throw stays
the 403. `@softistx/limix` exports `refusalOfError`, the recogniser
`@softistx/limix-alxia` reads a claims error with.
