/** What can go wrong with a sync destination in ways the sync code acts on, whichever service it is. */

/** The service answered a request with an error status. */
export class RemoteError extends Error {
	readonly status: number;

	constructor(status: number, message: string) {
		super(message);
		this.status = status;
		this.name = 'RemoteError';
	}
}

/** The service refused a write because the file changed since this device read it: read it again, merge and retry. */
export class FileChanged extends Error {
	constructor() {
		super('The bookmarks file changed since it was read.');
		this.name = 'FileChanged';
	}
}

/** The stored sign-in no longer works, and only the person can renew it. */
export class SignInExpired extends Error {
	constructor() {
		super('The sign-in has expired or was revoked. Sign in again.');
		this.name = 'SignInExpired';
	}
}

/** Whether the service turned down the sign-in a request carried. */
export const signInRefused = (e: unknown): boolean => e instanceof RemoteError && e.status === 401;
