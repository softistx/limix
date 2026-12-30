# @softistx/limix-graxia

## 0.4.3

### Patch Changes

- [#130](https://github.com/softistx/limix/pull/130) [`d1bbbaa`](https://github.com/softistx/limix/commit/d1bbbaa0175ebaddb31b08379876571d3422fc5d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The type declarations are now written by Bun's build. They resolve under
  `"moduleResolution": "nodenext"` (and `"node16"`) as well as `"bundler"`: their
  relative imports carry the `.js` Node needs. Declaration maps (`.d.ts.map`) no
  longer ship. The API does not change, and there is nothing to adapt.
  
  `@softistx/alxia` and `@softistx/alxia-graphql` do not yet ship declarations
  that resolve under `nodenext`: with `limix-alxia`, keep `bundler` if
  `skipLibCheck` is off.
- Updated dependencies [[`d1bbbaa`](https://github.com/softistx/limix/commit/d1bbbaa0175ebaddb31b08379876571d3422fc5d)]:
  - @softistx/limix@0.10.1

## 0.4.2

### Patch Changes

- [#128](https://github.com/softistx/limix/pull/128) [`a0dcb21`](https://github.com/softistx/limix/commit/a0dcb214081febc4ec4b6e621a46408116ca0b44) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A `when` condition that throws a refusal (a string `code` under `auth.errors.` or
  `tenancy.errors.` and an integer `status` from 400 to 599) now answers that
  refusal, with its `code`, `status` and `params`, instead of 403
  `auth.errors.forbidden`. The rule still does not pass, and any other throw stays
  the 403. `@softistx/limix` exports `refusalOfError`, the recogniser
  `@softistx/limix-alxia` reads a claims error with.
- Updated dependencies [[`a0dcb21`](https://github.com/softistx/limix/commit/a0dcb214081febc4ec4b6e621a46408116ca0b44), [`a0dcb21`](https://github.com/softistx/limix/commit/a0dcb214081febc4ec4b6e621a46408116ca0b44)]:
  - @softistx/limix@0.10.0

## 0.4.1

### Patch Changes

- [#116](https://github.com/softistx/limix/pull/116) [`d4f29c0`](https://github.com/softistx/limix/commit/d4f29c0301f4b92a132b5dbde1d01527189f0278) Thanks [@SteveGT96](https://github.com/SteveGT96)! - publish publicly on npmjs
- Updated dependencies [[`d4f29c0`](https://github.com/softistx/limix/commit/d4f29c0301f4b92a132b5dbde1d01527189f0278)]:
  - @softistx/limix@0.9.2

## 0.4.0

### Minor Changes

- [#96](https://github.com/softistx/limix/pull/96) [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba) Thanks [@SteveGT96](https://github.com/SteveGT96)! - limix: exports `opensToAll(rule)` (a rule that is `public` and nothing else) and `isConditionEntry(value)` (what `compilePolicy` takes as a condition). Any `unmatched` value but `allow` now denies, so a hand-built policy cannot open the routes by a typo. A blank refusal code, on a condition or a relation rung, is refused, an `undefined` entry of the conditions map is skipped, and a throwing entry is reported with its condition's name (`isConditionEntry` answers false for it). A hand-built rung with a blank `code` is refused by `compilePolicy` too, and `coverage` counts an uncovered operation as refused for any `unmatched` but `allow`.
  
  limix-graxia: a new `fits(policy)` option lets a host judge each policy a source holds (a rejected one answers 503 `policy-mismatch`). A `mapRefusal` answer takes `params` (`null` drops them, an object replaces them), its `status` must be an HTTP error status (400 to 599) or it throws, and it is not called when the operation has no context.
  
  limix-alxia: a source policy holding a bad refusal code answers 503 `policy-mismatch` on GraphQL as on REST, until a valid policy is swapped in (a static one is still refused at setup), and `onMismatch` hears it once for the options `limixGuard` and `limixGraphql` share. `limixGraphql` words its `nonNull` and `statusExtension` option errors with its own prefix, and honours `params` from a REST `mapRefusal`.
  
  limix-publish: `signRules` takes the same condition entries core accepts.
  
  Part of [#13](https://github.com/softistx/limix/issues/13).

- [#96](https://github.com/softistx/limix/pull/96) [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Breaking for direct `refusalError` callers: pass `ctx` beside `mapRefusal`.
  
  `mapRefusal` of limix-graxia gets the context of the refusal's own operation as a third argument, `(refusal, at, ctx)`, so a refusal can be worded for its caller (their language, say). A function of two arguments still works. `MapRefusal` takes the context type, `MapRefusal<Ctx extends object = Empty>`, and `LimixGraxiaOptions<Ctx>.mapRefusal` is `MapRefusal<Ctx>`. `refusalError` and `RefusalErrorOptions` are generic in `Ctx`: a `mapRefusal` comes with a `ctx` of the same type. limix-alxia's `LimixGraphqlExtras<Ctx>.mapRefusal` is `MapRefusal<ServerContext<Ctx>>`, so `limixGraphql` hands it the request context. Fixes [#80](https://github.com/softistx/limix/issues/80).

- [#96](https://github.com/softistx/limix/pull/96) [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A refusal's GraphQL error can drop `extensions.status`: pass `statusExtension: false` to `guardSchema` and `limixGraxia` (and to `limixGraphql` in limix-alxia), for an API whose clients expect only the other extensions. `code` and `params` stay, and a refused top-level field still answers its HTTP status through `extensions.http`, so the response status is unchanged. `refusalError` takes the same option. The default is `true`, so nothing changes unless you set it; anything but a boolean throws "`statusExtension` is a boolean". Fixes [#83](https://github.com/softistx/limix/issues/83).

### Patch Changes

- [#96](https://github.com/softistx/limix/pull/96) [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba) Thanks [@SteveGT96](https://github.com/SteveGT96)! - limix: a `when` condition can be registered as `{ check, code }` (type `ConditionEntry`), so its refusal carries a code of its own; a bare function still works. A failing condition answers 403 with its `code`, or `auth.errors.forbidden` without one, and `params: { condition: '<name>' }` either way; the code never changes the decision or the status. An entry that is neither a function nor `{ check: function, code?: non-blank string }` throws a `RulesError` at `conditions.<name>`, and `explain` shows the code on the failing term (`TermStep` gains an optional `code`).
  
  limix-alxia: a condition code outside `auth.errors.` is reported as a new `condition-code` `RouteIssueKind` (a member added to a union: handle an unknown kind), and `limixGuard` and `limixGraphql` refuse such a static policy at setup.
  
  limix-graxia: docs only, `mapRefusal` branching on `params.condition`.
  
  limix-publish: `signRules` takes `{ check, code? }` entries in its `conditions` map too.
  
  Note for hosts: `params.condition` reaches the client, so a condition's name is visible; `mapRefusal` can drop it (answer `params: null`).
  
  Fixes [#79](https://github.com/softistx/limix/issues/79).

- [#96](https://github.com/softistx/limix/pull/96) [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Read the claims only when the matched rule needs the caller. `evaluateRest`, `evaluateField` and `explain` take `claims` as a `ClaimsInput`, an object or a function (sync or async), called at most once per evaluation and never for a rule that is `public` and nothing else, nor under `unmatched: allow`. A function that resolves to a non-object throws a `TypeError`. `limixGuard` and `guardSchema` pass their `claims` option this way, so a public route or field no longer runs it.
  
  Behaviour change: a `claims` function that refused (a `TenancyError` for an unknown tenant) on a public route or under `unmatched: allow` no longer runs there. A tenant check that must hold on public routes too belongs in a middleware before the guard.
  
  Fixes [#84](https://github.com/softistx/limix/issues/84).

- [#96](https://github.com/softistx/limix/pull/96) [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Exempt public rules from the non-null setup check. Under the default `nonNull: 'refuse'`, `guardSchema` no longer throws for a non-null field whose rule is `public` and nothing else, named or covered by a public `Type.*`, so a public `health: String!` root field needs no global `nonNull: 'allow'`. Any other rule on a non-null field, and a field with its own non-public rule under a public wildcard, is still refused.
  
  Fixes [#82](https://github.com/softistx/limix/issues/82).
- Updated dependencies [[`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba), [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba), [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba), [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba)]:
  - @softistx/limix@0.9.0

## 0.3.3

### Patch Changes

- [#72](https://github.com/softistx/limix/pull/72) [`d5aee5b`](https://github.com/softistx/limix/commit/d5aee5bca556381db227c54ab0b788db8f144f91) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Tested against graxia 0.20 and janus 0.85; peer ranges unchanged.

## 0.3.2

### Patch Changes

- Updated dependencies [[`53b7ca5`](https://github.com/softistx/limix/commit/53b7ca51804ca357c033eec94a8356d7a64141f7)]:
  - @softistx/limix@0.8.0

## 0.3.1

### Patch Changes

- Updated dependencies [[`1c2ea26`](https://github.com/softistx/limix/commit/1c2ea26efe7d27cc549d8621d812a1e0165f3a78)]:
  - @softistx/limix@0.7.0

## 0.3.0

### Minor Changes

- [#56](https://github.com/softistx/limix/pull/56) [`eb52f89`](https://github.com/softistx/limix/commit/eb52f898f37a011c39bc955203969ff39b80873d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A `Type.*` rule guards every field of the type that has no rule of its own, root or not: `entryOf` falls back to the wildcard, so such a field is wrapped instead of left open. Under `nonNull: 'refuse'` the setup check names each non-null field a wildcard covers. Needs `@softistx/limix` with flat keys and wildcards.

### Patch Changes

- Updated dependencies [[`5ebdc55`](https://github.com/softistx/limix/commit/5ebdc5564ebcc7ece1c7033649857271eefd6155), [`eb52f89`](https://github.com/softistx/limix/commit/eb52f898f37a011c39bc955203969ff39b80873d)]:
  - @softistx/limix@0.6.0

## 0.2.0

### Minor Changes

- [#48](https://github.com/softistx/limix/pull/48) [`91b1b87`](https://github.com/softistx/limix/commit/91b1b87a2280287a1c426d5223f6f93debccd644) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The 1.0 surface of limix-graxia. Breaking: `refusalError(refusal, mapRefusal?, at?, topLevel?)` is now `refusalError(refusal, { mapRefusal?, at?, topLevel? })`; the first parameter of `MapRefusal` is core's structural `Refusal` instead of `LimixRefusal` (an unannotated mapper keeps compiling; one that annotates its parameter `LimixRefusal` changes it to `Refusal`, or narrows with `isLimixRefusal`); `LimixGraxiaOptions` and `guardSchema` take `<Ctx extends object = Empty>`, so a bare `LimixGraxiaOptions` means an empty context instead of any context. Added: the `RefusalErrorOptions` type.

- [#53](https://github.com/softistx/limix/pull/53) [`d30f58c`](https://github.com/softistx/limix/commit/d30f58cdfc19c2604fd246e17fc35df5d5673fec) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `checkNeeds` and `checkModel` return a `readonly` issue array, like `checkRoutes` and `checkGuard`.

### Patch Changes

- Updated dependencies [[`b4a98ba`](https://github.com/softistx/limix/commit/b4a98ba7ce681cee5c4c10467f041681cc92f87e)]:
  - @softistx/limix@0.5.0

## 0.1.1

### Patch Changes

- Updated dependencies [[`35d93c0`](https://github.com/softistx/limix/commit/35d93c016bed2112db44aadfa3b27cdb971c15c9)]:
  - @softistx/limix@0.4.0

## 0.1.0

### Minor Changes

- [#37](https://github.com/softistx/limix/pull/37) [`86149a7`](https://github.com/softistx/limix/commit/86149a74342d506a11889c240bd1acb270d2bd8c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - First published version. `@softistx/limix-graxia` guards the fields of a graxia (graphql-js) schema (`guardSchema`, `limixGraxia`), checks `@needs` against the rules (`checkNeeds`, `canOf`) and lists a schema's operations for coverage (`graphqlOperations`, also alone on `./operations`). `@softistx/limix-alxia` guards the routes of an alxia app (`limixGuard`), lists them for coverage (`alxiaOperations`), checks that the rules fit them (`checkRoutes`, `checkGuard`) and serves a GraphQL endpoint behind the same rules (`limixGraphql` on `./graphql`). `@softistx/limix-codegen` registers the API's operations and the rules file's names in `Register` (the `limix-codegen` command and a graphql-codegen plugin) and writes a starter rules file.
