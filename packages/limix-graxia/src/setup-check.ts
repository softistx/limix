import type { CompiledPolicy } from '@softistx/limix';
import { GraphQLNonNull, GraphQLObjectType, type GraphQLSchema } from 'graphql';
import { entryOf } from './governs';

const readsSource = (policy: CompiledPolicy, type: string, field: string) =>
	entryOf(policy, type, field)?.rule.relations?.some((rung) =>
		rung.require.some((all) =>
			all.some((term) => term.from?.startsWith('source.')),
		),
	) === true;

/**
 * A rule that is `public` and nothing else never refuses, so the non-null check
 * has nothing to guard there. The same predicate as the public shortcut of
 * `@softistx/limix`'s rule evaluation: a hand-built `roles: []` refuses everyone
 * and is not exempt.
 */
const opensToAll = (policy: CompiledPolicy, type: string, field: string) => {
	const rule = entryOf(policy, type, field)?.rule;
	return (
		rule?.public === true &&
		!rule.roles &&
		!rule.permissions &&
		!rule.when?.length &&
		!rule.relations?.length
	);
};

/**
 * What a static policy cannot get right against this schema, before any request:
 * a rule on an unknown or non-object type or an unknown field, a non-null named
 * field or one a `Type.*` covers, unless its rule is public (a refusal would null its parent) and a subscription rule reading `source.`
 * (a subscription starts with no source). Throws one TypeError listing them all.
 */
export function checkPolicy(
	policy: CompiledPolicy,
	schema: GraphQLSchema,
	nonNull: 'refuse' | 'allow',
): void {
	const problems: string[] = [];
	const subscription = schema.getSubscriptionType()?.name;
	for (const [typeName, rules] of Object.entries(policy.graphql ?? {})) {
		const type = schema.getType(typeName);
		if (!type) {
			problems.push(`${typeName}: the schema has no such type`);
			continue;
		}
		if (!(type instanceof GraphQLObjectType)) {
			problems.push(`${typeName}: rules go on object types, this one is not`);
			continue;
		}
		const fields = type.getFields();
		for (const field of Object.keys(rules)) {
			if (field === '*') {
				// A wildcard stands for every field without a rule of its own.
				for (const covered of Object.values(fields)) {
					if (Object.hasOwn(rules, covered.name)) continue;
					if (
						nonNull === 'refuse' &&
						covered.type instanceof GraphQLNonNull &&
						!opensToAll(policy, typeName, '*')
					) {
						problems.push(
							`${typeName}.*: covers ${typeName}.${covered.name}, which is non-null, so a refusal would null its parent; make it nullable, or pass \`nonNull: 'allow'\``,
						);
					}
				}
			} else {
				const found = Object.hasOwn(fields, field) ? fields[field] : undefined;
				if (!found) {
					problems.push(`${typeName}.${field}: the type has no such field`);
				} else if (
					nonNull === 'refuse' &&
					found.type instanceof GraphQLNonNull &&
					!opensToAll(policy, typeName, field)
				) {
					problems.push(
						`${typeName}.${field}: is non-null, so a refusal would null its parent; make it nullable, or pass \`nonNull: 'allow'\``,
					);
				}
			}
			if (typeName === subscription && readsSource(policy, typeName, field)) {
				problems.push(
					`${typeName}.${field}: a subscription starts with no \`source\`, so a relation reading \`source.\` fails at subscribe; read \`args.\``,
				);
			}
		}
	}
	if (problems.length > 0) {
		throw new TypeError(
			`guardSchema(): the policy does not fit the schema:\n- ${problems.join('\n- ')}`,
		);
	}
}
