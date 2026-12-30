# @softistx/limix-alxia

## 0.5.3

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
  - @softistx/limix-graxia@0.4.3

## 0.5.2

### Patch Changes

- [#128](https://github.com/softistx/limix/pull/128) [`a0dcb21`](https://github.com/softistx/limix/commit/a0dcb214081febc4ec4b6e621a46408116ca0b44) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A `when` condition that throws a refusal (a string `code` under `auth.errors.` or
  `tenancy.errors.` and an integer `status` from 400 to 599) now answers that
  refusal, with its `code`, `status` and `params`, instead of 403
  `auth.errors.forbidden`. The rule still does not pass, and any other throw stays
  the 403. `@softistx/limix` exports `refusalOfError`, the recogniser
  `@softistx/limix-alxia` reads a claims error with.
- Updated dependencies [[`a0dcb21`](https://github.com/softistx/limix/commit/a0dcb214081febc4ec4b6e621a46408116ca0b44), [`a0dcb21`](https://github.com/softistx/limix/commit/a0dcb214081febc4ec4b6e621a46408116ca0b44)]:
  - @softistx/limix@0.10.0
  - @softistx/limix-graxia@0.4.2

## 0.5.1

### Patch Changes

- [#116](https://github.com/softistx/limix/pull/116) [`d4f29c0`](https://github.com/softistx/limix/commit/d4f29c0301f4b92a132b5dbde1d01527189f0278) Thanks [@SteveGT96](https://github.com/SteveGT96)! - publish publicly on npmjs
- Updated dependencies [[`d4f29c0`](https://github.com/softistx/limix/commit/d4f29c0301f4b92a132b5dbde1d01527189f0278)]:
  - @softistx/limix@0.9.2
  - @softistx/limix-graxia@0.4.1

## 0.5.0

### Minor Changes

- [#112](https://github.com/softistx/limix/pull/112) [`6406759`](https://github.com/softistx/limix/commit/6406759dc191460a30b39b43449491b9d217712a) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Add `createAuthz({ policy, claims, relations, mapRefusal })`, the whole wiring of limix on an alxia app in one call: it returns `guard(app)` for the REST routes and `graphql(app)` for `limixGraphql`, with one wording of refusals for both. Add `claimsOfPrincipal` and `principalClaims`, a mapper from a verified OIDC principal (`{ sub, tenant?, scopes, roles?, clientId? }`) to limix claims, with no dependency on any auth package.

## 0.4.0

### Minor Changes

- [#96](https://github.com/softistx/limix/pull/96) [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba) Thanks [@SteveGT96](https://github.com/SteveGT96)! - limix: exports `opensToAll(rule)` (a rule that is `public` and nothing else) and `isConditionEntry(value)` (what `compilePolicy` takes as a condition). Any `unmatched` value but `allow` now denies, so a hand-built policy cannot open the routes by a typo. A blank refusal code, on a condition or a relation rung, is refused, an `undefined` entry of the conditions map is skipped, and a throwing entry is reported with its condition's name (`isConditionEntry` answers false for it). A hand-built rung with a blank `code` is refused by `compilePolicy` too, and `coverage` counts an uncovered operation as refused for any `unmatched` but `allow`.
  
  limix-graxia: a new `fits(policy)` option lets a host judge each policy a source holds (a rejected one answers 503 `policy-mismatch`). A `mapRefusal` answer takes `params` (`null` drops them, an object replaces them), its `status` must be an HTTP error status (400 to 599) or it throws, and it is not called when the operation has no context.
  
  limix-alxia: a source policy holding a bad refusal code answers 503 `policy-mismatch` on GraphQL as on REST, until a valid policy is swapped in (a static one is still refused at setup), and `onMismatch` hears it once for the options `limixGuard` and `limixGraphql` share. `limixGraphql` words its `nonNull` and `statusExtension` option errors with its own prefix, and honours `params` from a REST `mapRefusal`.
  
  limix-publish: `signRules` takes the same condition entries core accepts.
  
  Part of [#13](https://github.com/softistx/limix/issues/13).

- [#96](https://github.com/softistx/limix/pull/96) [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba) Thanks [@SteveGT96](https://github.com/SteveGT96)! - limix: a `when` condition can be registered as `{ check, code }` (type `ConditionEntry`), so its refusal carries a code of its own; a bare function still works. A failing condition answers 403 with its `code`, or `auth.errors.forbidden` without one, and `params: { condition: '<name>' }` either way; the code never changes the decision or the status. An entry that is neither a function nor `{ check: function, code?: non-blank string }` throws a `RulesError` at `conditions.<name>`, and `explain` shows the code on the failing term (`TermStep` gains an optional `code`).
  
  limix-alxia: a condition code outside `auth.errors.` is reported as a new `condition-code` `RouteIssueKind` (a member added to a union: handle an unknown kind), and `limixGuard` and `limixGraphql` refuse such a static policy at setup.
  
  limix-graxia: docs only, `mapRefusal` branching on `params.condition`.
  
  limix-publish: `signRules` takes `{ check, code? }` entries in its `conditions` map too.
  
  Note for hosts: `params.condition` reaches the client, so a condition's name is visible; `mapRefusal` can drop it (answer `params: null`).
  
  Fixes [#79](https://github.com/softistx/limix/issues/79).

- [#96](https://github.com/softistx/limix/pull/96) [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Breaking for direct `refusalError` callers: pass `ctx` beside `mapRefusal`.
  
  `mapRefusal` of limix-graxia gets the context of the refusal's own operation as a third argument, `(refusal, at, ctx)`, so a refusal can be worded for its caller (their language, say). A function of two arguments still works. `MapRefusal` takes the context type, `MapRefusal<Ctx extends object = Empty>`, and `LimixGraxiaOptions<Ctx>.mapRefusal` is `MapRefusal<Ctx>`. `refusalError` and `RefusalErrorOptions` are generic in `Ctx`: a `mapRefusal` comes with a `ctx` of the same type. limix-alxia's `LimixGraphqlExtras<Ctx>.mapRefusal` is `MapRefusal<ServerContext<Ctx>>`, so `limixGraphql` hands it the request context. Fixes [#80](https://github.com/softistx/limix/issues/80).

- [#96](https://github.com/softistx/limix/pull/96) [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A refusal's GraphQL error can drop `extensions.status`: pass `statusExtension: false` to `guardSchema` and `limixGraxia` (and to `limixGraphql` in limix-alxia), for an API whose clients expect only the other extensions. `code` and `params` stay, and a refused top-level field still answers its HTTP status through `extensions.http`, so the response status is unchanged. `refusalError` takes the same option. The default is `true`, so nothing changes unless you set it; anything but a boolean throws "`statusExtension` is a boolean". Fixes [#83](https://github.com/softistx/limix/issues/83).

### Patch Changes

- [#96](https://github.com/softistx/limix/pull/96) [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Document the routes mounted conditionally: the guide's "Routes mounted conditionally" section builds the REST rules from the same flags that mount the routes (with a checked example and a `checkRoutes` spec run for every flag combination), and the `unmatched-rule` and `policy-mismatch` troubleshooting entries link to it. Fixes [#81](https://github.com/softistx/limix/issues/81).

- [#96](https://github.com/softistx/limix/pull/96) [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Read the claims only when the matched rule needs the caller. `evaluateRest`, `evaluateField` and `explain` take `claims` as a `ClaimsInput`, an object or a function (sync or async), called at most once per evaluation and never for a rule that is `public` and nothing else, nor under `unmatched: allow`. A function that resolves to a non-object throws a `TypeError`. `limixGuard` and `guardSchema` pass their `claims` option this way, so a public route or field no longer runs it.
  
  Behaviour change: a `claims` function that refused (a `TenancyError` for an unknown tenant) on a public route or under `unmatched: allow` no longer runs there. A tenant check that must hold on public routes too belongs in a middleware before the guard.
  
  Fixes [#84](https://github.com/softistx/limix/issues/84).
- Updated dependencies [[`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba), [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba), [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba), [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba), [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba), [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba), [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba)]:
  - @softistx/limix@0.9.0
  - @softistx/limix-graxia@0.4.0

## 0.3.4

### Patch Changes

- [#76](https://github.com/softistx/limix/pull/76) [`0ee9d4d`](https://github.com/softistx/limix/commit/0ee9d4da66560dbac64c7009cb8639de4cd34484) Thanks [@SteveGT96](https://github.com/SteveGT96)! - A guarded plugin's `limixGraphql` endpoint, mounted under a host prefix (a host `prefix`, a prefixed group, or twice), is left to its field guard again instead of answering 403: the host guard tells the plugin guard which definition it matched, and the plugin guard accepts it only for a mounted copy of its own endpoint. A host without a guard still refuses it. Fixes [#44](https://github.com/softistx/limix/issues/44).

- [#72](https://github.com/softistx/limix/pull/72) [`d5aee5b`](https://github.com/softistx/limix/commit/d5aee5bca556381db227c54ab0b788db8f144f91) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Tested against graxia 0.20 and janus 0.85; peer ranges unchanged.
- Updated dependencies [[`d5aee5b`](https://github.com/softistx/limix/commit/d5aee5bca556381db227c54ab0b788db8f144f91)]:
  - @softistx/limix-graxia@0.3.3

## 0.3.3

### Patch Changes

- Updated dependencies [[`53b7ca5`](https://github.com/softistx/limix/commit/53b7ca51804ca357c033eec94a8356d7a64141f7)]:
  - @softistx/limix@0.8.0
  - @softistx/limix-graxia@0.3.2

## 0.3.2

### Patch Changes

- Updated dependencies [[`1c2ea26`](https://github.com/softistx/limix/commit/1c2ea26efe7d27cc549d8621d812a1e0165f3a78)]:
  - @softistx/limix@0.7.0
  - @softistx/limix-graxia@0.3.1

## 0.3.1

### Patch Changes

- [#56](https://github.com/softistx/limix/pull/56) [`eb52f89`](https://github.com/softistx/limix/commit/eb52f898f37a011c39bc955203969ff39b80873d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Reads the rules per rule: a rule for method `*` is taken by a route of any method (not reported `unmatched-rule`) and is named `* /admin/*` in issues, and a bare `*` tail is judged by its rule like a named one.
- Updated dependencies [[`5ebdc55`](https://github.com/softistx/limix/commit/5ebdc5564ebcc7ece1c7033649857271eefd6155), [`eb52f89`](https://github.com/softistx/limix/commit/eb52f898f37a011c39bc955203969ff39b80873d), [`eb52f89`](https://github.com/softistx/limix/commit/eb52f898f37a011c39bc955203969ff39b80873d)]:
  - @softistx/limix@0.6.0
  - @softistx/limix-graxia@0.3.0

## 0.3.0

### Minor Changes

- [#50](https://github.com/softistx/limix/pull/50) [`31b0ed3`](https://github.com/softistx/limix/commit/31b0ed3e3d3171e669fff11ce8698bec3d1c03f8) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The 1.0 surface of limix-alxia. Breaking: `checkRoutes(policy, app)` and `checkGuard(guard, app)` return a `readonly RouteIssue[]` (empty means fine) instead of throwing a `TypeError` at the first problem, and name every problem at once; the guard's own start hook still refuses to start, with the same messages. A `RouteIssue` is `{ kind, path, message, fix }`, with `kind` one of `rung-code`, `unmatched-rule`, `open-route` and `separated-guards`. Migration: `expect(() => checkGuard(guard, app)).not.toThrow()` becomes `expect(checkGuard(guard, app)).toEqual([])`, and a `toThrow` on either function reads the issues instead. `LimixGraphqlOptions` is no longer exported from `./graphql` (type a shared object as `LimixGraphqlExtras`, now documented). `Refusal` is core's `Refusal`, re-exported under the same name. Added: `RouteIssue` and `ErrorStatus` types; `MapRefusal<Ctx extends object = Empty>` and `LimixGraphqlExtras<Ctx extends object = Empty>` default to an empty context.

### Patch Changes

- Updated dependencies [[`b4a98ba`](https://github.com/softistx/limix/commit/b4a98ba7ce681cee5c4c10467f041681cc92f87e), [`91b1b87`](https://github.com/softistx/limix/commit/91b1b87a2280287a1c426d5223f6f93debccd644), [`d30f58c`](https://github.com/softistx/limix/commit/d30f58cdfc19c2604fd246e17fc35df5d5673fec)]:
  - @softistx/limix@0.5.0
  - @softistx/limix-graxia@0.2.0

## 0.2.1

### Patch Changes

- [#41](https://github.com/softistx/limix/pull/41) [`35d93c0`](https://github.com/softistx/limix/commit/35d93c016bed2112db44aadfa3b27cdb971c15c9) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Coverage and `evaluateRest` resolve overlapping REST patterns by one walk in document order. A `route` is no longer matched exactly before the earlier patterns, so a static rule declared after a param or wildcard rule that takes its path no longer applies to `route` callers, as it never did to `path` callers. Coverage reports such a rule as stale with `shadowedBy`. Fixes [#33](https://github.com/softistx/limix/issues/33).
- Updated dependencies [[`35d93c0`](https://github.com/softistx/limix/commit/35d93c016bed2112db44aadfa3b27cdb971c15c9)]:
  - @softistx/limix@0.4.0
  - @softistx/limix-graxia@0.1.1

## 0.2.0

### Minor Changes

- [#39](https://github.com/softistx/limix/pull/39) [`b1b4460`](https://github.com/softistx/limix/commit/b1b44601a0a5c34b6b3096355f56f5672872a6e5) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The innermost guard that owns a route now judges it alone. Until now every `limixGuard` in a route's chain judged it, so an outer guard under `unmatched: 'deny'` refused the routes of a group or prefixed plugin that carried a guard of its own, whatever that guard's rules said. An outer guard now leaves a route to another guard only when that guard comes right after it in the route's chain and the app it was given declares the same route (the hook that follows the outer guard must be the one in that route's own chain) at the same exact path; anything between them (a cache that answers from a store, a middleware) or a plugin mounted under a prefix it does not know means both guards judge, as before. `checkGuard` reports a route with a hook between the two guards (`a hook stands between this guard and the group's guard, so both judge it`): put the group's guard first in the group and `limixGuard` last among the app's own middlewares. Breaking: an outer rule left for a route a group's or plugin's guard judges is no longer taken, so `checkRoutes` throws and the outer guard answers 503 `policy-mismatch`. Move those rules into the group's rules file; `alxiaOperations(group)` lists the routes to cover there. `limixGraphql` endpoints are unchanged: every guard leaves them to their field rules.

## 0.1.0

### Minor Changes

- [#37](https://github.com/softistx/limix/pull/37) [`86149a7`](https://github.com/softistx/limix/commit/86149a74342d506a11889c240bd1acb270d2bd8c) Thanks [@SteveGT96](https://github.com/SteveGT96)! - First published version. `@softistx/limix-graxia` guards the fields of a graxia (graphql-js) schema (`guardSchema`, `limixGraxia`), checks `@needs` against the rules (`checkNeeds`, `canOf`) and lists a schema's operations for coverage (`graphqlOperations`, also alone on `./operations`). `@softistx/limix-alxia` guards the routes of an alxia app (`limixGuard`), lists them for coverage (`alxiaOperations`), checks that the rules fit them (`checkRoutes`, `checkGuard`) and serves a GraphQL endpoint behind the same rules (`limixGraphql` on `./graphql`). `@softistx/limix-codegen` registers the API's operations and the rules file's names in `Register` (the `limix-codegen` command and a graphql-codegen plugin) and writes a starter rules file.

### Patch Changes

- Updated dependencies [[`86149a7`](https://github.com/softistx/limix/commit/86149a74342d506a11889c240bd1acb270d2bd8c)]:
  - @softistx/limix-graxia@0.1.0
