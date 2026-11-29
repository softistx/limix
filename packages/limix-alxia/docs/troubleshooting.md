# Troubleshooting `@softistx/limix-alxia`

Each entry is headed by the text you see. Search this page for the words of
your message. `<...>` stands for the part that varies. `limixGuard()` and
`limixGraphql()` share the option checks: the message starts with the one you
called.

- [Setup](#setup): thrown when you build the guard
- [createAuthz and the principal mapper](#createauthz-and-the-principal-mapper): thrown by `createAuthz()` and `claimsOfPrincipal()`
- [Checks](#checks): reported by `checkRoutes` and `checkGuard`, or thrown at start
- [Refusals](#refusals): an HTTP answer you did not expect

## Setup

### `<limixGuard() | limixGraphql()>: pass the options`

**When:** calling either with no argument, or `null`.
**Why:** the options object is required; the function has nothing to read.
**Fix:**

```ts
limixGuard({ policy, claims, app })
```

### `<limixGuard() | limixGraphql()>: pass `policy`, a compiled policy or a policy source`

**When:** `policy` is missing or not an object.
**Why:** the guard reads the rules from it on every request.
**Fix:**

```ts
import { compilePolicy } from '@softistx/limix'
limixGuard({ policy: compilePolicy(definition), claims, app })
```

### `<limixGuard() | limixGraphql()>: `policy` is neither a compiled policy (compilePolicy(...)) nor a policy source`

**When:** `policy` is an object that is not the result of `compilePolicy`, for
instance a raw document from `definePolicy` or `loadRules`.
**Why:** the guard needs the compiled form, or a source (`mutableSource`, the
remote client).
**Fix:**

```ts
policy: compilePolicy(definePolicy({ limix: 1, global: { unmatched: 'deny' } }))
```

### `<limixGuard() | limixGraphql()>: pass `claims`, a function of the context returning the caller's claims`

**When:** `claims` is missing or not a function.
**Why:** the guard cannot tell who is calling.
**Fix:**

```ts
claims: (ctx: { request: Request }) => ({ authenticated: ctx.request.headers.has('authorization') })
```

### `<limixGuard() | limixGraphql()>: pass `app`, the alxia app (or group) the guard is used on`

**When:** `app` is missing, or has no `routes` array.
**Why:** the guard checks the rules against the routes the app declares, so it
needs the app (or the group) it is used on.
**Fix:**

```ts
const app = alxia()
app.use(limixGuard({ policy, claims, app }))
```

### `<limixGuard() | limixGraphql()>: `mapRefusal` is a function`

**When:** `mapRefusal` is given and is not a function.
**Why:** it is called with each refusal.
**Fix:**

```ts
mapRefusal: (refusal) => (refusal.status === 401 ? { code: 'app.sign-in' } : undefined)
```

### `<limixGuard() | limixGraphql()>: `onMismatch` is a function`

**When:** `onMismatch` is given and is not a function.
**Why:** it is called once per policy that does not fit the app, with the problems.
**Fix:**

```ts
onMismatch: (problems) => logger.error({ problems })
```

### `limixGraphql(): `nonNull` is 'refuse' or 'allow'`

**When:** `nonNull` is given to `limixGraphql` and is neither value.
**Why:** it says what a non-null named field does: `'refuse'` (default) rejects
the schema at setup, `'allow'` lets a refusal null its parent.
**Fix:**

```ts
limixGraphql(app, { schema, limix, nonNull: 'allow' })
```

### `limixGraphql(): `statusExtension` is a boolean`

**When:** `statusExtension` is given to `limixGraphql` and is not `true` or `false`.
**Why:** it only switches `extensions.status` on or off for every refused field.
**Fix:**

```ts
limixGraphql(app, { schema, limix, statusExtension: false })
```

### `evaluateRest: the claims function must return a claims object`

### `limix-graxia: `claims` must return a claims object ({ authenticated: boolean, ... })`

**When:** the `claims` function of `limixGuard` (REST, the first message) or of
`limixGraphql`'s `limix` (GraphQL, graxia's message) resolves to `undefined`,
`null` or anything but an object.
**Why:** a rule never runs on claims it did not get.
**Fix:** return an object, `{}` for an anonymous caller:

```ts
claims: (ctx) => ctx.session?.claims ?? {}
```

### `<limixGuard() | limixGraphql()>: the rules use relations; pass `relations`, a RelationChecker (janusRelations() from @softistx/limix-janus) or a function of the context returning one`

**When:** a static policy has a rule with `relations` and the options have no
`relations`.
**Why:** the first request that reached such a rule would fail, so setup fails
instead. A policy that comes from a source cannot be checked this early: see
the `no-relation-checker` entry under Refusals.
**Fix:**

```ts
import { janusRelations } from '@softistx/limix-janus'
limixGuard({ policy, claims, app, relations: janusRelations(/* ... */) })
```

### `limixGuard(): this app already has a limix guard; one rule set guards one service. Put the guard on a group to keep it to part of the routes`

**When:** a second `limixGuard` is given the same `app`.
**Why:** one app has one rule set. Two guards would judge every request twice.
**Fix:** give the second guard a group, and the group as its `app` (the group's
guard then judges its routes alone: see
[several rules files on one app](alxia.md#several-rules-files-on-one-app)):

```ts
app.group('/admin', (admin) => {
  admin.use(limixGuard({ policy: adminRules, claims, app: admin }))
  return admin.get('/stats', handler)
})
```

### A group's routes are refused by the outer rules

**When:** a route of a group answers 403 (or 401) from the outer file's rules
though the group's own rules allow it.
**Why:** the outer guard leaves a route to the group's guard only when that guard
comes right after it in the route's chain and the group declared the route. It
judges as well when the group has no guard of its own, the guard was given another
`app`, a hook stands between the guards, the guard comes from a plugin mounted
under a prefix it does not know or from a plugin without a prefix, or the guard
was used with a path: `use('/users', guard)` keeps the hook on the routes the path
reaches, which the group's guard then takes, and the other routes stay with the
outer rules.
**Fix:** `group.use(limixGuard({ ..., app: group }))` first in the group, with the
group as `app`; give a plugin that carries a guard a prefix of its own. See
[several rules files on one app](alxia.md#several-rules-files-on-one-app).

### A plugin's GraphQL endpoint answers 403 under a host prefix

**When:** a plugin with its own `limixGuard` and `limixGraphql` is mounted under
a host prefix (or inside a prefixed group) and its endpoint answers 403, even to
a caller the field rules allow.
**Why:** the plugin's guard finds the endpoint only through the host guard, which
tells it which definition it matched. A host with no `limixGuard` places nothing,
so the plugin guard judges the endpoint as a REST route and refuses it (closed).
**Fix:** put a `limixGuard` on the host (declared before the plugin); a group does
not help without one. See
[several rules files on one app](alxia.md#several-rules-files-on-one-app).

### `checkGuard(): <METHOD path>: a hook stands between this guard and the group's guard, so both judge it; put the group's guard first in the group and limixGuard last among the app's own middlewares`

**When:** `checkGuard(guard, app)` returns a `separated-guards` issue (also thrown at start) for a route a group's or
plugin's guard owns, behind a hook that is not that guard.
**Why:** a middleware between the two guards, such as a cache that answers from a
store, answers before the inner guard. The outer guard then keeps judging the
route (closed), so the inner rules never apply alone.
**Fix:** move the middleware after the group's guard, or `app.use(limixGuard(...))`
after the app's other middlewares.

### `limixGuard(): routes declared before the guard never run it and stay open: <METHOD path, ...>`

**When:** the `app` given to `limixGuard` already holds a route or a socket
(`GET /health`, `WS /sock`) other than a `limixGraphql` endpoint.
**Why:** a middleware runs only for the routes declared after it. A route
declared first never runs the guard, whatever the rules say.
**Fix:** declare the guard first, then the routes; a health route gets a
`public: true` rule:

```ts
app.use(limixGuard({ policy, claims, app }))
app.get('/health', ({ reply }) => reply(200, { ok: true })) // rule: '/health': { GET: { public: true } }
```

### `<limixGuard() | limixGraphql()>: the policy does not fit:` `- <where>: the relation rung's code "<code>" is outside `auth.errors.`, which an alxia host reads its refusals by (...)`

**When:** a static policy has a relation rung (REST or GraphQL) with a `code`
outside `auth.errors.`.
**Why:** `@softistx/alxia-access`'s `refusalOf` reads only `auth.errors.` and
`tenancy.errors.`, so a host would not recognise the refusal.
**Fix:** rename the code in the rules file, or drop `code` to take the default:

```yaml
relations:
  - require: [[{ relation: viewer, type: note, from: param.id }]]
    code: auth.errors.not-a-viewer
```

A policy from a source is not thrown on: the REST guard answers
the `policy-mismatch` entry under Refusals, and `limixGraphql`'s field guard
answers 503 `policy-mismatch` the same way, until a valid policy is swapped in.
`onMismatch` (else `console.error`) hears it once per policy, even with
`limixGuard` and `limixGraphql` on one options object.

### `<limixGuard() | limixGraphql()>: the policy does not fit:` `- <where>: the condition "<name>"'s code "<code>" is outside `auth.errors.`, ...`

**When:** a static policy registers a `when` condition as `{ check, code }` with
a `code` outside `auth.errors.` (REST or GraphQL). `checkRoutes` reports it as a
`condition-code` issue.
**Why:** the same as for a rung: `refusalOf` of `@softistx/alxia-access` reads
only `auth.errors.` and `tenancy.errors.`.
**Fix:** give the condition a code under `auth.errors.`, or none (the refusal is
then `auth.errors.forbidden`, still with `params.condition`):

```ts
compilePolicy(rules, {
  conditions: {
    emailProved: { check: ({ claims }) => claims['emailVerified'] === true, code: 'auth.errors.email-unverified' },
  },
})
```

## createAuthz and the principal mapper

### ``createAuthz(): pass the options`` and the other `createAuthz()` messages

`createAuthz()` runs the guard's option checks when you call it, under its own
name: the messages are the `<limixGuard() | limixGraphql()>` ones above
(`pass `policy``, `pass `claims``, `` `mapRefusal` is a function ``, the rules use
relations) with `createAuthz()` as the prefix. Only the `app` check waits for
`authz.guard(app)`.

```ts
const authz = createAuthz({ policy: compilePolicy(definePolicy(document)), claims })
```

### ``claimsOfPrincipal(): pass the principal``

The reader of `principalClaims`, or your call, gave something that is not an
object. Return the principal, or `undefined` for an anonymous request.

### ``claimsOfPrincipal(): the principal needs a non-empty `sub` ``

The principal your reader returned has no `sub` (an empty string, or another
field name). Map it before returning it: `{ sub: token.sub, scopes: [...] }`.
Return `undefined` from a `principalClaims` reader for an anonymous request;
never an object without a caller. Inside the guard this error is not a
refusal: it reaches alxia's error handling and answers 500.

### ``claimsOfPrincipal(): the principal needs `scopes`, a list of strings ``

`scopes` is an array, not the space-separated `scope` string: split it
(`token.scope.split(' ')`) before giving it. An empty list is fine.

### ``claimsOfPrincipal(): a scope is a non-empty token with no whitespace; pass one entry per scope, not the space-separated string``

An entry of `scopes` is empty or holds a space: the string was put in the list
as one entry. Split it first: `token.scope.split(' ').filter(Boolean)`.

### ``claimsOfPrincipal(): `roles` is a list of strings when present ``

`roles` is a single string, or a list with something else in it. Give a list of
strings, or leave `roles` off.

### A GraphQL refusal ignores my `mapRefusal`

`mapRefusal` answered with a `Response`. That is a REST-only answer; a GraphQL
field takes `{ code, status, detail, params }` and keeps the default wording
for a `Response`. Return the object form when both transports need the wording.
See [Refusal wording on GraphQL](authz.md#refusal-wording-on-graphql).

## Checks

### ``<METHOD> <pattern>: no route of the app takes this rule, so the routes it was written for are left to `unmatched` ``

**When:** `checkRoutes(policy, app)` returns issues (`RouteIssue`: `kind`, `path`, `message`, `fix`); the line is `path: message`. Each issue is one problem:

- `unmatched-rule`: a typo in the rule, or a route that was removed (the same check the guard makes on the first request). A rule for method `*` is shown as `* /admin/*` and is taken by a route of any method.
- `rung-code`, `<where>: the relation rung's code "<code>" is outside `auth.errors.` ...`: as above.
- `condition-code`, `<where>: the condition "<name>"'s code "<code>" is outside `auth.errors.` ...`: see the entry above.

**Why:** the rule judges nothing, or a refusal would not be read.
**Fix:** correct the pattern (`/files/*path`, `/notes/:id`) or the route, then
run the check again. Call it after the routes are declared. A rule of the outer
file for a route a group's guard judges is not taken either: move it to that
group's file.

A route mounted only behind a flag needs a rule built from the same flag: see
[Routes mounted conditionally](alxia.md#routes-mounted-conditionally).

```ts
expect(checkRoutes(policy, app)).toEqual([])
```

### `checkGuard(): routes that never run the guard and stay open: <METHOD path, ...>`

**When:** `checkGuard(guard, app)` returns `open-route` issues for a route or
socket of `app` whose chain does not hold the guard; an app started through
`listen` throws this message (the guard registers the same check on `onStart`:
the server is stopped and the error logged, since alxia only logs what a start
hook throws).
**Why:** the route was declared before `app.use(guard)` (a guard built first,
a route, then `use()`), or outside the scope the guard was used in. It never
runs the rules. An app never started through `listen` answers the guarded routes
503 `policy-mismatch` instead.
**Fix:** use the guard before declaring the routes, and give it the app it is
used on:

```ts
app.use(limixGuard({ policy, claims, app }))
app.get('/admin', handler)
```

### `limix-alxia: a refusal's status is an HTTP error status (400 to 599), not <status>`

**When:** answering a request whose refusal, or the `status` your `mapRefusal`
returned, is not an integer from 400 to 599.
**Why:** a refusal is an error answer.
**Fix:** `RefusalAnswer.status` is typed as alxia's error statuses, so a `302`
is a compile error; the check stays for a value that gets past the types:

```ts
mapRefusal: (refusal) => ({ status: refusal.status === 401 ? 403 : 404 })
```

### `limix-alxia: the policy does not fit the app, every request is refused with 503:` `- <problem>`

**When:** logged once, with `console.error`, when a policy is first looked at
and does not fit the app's routes. Every request is then refused with
the `policy-mismatch` entry under Refusals. Give `onMismatch(problems)` to hear
it yourself instead: it is called once per unfit policy and the `console.error`
is then not written.
**Why:** the lines are the problems `checkRoutes` finds.
**Fix:** correct the rules or the routes; a source holding a fitting policy
swapped in clears it.

```ts
limixGuard({ policy, claims, app, onMismatch: (problems) => logger.error({ problems }) })
```

## Refusals

A refusal your `mapRefusal` words on GraphQL differently from REST: [A GraphQL refusal ignores my `mapRefusal`](#a-graphql-refusal-ignores-my-maprefusal).

### `503 { "code": "limix.errors.unavailable", "params": { "reason": "no-policy" } }`

**When:** a request reaches a route while the policy source holds no policy
(not loaded yet, or `swap(null)`).
**Why:** the guard fails closed. The claims are not read, `retry-after: 5` is
set, and `onUnavailable` is called once for the outage.
**Fix:** give the source a policy before the first request, and watch
`onUnavailable`:

```ts
const source = mutableSource()
source.swap(policy)
```

### `503 { "code": "limix.errors.unavailable", "params": { "reason": "policy-mismatch" } }`

**When:** the held policy does not fit the app's routes. It is decided once per
policy, on the first request.
**Why:** one of: a relation rung's `code` outside `auth.errors.`; a REST rule
that no route takes; a route of the app that does not run this guard
(`<route>: does not run this guard ...`: declared before the guard's `use()`,
or outside the scope it was used in). The log line (or `onMismatch`) lists which.
**Fix:** run `checkRoutes(policy, app)` in a spec to find the rule. Also check
the guard is given the app that serves the routes: see
[a fork answers 503 policy-mismatch](#a-fork-answers-503-policy-mismatch).
For a route that is mounted only behind a feature flag, build the rules from the
same flag: see
[Routes mounted conditionally](alxia.md#routes-mounted-conditionally).

### `503 { "code": "limix.errors.unavailable", "params": { "reason": "no-relation-checker" } }`

**When:** a policy from a source holds a rule with `relations` and the options
have no `relations`.
**Why:** the rule cannot be judged. A static policy fails at setup instead.
**Fix:**

```ts
limixGuard({ policy: source, claims, app, relations: janusRelations(/* ... */) })
```

See also: [a plugin's GraphQL endpoint answers 403 under a host prefix](#a-plugins-graphql-endpoint-answers-403-under-a-host-prefix) when the guard sits on a plugin.

### GraphQL answered by the REST guard

**When:** `POST /graphql` answers 401, 403 or 404 with a REST refusal, though
the field rules would allow the operation, or every GraphQL request is refused
under `unmatched: deny`.
**Why:** `limixGuard` leaves an endpoint to the field rules only when its
handler is one `limixGraphql` declared on the app the guard sits on (the
`app` of its options, or a group or plugin mounted on it). A GraphQL endpoint
declared on an app the guard is not on, or a REST route of your own at
`POST /graphql`, is judged by the REST rules, and under `unmatched: deny` with
no `/graphql` rule it is refused.
**Fix:** declare it on the guarded app (or a group or plugin of it), with the
same options object:

```ts
const limix = { policy, claims, app }
app.use(limixGuard(limix))
limixGraphql(app, { schema, limix })
```

### A fork answers 503 policy-mismatch

**When:** the guard sits on a base app (`base.use(limixGuard({ ..., app: base }))`)
and a rule names a route declared on `base.fork()` only.
**Why:** a guard checks the routes of the `app` it was given. A fork's routes are
not in `base.routes`, so no route of the app takes that rule and the guard
answers 503 `policy-mismatch`. Fork routes that a base route also takes are
judged, but by rules never checked against them.
**Fix:** each fork carries its own guard, given the fork:

```ts
const fork = base.fork()
fork.use(limixGuard({ policy, claims, app: fork }))
fork.get('/open', handler)
```

### A public route needs a token: bearer has no optional mode

**When:** a route the rules mark `public: true` answers 401 to a request with no
token.
**Why:** the guard is not what refuses. The bearer layer before it has no
optional mode: it refuses a missing token before the guard runs, so the rule
never gets a say.
**Fix:** keep the public routes out of the bearer layer's reach (a group of
their own, or a layer of your own that lets a missing token through as an
anonymous caller), and let `claims` return `{ authenticated: false }` for it:

```ts
claims: (ctx: { user?: { id: string } }) =>
  ctx.user ? { authenticated: true, subject: { type: 'user', id: ctx.user.id } } : { authenticated: false }
```

### My tenant check no longer runs on a public route

**When:** an unknown or suspended tenant used to be refused (a `TenancyError`
thrown by `claims`) on every route, and now a `public` route, or any route
under `unmatched: allow`, answers 200.
**Why:** `claims` is read only when the matched rule needs the caller, so a
public route never runs it.
**Fix:** move the check into a middleware declared before `limixGuard` (see
[Claims and tenants](alxia.md#claims-and-tenants)); `claims` keeps building the
caller.
