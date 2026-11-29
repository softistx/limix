---
name: use-limix
description: >-
  Wire and use @softistx/limix and its sibling packages in an application:
  pick the package by need (core rules and evaluation, the alxia or graxia
  guard, janus relations, codegen types, signed remote policies) and follow
  the code-first path: limix-codegen types, definePolicy, compilePolicy, the
  guard, and coverage in the green bar. This is the index: the packages ship
  the detail. Use when an app depends on any @softistx/limix* package; when it
  writes or changes an authorization policy (roles, permissions, conditions,
  relations, public or authenticated routes and fields); when it adds a REST
  route, a GraphQL field or any operation that needs a rule; or when an error
  mentions limix, auth.errors.*, policy-mismatch or a refusal.
---

# Skill: Use the limix packages

This skill is the index and the recipe: which package, the code-first path
from types to green bar, the traps. The detail lives in what each package
ships, and **the installed copy is the one that matches the app's version**.
Read it there, never from memory.

```
node_modules/@softistx/<pkg>/README.md                 Usage and Traps: read before writing code
node_modules/@softistx/<pkg>/docs/README.md            every guide, and when to read it
node_modules/@softistx/<pkg>/docs/troubleshooting.md   every error, by the message you see
node_modules/@softistx/<pkg>/docs/roadmap.md           what is next, what is not planned
```

In a monorepo the packages may sit in a parent's `node_modules`: look up the
tree. `references/packages.md` (generated) lists every package with its entry
points, peers and the exact docs pages it ships. The tarball carries no
`CHANGELOG.md`: version history is the `limix-upgrade-assistant` agent's job.
A complete runnable app (REST and GraphQL behind one policy, generated types,
coverage spec) is
[`examples/books`](https://github.com/softistx/limix/tree/develop/examples/books)
in the repository: it is not in the tarball.

The packages are published with restricted access: installing them needs an
npm token that can read the `@softistx` scope. Every package needs
`typescript` 6 or 7 and `"moduleResolution": "bundler"`.

## 1. Choose the package by need

| Need | Package | Open first |
| --- | --- | --- |
| Rules (`definePolicy`, `compilePolicy`), evaluation, relations port, `coverage`, `explain`, remote client | `@softistx/limix` | `docs/rules.md`, `docs/evaluation.md`, `docs/coverage.md` |
| Guard REST routes of an alxia app, and `limixGraphql` (GraphQL endpoint behind the same rules); `createAuthz` wires both in one call, with `principalClaims` for an OIDC principal | `@softistx/limix-alxia` | `docs/authz.md`, `docs/alxia.md` |
| Guard the fields of a graxia / graphql-js schema (`guardSchema`, `limixGraxia`), `@needs` checks | `@softistx/limix-graxia` | `docs/graphql.md`, `docs/needs.md` |
| Relations answered by janus permissions (`janusRelations`, `checkModel`) | `@softistx/limix-janus` | `docs/janus.md` |
| Types for a code-first policy from the API's operations, a starter `policy.ts`, `--check` | `@softistx/limix-codegen` (dev dependency) | `docs/writing-rules.md`, `docs/codegen.md` |
| Sign rules as a JWS and serve them with their JWKS (remote policies) | `@softistx/limix-publish` | `docs/publishing.md`, and core `docs/remote.md` for the reading side |

Install the core and the integration for the app's transport; each integration
peers `@softistx/limix`. The peers and their ranges are in
`references/packages.md` and in each README's Install section. Where the
claims come from (a janus session, a verified token) is the app's `claims`
function: limix trusts what it returns.

## 2. The code-first path, end to end

An app writes its policy in TypeScript with `definePolicy`, typed by
`limix-codegen`, and compiles it with `compilePolicy`. A YAML or JSON rules
file is the other format (`parseRules`, `loadRules` from `@softistx/limix/bun`,
remote policies): codegen does not type it, so check it with coverage. The steps:

### 2.1 Generate the operation types

```sh
bun add -d @softistx/limix-codegen
limix-codegen init --openapi openapi.yaml --graphql schema.graphql   # once: a starter src/policy.ts
limix-codegen generate --openapi openapi.yaml --graphql schema.graphql
```

- `generate` writes `src/generated/limix.ts`: it registers the operations in
  core's `Register` by module augmentation and exports `RestRules` and
  `GraphqlRules`. Commit it, keep it inside the tsconfig `include`, and keep
  formatters and linters off it.
- REST comes from an OpenAPI or Swagger 2 document (`--openapi`), GraphQL from
  SDL (`--graphql`, which needs the optional peers `@softistx/limix-graxia`
  and `graphql`). A key is checked only when its input was given.
- With graphql-codegen already in the app, the plugin
  `@softistx/limix-codegen/graphql-codegen` writes the same file from the
  schema it holds (`config: { openapi }` for REST); run it with
  `bun --bun graphql-codegen` when `openapi` is given.
- `init` never overwrites an existing file; `--flat` writes one key per
  operation. Read `docs/codegen.md` for the flags and the OpenAPI path
  conversion.

### 2.2 Declare the vocabulary, by hand

Codegen never reads the policy, so role and permission names are declared once
in a `declare module '@softistx/limix' { interface Register { role: …; permission: … } }`
block of your own (never inside the generated file, which `generate`
rewrites). `docs/writing-rules.md` section 2 has it. Condition names come from
the `conditions` object you give `definePolicy`.

### 2.3 Write the policy

```ts
import './generated/limix'
import './vocabulary'
import { type ConditionMap, compilePolicy, definePolicy } from '@softistx/limix'

const conditions = {
  ownsBook: {
    check: ({ claims, request, args }) => true, // your test; a bare function works too
    code: 'auth.errors.not-owner', // optional, under auth.errors.
  },
} satisfies ConditionMap

export const rules = definePolicy(
  {
    limix: 1,
    global: { unmatched: 'deny' },
    rest: {
      'GET /books': { public: true },
      'DELETE /books/:id': { roles: [['admin']] },
      '/books/:id': { PUT: { roles: [['editor']], when: ['ownsBook'] } },
    },
    graphql: { 'Query.me': { authenticated: true } },
  },
  { conditions },
)
export const policy = compilePolicy(rules, { conditions })
```

- Terms of a rule: `roles` and `permissions` are lists of alternatives (outer
  OR, inner AND), `when` names conditions registered in code, `relations`
  asks the relation port about one object, `authenticated: true` needs a
  signed-in caller, `public: true` admits anyone (`docs/rules.md`, "Terms of a
  rule").
- `global.unmatched: 'deny'` makes the policy the list of what the service
  exposes. Rules are first-match in document order: the specific rule goes
  above the wildcard.
- A condition is a function or `{ check, code? }`; it receives
  `{ claims, request, args, source, info }` (REST fills `request`, GraphQL
  fills `args` and `source`). Give `definePolicy` and `compilePolicy` the same
  `conditions` object: the first only reads its keys to type `when`, the
  second runs it.
- Claims are `{ authenticated, subject?: { type, id }, roles?, permissions?,
  scope? }` (`docs/evaluation.md`). A permission must be in the space-separated
  `scope`, and also in `permissions` when that list is present; without
  `scope` none holds. Relations need
  `claims.subject`.
- Flat keys (`'GET /books'`, `'Query.me'`, `'Note.*'`) exist in `definePolicy`
  only; a rules file is nested.
- **Split files**: keep a block per concern, each checked where it is written
  with the types the generated file exports, and give the list to
  `definePolicy`:

  ```ts
  import type { RestRules } from '../generated/limix'
  export const booksRest = { 'GET /books': { public: true } } satisfies RestRules<'ownsBook'>
  // definePolicy({ …, rest: [booksRest, adminRest], graphql: booksGraphql }, { conditions })
  ```

  List order is first-match order; a rule written in two blocks is refused
  (`docs/writing-rules.md` section 7, `docs/rules.md` "Splitting a policy
  across files").
- Relations through janus: `janusRelations({ access })` from
  `@softistx/limix-janus` is the `relations` option of the guard; run
  `checkModel(policy, model)` in a spec so a typo fails at startup.

### 2.4 Wire the guard

REST on alxia, the short way (`docs/authz.md`): `createAuthz` takes the rules,
the claims, the relations and the refusal wording once;
`claims: principalClaims((ctx) => ctx.principal)` maps a verified OIDC principal
`{ sub, tenant?, scopes, roles?, clientId? }`.

```ts
const authz = createAuthz({ rules: policy, claims: principalClaims(readPrincipal), relations, mapRefusal })
app.use(authz.guard(app))                              // before every route
limixGraphql(app, { schema, ...authz.mount(app) })     // optional, from '@softistx/limix-alxia/graphql'
```

The same by hand (`docs/alxia.md`):

```ts
const limix: LimixAlxiaOptions<{ request: Request }> = { policy, claims: yourClaims, app }
app.use(limixGuard(limix))        // before every route
limixGraphql(app, { schema, limix })   // from '@softistx/limix-alxia/graphql': the SAME options object
```

GraphQL on graxia (`docs/graphql.md` of limix-graxia):

```ts
const options: LimixGraxiaOptions<{ request: Request }> = { policy, claims: yourClaims }
const graxia = createGraxia({
  schema: guardSchema(schema, options),   // never the original schema
  plugins: [limixGraxia(options)],
  context: ({ request }: { request: Request }) => ({ request }),  // annotate ctx, or plugins see {}
})
```

- `claims(ctx)` is read once per request (REST) or per operation (GraphQL),
  only when the matched rule needs the caller.
- `mapRefusal` rewords a refusal. The REST guard's takes `(refusal, ctx)`;
  limix-graxia's and `limixGraphql`'s take `(refusal, at, ctx)` (`ctx` is the
  context of the refusal's own operation). `refusalError` takes `ctx` beside
  `mapRefusal`.
- `nonNull: 'refuse' | 'allow'` and `statusExtension` (default `true`: the
  status in `extensions.status`) are options of `guardSchema` and
  `limixGraxia` and of `limixGraphql`.
- Refusal codes: `auth.errors.unauthenticated` (401), `auth.errors.forbidden`
  (403), `auth.errors.not-found` (404), a rule's own `auth.errors.*` code,
  `limix.errors.unavailable` (503). A refused top-level GraphQL field answers
  with its HTTP status; a refused nested field answers 200 with the error in
  `errors`.

### 2.5 Keep it honest in the green bar

Two checks, both cheap, both in the app's `verify` / CI:

```json
{ "scripts": { "limix:check": "limix-codegen generate --openapi openapi.yaml --graphql schema.graphql --check" } }
```

- `generate --check` exits 1 when the committed types are missing or out of
  date.
- A coverage spec (`@softistx/limix/coverage`) fed with the real operations:
  `alxiaOperations(app)` from `@softistx/limix-alxia`, `graphqlOperations(sdl)`
  from `@softistx/limix-graxia` (or `/operations`). Assert that no operation is
  `uncovered` and that `report.stale` is empty (a rule reaching nothing: a
  typo, a removed route, a shadowed rule). See `docs/coverage.md` and
  `examples/books/src/coverage.spec.ts`.
- Also in specs when they apply: `checkRoutes(policy, app)` and
  `checkGuard(guard, app)` (limix-alxia) and `checkNeeds(policy, schema)`
  (limix-graxia), each returning an empty list when fine.

### 2.6 Recipe: add an operation

1. Add the route to the OpenAPI document or the field to the SDL.
2. Run `limix-codegen generate …` and commit `src/generated/limix.ts`.
3. Write its rule in the policy block it belongs to (above any wildcard that
   would take it). Under `unmatched: 'deny'` it is refused until then.
4. Add a new role, permission or condition name to the vocabulary or the
   `conditions` object if the rule needs one.
5. Run the typecheck, the coverage spec and `limix:check`.

### 2.7 Traps

Each is stated in the packages' README or troubleshooting page; the pointer
is given so you can read the full entry.

- **Only an inline object literal given to `definePolicy` is type-checked.** A
  variable, a spread or a parsed file is accepted unchecked; coverage is the
  net. A block kept in its own file is checked with `satisfies RestRules<…>`
  (`limix-codegen` `docs/troubleshooting.md`, "Nothing is refused").
- **`as const` on `roles` or `permissions` is refused** once names are
  declared, because the lists are mutable in the types. Write the body inline
  (same page).
- **Keys with `*` or `{` are not type-checked** (`'* /notes'`,
  `'/files/*path'`): coverage reports a rule that reaches nothing.
- **Keys are written without `global.basePath`.**
- **`public: true` cannot be combined with `roles`, `permissions`, `when` or
  `relations`, nor with `authenticated`**: `compilePolicy` throws
  (`limix` `docs/rules.md`, "`authenticated` and `public`").
- **A named non-null GraphQL field is refused at setup** (a refusal would null
  its parent): make it nullable or pass `nonNull: 'allow'`. A rule that is
  `public` and nothing else is exempt. A `Type.*` rule is checked against
  every non-null field it covers (limix-graxia `docs/graphql.md`, "The
  non-null rule").
- **A refusal code (a condition's `code`, a relation rung's `code`) must sit
  under `auth.errors.`** for an alxia host: `limixGuard` and `limixGraphql`
  refuse the policy at setup otherwise (limix-alxia `docs/troubleshooting.md`,
  "the policy does not fit").
- **Declare routes after `app.use(limixGuard(...))`**: a route declared before
  it stays open, and `limixGuard()` throws naming it. Pass the same options
  object to `limixGuard` and `limixGraphql`, and `limixGraphql` the guarded
  app.
- **Pass `guardSchema`'s result to `createGraxia`, never the original.**
- **`claims` is not read on a `public` rule or under `unmatched: allow`**: a
  tenant check that must hold there belongs in a middleware before the guard
  (limix-alxia `docs/alxia.md`, "Claims and tenants").
- **Declare the vocabulary after regenerating from codegen 0.3**, or `Register`
  reports `Subsequent property declarations must have the same type`.
- **A formatter rewriting `src/generated/limix.ts` makes `--check` fail**:
  exclude it from the formatter and the linter.
- **Two copies of `graphql`** stop the graphql-codegen plugin (`two copies of
  graphql`): dedupe it.

## 3. Other formats and remote policies

A YAML or JSON rules file (`parseRules`, or `loadRules` from
`@softistx/limix/bun`; JSON schema at `@softistx/limix/rules.schema.json`) and signed remote policies
(`@softistx/limix/remote` reading, `@softistx/limix-publish` emitting) have
their own guides: `docs/rules.md` and `docs/remote.md` of `@softistx/limix`,
`docs/publishing.md` of limix-publish. Moving from `@softistx/security` is
`docs/migrating-from-security.md`.

## 4. Upgrading

Use the `limix-upgrade-assistant` agent: it reads the installed and target
versions, collects the CHANGELOG entries in between and applies the
migrations that match the app.
