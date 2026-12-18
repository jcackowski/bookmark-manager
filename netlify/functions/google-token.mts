import type { Config } from '@netlify/functions';
import { handleTokenRequest, tokenSwapEnv } from '../../src/lib/core/token-swap.ts';

/** The web app's Google token swap. The rules and checks are in src/lib/core/token-swap.ts. */
export default async (request: Request) => {
	let env;
	try {
		env = tokenSwapEnv(process.env);
	} catch (e) {
		console.error((e as Error).message);
		return Response.json({ error: 'The sign-in service is not set up.' }, { status: 500 });
	}
	return handleTokenRequest(request, env, fetch, Date.now());
};

// Netlify reads this without running the file, so it must be a plain string. token-swap.spec.ts checks it equals TOKEN_PATH.
export const config: Config = { path: '/api/google-token' };
