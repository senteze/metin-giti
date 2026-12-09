import { VersionArchiveRef, VersionKind, VersionMeta } from '../types';
import { computeContentHash } from '../utils/hash';

export interface ArchiveAppendItem {
	version: VersionMeta;
	content: string;
}

export interface ArchiveAppendResult {
	updatedArchiveText: string;
	refs: Map<string, VersionArchiveRef>;
}

interface ArchiveBlockSpan {
	blockStart: number;
	contentStart: number;
	contentEnd: number;
	blockEnd: number;
}

function buildStartMarker(
	versionId: string,
	timestamp: string,
	kind: VersionKind,
): string {
	return `<!-- MG_START: ${versionId} | ${timestamp} | ${kind} -->`;
}

function buildEndMarker(versionId: string): string {
	return `<!-- MG_END: ${versionId} -->`;
}

function findBlockByRef(
	archiveText: string,
	versionId: string,
	ref: VersionArchiveRef,
): ArchiveBlockSpan | null {
	if (
		ref.offset < 0 ||
		ref.length < 0 ||
		ref.offset + ref.length > archiveText.length
	) {
		return null;
	}

	let headerLineEnd = -1;
	if (
		ref.offset >= 2 &&
		archiveText[ref.offset - 2] === '\r' &&
		archiveText[ref.offset - 1] === '\n'
	) {
		headerLineEnd = ref.offset - 2;
	} else if (ref.offset >= 1 && archiveText[ref.offset - 1] === '\n') {
		headerLineEnd = ref.offset - 1;
	} else {
		return null;
	}

	const prevNewline =
		headerLineEnd > 0
			? archiveText.lastIndexOf('\n', headerLineEnd - 1)
			: -1;
	const headerLineStart = prevNewline + 1;
	const startPrefix = `<!-- MG_START: ${versionId} | `;
	const headerLine = archiveText.slice(headerLineStart, headerLineEnd);
	if (!headerLine.startsWith(startPrefix) || !headerLine.endsWith('-->')) {
		return null;
	}

	const contentEnd = ref.offset + ref.length;
	const endMarker = buildEndMarker(versionId);
	let afterEndMarker = -1;
	if (archiveText.startsWith(`\n${endMarker}`, contentEnd)) {
		afterEndMarker = contentEnd + 1 + endMarker.length;
	} else if (archiveText.startsWith(`\r\n${endMarker}`, contentEnd)) {
		afterEndMarker = contentEnd + 2 + endMarker.length;
	} else {
		return null;
	}

	let blockEnd = -1;
	if (archiveText.startsWith('\r\n', afterEndMarker)) {
		blockEnd = afterEndMarker + 2;
	} else if (archiveText[afterEndMarker] === '\n') {
		blockEnd = afterEndMarker + 1;
	} else if (afterEndMarker === archiveText.length) {
		blockEnd = afterEndMarker;
	} else {
		return null;
	}

	return {
		blockStart: headerLineStart,
		contentStart: ref.offset,
		contentEnd,
		blockEnd,
	};
}

function findBlockByMarkers(
	archiveText: string,
	versionId: string,
): ArchiveBlockSpan | null {
	const startPrefix = `<!-- MG_START: ${versionId} | `;
	const endMarker = buildEndMarker(versionId);
	let searchPos = 0;

	while (searchPos < archiveText.length) {
		const startIdx = archiveText.indexOf(startPrefix, searchPos);
		if (startIdx < 0) {
			return null;
		}

		// Start marker must begin at the start of a line
		if (startIdx > 0 && archiveText[startIdx - 1] !== '\n') {
			searchPos = startIdx + startPrefix.length;
			continue;
		}

		const lineBreakIdx = archiveText.indexOf('\n', startIdx);
		if (lineBreakIdx < 0) {
			return null;
		}

		const isCrlf =
			lineBreakIdx > startIdx && archiveText[lineBreakIdx - 1] === '\r';
		const headerLineEnd = isCrlf ? lineBreakIdx - 1 : lineBreakIdx;
		if (!archiveText.slice(startIdx, headerLineEnd).endsWith('-->')) {
			searchPos = lineBreakIdx + 1;
			continue;
		}

		const contentStart = lineBreakIdx + 1;
		let endSearchPos = contentStart;

		while (endSearchPos <= archiveText.length) {
			const markerIdx = archiveText.indexOf(endMarker, endSearchPos);
			if (markerIdx < 0) {
				return null;
			}

			// End marker must be preceded by a newline after contentStart
			if (
				markerIdx < contentStart + 1 ||
				archiveText[markerIdx - 1] !== '\n'
			) {
				endSearchPos = markerIdx + endMarker.length;
				continue;
			}

			const afterMarker = markerIdx + endMarker.length;
			let blockEnd = -1;
			if (archiveText.startsWith('\r\n', afterMarker)) {
				blockEnd = afterMarker + 2;
			} else if (archiveText[afterMarker] === '\n') {
				blockEnd = afterMarker + 1;
			} else if (afterMarker === archiveText.length) {
				blockEnd = afterMarker;
			} else {
				endSearchPos = afterMarker;
				continue;
			}

			const contentEnd =
				isCrlf &&
				markerIdx >= contentStart + 2 &&
				archiveText[markerIdx - 2] === '\r'
					? markerIdx - 2
					: markerIdx - 1;

			return {
				blockStart: startIdx,
				contentStart,
				contentEnd,
				blockEnd,
			};
		}

		return null;
	}

	return null;
}

/**
 * Appends version blocks to an archive string and computes each version's offset/length.
 */
export function buildAppendedArchive(
	existingText: string,
	items: ArchiveAppendItem[],
	archiveFile: VersionArchiveRef['file'],
): ArchiveAppendResult {
	let buffer = existingText;
	if (buffer.length > 0 && !buffer.endsWith('\n')) {
		buffer += '\n';
	}

	const refs = new Map<string, VersionArchiveRef>();
	for (const { version, content } of items) {
		const startMarker = buildStartMarker(
			version.id,
			version.createdAt,
			version.kind,
		);
		const endMarker = buildEndMarker(version.id);
		const header = `${startMarker}\n`;
		const offset = buffer.length + header.length;
		const length = content.length;

		buffer += `${header}${content}\n${endMarker}\n`;
		refs.set(version.id, { file: archiveFile, offset, length });
	}

	return { updatedArchiveText: buffer, refs };
}

/**
 * Extracts a single version's content from an archive string using offset/length with marker fallback.
 */
export function extractArchivedContent(
	archiveText: string,
	versionId: string,
	ref?: VersionArchiveRef,
): string | null {
	const span =
		(ref ? findBlockByRef(archiveText, versionId, ref) : null) ??
		findBlockByMarkers(archiveText, versionId);
	if (!span) {
		return null;
	}
	return archiveText.slice(span.contentStart, span.contentEnd);
}

/**
 * Verifies that every appended version block exists in the written archive and matches its hash.
 */
export async function verifyArchiveBlocks(
	archiveText: string,
	items: ArchiveAppendItem[],
	refs: Map<string, VersionArchiveRef>,
): Promise<boolean> {
	for (const { version } of items) {
		const ref = refs.get(version.id);
		const extracted = extractArchivedContent(archiveText, version.id, ref);
		if (extracted === null) {
			return false;
		}
		const hash = await computeContentHash(extracted);
		if (hash !== version.hash) {
			return false;
		}
	}
	return true;
}

export interface ArchiveRemovalResult {
	updatedText: string;
	removedStart: number;
	removedLength: number;
}

/**
 * Removes a single version block from an archive string, returning the updated text and removed span.
 */
export function removeArchivedBlock(
	archiveText: string,
	versionId: string,
	ref?: VersionArchiveRef,
): ArchiveRemovalResult {
	const span =
		(ref ? findBlockByRef(archiveText, versionId, ref) : null) ??
		findBlockByMarkers(archiveText, versionId);
	if (!span) {
		return { updatedText: archiveText, removedStart: -1, removedLength: 0 };
	}
	return {
		updatedText:
			archiveText.slice(0, span.blockStart) +
			archiveText.slice(span.blockEnd),
		removedStart: span.blockStart,
		removedLength: span.blockEnd - span.blockStart,
	};
}
