# Evaluation

A compiled policy answers one question: may this caller reach this REST route
or this GraphQL field? `evaluateRest` and `evaluateField` answer it with a
`Decision`; `explain` answers it again and shows its work.

> The snippets of these guides are schematic: where one uses a name it does not
> define (`claims`, `relations`, `info`, `source`, `body`, `logger`, `myBackend`), read it as yours.

```ts
import { compilePolicy, evaluateRest } from '@softistx/limix'
import { loadRules } from '@softistx/limix/bun'

const policy = compilePolicy(await loadRules('rules.yaml'), {
  conditions: { workingHours: ({ claims }) => claims['shift'] === 'day' },
})

const decision = await evaluateRest(policy, {
  method: 'PUT',
  path: '/api/documents/42',
  claims: {
    authenticated: true,
    subject: { type: 'user', id: 'u1' },
    roles: ['editor'],
    scope: 'documents:write',
  },
})

if (!decision.allow) {
  const { code, status, params } = decision.refusal
  // answer `status`, worded from `code` and `params`
}
```

## Claims

`Claims` is the caller as your integration read it from its own credential. The
evaluators never read a header or a token.

| Field | Meaning |
| --- | --- |
| `authenticated` | Whether the credential named a caller. Required |
| `subject` | `{ type, id }`, the identity relations are asked about (as in janus) |
| `roles` | What `roles` terms read. A value that is not a list holds no role |
| `permissions` | What `permissions` terms read, together with `scope` |
| `scope` | Space-separated scopes. A permission must be a token of `scope`, and also in `permissions` when that list is present; without `scope` no permission holds |
| any other key | Free; a `when` condition reads it from `claims` |

An anonymous caller is `{ authenticated: false }`.

The `claims` input of `evaluateRest`, `evaluateField` and `explain` is a
`ClaimsInput`: either the `Claims` object or a function returning it (sync or
async). A function is called at
most once per evaluation, and only when the matched rule needs the caller: it
is not called for a rule that is `public` and nothing else, nor for an
unmatched route or root field under `unmatched: allow`. Under `unmatched: deny`
it is called once, to pick 401 or 403. Every other rule reads it once, however
many rule sets a HEAD request faces. A function that resolves to anything but
an object throws a `TypeError` (never an allow); an error it throws propagates.

```ts
import { compilePolicy, definePolicy, evaluateRest } from '@softistx/limix'

const policy = compilePolicy(definePolicy({
  limix: 1,
  global: { unmatched: 'deny' },
  rest: { '/documents/:id': { GET: { authenticated: true } } },
}))

await evaluateRest(policy, {
  method: 'GET',
  route: '/documents/:id',
  // read once, and not at all for a `public` rule
  claims: async () => ({ authenticated: true, subject: { type: 'user', id: 'u1' } }),
})
```

The memo lives for one evaluation, never longer: the next call reads again.

Behaviour change: a tenant check inside `claims` no longer guards public routes,
since `claims` does not run there; see
[Claims and tenants](https://github.com/softistx/limix/blob/develop/packages/limix-alxia/docs/alxia.md#claims-and-tenants).

`holdsPermission(claims)` returns the same permission test as a synchronous
function, for an integration that has to answer "can this caller?" outside an
evaluation (an agent view that hides what the caller may not use, for example):

```ts
import { holdsPermission } from '@softistx/limix';

const can = holdsPermission({
	authenticated: true,
	scope: 'documents:read documents:write',
	permissions: ['documents:read'],
});
can('documents:read'); // true
can('documents:write'); // false: in scope, but not in permissions
```

It reads `authenticated`, `scope` and `permissions`, never `roles`. Claims that
are not `authenticated: true` hold nothing, and neither does a malformed claim.

## Decision and refusal

```ts
type Decision =
  | { allow: true }
  | { allow: false; refusal: LimixRefusal }
```

A `LimixRefusal` is a neutral object, with no HTTP framework in it:

| `code` | `status` | When |
| --- | --- | --- |
| `auth.errors.unauthenticated` | 401 | The rule is not `public` and the caller is not signed in; or an unnamed route under `unmatched: deny` for an anonymous caller |
| `auth.errors.forbidden` | 403 | `roles`, `permissions` or `when` failed (a failing `when` condition names itself in `params.condition`, and answers its own `code` instead when it registered one: see [`when`](rules.md#when)); an unnamed route under `unmatched: deny` for a signed-in caller; a `FORBIDDEN` rung; a signed-in caller with no valid `subject` (`{ type, id }`, non-empty strings) on a rule with relations (`params.reason: 'no-subject'`) |
| `auth.errors.not-found` | 404 | A relation rung failed and answers `NOT_FOUND` (the default) |
| `limix.errors.unavailable` | 503 | The source holds no policy, or the rule declares relations and no `RelationChecker` was given. `params.reason` is `no-policy` or `no-relation-checker` |

A `when` condition that
[throws a refusal](#a-condition-that-throws-a-refusal) answers that one, with
its own code and status.

A relation rung that names a `code` answers with it, in place of
`auth.errors.not-found` or `auth.errors.forbidden`. `@softistx/alxia-access`'s
`refusalOf` reads only codes under `auth.errors.` or `tenancy.errors.`, so a
custom code must sit under `auth.errors.` for it to be read; `limix.errors.unavailable`
is not, and `@softistx/limix-alxia` ([guide](../../limix-alxia/docs/alxia.md#refusals)) answers it as its own 503.

`LimixRefusal` extends `Error` and carries the registered symbol
`Symbol.for('limix.refusal')`. An integration that must not import the class
checks it with the guard, which also recognises a refusal from another copy of
the package. That registry key is the contract between copies: the package
exports no symbol, so do not brand an object by hand. A policy source carries
`Symbol.for('limix.policy-source')` the same way; build one with `policySource`,
which checks `current` and `subscribe`, and test one with `isPolicySource`.

`Refusal` is the structural shape `LimixRefusal` has (`code`, `status`,
`params`, all read-only), for a function that maps any refusal with those
fields:

```ts
import { isLimixRefusal, type Refusal } from '@softistx/limix'

const body = (refusal: Refusal) => ({ code: refusal.code, ...refusal.params })

function onError(error: unknown) {
  if (isLimixRefusal(error)) return { status: error.status, body: { code: error.code, ...error.params } }
  throw error
}
```

## The ladder

Each matched rule is checked cheapest first, and the first failure answers:

1. **Sign-in** (401): unless the rule is `public`, the caller must be
   authenticated.
2. **`roles`** (403), in disjunctive normal form: the outer list is OR, each
   inner list is AND. `[['admin'], ['editor', 'reviewer']]` is "admin, or
   editor and reviewer".
3. **`permissions`** (403), same nesting. A permission holds when it is in
   `claims.scope` and, when the caller carries `claims.permissions` (a value
   that is not a list holds nothing), in that
   list too.
4. **`when`** (403): every named condition must hold. A predicate that throws,
   or answers anything but `true`, denies; a thrown
   [refusal](#a-condition-that-throws-a-refusal) is answered as it is. The
   `when` step's term for a failing condition carries its registered `code`
   (`TermStep.code`) when it has one.
5. **`relations`** (404 or 403, as each rung says), one rung after the other.
   See [Relations](relations.md). Only this stage leaves the process, so it
   runs last.

### A condition that throws a refusal

A predicate that cannot answer (the store it reads is down) can throw a refusal,
so the caller gets that answer and not a 403 that reads as a decision
(schematic: `planOf` is yours):

```ts
import { type ConditionMap, LimixRefusal } from '@softistx/limix'

const conditions = {
  paidPlan: async ({ claims }) => {
    const plan = await planOf(claims).catch(() => {
      throw new LimixRefusal('auth.errors.unavailable', 503)
    })
    return plan === 'paid'
  },
} satisfies ConditionMap
```

A thrown value is a refusal when it has a string `code` under `auth.errors.` or
`tenancy.errors.` and an integer `status` from 400 to 599, the prefixes
`refusalOfError(error)` reads. It need not be a `LimixRefusal`: a
`TenancyError` or an `AccessError` counts.

- The refusal carries the thrown `code`, `status` and `params` (when `params` is
  an object). Nothing else of the error reaches it, and no `params.condition`.
  `params` reach the client, so put nothing internal in them.
- The rule still does not pass: the conditions after it are not run and the
  relation rungs are not asked.
- Sign-in, `roles`, `permissions` and the conditions listed before it come
  first: an anonymous caller still gets 401, one without the role 403.
- `explain` still names the condition on the failing term, with its registered
  `code` when it has one, and the step's `note` has the error's message.
- Anything else thrown (another prefix, `limix.errors.unavailable` included, no
  `status`, a 2xx or 3xx status) is the 403 of a failing condition.

## REST

```ts
evaluateRest(policy, {
  method: 'PUT',
  route: '/documents/:id',          // or path: '/api/documents/42'
  claims,                           // or a function, read only when the rule needs the caller
  request: { params: { id: '42' }, query: {}, json: body },
  relations,                        // only for rules that declare `relations`
  info,                             // handed to `when` conditions
})
```

- `route` is a route pattern your framework already matched. It is matched in
  document order like `path`: the first rule whose pattern equals it, or whose
  matcher takes it, with or without `global.basePath`, applies. So a rule
  written before it that takes it wins, as for a `path`. Write it as the rules
  file does (`/documents/:id`, not the framework's `/documents/{id}`);
  coverage checks that spelling. A literal route (`/notes/new`) keeps the params
  the rule captures; a route that is itself a pattern captures none, so pass
  `params` yourself. A route that opens (a wildcard, or an optional group with
  a parameter) is matched only by its own spelling.
- `path` is matched against the compiled table, first pattern in document
  order; what it captures is merged under `request.params` (yours win).
- Neither given throws `evaluateRest: pass the \`route\` or the \`path\``, unless the source holds no policy: that answers 503 first.
- `HEAD` faces its own rules and then the `GET` ones: both must allow. A rule
  for method `*` that both lists reach is judged once, so a relation on it is
  asked once.
- A rule for method `*` (`"* /admin/*"`) is in every method's list, at its own
  place in document order, except for a method that has a rule of its own on the
  same pattern: that one applies instead. A method outside `GET`, `POST`, `PUT`,
  `PATCH`, `DELETE`, `HEAD`, `OPTIONS`, `CONNECT`, `TRACE` and `QUERY` faces the
  `*` rules alone. `explain` names the rule by its own method: `* /admin/*`.
- A route no rule names follows `global.unmatched`: `allow` lets it through,
  `deny` answers 401 to an anonymous caller and 403 to a signed-in one.

Conditions receive `{ claims, request: { params, query, json }, info }`.

## GraphQL fields

```ts
evaluateField(policy, {
  type: 'Mutation',
  field: 'updateNote',
  claims,                           // or a function, read only when the rule needs the caller
  args: { id: 'n1' },
  source,                           // the parent value, for `source.` paths
  info,                             // handed to `when` conditions
  relations,
  root: true,                       // optional, see below
})
```

A field is judged by its own rule, else by its type's `Type.*` rule (`explain`
names that match `Query.me (Query.*)`); only then does `unmatched` apply. So under
`Query.*` no root field falls to `global.unmatched`, and a `Note.*` rule guards
every `Note` field, once for each field a request selects.

Call it from a resolver or a schema wrapper; wrapping a schema is the job of
[`@softistx/limix-graxia`](https://github.com/softistx/limix/blob/develop/packages/limix-graxia/docs/graphql.md). Only a root field that no
rule names falls under `global.unmatched`: a field of another type with no rule
is let through, since every field of every returned type would otherwise need
a rule. `root` says whether the type is an operation root; it defaults to the
type being named `Query`, `Mutation` or `Subscription`. A schema that renames
its roots (`schema { query: RootQuery }`) makes the integration read them from
the schema and pass `root: true`, or `unmatched: deny` would not cover them. Conditions receive
`{ claims, args, source, info }`.

## Sources

An evaluator takes a compiled policy or a source:

```ts
import { mutableSource, staticSource } from '@softistx/limix'

const fixed = staticSource(policy)
const live = mutableSource()          // holds nothing yet
live.swap(policy)                     // hot swap; swap(null) withdraws it
```

`policySource({ current, subscribe })` brands your own implementation as a source.
A source that holds no policy answers every call with `limix.errors.unavailable`
(503): it fails closed. `isPolicySource` tells a source from a policy.
`outageReporter(report)` calls `report` once per withdrawal rather than once per
request, for a log line: call the function it returns with `source.current()`
before each evaluation. Write the log line yourself.

```ts
import { outageReporter } from '@softistx/limix'

const watch = outageReporter(() =>
  logger.error('policy source unavailable: every request is refused'),
)
// per request: watch(live.current())
```

Integrations should throw at setup when `policy.usesRelations` is true and no
`RelationChecker` was given, rather than answer 503 to every request that
reaches such a rule.

## Explain

`explain` runs the evaluation and returns every step. It is the same code the
evaluators run, not a second implementation, so a simulator built on it cannot
disagree with production. It does call your `RelationChecker` and your `when`
conditions, as they do.

```ts
import { explain } from '@softistx/limix'

const { decision, steps } = await explain(policy, {
  method: 'PUT',
  path: '/api/documents/42',
  claims,
  relations,
})
```

An input with a `field` is a GraphQL field, any other a REST request. `steps`
runs in order and stops at the first refusal:

| `kind` | What it records |
| --- | --- |
| `source` | The source held no policy |
| `match` | The rule that matched (`PUT /api/documents/:id`, `Mutation.updateNote`) |
| `unmatched` | No rule names the request, and what `global.unmatched` then said |
| `floor` | The sign-in check |
| `roles`, `permissions` | Each term tried (`terms`), the alternative it belongs to, whether it held |
| `when` | Each condition tried, up to the first that failed; a throw is in `note` |
| `relations` | One step per rung (`rung` from 0), each term, and whether it held; with no `RelationChecker` or no `subject` a single step with neither `rung` nor `terms` |

```ts
// steps for a caller who is not an editor
[
  { kind: 'match', label: 'PUT /api/documents/:id', passed: true },
  { kind: 'floor', label: 'a signed-in caller is required', passed: true },
  {
    kind: 'roles',
    label: 'roles, one alternative must hold',
    passed: false,
    terms: [{ label: 'editor', passed: false, alternative: 0 }],
  },
]
```
