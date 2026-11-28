import { z } from 'zod';

/**
 * Keys `@softistx/security` 5 accepted and limix refuses, with what to write
 * instead. A key listed here fails with its hint rather than a bare
 * "unknown key".
 */
const REMOVED_KEYS: Readonly<Record<string, string>> = {
	keto: 'removed: use relations',
	authorities:
		'renamed: use roles (a list of alternatives, each a list that must all hold)',
	expression:
		'removed: a rules file carries no code. Register a predicate in code and name it with when: [name]',
	cors: 'removed: it was never enforced',
	rateLimit: 'removed: it was never enforced',
	providers: 'removed: it was never enforced',
};

/** What a relation rung used to call its keys. */
export const RELATION_RUNG_HINTS: Readonly<Record<string, string>> = {
	message: "renamed `code`: it is the refusal's code",
};

/** What a relation term used to call its keys. */
export const RELATION_TERM_HINTS: Readonly<Record<string, string>> = {
	namespace: 'renamed: use type',
	id: 'renamed: use from',
};

/** The refusal of a relation term that gives both `const` and `from`. */
export const CONST_AND_FROM_HINT =
	'`const` and `from` are exclusive: a term names its object id or reads it from the request';

/** A string with something in it besides whitespace: the rule for a `const` and a refusal `code`. */
export const nonBlank = (value: unknown): value is string =>
	typeof value === 'string' && NON_BLANK.test(value);

/** `nonBlank` as a pattern, which a JSON schema can carry (`pattern: "\\S"`). */
export const NON_BLANK = /\S/;

/** The refusal of a relation term whose `const` is not a non-blank string. */
export const CONST_EMPTY_HINT = '`const` must be a non-blank string';

/** The refusal of a refusal `code` that is not a non-blank string. */
export const CODE_BLANK_HINT = '`code` must be a non-blank string';

/** What `explain` says of a term whose `const` is not a non-blank string. */
export const CONST_EMPTY_NOTE = 'the `const` is not a non-blank string';

/** What `explain` says of a term that gives both `const` and `from`. */
export const CONST_AND_FROM_NOTE = '`const` and `from` are exclusive';

/** What a `$` in a role name used to mean. */
export const ROLE_DOMAIN_HINT =
	'`$domain` is removed: per-tenant roles are not in 1.0';

/** The message for the unknown keys of one object. */
export function unknownKeysMessage(
	keys: readonly string[],
	extra: Readonly<Record<string, string>> = {},
): string {
	return keys
		.map((key) => {
			const hint = extra[key] ?? REMOVED_KEYS[key];
			return hint ? `\`${key}\` is ${hint}` : `unknown key \`${key}\``;
		})
		.join('; ');
}

/** A strict object whose unknown keys are explained rather than just refused. */
export function strict<T extends z.ZodRawShape>(
	shape: T,
	extra?: Readonly<Record<string, string>>,
) {
	return z.strictObject(shape, {
		error: (issue) =>
			issue.code === 'unrecognized_keys'
				? unknownKeysMessage(issue.keys, extra)
				: undefined,
	});
}
