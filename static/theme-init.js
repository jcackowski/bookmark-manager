/*
 * Puts the theme chosen in Settings on the page: <html data-theme="light|dark">, or no attribute to follow the system.
 * Linked in each page's <head>, after any theme-color tags and before the styles and the app, so a chosen theme is
 * there before the first paint. A file rather than an inline
 * script, since the Content Security Policy allows scripts from this site only.
 * It also hears `storage` events: browsers send them to the app's other open pages, and src/lib/ui/theme.ts to its own.
 */
(function () {
	var KEY = 'theme';

	function apply(value) {
		var theme = value === 'light' || value === 'dark' ? value : null;
		if (theme) document.documentElement.dataset.theme = theme;
		else delete document.documentElement.dataset.theme;
		// The browser's bars around the web app: each tag names its scheme, and only the chosen one's applies.
		document.querySelectorAll('meta[name="theme-color"]').forEach(function (meta) {
			var scheme = meta.dataset.scheme;
			meta.media = theme ? (scheme === theme ? 'all' : 'not all') : '(prefers-color-scheme: ' + scheme + ')';
		});
	}

	addEventListener('storage', function (event) {
		// A null key means everything was cleared.
		if (event.key === KEY || event.key === null) apply(event.newValue);
	});

	try {
		apply(localStorage.getItem(KEY));
	} catch {
		// Storage can be off (a private window): the system's theme it is.
	}
})();
