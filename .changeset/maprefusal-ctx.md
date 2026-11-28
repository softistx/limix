---
"@softistx/limix-graxia": minor
"@softistx/limix-alxia": minor
---

`mapRefusal` of limix-graxia gets the context of the operation as its third argument, `(refusal, at, ctx)`, so a refusal can be worded for its caller (their language, say). `MapRefusal` takes the context type, `MapRefusal<Ctx extends object = Empty>`, and `LimixGraxiaOptions<Ctx>.mapRefusal` is `MapRefusal<Ctx>`; a function of two arguments still works. The context is always that of the refusal's own operation, for a guarded field, for the no-policy outage and for a refusal a resolver threw (kept in graxia's per-operation state, never in the plugin's scope), including two operations in flight and two subscriptions on one socket. `refusalError` takes `ctx` in its options. limix-alxia's `LimixGraphqlExtras<Ctx>.mapRefusal` is `MapRefusal<ServerContext<Ctx>>`. Fixes #80.
