import { App, TAbstractFile, normalizePath } from 'obsidian';
import { isSupportedPath } from './file-type';

/**
 * Normalizes a user-entered file or folder path for tracked-path storage.
 * Preserves a trailing slash for explicit folder paths if provided.
 */
export function normalizeTrackedEntry(raw: string): string {
	const trimmed = raw.trim().replace(/\\/g, '/').replace(/^\/+/, '');
	if (trimmed.length === 0) {
		return '';
	}
	const hasTrailingSlash = trimmed.endsWith('/');
	const normalized = normalizePath(trimmed);
	if (hasTrailingSlash && !normalized.endsWith('/') && normalized !== '/') {
		return `${normalized}/`;
	}
	return normalized;
}

/**
 * Resolves a tracked entry (file or folder, with or without trailing slash) against the vault.
 */
export function resolveVaultItem(
	app: App,
	entry: string,
): TAbstractFile | null {
	const normalized = normalizeTrackedEntry(entry);
	if (!normalized) {
		return null;
	}
	const lookupPath =
		normalized === '/' ? '/' : normalized.replace(/\/+$/, '');
	return app.vault.getAbstractFileByPath(lookupPath);
}

/**
 * Returns true if the given file path matches any tracked file or folder entry.
 */
export function matchesTrackedPath(
	filePath: string,
	trackedEntries: Iterable<string>,
): boolean {
	const normalizedFile = normalizePath(filePath);
	for (const rawEntry of trackedEntries) {
		const entry = normalizeTrackedEntry(rawEntry);
		if (!entry) {
			continue;
		}
		if (isSupportedPath(entry, true)) {
			if (normalizedFile === entry) {
				return true;
			}
			continue;
		}
		const folderPrefix =
			entry === '/' ? '' : `${entry.replace(/\/+$/, '')}/`;
		if (folderPrefix === '' || normalizedFile.startsWith(folderPrefix)) {
			return true;
		}
	}
	return false;
}

/**
 * Returns true if a supported file falls under the auto-backup scope defined by
 * the plugin settings (all files, or a matching tracked file/folder entry).
 */
export function isPathInAutoBackupScope(
	filePath: string,
	autoBackupEnabled: boolean,
	trackingMode: 'all' | 'tracked-only',
	trackedEntries: Iterable<string>,
	includeCanvas = true,
): boolean {
	if (
		!autoBackupEnabled ||
		!isSupportedPath(filePath, includeCanvas) ||
		filePath.startsWith('.metin-giti/')
	) {
		return false;
	}
	if (trackingMode === 'all') {
		return true;
	}
	return matchesTrackedPath(filePath, trackedEntries);
}

/**
 * Returns true if a vault folder is covered by any tracked folder entry.
 */
export function isFolderTracked(
	folderPath: string,
	trackedEntries: Iterable<string>,
): boolean {
	const normalizedFolder = normalizePath(folderPath).replace(/\/+$/, '');
	if (!normalizedFolder || normalizedFolder === '/') {
		return false;
	}

	for (const rawEntry of trackedEntries) {
		const entry = normalizeTrackedEntry(rawEntry);
		if (!entry || isSupportedPath(entry, true)) {
			continue;
		}
		if (entry === '/') {
			return true;
		}
		const cleanEntry = entry.replace(/\/+$/, '');
		if (
			normalizedFolder === cleanEntry ||
			normalizedFolder.startsWith(`${cleanEntry}/`)
		) {
			return true;
		}
	}
	return false;
}

/**
 * Remaps a single file or folder path when it matches or is nested under a renamed path.
 * Preserves a trailing slash when present. Returns null if the path is unaffected.
 */
export function remapPathOnRename(
	targetPath: string,
	oldPath: string,
	newPath: string,
): string | null {
	const normalizedOld = normalizePath(oldPath).replace(/\/+$/, '');
	const normalizedNew = normalizePath(newPath).replace(/\/+$/, '');
	if (!normalizedOld || !normalizedNew || normalizedOld === normalizedNew) {
		return null;
	}

	const normalizedTarget = normalizeTrackedEntry(targetPath);
	if (!normalizedTarget || normalizedTarget === '/') {
		return null;
	}

	const hasTrailingSlash = normalizedTarget.endsWith('/');
	const cleanTarget = normalizedTarget.replace(/\/+$/, '');

	if (cleanTarget === normalizedOld) {
		return hasTrailingSlash ? `${normalizedNew}/` : normalizedNew;
	}

	const oldPrefix = `${normalizedOld}/`;
	if (cleanTarget.startsWith(oldPrefix)) {
		const suffix = cleanTarget.slice(normalizedOld.length);
		const remappedBase = normalizePath(`${normalizedNew}${suffix}`);
		return hasTrailingSlash ? `${remappedBase}/` : remappedBase;
	}

	return null;
}

/**
 * Remaps all tracked file and folder entries affected by a file/folder rename or move.
 * Preserves trailing slashes on folder entries and deduplicates resulting entries.
 */
export function remapTrackedPathsOnRename(
	trackedFiles: readonly string[],
	oldPath: string,
	newPath: string,
): { trackedFiles: string[]; changed: boolean } {
	let changed = false;
	const next: string[] = [];
	const seen = new Set<string>();

	for (const entry of trackedFiles) {
		const remapped = remapPathOnRename(entry, oldPath, newPath);
		const finalEntry = remapped ?? entry;
		if (remapped !== null && remapped !== entry) {
			changed = true;
		}
		if (seen.has(finalEntry)) {
			changed = true;
			continue;
		}
		seen.add(finalEntry);
		next.push(finalEntry);
	}

	return { trackedFiles: next, changed };
}
