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
	const endTag = `\n${buildEndMarker(versionId)}`;
	const startPrefix = `<!-- MG_START: ${versionId} | `;

	if (
		ref &&
		ref.offset >= 0 &&
		ref.length >= 0 &&
		ref.offset + ref.length + endTag.length <= archiveText.length
	) {
		const hasEndTag =
			archiveText.slice(
				ref.offset + ref.length,
				ref.offset + ref.length + endTag.length,
			) === endTag;
		if (hasEndTag) {
			const headerLineStart = archiveText.lastIndexOf(
				'\n',
				ref.offset - 2,
			);
			const lineStart = headerLineStart >= 0 ? headerLineStart + 1 : 0;
			if (archiveText.startsWith(startPrefix, lineStart)) {
				return archiveText.slice(ref.offset, ref.offset + ref.length);
			}
		}
	}

	const startIdx = archiveText.indexOf(startPrefix);
	if (startIdx < 0) {
		return null;
	}
	const markerEndIdx = archiveText.indexOf('-->\n', startIdx);
	if (markerEndIdx < 0) {
		return null;
	}
	const contentStart = markerEndIdx + 4;
	const endIdx = archiveText.indexOf(endTag, contentStart);
	if (endIdx < 0) {
		return null;
	}
	return archiveText.slice(contentStart, endIdx);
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
): ArchiveRemovalResult {
	const startPrefix = `<!-- MG_START: ${versionId} | `;
	const startIdx = archiveText.indexOf(startPrefix);
	if (startIdx < 0) {
		return { updatedText: archiveText, removedStart: -1, removedLength: 0 };
	}
	const endMarker = buildEndMarker(versionId);
	const endTag = `\n${endMarker}`;
	const endIdx = archiveText.indexOf(endTag, startIdx);
	if (endIdx < 0) {
		return { updatedText: archiveText, removedStart: -1, removedLength: 0 };
	}
	let removeEnd = endIdx + endTag.length;
	if (archiveText[removeEnd] === '\n') {
		removeEnd += 1;
	}
	return {
		updatedText:
			archiveText.slice(0, startIdx) + archiveText.slice(removeEnd),
		removedStart: startIdx,
		removedLength: removeEnd - startIdx,
	};
}
