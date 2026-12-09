import { describe, expect, it } from 'vitest';
import {
	ArchiveAppendItem,
	buildAppendedArchive,
	extractArchivedContent,
	removeArchivedBlock,
	verifyArchiveBlocks,
} from '../src/storage/archive-pack';
import { VersionKind, VersionMeta } from '../src/types';
import { computeContentHash } from '../src/utils/hash';

async function makeItem(
	id: string,
	content: string,
	kind: VersionKind = 'auto',
	createdAt = '2026-01-01T12:00:00.000Z',
): Promise<ArchiveAppendItem> {
	const hash = await computeContentHash(content);
	const version: VersionMeta = {
		id,
		kind,
		label: `Label ${id}`,
		description: '',
		createdAt,
		hash,
		size: content.length,
	};
	return { version, content };
}

describe('archive-pack', () => {
	describe('buildAppendedArchive', () => {
		it('appends a single block to an empty archive with accurate offset and length', async () => {
			const item = await makeItem('v_1', '# Hello\nWorld', 'manual');
			const { updatedArchiveText, refs } = buildAppendedArchive(
				'',
				[item],
				'manual-archive.md',
			);

			const ref = refs.get('v_1');
			expect(ref).toBeDefined();
			expect(ref?.file).toBe('manual-archive.md');
			expect(ref?.length).toBe(item.content.length);
			expect(
				updatedArchiveText.slice(ref!.offset, ref!.offset + ref!.length),
			).toBe(item.content);
			expect(updatedArchiveText).toContain(
				'<!-- MG_START: v_1 | 2026-01-01T12:00:00.000Z | manual -->',
			);
			expect(updatedArchiveText).toContain('<!-- MG_END: v_1 -->');
		});

		it('appends multiple items sequentially and computes non-overlapping refs', async () => {
			const item1 = await makeItem('v_1', 'First body');
			const item2 = await makeItem('v_2', 'Second\nmulti-line\nbody');
			const item3 = await makeItem('v_3', '');

			const { updatedArchiveText, refs } = buildAppendedArchive(
				'',
				[item1, item2, item3],
				'auto-archive.md',
			);

			for (const item of [item1, item2, item3]) {
				const ref = refs.get(item.version.id);
				expect(ref).toBeDefined();
				expect(
					updatedArchiveText.slice(ref!.offset, ref!.offset + ref!.length),
				).toBe(item.content);
			}
		});

		it('adds a separating newline when existing archive does not end with a newline', async () => {
			const existing = '<!-- MG_START: v_0 | 2026-01-01T00:00:00.000Z | auto -->\nold\n<!-- MG_END: v_0 -->';
			const item = await makeItem('v_1', 'new content');

			const { updatedArchiveText, refs } = buildAppendedArchive(
				existing,
				[item],
				'auto-archive.md',
			);

			expect(updatedArchiveText).toContain('<!-- MG_END: v_0 -->\n<!-- MG_START: v_1 | ');
			const ref = refs.get('v_1');
			expect(extractArchivedContent(updatedArchiveText, 'v_1', ref)).toBe(
				'new content',
			);
		});

		it('does not insert an extra blank line when existing archive already ends with newline', async () => {
			const first = await makeItem('v_1', 'first');
			const second = await makeItem('v_2', 'second');

			const step1 = buildAppendedArchive('', [first], 'auto-archive.md');
			const step2 = buildAppendedArchive(
				step1.updatedArchiveText,
				[second],
				'auto-archive.md',
			);

			expect(step2.updatedArchiveText).toContain(
				'<!-- MG_END: v_1 -->\n<!-- MG_START: v_2 | ',
			);
			expect(step2.updatedArchiveText).not.toContain(
				'<!-- MG_END: v_1 -->\n\n<!-- MG_START: v_2 | ',
			);
		});
	});

	describe('extractArchivedContent', () => {
		it('extracts content via fast-path offset ref', async () => {
			const item = await makeItem(
				'v_fast',
				'Türkçe içerik\n<!-- nested comment -->\nSatır 3',
			);
			const { updatedArchiveText, refs } = buildAppendedArchive(
				'',
				[item],
				'auto-archive.md',
			);

			const extracted = extractArchivedContent(
				updatedArchiveText,
				'v_fast',
				refs.get('v_fast'),
			);
			expect(extracted).toBe(item.content);
		});

		it('extracts content via marker fallback when ref is omitted', async () => {
			const item1 = await makeItem('v_1', 'Alpha');
			const item2 = await makeItem('v_2', 'Beta\nGamma');
			const { updatedArchiveText } = buildAppendedArchive(
				'',
				[item1, item2],
				'auto-archive.md',
			);

			expect(extractArchivedContent(updatedArchiveText, 'v_2')).toBe(
				'Beta\nGamma',
			);
		});

		it('falls back to markers when ref offset or length is stale', async () => {
			const item = await makeItem('v_stale', 'Recovered via markers');
			const { updatedArchiveText, refs } = buildAppendedArchive(
				'',
				[item],
				'auto-archive.md',
			);
			const origRef = refs.get('v_stale')!;

			const staleOffsetRef = { ...origRef, offset: origRef.offset + 5 };
			const staleLengthRef = { ...origRef, length: origRef.length + 10 };

			expect(
				extractArchivedContent(updatedArchiveText, 'v_stale', staleOffsetRef),
			).toBe('Recovered via markers');
			expect(
				extractArchivedContent(updatedArchiveText, 'v_stale', staleLengthRef),
			).toBe('Recovered via markers');
		});

		it('returns null when versionId is missing or markers are malformed', () => {
			expect(extractArchivedContent('', 'v_missing')).toBeNull();
			expect(
				extractArchivedContent(
					'<!-- MG_START: v_broken | 2026-01-01 | auto -->\nno end marker',
					'v_broken',
				),
			).toBeNull();
			expect(
				extractArchivedContent(
					'<!-- MG_START: v_no_close | 2026-01-01 | auto',
					'v_no_close',
				),
			).toBeNull();
		});
	});

	describe('verifyArchiveBlocks', () => {
		it('returns true when every block exists and matches its hash', async () => {
			const items = [
				await makeItem('v_1', 'Content one'),
				await makeItem('v_2', 'Content two'),
			];
			const { updatedArchiveText, refs } = buildAppendedArchive(
				'',
				items,
				'auto-archive.md',
			);

			await expect(
				verifyArchiveBlocks(updatedArchiveText, items, refs),
			).resolves.toBe(true);
		});

		it('returns false when block content is corrupted and hash mismatches', async () => {
			const item = await makeItem('v_1', 'Original text');
			const { updatedArchiveText, refs } = buildAppendedArchive(
				'',
				[item],
				'auto-archive.md',
			);
			const corrupted = updatedArchiveText.replace('Original', 'Tampered');

			await expect(
				verifyArchiveBlocks(corrupted, [item], refs),
			).resolves.toBe(false);
		});

		it('returns false when an expected block is missing from archive text', async () => {
			const item1 = await makeItem('v_1', 'Present');
			const item2 = await makeItem('v_2', 'Missing');
			const { updatedArchiveText, refs } = buildAppendedArchive(
				'',
				[item1],
				'auto-archive.md',
			);

			await expect(
				verifyArchiveBlocks(updatedArchiveText, [item1, item2], refs),
			).resolves.toBe(false);
		});
	});

	describe('removeArchivedBlock', () => {
		it('removes the only block from a single-block archive', async () => {
			const item = await makeItem('v_only', 'Sole content');
			const { updatedArchiveText } = buildAppendedArchive(
				'',
				[item],
				'auto-archive.md',
			);

			const result = removeArchivedBlock(updatedArchiveText, 'v_only');
			expect(result.updatedText).toBe('');
			expect(result.removedStart).toBe(0);
			expect(result.removedLength).toBe(updatedArchiveText.length);
		});

		it('removes the first block and shifts subsequent block offsets predictably', async () => {
			const items = [
				await makeItem('v_1', 'First block'),
				await makeItem('v_2', 'Second block'),
				await makeItem('v_3', 'Third block'),
			];
			const { updatedArchiveText, refs } = buildAppendedArchive(
				'',
				items,
				'auto-archive.md',
			);

			const result = removeArchivedBlock(updatedArchiveText, 'v_1');
			expect(result.removedStart).toBe(0);
			expect(result.removedLength).toBeGreaterThan(0);
			expect(extractArchivedContent(result.updatedText, 'v_1')).toBeNull();

			const ref2 = refs.get('v_2')!;
			const ref3 = refs.get('v_3')!;
			const shiftedRef2 = {
				...ref2,
				offset: ref2.offset - result.removedLength,
			};
			const shiftedRef3 = {
				...ref3,
				offset: ref3.offset - result.removedLength,
			};

			expect(
				extractArchivedContent(result.updatedText, 'v_2', shiftedRef2),
			).toBe('Second block');
			expect(
				extractArchivedContent(result.updatedText, 'v_3', shiftedRef3),
			).toBe('Third block');
		});

		it('removes a middle block without affecting earlier offsets and shifts later offsets', async () => {
			const items = [
				await makeItem('v_1', 'Block A'),
				await makeItem('v_2', 'Block B middle'),
				await makeItem('v_3', 'Block C'),
			];
			const { updatedArchiveText, refs } = buildAppendedArchive(
				'',
				items,
				'auto-archive.md',
			);

			const result = removeArchivedBlock(updatedArchiveText, 'v_2');
			expect(result.removedStart).toBeGreaterThan(0);
			expect(extractArchivedContent(result.updatedText, 'v_2')).toBeNull();

			// Earlier block offset remains valid
			expect(
				extractArchivedContent(result.updatedText, 'v_1', refs.get('v_1')),
			).toBe('Block A');

			// Later block offset shifts by removedLength
			const ref3 = refs.get('v_3')!;
			const shiftedRef3 = {
				...ref3,
				offset: ref3.offset - result.removedLength,
			};
			expect(
				extractArchivedContent(result.updatedText, 'v_3', shiftedRef3),
			).toBe('Block C');
		});

		it('removes the last block while keeping earlier blocks and their offsets intact', async () => {
			const items = [
				await makeItem('v_1', 'Block 1'),
				await makeItem('v_2', 'Block 2'),
				await makeItem('v_3', 'Block 3 last'),
			];
			const { updatedArchiveText, refs } = buildAppendedArchive(
				'',
				items,
				'auto-archive.md',
			);

			const result = removeArchivedBlock(updatedArchiveText, 'v_3');
			expect(extractArchivedContent(result.updatedText, 'v_3')).toBeNull();
			expect(
				extractArchivedContent(result.updatedText, 'v_1', refs.get('v_1')),
			).toBe('Block 1');
			expect(
				extractArchivedContent(result.updatedText, 'v_2', refs.get('v_2')),
			).toBe('Block 2');
		});

		it('returns unchanged text and -1 start when versionId or end marker is absent', () => {
			const text = '<!-- MG_START: v_1 | 2026-01-01 | auto -->\nhello';
			expect(removeArchivedBlock(text, 'v_nonexistent')).toEqual({
				updatedText: text,
				removedStart: -1,
				removedLength: 0,
			});
			expect(removeArchivedBlock(text, 'v_1')).toEqual({
				updatedText: text,
				removedStart: -1,
				removedLength: 0,
			});
		});
	});
});
