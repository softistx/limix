import { describe, expect, it } from 'bun:test';
import {
	isLimixRefusal,
	LIMIX_REFUSAL,
	LimixRefusal,
	type Refusal,
	refusalOfError,
} from './refusal';

describe('LimixRefusal', () => {
	it('carries a neutral code, status and params, and no HTTP type', () => {
		const refusal = new LimixRefusal('auth.errors.forbidden', 403, { a: 1 });
		expect(refusal.code).toBe('auth.errors.forbidden');
		expect(refusal.status).toBe(403);
		expect(refusal.params).toEqual({ a: 1 });
		expect(refusal).toBeInstanceOf(Error);
	});

	it('is a Refusal: the same three fields, read-only', () => {
		const refusal: Refusal = new LimixRefusal('x', 400, { a: 1 });
		expect(refusal).toMatchObject({ code: 'x', status: 400, params: { a: 1 } });
	});

	it('is registered under Symbol.for so another copy is recognised', () => {
		expect(Symbol.keyFor(LIMIX_REFUSAL)).toBe('limix.refusal');
	});
});

describe('isLimixRefusal', () => {
	it('recognises an instance and a lookalike carrying the registered symbol', () => {
		expect(isLimixRefusal(new LimixRefusal('x', 400))).toBe(true);
		expect(
			isLimixRefusal({ [Symbol.for('limix.refusal')]: true, code: 'x' }),
		).toBe(true);
	});

	it('refuses everything else', () => {
		for (const value of [null, undefined, 'x', {}, new Error('x')]) {
			expect(isLimixRefusal(value)).toBe(false);
		}
	});
});

describe('refusalOfError', () => {
	test('reads a code under auth.errors. or tenancy.errors. with a status', () => {
		expect(
			refusalOfError({ code: 'tenancy.errors.no-tenant', status: 404 }),
		).toEqual({ code: 'tenancy.errors.no-tenant', status: 404, params: {} });
		expect(
			refusalOfError({
				code: 'auth.errors.x',
				status: 403,
				params: { a: '1' },
			}),
		).toEqual({ code: 'auth.errors.x', status: 403, params: { a: '1' } });
	});

	test('reads nothing else', () => {
		expect(refusalOfError(new Error('x'))).toBeUndefined();
		expect(
			refusalOfError({ code: 'db.errors.x', status: 403 }),
		).toBeUndefined();
		expect(
			refusalOfError({ code: 'auth.errors.x', status: '403' }),
		).toBeUndefined();
		expect(refusalOfError(null)).toBeUndefined();
		expect(refusalOfError('auth.errors.x')).toBeUndefined();
	});
});
