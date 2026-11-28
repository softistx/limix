---
"@softistx/limix": minor
"@softistx/limix-graxia": minor
"@softistx/limix-alxia": minor
"@softistx/limix-publish": patch
---

limix: exports `opensToAll(rule)` (a rule that is `public` and nothing else) and `isConditionEntry(value)` (what `compilePolicy` takes as a condition). Any `unmatched` value but `allow` now denies, so a hand-built policy cannot open the routes by a typo. A blank refusal code, on a condition or a relation rung, is refused, an `undefined` entry of the conditions map is skipped, and a throwing entry is reported with its condition's name.

limix-graxia: a `mapRefusal` answer takes `params` (`null` drops them, an object replaces them), its `status` must be an HTTP error status (400 to 599) or it throws, and it is not called when the operation has no context.

limix-alxia: `limixGraphql` refuses at once a source policy holding a bad refusal code (it answers 503 `no-policy`), words its `nonNull` and `statusExtension` option errors with its own prefix, and honours `params` from a REST `mapRefusal`.

limix-publish: `signRules` takes the same condition entries core accepts.

Part of #13.
