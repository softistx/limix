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

describe('guardSchema, a condition that throws a refusal', () => {
	const gated = guardSchema(fixtureSchema(), {
		policy: compilePolicy(
			definePolicy({
				limix: 1,
				global: { unmatched: 'deny' },
				graphql: { Query: { me: { authenticated: true, when: ['plan'] } } },
			}),
			{
				conditions: {
					plan: async () => {
						throw Object.assign(new Error('the plan store is down'), {
							code: 'auth.errors.unavailable',
							status: 503,
						});
					},
				},
			},
		),
		claims: (ctx: { who: Claims }) => ctx.who,
	});

	test('answers its code and status, not forbidden, and none of its message', async () => {
		const result = await run(gated, '{ me }', as(claims.reader));
		expect(result.data).toEqual({ me: null });
		expect(result.errors?.[0]?.message).toBe('auth.errors.unavailable');
		expect(result.errors?.[0]?.extensions).toEqual({
			code: 'auth.errors.unavailable',
			status: 503,
			http: { status: 503, headers: { 'retry-after': '5' } },
		});
	});
});
