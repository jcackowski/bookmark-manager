/** A backup's day (YYYY-MM-DD) in full, in the reader's locale: "Sunday, December 27, 2026" in English. */
export const longDay = (day: string) => new Date(`${day}T12:00:00.000Z`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
