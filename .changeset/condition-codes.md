---
"@softistx/limix": minor
"@softistx/limix-alxia": minor
"@softistx/limix-graxia": patch
---

A `when` condition can be registered as `{ check, code }` (type `ConditionEntry`), so its refusal carries a code of its own; a bare function still works. A failing condition answers 403 with its `code`, or `auth.errors.forbidden` without one, and `params: { condition: '<name>' }` either way (the code never changes the decision or the status; a throwing or non-`true` condition still denies). An entry that is neither a function nor `{ check: function, code?: non-empty string }` throws a `RulesError` at `conditions.<name>` naming the faulty field; every registered entry is checked, including one no rule names, and a method `check` is called on its entry. `explain` shows the code on the failing term, and `TermStep` gains an optional `code`. limix-alxia reports a condition code outside `auth.errors.` as a new `condition-code` `RouteIssueKind` (a member added to a union: handle an unknown kind), and `limixGuard` / `limixGraphql` refuse such a static policy at setup. Note for hosts: `params.condition` reaches the client, in limix-alxia's body and in limix-graxia's `extensions.params`, so a condition's name is visible; `mapRefusal` can drop it. limix-graxia ships docs only (`mapRefusal` branching on `params.condition`). Fixes #79.
