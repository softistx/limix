---
"@softistx/limix-graxia": minor
"@softistx/limix-alxia": minor
---

Breaking for direct `refusalError` callers: pass `ctx` beside `mapRefusal`.

`mapRefusal` of limix-graxia gets the context of the refusal's own operation as a third argument, `(refusal, at, ctx)`, so a refusal can be worded for its caller (their language, say). A function of two arguments still works. `MapRefusal` takes the context type, `MapRefusal<Ctx extends object = Empty>`, and `LimixGraxiaOptions<Ctx>.mapRefusal` is `MapRefusal<Ctx>`. `refusalError` and `RefusalErrorOptions` are generic in `Ctx`: a `mapRefusal` comes with a `ctx` of the same type. limix-alxia's `LimixGraphqlExtras<Ctx>.mapRefusal` is `MapRefusal<ServerContext<Ctx>>`, so `limixGraphql` hands it the request context. Fixes #80.
