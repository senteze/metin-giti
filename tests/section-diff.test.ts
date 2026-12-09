import { describe, expect, it } from 'vitest';
import { parseMarkdownSections } from '../src/diff/markdown-sections';
import {
	applySectionToCurrentContent,
	buildSplitDiffRows,
	computeSectionDiff,
} from '../src/diff/section-diff';

describe('section-diff', () => {
	describe('computeSectionDiff', () => {
		it('classifies added, removed, changed, and unchanged sections accurately', () => {
			const oldMd = [
				'# Keep',
				'Same content',
				'',
				'## Modify',
				'Old line',
				'',
				'## Delete Me',
				'Gone soon',
			].join('\n');

			const newMd = [
				'# Keep',
				'Same content',
				'',
				'## Inserted Before Modify',
				'Brand new middle section',
				'',
				'## Modify',
				'New line',
				'',
				'## Added At End',
				'Trailing new section',
			].join('\n');

			const diff = computeSectionDiff(oldMd, newMd);

			expect(diff.map((d) => ({ key: d.key, status: d.status }))).toEqual([
				{ key: '# Keep', status: 'unchanged' },
				{ key: '## Inserted Before Modify', status: 'added' },
				{ key: '## Modify', status: 'changed' },
				{ key: '## Delete Me', status: 'removed' },
				{ key: '## Added At End', status: 'added' },
			]);

			const unchanged = diff[0]!;
			expect(unchanged.lineChanges).toEqual([]);
			expect(unchanged.oldSection).not.toBeNull();
			expect(unchanged.newSection).not.toBeNull();

			const changed = diff[2]!;
			expect(changed.lineChanges.length).toBeGreaterThan(0);

			const removed = diff[3]!;
			expect(removed.oldSection).not.toBeNull();
			expect(removed.newSection).toBeNull();

			const added = diff[4]!;
			expect(added.oldSection).toBeNull();
			expect(added.newSection).not.toBeNull();
		});
	});

	describe('buildSplitDiffRows', () => {
		it('builds aligned context rows for an unchanged section', () => {
			const md = '# Intro\nLine A\nLine B';
			const [item] = computeSectionDiff(md, md);
			const rows = buildSplitDiffRows(item!);

			expect(rows).toEqual([
				{
					left: { kind: 'context', lineNumber: 1, text: '# Intro' },
					right: { kind: 'context', lineNumber: 1, text: '# Intro' },
				},
				{
					left: { kind: 'context', lineNumber: 2, text: 'Line A' },
					right: { kind: 'context', lineNumber: 2, text: 'Line A' },
				},
				{
					left: { kind: 'context', lineNumber: 3, text: 'Line B' },
					right: { kind: 'context', lineNumber: 3, text: 'Line B' },
				},
			]);
		});

		it('computes word-level diffs for paired modified lines', () => {
			const oldMd = '# Title\nThe quick brown fox';
			const newMd = '# Title\nThe slow brown dog';
			const [item] = computeSectionDiff(oldMd, newMd);
			const rows = buildSplitDiffRows(item!);

			expect(rows).toHaveLength(2);
			expect(rows[0]?.left.kind).toBe('context');
			expect(rows[1]?.left.kind).toBe('added');
			expect(rows[1]?.right.kind).toBe('removed');
			expect(rows[1]?.left.text).toBe('The slow brown dog');
			expect(rows[1]?.right.text).toBe('The quick brown fox');

			const wordChanges = rows[1]?.left.wordChanges;
			expect(wordChanges).toBeDefined();
			expect(rows[1]?.right.wordChanges).toBe(wordChanges);
			expect(wordChanges?.some((c) => c.removed && c.value.includes('quick'))).toBe(true);
			expect(wordChanges?.some((c) => c.added && c.value.includes('slow'))).toBe(true);
		});

		it('inserts spacer cells when added and removed line counts differ', () => {
			const oldMd = '# Sec\nLine 1\nOld A';
			const newMd = '# Sec\nLine 1\nNew A\nNew B\nNew C';
			const [item] = computeSectionDiff(oldMd, newMd);
			const rows = buildSplitDiffRows(item!);

			// Row 0: # Sec (context)
			// Row 1: Line 1 (context)
			// Row 2: New A vs Old A (paired with wordChanges)
			// Row 3: New B vs spacer
			// Row 4: New C vs spacer
			expect(rows).toHaveLength(5);
			expect(rows[2]?.left.kind).toBe('added');
			expect(rows[2]?.right.kind).toBe('removed');
			expect(rows[3]?.left).toMatchObject({ kind: 'added', text: 'New B' });
			expect(rows[3]?.right).toEqual({
				kind: 'spacer',
				lineNumber: null,
				text: '',
			});
			expect(rows[4]?.left).toMatchObject({ kind: 'added', text: 'New C' });
			expect(rows[4]?.right).toEqual({
				kind: 'spacer',
				lineNumber: null,
				text: '',
			});
		});

		it('aligns pure removals with left spacers and pure additions with right spacers', () => {
			const oldMd = '# Sec\nKeep\nRemoved 1\nRemoved 2\nEnd';
			const newMd = '# Sec\nKeep\nEnd\nAdded 1';
			const [item] = computeSectionDiff(oldMd, newMd);
			const rows = buildSplitDiffRows(item!);

			const leftSpacers = rows.filter(
				(r) => r.left.kind === 'spacer' && r.right.kind === 'removed',
			);
			const rightSpacers = rows.filter(
				(r) => r.left.kind === 'added' && r.right.kind === 'spacer',
			);

			expect(leftSpacers.map((r) => r.right.text)).toEqual([
				'Removed 1',
				'Removed 2',
			]);
			expect(rightSpacers.map((r) => r.left.text)).toEqual(['Added 1']);
		});
	});

	describe('applySectionToCurrentContent', () => {
		it('replaces an existing section while preserving surrounding sections and spacing', () => {
			const oldMd = '# A\nOld A body\n\n# B\nOld B body\n\n# C\nOld C body';
			const currentMd = '# A\nCurrent A\n\n# B\nCurrent B\n\n# C\nCurrent C';
			const oldSectionB = parseMarkdownSections(oldMd).find(
				(s) => s.key === '# B',
			)!;

			const updated = applySectionToCurrentContent(currentMd, oldSectionB);
			expect(updated).toBe(
				'# A\nCurrent A\n\n# B\nOld B body\n\n# C\nCurrent C',
			);
		});

		it('appends a removed section to the end of the current document', () => {
			const oldMd = '# A\nBody A\n\n## Removed\nRestored content';
			const currentMd = '# A\nBody A\n';
			const removedSection = parseMarkdownSections(oldMd).find(
				(s) => s.key === '## Removed',
			)!;

			const updated = applySectionToCurrentContent(currentMd, removedSection);
			expect(updated).toBe('# A\nBody A\n\n## Removed\nRestored content\n');
		});

		it('returns the old section content directly when current document is empty', () => {
			const oldSection = parseMarkdownSections('# Restored\nLine 1')[0]!;
			expect(applySectionToCurrentContent('', oldSection)).toBe(
				'# Restored\nLine 1',
			);
		});

		it('handles CRLF input cleanly when replacing a section', () => {
			const oldSection = parseMarkdownSections('# B\nRestored B')[0]!;
			const currentMd = '# A\r\nKeep A\r\n\r\n# B\r\nNew B';

			const updated = applySectionToCurrentContent(currentMd, oldSection);
			expect(updated).toBe('# A\nKeep A\n\n# B\nRestored B');
		});
	});
});
