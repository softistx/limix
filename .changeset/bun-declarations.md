---
"@softistx/limix": patch
"@softistx/limix-alxia": patch
"@softistx/limix-codegen": patch
"@softistx/limix-graxia": patch
"@softistx/limix-janus": patch
"@softistx/limix-publish": patch
---

The type declarations are now written by Bun's build. They resolve under
`"moduleResolution": "nodenext"` (and `"node16"`) as well as `"bundler"`: their
relative imports carry the `.js` Node needs. Declaration maps (`.d.ts.map`) no
longer ship. The API does not change, and there is nothing to adapt.

`@softistx/alxia` and `@softistx/alxia-graphql` do not yet ship declarations
that resolve under `nodenext`: with `limix-alxia`, keep `bundler` if
`skipLibCheck` is off.
