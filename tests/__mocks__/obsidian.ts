let currentLocale = 'en';

export const moment = {
	locale(nextLocale?: string): string {
		if (typeof nextLocale === 'string') {
			currentLocale = nextLocale;
		}
		return currentLocale;
	},
};

/**
 * Mirrors Obsidian's normalizePath behavior for unit tests:
 * converts backslashes to forward slashes, collapses duplicate slashes,
 * and trims leading/trailing slashes (returning '/' for slash-only paths).
 */
export function normalizePath(rawPath: string): string {
	const cleaned = rawPath
		.replace(/\\/g, '/')
		.replace(/\/+/g, '/')
		.replace(/^\/+|\/+$/g, '');
	if (cleaned.length === 0) {
		return rawPath.length > 0 ? '/' : '';
	}
	return cleaned;
}
