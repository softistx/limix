---
"@softistx/limix-alxia": minor
---

Add `createAuthz({ policy, claims, relations, mapRefusal })`, the whole wiring of limix on an alxia app in one call: it returns `guard(app)` for the REST routes and `graphql(app)` for `limixGraphql`, with one wording of refusals for both. Add `claimsOfPrincipal` and `principalClaims`, a mapper from a verified OIDC principal (`{ sub, tenant?, scopes, roles?, clientId? }`) to limix claims, with no dependency on any auth package.
