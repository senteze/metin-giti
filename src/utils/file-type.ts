import { TAbstractFile, TFile } from 'obsidian';

/**
 * Returns true if the given vault item is a Markdown (.md) file.
 */
export function isMarkdownFile(
	file: TAbstractFile | null | undefined,
): file is TFile {
	return file instanceof TFile && file.extension.toLowerCase() === 'md';
}

/**
 * Returns true if the given vault item is an Obsidian Canvas (.canvas) file.
 */
export function isCanvasFile(
	file: TAbstractFile | null | undefined,
): file is TFile {
	return file instanceof TFile && file.extension.toLowerCase() === 'canvas';
}

/**
 * Returns true if the given vault item is a supported file (.md, or .canvas when enabled).
 */
export function isSupportedFile(
	file: TAbstractFile | null | undefined,
	includeCanvas = true,
): file is TFile {
	if (!(file instanceof TFile)) {
		return false;
	}
	const ext = file.extension.toLowerCase();
	return ext === 'md' || (includeCanvas && ext === 'canvas');
}

/**
 * Returns true if the given vault path points to a .canvas file.
 */
export function isCanvasPath(path: string | null | undefined): boolean {
	return Boolean(path && path.toLowerCase().endsWith('.canvas'));
}

/**
 * Returns true if the given vault path points to a supported file (.md, or .canvas when enabled).
 */
export function isSupportedPath(
	path: string | null | undefined,
	includeCanvas = true,
): boolean {
	if (!path) {
		return false;
	}
	const lower = path.toLowerCase();
	return lower.endsWith('.md') || (includeCanvas && lower.endsWith('.canvas'));
}
