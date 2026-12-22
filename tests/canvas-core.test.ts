import type { App } from 'obsidian';
import { TFolder } from 'obsidian';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AutoBackupManager } from '../src/backup/auto-backup';
import { VersionStore } from '../src/storage/version-store';
import {
	isCanvasFile,
	isCanvasPath,
	isMarkdownFile,
	isSupportedFile,
	isSupportedPath,
} from '../src/utils/file-type';
import {
	isFolderTracked,
	isPathInAutoBackupScope,
	matchesTrackedPath,
} from '../src/utils/path';
import { createMemoryVault, createTestFile } from './helpers/memory-vault';

function makeCanvasJson(label: string, nodeCount = 1): string {
	const nodes = Array.from({ length: nodeCount }, (_, idx) => ({
		id: `node-${idx + 1}`,
		type: 'text',
		x: idx * 240,
		y: 0,
		width: 200,
		height: 120,
		text: `${label} #${idx + 1}`,
	}));
	return JSON.stringify({ nodes, edges: [] }, null, 2);
}

function createFakeStatusEl(): HTMLElement {
	return {
		addClass: vi.fn(),
		setText: vi.fn(),
	} as unknown as HTMLElement;
}

describe('file-type helpers', () => {
	it('distinguishes markdown, canvas, and unsupported files', () => {
		const mdFile = createTestFile('notes/intro.md');
		const upperMdFile = createTestFile('notes/README.MD');
		const canvasFile = createTestFile('maps/architecture.canvas');
		const upperCanvasFile = createTestFile('maps/SYSTEM.CANVAS');
		const imageFile = createTestFile('assets/diagram.png');
		const folder = new TFolder();
		folder.path = 'maps';

		expect(isMarkdownFile(mdFile)).toBe(true);
		expect(isMarkdownFile(upperMdFile)).toBe(true);
		expect(isMarkdownFile(canvasFile)).toBe(false);
		expect(isMarkdownFile(folder)).toBe(false);
		expect(isMarkdownFile(null)).toBe(false);

		expect(isCanvasFile(canvasFile)).toBe(true);
		expect(isCanvasFile(upperCanvasFile)).toBe(true);
		expect(isCanvasFile(mdFile)).toBe(false);
		expect(isCanvasFile(imageFile)).toBe(false);
		expect(isCanvasFile(undefined)).toBe(false);

		expect(isSupportedFile(mdFile, true)).toBe(true);
		expect(isSupportedFile(mdFile, false)).toBe(true);
		expect(isSupportedFile(canvasFile, true)).toBe(true);
		expect(isSupportedFile(canvasFile, false)).toBe(false);
		expect(isSupportedFile(imageFile, true)).toBe(false);
		expect(isSupportedFile(folder, true)).toBe(false);
	});

	it('evaluates supported and canvas paths accurately', () => {
		expect(isCanvasPath('boards/plan.canvas')).toBe(true);
		expect(isCanvasPath('boards/PLAN.CANVAS')).toBe(true);
		expect(isCanvasPath('notes/plan.md')).toBe(false);
		expect(isCanvasPath(null)).toBe(false);

		expect(isSupportedPath('notes/a.md', true)).toBe(true);
		expect(isSupportedPath('notes/a.md', false)).toBe(true);
		expect(isSupportedPath('boards/a.canvas', true)).toBe(true);
		expect(isSupportedPath('boards/a.canvas', false)).toBe(false);
		expect(isSupportedPath('assets/logo.svg', true)).toBe(false);
		expect(isSupportedPath('', true)).toBe(false);
	});

	it('handles .canvas entries in path tracking helpers', () => {
		const tracked = ['maps/roadmap.canvas', 'projects/'];
		expect(matchesTrackedPath('maps/roadmap.canvas', tracked)).toBe(true);
		expect(matchesTrackedPath('maps/other.canvas', tracked)).toBe(false);
		expect(matchesTrackedPath('projects/board.canvas', tracked)).toBe(true);
		expect(isFolderTracked('maps', ['maps/roadmap.canvas'])).toBe(false);
		expect(
			isPathInAutoBackupScope(
				'maps/roadmap.canvas',
				true,
				'tracked-only',
				tracked,
				true,
			),
		).toBe(true);
		expect(
			isPathInAutoBackupScope(
				'maps/roadmap.canvas',
				true,
				'all',
				[],
				false,
			),
		).toBe(false);
	});
});

describe('VersionStore canvas core support', () => {
	it('saves, deduplicates, reads back, and respects enableCanvasSupport toggle', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		await store.initialize();

		const v1Json = makeCanvasJson('Initial map', 2);
		const file = harness.setNote('boards/system.canvas', v1Json);

		const saved = await store.saveVersion(file, {
			kind: 'manual',
			label: 'v1',
			description: 'Initial nodes',
		});
		expect(saved.saved).toBe(true);
		expect(saved.version).toBeDefined();

		const dup = await store.saveVersion(file, { kind: 'manual' });
		expect(dup.saved).toBe(false);
		expect(dup.reason).toBe('duplicate');

		const readBack = await store.readVersionContent(
			file,
			saved.version!.id,
		);
		expect(readBack).toBe(v1Json);

		// Disabling canvas support rejects new saves
		store.setCanvasSupportEnabled(false);
		harness.setNote('boards/system.canvas', makeCanvasJson('Edited', 3));
		const rejected = await store.saveVersion(file, { kind: 'manual' });
		expect(rejected.saved).toBe(false);
		expect(rejected.reason).toBe('unsupported');

		// Re-enabling allows saving again
		store.setCanvasSupportEnabled(true);
		const savedV2 = await store.saveVersion(file, {
			kind: 'manual',
			label: 'v2',
		});
		expect(savedV2.saved).toBe(true);
	});

	it('packs canvas auto-backups and older manuals into archives without corrupting JSON', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		store.setManualKeepSeparateCount(2);
		await store.initialize();

		const file = harness.setNote(
			'boards/arch.canvas',
			makeCanvasJson('auto-1', 1),
		);
		const auto1 = await store.saveVersion(file, { kind: 'auto' });

		harness.setNote('boards/arch.canvas', makeCanvasJson('auto-2', 2));
		const auto2 = await store.saveVersion(file, { kind: 'auto' });

		// Save 3 manual versions -> first manual should pack into manual-archive.md,
		// and auto-1 / auto-2 should pack into auto-archive.md
		const manualPayloads = [
			makeCanvasJson('manual-1', 1),
			makeCanvasJson('manual-2', 2),
			makeCanvasJson('manual-3', 3),
		];
		const manualIds: string[] = [];
		for (let i = 0; i < manualPayloads.length; i++) {
			harness.setNote('boards/arch.canvas', manualPayloads[i]!);
			const res = await store.saveVersion(file, {
				kind: 'manual',
				label: `M${i + 1}`,
			});
			expect(res.saved).toBe(true);
			manualIds.push(res.version!.id);
		}

		const history = await store.getFileHistory(file);
		expect(history).not.toBeNull();
		expect(history!.versions.length).toBe(5);

		const archivedAutos = history!.versions.filter(
			(v) => v.kind === 'auto' && v.archive?.file === 'auto-archive.md',
		);
		expect(archivedAutos.length).toBe(2);

		const archivedManuals = history!.versions.filter(
			(v) =>
				v.kind === 'manual' && v.archive?.file === 'manual-archive.md',
		);
		expect(archivedManuals.length).toBe(1);

		// Verify every snapshot (standalone & archived) parses back identically
		expect(await store.readVersionContent(file, auto1.version!.id)).toBe(
			makeCanvasJson('auto-1', 1),
		);
		expect(await store.readVersionContent(file, auto2.version!.id)).toBe(
			makeCanvasJson('auto-2', 2),
		);
		for (let i = 0; i < manualIds.length; i++) {
			const restoredText = await store.readVersionContent(
				file,
				manualIds[i]!,
			);
			expect(restoredText).toBe(manualPayloads[i]);
			expect(() => {
				JSON.parse(restoredText!);
			}).not.toThrow();
		}
	});

	it('supports deleting single canvas versions, restoring snapshots, and removing full history', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		await store.initialize();

		const v1Json = makeCanvasJson('State 1', 1);
		const v2Json = makeCanvasJson('State 2', 2);
		const unsavedJson = makeCanvasJson('Unsaved work', 3);

		const file = harness.setNote('boards/flow.canvas', v1Json);
		const v1 = await store.saveVersion(file, {
			kind: 'manual',
			label: 'v1',
		});

		harness.setNote('boards/flow.canvas', v2Json);
		const v2 = await store.saveVersion(file, {
			kind: 'manual',
			label: 'v2',
		});

		// Simulate restore workflow: back up unsaved current canvas, then restore v1
		harness.setNote('boards/flow.canvas', unsavedJson);
		const alreadySaved = await store.hasContentHash(file, unsavedJson);
		expect(alreadySaved).toBe(false);
		const safetyBackup = await store.saveVersion(file, { kind: 'auto' });
		expect(safetyBackup.saved).toBe(true);

		const v1Snapshot = await store.readVersionContent(file, v1.version!.id);
		expect(v1Snapshot).toBe(v1Json);
		harness.setNote('boards/flow.canvas', v1Snapshot!);
		expect(await harness.app.vault.read(file)).toBe(v1Json);

		// Safety backup preserves unsaved work
		expect(
			await store.readVersionContent(file, safetyBackup.version!.id),
		).toBe(unsavedJson);

		// Delete single version v2
		const deletedSingle = await store.deleteVersion(
			file.path,
			v2.version!.id,
		);
		expect(deletedSingle).toBe(true);
		expect(await store.readVersionContent(file, v2.version!.id)).toBeNull();
		expect(await store.getVersionCountByPath(file.path)).toBe(2);

		// Rename canvas file and confirm history follows it
		await store.handleRename('boards/flow.canvas', 'boards/flow-new.canvas');
		const renamedFile = createTestFile('boards/flow-new.canvas');
		expect(await store.getVersionCountByPath(renamedFile.path)).toBe(2);

		// Delete entire document history
		await store.deleteDocumentHistory(renamedFile.path);
		expect(await store.getFileHistory(renamedFile)).toBeNull();
		expect(store.getCachedSummary(renamedFile.path)).toBeNull();
	});
});

describe('AutoBackupManager canvas support', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.stubGlobal('window', globalThis);
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it('backs up active .canvas files when enabled and ignores them when disabled', async () => {
		const canvasFile = createTestFile('maps/design.canvas');
		const saveVersion = vi.fn().mockResolvedValue({
			saved: true,
			standaloneAutoCount: 1,
		});
		const store = {
			saveVersion,
			isFileAutoBackupTrackedSync: vi.fn().mockReturnValue(false),
			verifyStorageAccess: vi.fn().mockResolvedValue(true),
		} as unknown as VersionStore;
		const app = {
			workspace: { getActiveFile: vi.fn().mockReturnValue(canvasFile) },
			vault: {
				getAbstractFileByPath: vi.fn((p: string) =>
					p === canvasFile.path ? canvasFile : null,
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
			undefined,
			true,
		);

		expect(manager.isPathEligibleForAutoBackup(canvasFile.path)).toBe(true);
		expect(await manager.testTrackedEntry(canvasFile.path)).toEqual({
			ok: true,
		});

		manager.markDirty(canvasFile);
		await vi.advanceTimersByTimeAsync(60_000);
		expect(saveVersion).toHaveBeenCalledTimes(1);
		expect(saveVersion).toHaveBeenCalledWith(canvasFile, { kind: 'auto' });

		// Disable canvas support: pending timers are cancelled and new edits ignored
		manager.markDirty(canvasFile);
		manager.configure(true, 1, 10, 'all', [], false);
		expect(manager.isPathEligibleForAutoBackup(canvasFile.path)).toBe(false);
		expect(await manager.testTrackedEntry(canvasFile.path)).toEqual({
			ok: false,
			reason: 'missing',
		});

		await vi.advanceTimersByTimeAsync(60_000);
		expect(saveVersion).toHaveBeenCalledTimes(1);

		manager.markDirty(canvasFile);
		await vi.advanceTimersByTimeAsync(60_000);
		expect(saveVersion).toHaveBeenCalledTimes(1);

		manager.destroy();
	});
});
