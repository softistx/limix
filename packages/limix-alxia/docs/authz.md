# `createAuthz`: the whole wiring in one call

An alxia API that enforces limix rules wires the same four things every time:
the rules, who is calling, the relations port and the wording of refusals,
once for the REST guard and again for the GraphQL endpoint. `createAuthz` takes
them once and hands back the guard and the GraphQL mount.

## The full wiring

```ts
import { alxia, defineMiddleware } from '@softistx/alxia'
import { compilePolicy, definePolicy } from '@softistx/limix'
import { createAuthz, type Principal, principalClaims } from '@softistx/limix-alxia'
import { limixGraphql } from '@softistx/limix-alxia/graphql'
import { buildSchema } from 'graphql'

// Your OIDC resource-server check: the verified principal, or undefined.
declare function verify(request: Request): Promise<Principal | undefined>

// It puts the principal on the context, before the guard.
const oidc = defineMiddleware(async (ctx, next) =>
  next({ principal: await verify(ctx.request) }),
)

const policy = compilePolicy(definePolicy({
  limix: 1,
  global: { unmatched: 'deny' },
  rest: {
    '/health': { GET: { public: true } },
    '/reports': { GET: { permissions: [['reports:read']] } },
  },
  graphql: { Query: { reports: { permissions: [['reports:read']] } } },
}))

const authz = createAuthz({
  policy,
  claims: principalClaims(), // reads ctx.principal
  mapRefusal: (refusal) => {
    switch (refusal.code) {
      case 'auth.errors.unauthenticated':
        return { code: 'UNAUTHENTICATED', detail: 'Not signed in' }
      case 'auth.errors.forbidden':
        return { code: 'FORBIDDEN', detail: 'Not allowed' }
      default:
        return undefined // keep limix's own answer
    }
  },
})

const app = alxia().use(oidc)
app.use(authz.guard(app)) // before the routes: a route declared earlier stays open
app.get('/health', ({ reply }) => reply(200, { ok: true }))
app.get('/reports', ({ reply }) => reply(200, []))
limixGraphql(app, {
  schema: buildSchema('type Query { reports: [String] }'),
  ...authz.graphql(app),
})
```

`principalClaims()` without an argument reads `ctx.principal`; give it a
reader, `principalClaims((ctx) => sessions.get(ctx.request))`, when the
principal lives elsewhere.

One context serves REST and GraphQL, so `claims` (and `mapRefusal`) must read
keys both have: `request`, and what your middlewares added.

## Options

| Option | Effect |
| --- | --- |
| `policy` | A compiled policy or a policy source (`mutableSource`, the remote client). A source that holds none yet refuses every request with 503 |
| `claims` | `(ctx) => Claims \| Promise<Claims>`, read once per request and only when the matched rule needs the caller |
| `relations` | A `RelationChecker`, or a function of the context. Required when the rules use relations |
| `mapRefusal` | `(refusal, ctx) => RefusalAnswer \| Response \| undefined`, the REST signature. A refusal carries `code`, `status` and `params`, so the wording can depend on `refusal.status` |
| `onUnavailable`, `onMismatch` | As on `limixGuard` |

It returns:

| Member | What it is |
| --- | --- |
| `guard(app)` | `limixGuard` with the options above. Give it the app (or group) whose routes it judges |
| `graphql(app)` | `{ limix, mapRefusal? }`, spread into `limixGraphql`'s options. It mounts nothing itself |
| `options(app)` | The shared `LimixAlxiaOptions` object, the same one on every call for an app (so an outage is reported once for REST and GraphQL), when you want to build the pieces yourself |

`createAuthz` runs the guard's option checks at once, under its own name
(`policy`, `claims`, `mapRefusal`, relations the rules need); the `app` and a
policy that fits its routes are checked when you call `guard(app)`.

## Refusal wording on GraphQL

`graphql(app).mapRefusal` adapts yours to a GraphQL field: `code`, `status` and
`params` pass through, and `detail` becomes the error's `message`. The field
the refusal belongs to (`at`) is not passed to your function. A `Response`
answer is a REST answer: a GraphQL field keeps the default wording for it
(see [A GraphQL refusal ignores my `mapRefusal`](troubleshooting.md#a-graphql-refusal-ignores-my-maprefusal)).

## The principal mapper

`claimsOfPrincipal(principal, { subjectType? })` turns a verified principal
into limix claims. The principal is plain data, so any resource-server
middleware's output fits and nothing from an auth package is imported:

```ts
interface Principal {
  sub: string
  tenant?: string
  scopes: readonly string[] // one token each, not the space-separated string
  roles?: readonly string[]
  clientId?: string
}
```

| Principal | Claims |
| --- | --- |
| (always) | `authenticated: true` |
| `sub` | `subject: { type: 'user', id: sub }` (`subjectType` changes the type) |
| `scopes` | `scope`: the scopes joined by a space, which `permissions` rules read |
| `roles` | `roles`, only when present |
| `tenant`, `clientId` | the same-named claims, readable by a `when` condition |

`principalClaims(read, options?)` is the `claims` function over a reader:
`undefined` or `null` from `read` is `{ authenticated: false }`, anything else is
mapped. It throws a `TypeError` for a principal with no `sub`, whose `scopes`
is not a list of tokens (no empty entry, no whitespace) or whose `roles` is not
a list of strings. Inside the guard that error is not a refusal: it reaches
alxia's error handling and answers 500, the right answer to a middleware that
produced a malformed principal.

```ts
import { claimsOfPrincipal } from '@softistx/limix-alxia'

claimsOfPrincipal({ sub: 'u1', tenant: 'acme', scopes: ['reports:read'] })
// { authenticated: true, subject: { type: 'user', id: 'u1' },
//   scope: 'reports:read', tenant: 'acme' }
```

Roles that are relations (asked on demand through the relations port) are left
off the principal: put them in `relations`, not in the token. See also
[Claims and tenants](alxia.md#claims-and-tenants) and
[Troubleshooting](troubleshooting.md#createauthz-and-the-principal-mapper).
