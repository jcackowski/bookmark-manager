import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	GOOGLE_CLIENT_ID: {
		public: true,
		static: true,
		description: "The web app's Google OAuth client ID (a Web application client). Left empty, the web app has no cloud sync.",
		schema: (value) => (typeof value === 'string' ? value.trim() : '')
	}
});
