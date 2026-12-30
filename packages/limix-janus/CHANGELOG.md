# @softistx/limix-janus

## 0.2.8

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

## 0.2.7

### Patch Changes

- Updated dependencies [[`a0dcb21`](https://github.com/softistx/limix/commit/a0dcb214081febc4ec4b6e621a46408116ca0b44), [`a0dcb21`](https://github.com/softistx/limix/commit/a0dcb214081febc4ec4b6e621a46408116ca0b44)]:
  - @softistx/limix@0.10.0

## 0.2.6

### Patch Changes

- [#116](https://github.com/softistx/limix/pull/116) [`d4f29c0`](https://github.com/softistx/limix/commit/d4f29c0301f4b92a132b5dbde1d01527189f0278) Thanks [@SteveGT96](https://github.com/SteveGT96)! - publish publicly on npmjs
- Updated dependencies [[`d4f29c0`](https://github.com/softistx/limix/commit/d4f29c0301f4b92a132b5dbde1d01527189f0278)]:
  - @softistx/limix@0.9.2

## 0.2.5

### Patch Changes

- Updated dependencies [[`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba), [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba), [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba), [`ba6faf2`](https://github.com/softistx/limix/commit/ba6faf21779d79456b3554f72478e6d0e2d83bba)]:
  - @softistx/limix@0.9.0

## 0.2.4

### Patch Changes

- [#72](https://github.com/softistx/limix/pull/72) [`d5aee5b`](https://github.com/softistx/limix/commit/d5aee5bca556381db227c54ab0b788db8f144f91) Thanks [@SteveGT96](https://github.com/SteveGT96)! - Tested against graxia 0.20 and janus 0.85; peer ranges unchanged.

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

- [#56](https://github.com/softistx/limix/pull/56) [`eb52f89`](https://github.com/softistx/limix/commit/eb52f898f37a011c39bc955203969ff39b80873d) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `checkModel` names a rule by its key as the rules file spells it, flat (`rest['GET /files/:id']`, `graphql['Note.*']`) or nested.
  
  Issues now come in document order, flat and nested keys interleaved, instead of grouped by method.
- Updated dependencies [[`5ebdc55`](https://github.com/softistx/limix/commit/5ebdc5564ebcc7ece1c7033649857271eefd6155), [`eb52f89`](https://github.com/softistx/limix/commit/eb52f898f37a011c39bc955203969ff39b80873d)]:
  - @softistx/limix@0.6.0

## 0.2.0

### Minor Changes

- [#51](https://github.com/softistx/limix/pull/51) [`341a973`](https://github.com/softistx/limix/commit/341a9731c8e7a94b691622c7cf6be94e6783f9bb) Thanks [@SteveGT96](https://github.com/SteveGT96)! - The 1.0 surface of limix-janus. Breaking: `checkRulesAgainstModel` is now `checkModel` and `CheckIssue` is now `ModelIssue`, with no aliases. Added: `ModelIssue.kind` (`'unknown-type' | 'unknown-relation' | 'from-field'`) and the exported `ModelIssueKind` union; a new kind is a minor release.

- [#53](https://github.com/softistx/limix/pull/53) [`d30f58c`](https://github.com/softistx/limix/commit/d30f58cdfc19c2604fd246e17fc35df5d5673fec) Thanks [@SteveGT96](https://github.com/SteveGT96)! - `checkNeeds` and `checkModel` return a `readonly` issue array, like `checkRoutes` and `checkGuard`.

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
