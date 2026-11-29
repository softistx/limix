# `createAuthz`: the whole wiring in one call

An alxia API that enforces limix rules wires the same four things every time:
the rules, who is calling, the relations port and the wording of refusals,
once for the REST guard and again for the GraphQL endpoint. `createAuthz` takes
them once and hands back the guard and the GraphQL mount.

## The full wiring

```ts
import { alxia } from '@softistx/alxia'
import { compilePolicy, definePolicy } from '@softistx/limix'
import { createAuthz, principalClaims, type Principal } from '@softistx/limix-alxia'
import { limixGraphql } from '@softistx/limix-alxia/graphql'
import { buildSchema } from 'graphql'

// What your OIDC resource-server middleware verified, kept per request.
const principals = new WeakMap<Request, Principal>()

const rules = compilePolicy(definePolicy({
  limix: 1,
  global: { unmatched: 'deny' },
  rest: {
    '/health': { GET: { public: true } },
    '/reports': { GET: { permissions: [['reports:read']] } },
  },
  graphql: { Query: { reports: { permissions: [['reports:read']] } } },
}))

const authz = createAuthz({
  rules,
  claims: principalClaims((ctx: { request: Request }) => principals.get(ctx.request)),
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

const app = alxia()
app.use(authz.guard(app)) // before the routes: a route declared earlier stays open
app.get('/health', ({ reply }) => reply(200, { ok: true }))
app.get('/reports', ({ reply }) => reply(200, []))
limixGraphql(app, {
  schema: buildSchema('type Query { reports: [String] }'),
  ...authz.mount(app),
})
```

## Options

| Option | Effect |
| --- | --- |
| `rules` | A compiled policy or a policy source (`mutableSource`, the remote client). A source that holds none yet refuses every request with 503 |
| `claims` | `(ctx) => Claims \| Promise<Claims>`, read once per request and only when the matched rule needs the caller |
| `relations` | A `RelationChecker`, or a function of the context. Required when the rules use relations |
| `mapRefusal` | `(refusal, ctx) => RefusalAnswer \| Response \| undefined`, the REST signature |
| `onUnavailable`, `onMismatch` | As on `limixGuard` |

It returns:

| Member | What it is |
| --- | --- |
| `guard(app)` | `limixGuard` with the options above. Give it the app (or group) whose routes it judges |
| `mount(app)` | `{ limix, mapRefusal? }`, spread into `limixGraphql`'s options |
| `options(app)` | The shared `LimixAlxiaOptions` object, when you want to build the pieces yourself |

`createAuthz` checks `rules` and `claims` at once; the remaining checks (the
`app`, relations, a policy that fits the routes) are `limixGuard`'s and run
when you call `guard(app)`.

## Refusal wording on GraphQL

`mount(app).mapRefusal` adapts yours to a GraphQL field: `code`, `status` and
`params` pass through, and `detail` becomes the error's `message`. A `Response`
answer is a REST answer: a GraphQL field keeps the default wording for it.

## The principal mapper

`claimsOfPrincipal(principal, { subjectType? })` turns a verified principal
into limix claims. The principal is plain data, so any resource-server
middleware's output fits and nothing from an auth package is imported:

```ts
interface Principal {
  sub: string
  tenant?: string
  scopes: readonly string[] // one entry each, not the space-separated string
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
mapped. It throws a `TypeError` for a principal with no `sub` or whose `scopes`
is not a list.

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
