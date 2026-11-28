---
"@softistx/limix": minor
"@softistx/limix-graxia": minor
"@softistx/limix-alxia": minor
"@softistx/limix-publish": patch
---

limix: exports `opensToAll(rule)` (a rule that is `public` and nothing else) and `isConditionEntry(value)` (what `compilePolicy` takes as a condition). Any `unmatched` value but `allow` now denies, so a hand-built policy cannot open the routes by a typo. A blank refusal code, on a condition or a relation rung, is refused, an `undefined` entry of the conditions map is skipped, and a throwing entry is reported with its condition's name (`isConditionEntry` answers false for it). A hand-built rung with a blank `code` is refused by `compilePolicy` too, and `coverage` counts an uncovered operation as refused for any `unmatched` but `allow`.

limix-graxia: a new `fits(policy)` option lets a host judge each policy a source holds (a rejected one answers 503 `policy-mismatch`). A `mapRefusal` answer takes `params` (`null` drops them, an object replaces them), its `status` must be an HTTP error status (400 to 599) or it throws, and it is not called when the operation has no context.

limix-alxia: a source policy holding a bad refusal code answers 503 `policy-mismatch` on GraphQL as on REST, until a valid policy is swapped in (a static one is still refused at setup), and `onMismatch` hears it once for the options `limixGuard` and `limixGraphql` share. `limixGraphql` words its `nonNull` and `statusExtension` option errors with its own prefix, and honours `params` from a REST `mapRefusal`.

limix-publish: `signRules` takes the same condition entries core accepts.

Part of #13.
