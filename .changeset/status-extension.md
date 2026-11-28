---
"@softistx/limix-graxia": minor
"@softistx/limix-alxia": minor
---

A refusal's GraphQL error can drop `extensions.status`: pass `statusExtension: false` to `guardSchema` and `limixGraxia` (and to `limixGraphql` in limix-alxia), for an API whose clients expect only the other extensions. `code` and `params` stay, and a refused top-level field still answers its HTTP status through `extensions.http`, so the response status is unchanged. `refusalError` takes the same option. The default is `true`, so nothing changes unless you set it; anything but a boolean throws "`statusExtension` is a boolean". Fixes #83.
