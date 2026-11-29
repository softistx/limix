import { expect, test } from 'bun:test';
import pkg from '../package.json';
import type {
	Authz,
	AuthzGraphql,
	AuthzGraphqlAnswer,
	AuthzOptions,
	ErrorStatus,
	LimixAlxiaOptions,
	MapRefusal,
	Principal,
	PrincipalClaimsOptions,
	Refusal,
	RefusalAnswer,
	RouteIssue,
	RouteIssueKind,
	RoutesOf,
} from './index';
import * as limixAlxia from './index';

test('exports the guard, the operations and the route checks, and no GraphQL', () => {
	expect(Object.keys(limixAlxia).sort()).toEqual([
		'alxiaOperations',
		'checkGuard',
		'checkRoutes',
		'claimsOfPrincipal',
		'createAuthz',
		'limixGuard',
		'principalClaims',
	]);
});

// A removed or renamed type fails `bun check`, which also covers the specs.
export type _Types = [
	AuthzGraphqlAnswer,
	Authz,
	AuthzGraphql,
	AuthzOptions,
	Principal,
	PrincipalClaimsOptions,
	ErrorStatus,
	LimixAlxiaOptions,
	MapRefusal,
	MapRefusal<object>,
	Refusal,
	RefusalAnswer,
	RouteIssue,
	RouteIssueKind,
	RoutesOf,
];

test('the package exports map', () => {
	expect(Object.keys(pkg.exports).sort()).toEqual([
		'.',
		'./graphql',
		'./package.json',
	]);
});
