/** How long ago a time was, in words: "just now", "5 min ago", "3 h ago", or the date. */
export function ago(iso: string, now: number): string {
	const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
	if (seconds < 60) return 'just now';
	const minutes = Math.round(seconds / 60);
	if (minutes < 60) return `${minutes} min ago`;
	const hours = Math.round(minutes / 60);
	if (hours < 24) return `${hours} h ago`;
	return `on ${shortDate(iso)}`;
}

/** A date in the reader's locale, short: "Dec 12, 2026" in English. */
export function shortDate(iso: string, locale?: string): string {
	return new Date(iso).toLocaleDateString(locale, { month: 'short', day: 'numeric', year: 'numeric' });
}
