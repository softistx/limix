---
"@softistx/limix": minor
---

A relation term can name a constant object id with `const`, for a singleton object (`{ relation: 'edit', type: 'platform', const: 'main' }`). The relations port receives that id whatever the request carries, `explain` labels it `"main" (const)`, and a route needs no `:id`. `const` and `from` are exclusive, and an empty, blank or non-string `const` is refused, when the rules are parsed and again in `compilePolicy` for a policy built by hand. The committed JSON schema carries the key, so a rules file or a signed token that uses it is refused by an older client (unknown key): upgrade the clients before publishing one. Fixes #78.
