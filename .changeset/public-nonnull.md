---
"@softistx/limix-graxia": patch
---

Exempt public rules from the non-null setup check (fixes #82). Under the default `nonNull: 'refuse'`, `guardSchema` no longer throws for a non-null field whose rule is `public` and nothing else, named or covered by a public `Type.*`, so a public `health: String!` root field needs no global `nonNull: 'allow'`. Any other rule on a non-null field, and a field with its own non-public rule under a public wildcard, is still refused.
