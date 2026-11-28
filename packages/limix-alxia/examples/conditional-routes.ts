import { alxia } from '@softistx/alxia';
import {
	compilePolicy,
	definePolicy,
	type RestRulesInput,
} from '@softistx/limix';
import { limixGuard } from '@softistx/limix-alxia';

export interface Mounted {
	oauth: boolean;
	console: boolean;
}

/** The REST rules of the routes `appFor` mounts for the same flags, and no others. */
export function restRulesFor(mounted: Mounted): RestRulesInput {
	return {
		'/health': { GET: { public: true } },
		...(mounted.oauth && { '/oauth/token': { POST: { public: true } } }),
		...(mounted.console && {
			'/console/*path': { GET: { roles: [['admin']] } },
		}),
	};
}

export function appFor(mounted: Mounted) {
	const app = alxia();
	const policy = compilePolicy(
		definePolicy({
			limix: 1,
			global: { unmatched: 'deny' },
			rest: restRulesFor(mounted),
		}),
	);
	// stand-in: read the roles from your verified token, never from a client header
	app.use(
		limixGuard({
			policy,
			claims: () => ({ authenticated: true, roles: ['admin'] }),
			app,
		}),
	);
	app.get('/health', ({ reply }) => reply(200, { ok: true }));
	if (mounted.oauth) app.post('/oauth/token', ({ reply }) => reply(200, {}));
	if (mounted.console) app.get('/console/*', ({ reply }) => reply(200, {}));
	return app;
}
