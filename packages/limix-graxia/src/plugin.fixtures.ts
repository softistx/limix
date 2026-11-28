import { createGraxia } from '@softistx/graxia';
import { guardSchema } from './guard';
import { limixGraxia } from './plugin';
import { claims, fixtureSchema, policy } from './schema.fixtures';

export const claimsOfRequest = (ctx: { request: Request }) =>
	ctx.request.headers.get('x-user') === null ? claims.anon : claims.admin;

export function server(
	extra: Record<string, unknown> = {},
	source: unknown = policy,
) {
	const options = {
		policy: source as typeof policy,
		claims: claimsOfRequest,
		...extra,
	};
	return createGraxia({
		schema: guardSchema(fixtureSchema(), options),
		plugins: [limixGraxia(options)],
		context: ({ request }: { request: Request }) => ({ request }),
		onUnexpected: false,
	});
}

export const post = (
	graxia: ReturnType<typeof server>,
	query: string,
	headers: Record<string, string> = {},
) =>
	graxia.fetch(
		new Request('http://graxia.test/graphql', {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...headers },
			body: JSON.stringify({ query }),
		}),
	);
