import { describe, expect, it } from 'vitest';
import {
	isFolderTracked,
	matchesTrackedPath,
	normalizeTrackedEntry,
} from '../src/utils/path';

describe('path utils', () => {
	describe('normalizeTrackedEntry', () => {
		it('trims whitespace, converts backslashes, and strips leading slashes', () => {
			expect(normalizeTrackedEntry('  \\notes\\daily//2026.md  ')).toBe(
				'notes/daily/2026.md',
			);
			expect(normalizeTrackedEntry('///docs/readme.md')).toBe(
				'docs/readme.md',
			);
		});

		it('preserves trailing slash for explicit folder entries', () => {
			expect(normalizeTrackedEntry('notes/projects/')).toBe(
				'notes/projects/',
			);
			expect(normalizeTrackedEntry('\\notes\\projects\\')).toBe(
				'notes/projects/',
			);
		});

		it('returns empty string for empty, whitespace-only, or slash-only inputs', () => {
			expect(normalizeTrackedEntry('')).toBe('');
			expect(normalizeTrackedEntry('   \t  ')).toBe('');
			expect(normalizeTrackedEntry('///')).toBe('');
		});
	});

	describe('matchesTrackedPath', () => {
		it('matches exact markdown file entries', () => {
			const tracked = ['notes/todo.md', 'Journal/Entry.MD'];
			expect(matchesTrackedPath('notes/todo.md', tracked)).toBe(true);
			expect(matchesTrackedPath('notes\\todo.md', tracked)).toBe(true);
			expect(matchesTrackedPath('Journal/Entry.MD', tracked)).toBe(true);
			expect(matchesTrackedPath('notes/todo-2.md', tracked)).toBe(false);
		});

		it('matches files inside tracked folders at any depth', () => {
			const tracked = ['projects/', 'archive'];
			expect(matchesTrackedPath('projects/spec.md', tracked)).toBe(true);
			expect(matchesTrackedPath('projects/sub/deep/doc.md', tracked)).toBe(
				true,
			);
			expect(matchesTrackedPath('archive/old.md', tracked)).toBe(true);
		});

		it('does not match sibling folders that share a name prefix', () => {
			const tracked = ['notes', 'docs/'];
			expect(matchesTrackedPath('notes-backup/file.md', tracked)).toBe(false);
			expect(matchesTrackedPath('docs2/file.md', tracked)).toBe(false);
		});

		it('ignores empty entries and returns false when nothing matches', () => {
			expect(matchesTrackedPath('random.md', ['', '   ', '/'])).toBe(false);
			expect(matchesTrackedPath('random.md', [])).toBe(false);
		});
	});

	describe('isFolderTracked', () => {
		it('matches exact tracked folders and nested subfolders', () => {
			const tracked = ['projects/', 'journal'];
			expect(isFolderTracked('projects', tracked)).toBe(true);
			expect(isFolderTracked('projects/', tracked)).toBe(true);
			expect(isFolderTracked('projects/2026/q1', tracked)).toBe(true);
			expect(isFolderTracked('journal/may', tracked)).toBe(true);
		});

		it('does not match sibling folders with shared prefixes', () => {
			const tracked = ['projects'];
			expect(isFolderTracked('projects-old', tracked)).toBe(false);
			expect(isFolderTracked('projects-old/sub', tracked)).toBe(false);
		});

		it('ignores tracked markdown file entries', () => {
			const tracked = ['notes/daily.md'];
			expect(isFolderTracked('notes', tracked)).toBe(false);
			expect(isFolderTracked('notes/daily.md', tracked)).toBe(false);
		});

		it('returns false for empty or root folder paths', () => {
			const tracked = ['notes/'];
			expect(isFolderTracked('', tracked)).toBe(false);
			expect(isFolderTracked('/', tracked)).toBe(false);
		});
	});
});
