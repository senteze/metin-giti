import type { App } from 'obsidian';
import { TFile, normalizePath } from 'obsidian';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AutoBackupManager } from '../src/backup/auto-backup';
import type { VersionStore } from '../src/storage/version-store';

function createTestFile(path: string): TFile {
	const file = new TFile();
	const norm = normalizePath(path);
	const name = norm.split('/').pop() ?? norm;
	const dotIdx = name.lastIndexOf('.');
	file.path = norm;
	file.name = name;
	file.basename = dotIdx >= 0 ? name.slice(0, dotIdx) : name;
	file.extension = dotIdx >= 0 ? name.slice(dotIdx + 1) : '';
	return file;
}

function createFakeStatusEl(): HTMLElement {
	return {
		addClass: vi.fn(),
		setText: vi.fn(),
	} as unknown as HTMLElement;
}

describe('AutoBackupManager', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.stubGlobal('window', globalThis);
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it('schedules a debounced auto-backup when the active note is modified', async () => {
		const note = createTestFile('notes/draft.md');
		const saveVersion = vi.fn().mockResolvedValue({
			saved: true,
			standaloneAutoCount: 1,
		});
		const store = {
			saveVersion,
			isFileAutoBackupTrackedSync: vi.fn().mockReturnValue(false),
		} as unknown as VersionStore;
		const app = {
			workspace: { getActiveFile: vi.fn().mockReturnValue(note) },
			vault: { getAbstractFileByPath: vi.fn().mockReturnValue(note) },
		} as unknown as App;

		const manager = new AutoBackupManager(
			app,
			store,
			createFakeStatusEl(),
			true,
			1,
			10,
			'all',
			[],
		);

		manager.markDirty(note);
		expect(saveVersion).not.toHaveBeenCalled();

		await vi.advanceTimersByTimeAsync(60_000);
		expect(saveVersion).toHaveBeenCalledTimes(1);
		expect(saveVersion).toHaveBeenCalledWith(note, { kind: 'auto' });

		manager.destroy();
	});

	it('still backs up a note when modify arrives right after switching tabs (grace window)', async () => {
		const noteA = createTestFile('notes/a.md');
		const noteB = createTestFile('notes/b.md');
		let active: TFile | null = noteA;

		const saveVersion = vi.fn().mockResolvedValue({
			saved: true,
			standaloneAutoCount: 1,
		});
		const store = {
			saveVersion,
			isFileAutoBackupTrackedSync: vi.fn().mockReturnValue(false),
		} as unknown as VersionStore;
		const app = {
			workspace: { getActiveFile: vi.fn(() => active) },
			vault: {
				getAbstractFileByPath: vi.fn((p: string) =>
					p === noteA.path ? noteA : noteB,
				),
			},
		} as unknown as App;

		const manager = new AutoBackupManager(
			app,
			store,
			createFakeStatusEl(),
			true,
			1,
			10,
			'all',
			[],
		);

		manager.notifyActiveFile(noteA.path);
		// User switches to noteB just before Obsidian's debounced modify fires for noteA
		active = noteB;
		manager.notifyActiveFile(noteB.path);

		vi.advanceTimersByTime(1500);
		manager.markDirty(noteA);

		await vi.advanceTimersByTimeAsync(60_000);
		expect(saveVersion).toHaveBeenCalledTimes(1);
		expect(saveVersion).toHaveBeenCalledWith(noteA, { kind: 'auto' });

		manager.destroy();
	});

	it('suppresses modify events immediately after a programmatic restore', async () => {
		const note = createTestFile('notes/restore.md');
		const saveVersion = vi.fn().mockResolvedValue({ saved: true });
		const store = {
			saveVersion,
			isFileAutoBackupTrackedSync: vi.fn().mockReturnValue(false),
		} as unknown as VersionStore;
		const app = {
			workspace: { getActiveFile: vi.fn().mockReturnValue(note) },
			vault: { getAbstractFileByPath: vi.fn().mockReturnValue(note) },
		} as unknown as App;

		const manager = new AutoBackupManager(
			app,
			store,
			createFakeStatusEl(),
			true,
			1,
			10,
			'all',
			[],
		);

		manager.suppressAfterRestore(note.path, 'hash-abc');
		manager.markDirty(note);

		await vi.advanceTimersByTimeAsync(60_000);
		expect(saveVersion).not.toHaveBeenCalled();

		manager.destroy();
	});
});
