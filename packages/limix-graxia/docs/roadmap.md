# Roadmap

Where `@softistx/limix-graxia` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

Nothing yet.

## Next

Nothing yet.

## Later

Nothing yet.

## Not planned

- **Writing `@needs` from the rules** — `checkNeeds` suggests the directive
  text, never writes it to a schema: the schema stays yours.

## Shipped

- **0.4.0** — public rules are exempt from the non-null setup check, `mapRefusal`
  receives the context of the refusal's own operation and can drop or replace
  `params`, `statusExtension: false` leaves `extensions.status` off, and claims
  are read only when a rule needs the caller.
- **0.3.0** — `Type.*` rules: a wildcard guards every field of the type that has
  no rule of its own, and the setup check names each non-null field it covers.
- **0.1.0** — a field guard (`guardSchema`), a graxia plugin
  (`limixGraxia`), `checkNeeds` and `canOf` for `@needs`, and `graphqlOperations`
  for coverage.
