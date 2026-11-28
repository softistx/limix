import { type Claims, compilePolicy, definePolicy } from '@softistx/limix';
import { guardSchema } from './guard';
import { fixtureSchema, policy } from './schema.fixtures';

export const nestedOnly = compilePolicy(
	definePolicy({
		limix: 1,
		global: { unmatched: 'allow' },
		graphql: { Note: { body: { authenticated: true } } },
	}),
);
export const as = (c: Claims) => ({ who: c });
export const guard = (extra = {}) =>
	guardSchema(fixtureSchema(), {
		policy,
		claims: (ctx: { who: Claims }) => ctx.who,
		...extra,
	});
