import { describe, expect, test } from 'bun:test';
import { type Claims, compilePolicy, definePolicy } from '@softistx/limix';
import { guardSchema } from './guard';
import { as } from './guard.fixtures';
import { claims, fixtureSchema, run } from './schema.fixtures';

describe('guardSchema, a refusal code per condition', () => {
	const gated = (check: () => boolean) =>
		guardSchema(fixtureSchema(), {
			policy: compilePolicy(
				definePolicy({
					limix: 1,
					global: { unmatched: 'deny' },
					graphql: { Query: { me: { authenticated: true, when: ['gate'] } } },
				}),
				{
					conditions: {
						gate: { check, code: 'auth.errors.email-unverified' },
					},
				},
			),
			claims: (ctx: { who: Claims }) => ctx.who,
		});

	test('a failing coded condition carries its code and params.condition, status 403', async () => {
		const result = await run(
			gated(() => false),
			'{ me }',
			as(claims.reader),
		);
		expect(result.data).toEqual({ me: null });
		expect(result.errors?.[0]?.extensions).toMatchObject({
			code: 'auth.errors.email-unverified',
			status: 403,
			params: { condition: 'gate' },
		});
	});

	test('a passing coded condition allows, and a throwing one still refuses with 403', async () => {
		expect(
			(
				await run(
					gated(() => true),
					'{ me }',
					as(claims.reader),
				)
			).errors,
		).toBeUndefined();
		const thrown = await run(
			gated(() => {
				throw new Error('boom');
			}),
			'{ me }',
			as(claims.reader),
		);
		expect(thrown.errors?.[0]?.extensions).toMatchObject({
			code: 'auth.errors.email-unverified',
			status: 403,
		});
	});
});
