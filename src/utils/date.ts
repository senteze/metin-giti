function pad2(value: number): string {
	return value.toString().padStart(2, '0');
}

/**
 * Formats a Date as "DD.MM.YYYY HH:mm" for default version labels.
 */
export function formatDateTimeLabel(date: Date): string {
	const day = pad2(date.getDate());
	const month = pad2(date.getMonth() + 1);
	const year = date.getFullYear();
	const hours = pad2(date.getHours());
	const minutes = pad2(date.getMinutes());
	return `${day}.${month}.${year} ${hours}:${minutes}`;
}

/**
 * Formats a Date compactly relative to `now` for narrow UI rows:
 * - same day: "HH:mm"
 * - same year: "DD.MM HH:mm"
 * - otherwise: "DD.MM.YYYY"
 */
export function formatCompactTimestamp(date: Date, now: Date = new Date()): string {
	const sameYear = date.getFullYear() === now.getFullYear();
	const sameDay =
		sameYear &&
		date.getMonth() === now.getMonth() &&
		date.getDate() === now.getDate();
	const time = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
	const dayMonth = `${pad2(date.getDate())}.${pad2(date.getMonth() + 1)}`;

	if (sameDay) {
		return time;
	}
	if (sameYear) {
		return `${dayMonth} ${time}`;
	}
	return `${dayMonth}.${date.getFullYear()}`;
}

/**
 * Formats a Date as "HH:mm" for the status bar indicator.
 */
export function formatTimeShort(date: Date): string {
	const hours = pad2(date.getHours());
	const minutes = pad2(date.getMinutes());
	return `${hours}:${minutes}`;
}
