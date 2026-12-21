import { handleTokenRequest, TOKEN_PATH, tokenSwapEnv } from '../src/lib/core/token-swap.ts';

/**
 * The Cloudflare Worker behind the static app. Cloudflare runs it only for a request that matches no built file and
 * isn't a page visit. At TOKEN_PATH that's the web app's Google token swap (a fetch() POST; rules and checks in
 * src/lib/core/token-swap.ts). Anything else gets a real 404: the service worker keeps built files' paths, so the app
 * served under a missing file's name would stick. Page visits to any path get the app without running this.
 * Settings: GOOGLE_CLIENT_ID, GOOGLE_REDIRECT_URI and ALLOWED_ORIGINS as variables, GOOGLE_CLIENT_SECRET as a secret.
 */
export default {
	async fetch(request: Request, env: Record<string, string | undefined>): Promise<Response> {
		if (new URL(request.url).pathname !== TOKEN_PATH) {
			return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
		}
		let settings;
		try {
			settings = tokenSwapEnv(env);
		} catch (e) {
			console.error((e as Error).message);
			return Response.json({ error: 'The sign-in service is not set up.' }, { status: 500 });
		}
		return handleTokenRequest(request, settings, fetch, Date.now());
	}
};
