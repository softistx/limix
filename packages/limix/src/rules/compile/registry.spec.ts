import { describe, expect, it } from 'bun:test';
import { opensToAll } from '../../evaluation/rule';
import { isConditionEntry } from './registry';

describe('isConditionEntry', () => {
	const throwing = {
		get check(): never {
			throw new Error('boom');
		},
	};

	it.each<[string, unknown, boolean]>([
		['a function', () => true, true],
		['an entry', { check: () => true }, true],
		['an entry with a code', { check: () => true, code: 'X' }, true],
		['a blank code', { check: () => true, code: ' ' }, false],
		['no check', {}, false],
		['a check that is no function', { check: 1 }, false],
		['null', null, false],
		['a string', 'x', false],
		['a throwing getter, fail closed', throwing, false],
	])('%s', (_name, entry, expected) => {
		expect(isConditionEntry(entry)).toBe(expected);
	});
});

describe('opensToAll', () => {
	it.each<[string, unknown, boolean]>([
		['no rule', undefined, false],
		['an empty rule', {}, false],
		['public alone', { public: true }, true],
		['public false', { public: false }, false],
		['authenticated alone', { authenticated: true }, false],
		['public with roles', { public: true, roles: [['a']] }, false],
		['public with empty roles', { public: true, roles: [] }, false],
		['public with permissions', { public: true, permissions: [['a']] }, false],
		['public with when', { public: true, when: ['x'] }, false],
		['public with relations', { public: true, relations: [{}] }, false],
		['public with empty when', { public: true, when: [] }, true],
	])('%s', (_name, rule, expected) => {
		expect(opensToAll(rule as never)).toBe(expected);
	});
});
