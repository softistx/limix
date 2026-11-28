---
'@softistx/limix': patch
---

Coverage no longer credits an open operation (a spelling with a wildcard or an optional group, such as `GET /files/*path`) to a rule that an earlier, broader rule shadows: when an earlier rule takes every stand-in of the operation (a wildcard as one, two and three segments, an optional group both ways), that rule is reported, as a request meets it first, and the later rule shows as stale. Fixes #55.
