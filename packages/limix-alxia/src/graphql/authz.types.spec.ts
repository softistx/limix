import { expect, test } from 'bun:test';
import type { AuthzGraphql } from '../authz';
import type { LimixGraphqlExtras } from './limix-graphql';

// The answer type of AuthzGraphql is written out in the main entry (no optional
// peer there); a drift from limix-graxia's own fails `bun check` here.
type Ctx = { request: Request };
export type _Assignable = AuthzGraphql<Ctx>['mapRefusal'] extends
	| LimixGraphqlExtras<Ctx>['mapRefusal']
	| undefined
	? true
	: never;
export const _assignable: _Assignable = true;

test('AuthzGraphql.mapRefusal is assignable to limixGraphql`s mapRefusal', () => {
	expect(_assignable).toBe(true);
});
