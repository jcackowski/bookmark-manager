// Browsers that used the app at this address have its service worker, registered under this name, which keeps the
// app's files. They check this file for updates, get this version, and it removes itself and those files, then
// reloads open tabs so they show this site. It leaves browser storage alone. The site has no service worker of its own.
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			await Promise.all((await caches.keys()).map((key) => caches.delete(key)));
			await self.registration.unregister();
			for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
		})()
	);
});
