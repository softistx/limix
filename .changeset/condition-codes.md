---
"@softistx/limix": minor
"@softistx/limix-alxia": minor
"@softistx/limix-graxia": patch
"@softistx/limix-publish": patch
---

limix: a `when` condition can be registered as `{ check, code }` (type `ConditionEntry`), so its refusal carries a code of its own; a bare function still works. A failing condition answers 403 with its `code`, or `auth.errors.forbidden` without one, and `params: { condition: '<name>' }` either way; the code never changes the decision or the status. An entry that is neither a function nor `{ check: function, code?: non-blank string }` throws a `RulesError` at `conditions.<name>`, and `explain` shows the code on the failing term (`TermStep` gains an optional `code`).

limix-alxia: a condition code outside `auth.errors.` is reported as a new `condition-code` `RouteIssueKind` (a member added to a union: handle an unknown kind), and `limixGuard` and `limixGraphql` refuse such a static policy at setup.

limix-graxia: docs only, `mapRefusal` branching on `params.condition`.

limix-publish: `signRules` takes `{ check, code? }` entries in its `conditions` map too.

Note for hosts: `params.condition` reaches the client, so a condition's name is visible; `mapRefusal` can drop it (answer `params: null`).

Fixes #79.
