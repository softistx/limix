# Roadmap

Where `@softistx/limix-graxia` is heading. A direction, not a commitment: there
are no dates here, and the version something shipped in is the only number.

## Now

- **Public rules exempt from the non-null setup check** — a public rule on a
  non-null field no longer fails the setup check.
  ([#82](https://github.com/softistx/limix/issues/82))
- **Request context in `mapRefusal`** — `mapRefusal` receives the request
  context. ([#80](https://github.com/softistx/limix/issues/80))
- **Opt out of `extensions.status`** — a refusal can be returned without the
  `extensions.status` entry. ([#83](https://github.com/softistx/limix/issues/83))
- **Lazy claims** — claims are read only when a rule needs the caller.
  ([#84](https://github.com/softistx/limix/issues/84))

## Next

Nothing yet.

## Later

Nothing yet.

## Not planned

- **Writing `@needs` from the rules** — `checkNeeds` suggests the directive
  text, never writes it to a schema: the schema stays yours.

## Shipped

- **0.3.0** — `Type.*` rules: a wildcard guards every field of the type that has
  no rule of its own, and the setup check names each non-null field it covers.
- **0.1.0** — a field guard (`guardSchema`), a graxia plugin
  (`limixGraxia`), `checkNeeds` and `canOf` for `@needs`, and `graphqlOperations`
  for coverage.
