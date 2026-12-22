let currentLocale = 'en';

export const moment = {
	locale(nextLocale?: string): string {
		if (typeof nextLocale === 'string') {
			currentLocale = nextLocale;
		}
		return currentLocale;
	},
};

export class TAbstractFile {
	path: string;
	name: string;

	constructor(path = '') {
		this.path = path;
		this.name = path.split('/').pop() ?? path;
	}
}

export class TFile extends TAbstractFile {
	basename: string;
	extension: string;

	constructor(path = '') {
		super(path);
		const dotIdx = this.name.lastIndexOf('.');
		this.basename = dotIdx >= 0 ? this.name.slice(0, dotIdx) : this.name;
		this.extension = dotIdx >= 0 ? this.name.slice(dotIdx + 1) : '';
	}
}

export class TFolder extends TAbstractFile {
	children: TAbstractFile[] = [];
}

export class Notice {
	static messages: string[] = [];
	message: string;

	constructor(message: string) {
		this.message = message;
		Notice.messages.push(message);
	}
}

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

export function setIcon(_el: HTMLElement, _iconId: string): void {
	// No-op in unit tests.
}
