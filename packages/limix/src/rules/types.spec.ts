import { expect, test } from 'bun:test';
import type { z } from 'zod';
import type { zGraphqlRule } from './graphql';
import type { zMethods, zRestRule } from './rest';
import type { RulesSchema } from './schema';
import type { relationTermObject } from './terms';
import type {
	GraphqlRule,
	RelationTerm,
	RestMethods,
	RestRule,
	Rules,
} from './types';

type Inferred = z.infer<typeof RulesSchema>;
type Mutual<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

// A drift between the explicit types and the schema fails `bun check`.
export const _rules: Mutual<Rules, Inferred> = true;
// The schema types the keys of `rest` and `graphql` as the explicit `Rules`
// (an intersection of records infers nothing useful), so the rule and method
// shapes are held to their own schemas.
export const _rest: Mutual<RestRule, z.infer<typeof zRestRule>> = true;
export const _methods: Mutual<RestMethods, z.infer<typeof zMethods>> = true;
export const _graphql: Mutual<GraphqlRule, z.infer<typeof zGraphqlRule>> = true;

// A rule is read under a path pattern and a method, nested only.
type RestEntries = NonNullable<Rules['rest']>;
export const _nestedRest: Mutual<RestMethods['GET'], RestRule | undefined> =
	true;
export const _pattern: Mutual<RestEntries[string], RestMethods> = true;

// The term type is held to the zod object under its refine (the schema's own
// type is cast to it, so only this comparison sees a key or a value drifting).
type RawRelationTerm = z.infer<ReturnType<typeof relationTermObject>>;
type AllKeys<T> = T extends unknown ? keyof T : never;
export const _termKeys: Mutual<
	AllKeys<RelationTerm>,
	keyof RawRelationTerm
> = true;
export const _termValues: [RelationTerm] extends [RawRelationTerm]
	? true
	: false = true;

// A type alias, not an interface, so a `Rules` value assigns to a record.
export const _record: Record<string, unknown> = {} as Rules;

test('the explicit Rules type matches the schema', () => {
	expect(
		_rules &&
			_rest &&
			_methods &&
			_graphql &&
			_pattern &&
			_nestedRest &&
			_termKeys &&
			_termValues,
	).toBe(true);
});
