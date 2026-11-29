# Roadmap

Where `@softistx/limix-alxia` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

Nothing yet.

## Next

Nothing yet.

## Later

Nothing yet.

## Not planned

- **A tenant option** — the guard keeps one rule set per service; the tenant
  reaches the rules through `claims(ctx)`.
- **A dependency on `@softistx/alxia-access` or `@softistx/alxia-tenancy`** —
  the guard reads their refusals by shape and brings no heavy peers.

## Shipped

- **Unreleased** — `createAuthz`, the rules, claims, relations and refusal
  wording given once for the REST guard and the GraphQL endpoint, and
  `claimsOfPrincipal` / `principalClaims`, an OIDC principal to claims mapper
  with no auth dependency.
- **0.4.0** — a guide for conditionally mounted routes, claims read only when a
  rule needs the caller, a `when` condition's refusal code checked at setup (on
  GraphQL sources too), and `limixGraphql` forwarding `mapRefusal`'s context and
  `statusExtension`.
- **0.2.0** — several rules files on one app: the innermost `limixGuard` that
  owns a route judges it alone; `checkGuard` names a hook between two guards.
- **0.1.0** — a route guard (`limixGuard`) with refusals in the
  app's error format, `alxiaOperations` and `checkRoutes` for coverage and
  setup checks, and `limixGraphql` for a GraphQL endpoint behind the same
  rules.
