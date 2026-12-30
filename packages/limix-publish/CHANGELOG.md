# @softistx/limix-publish

## 0.2.9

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

## 0.2.8

### Patch Changes

- Updated dependencies [[`a0dcb21`](https://github.com/softistx/limix/commit/a0dcb214081febc4ec4b6e621a46408116ca0b44), [`a0dcb21`](https://github.com/softistx/limix/commit/a0dcb214081febc4ec4b6e621a46408116ca0b44)]:
  - @softistx/limix@0.10.0

## 0.2.7

### Patch Changes

- [#120](https://github.com/softistx/limix/pull/120) [`fedce90`](https://github.com/softistx/limix/commit/fedce90dd813f5e03b77fcc02850ae9290d18a35) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Bump the `jose` dependency range to `^6.3.1`.
- Updated dependencies [[`fedce90`](https://github.com/softistx/limix/commit/fedce90dd813f5e03b77fcc02850ae9290d18a35)]:
  - @softistx/limix@0.9.4

## 0.2.6

### Patch Changes

- [#118](https://github.com/softistx/limix/pull/118) [`6ef4786`](https://github.com/softistx/limix/commit/6ef4786129a8790eb4894bc7513a0a52eebc3bcc) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Depend on `jose` `^6.3.0` (was `^6.2.18`).
- Updated dependencies [[`6ef4786`](https://github.com/softistx/limix/commit/6ef4786129a8790eb4894bc7513a0a52eebc3bcc)]:
  - @softistx/limix@0.9.3

## 0.2.5

### Patch Changes

- [#116](https://github.com/softistx/limix/pull/116) [`d4f29c0`](https://github.com/softistx/limix/commit/d4f29c0301f4b92a132b5dbde1d01527189f0278) Thanks [@SteveGT96](https://github.com/SteveGT96)! - publish publicly on npmjs
- Updated dependencies [[`d4f29c0`](https://github.com/softistx/limix/commit/d4f29c0301f4b92a132b5dbde1d01527189f0278)]:
  - @softistx/limix@0.9.2

## 0.2.4

### Patch Changes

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
- Updated dependencies [[`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba), [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba), [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba), [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba)]:
  - @softistx/limix@0.9.0

## 0.2.3

### Patch Changes

- Updated dependencies [[`53b7ca5`](https://github.com/softistx/limix/commit/53b7ca51804ca357c033eec94a8356d7a64141f7)]:
  - @softistx/limix@0.8.0

## 0.2.2

### Patch Changes

- Updated dependencies [[`1c2ea26`](https://github.com/softistx/limix/commit/1c2ea26efe7d27cc549d8621d812a1e0165f3a78)]:
  - @softistx/limix@0.7.0

## 0.2.1

### Patch Changes

- [#56](https://github.com/softistx/limix/pull/56) [`eb52f89`](https://github.com/softistx/limix/commit/eb52f898f37a011c39bc955203969ff39b80873d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `limix-publish check` counts REST rules once each, flat keys and method `*` rules included.
- Updated dependencies [[`5ebdc55`](https://github.com/softistx/limix/commit/5ebdc5564ebcc7ece1c7033649857271eefd6155), [`eb52f89`](https://github.com/softistx/limix/commit/eb52f898f37a011c39bc955203969ff39b80873d)]:
  - @softistx/limix@0.6.0

## 0.2.0

### Minor Changes

- [#52](https://github.com/softistx/limix/pull/52) [`72d809d`](https://github.com/softistx/limix/commit/72d809d94589559314b14df58baafcf5b00e5b40) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The 1.0 surface of limix-publish. Breaking: `ALGS` is now `ALGORITHMS` (core's list, re-exported), and `DEFAULT_EXPIRES_IN` is no longer exported (the default stays 86400 seconds, documented). Added: `signRules({ conditions })` also accepts the predicate map a reader registers (`Readonly<Record<string, Condition>>`), and uses its keys; a `string[]` still works.

### Patch Changes

- Updated dependencies [[`b4a98ba`](https://github.com/softistx/limix/commit/b4a98ba7ce681cee5c4c10467f041681cc92f87e)]:
  - @softistx/limix@0.5.0

## 0.1.3

### Patch Changes

- Updated dependencies [[`35d93c0`](https://github.com/softistx/limix/commit/35d93c016bed2112db44aadfa3b27cdb971c15c9)]:
  - @softistx/limix@0.4.0

## 0.1.2

### Patch Changes

- Updated dependencies [[`dd6a73f`](https://github.com/softistx/limix/commit/dd6a73f6af019dbb5f88b4a4344be77670a0dbae)]:
  - @softistx/limix@0.3.0

## 0.1.1

### Patch Changes

- Updated dependencies [[`5e57f61`](https://github.com/softistx/limix/commit/5e57f616572ad303a5bbe397ab23fa5c849edce0)]:
  - @softistx/limix@0.2.0

## 0.1.0

### Minor Changes

- [#25](https://github.com/softistx/limix/pull/25) [`0308dc1`](https://github.com/softistx/limix/commit/0308dc1dc048bf134bae5148aefafd7086decb24) Thanks [@SteveGT96](https://github.com/SteveGT96)! - First published version. `@softistx/limix` holds the rules format and its evaluation (`definePolicy`, `evaluateRest`, `evaluateField`, `explain`), coverage of your operations (`./coverage`), signed remote rules (`./remote`) and loading from disk (`./bun`). `@softistx/limix-janus` checks relations through janus. `@softistx/limix-publish` signs a rules file, serves the JWKS and ships the `limix-publish` command.

### Patch Changes

- Updated dependencies [[`0308dc1`](https://github.com/softistx/limix/commit/0308dc1dc048bf134bae5148aefafd7086decb24)]:
  - @softistx/limix@0.1.0
