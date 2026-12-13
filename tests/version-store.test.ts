import type { App } from 'obsidian';
import { TFile, normalizePath } from 'obsidian';
import { describe, expect, it } from 'vitest';
import { VersionStore } from '../src/storage/version-store';

interface MemoryVaultHarness {
	app: App;
	files: Map<string, string>;
	dirs: Set<string>;
	vaultFiles: Map<string, TFile>;
	setNote: (path: string, content: string) => TFile;
	deleteNote: (path: string) => void;
}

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

function createMemoryVault(): MemoryVaultHarness {
	const files = new Map<string, string>();
	const dirs = new Set<string>();
	const vaultFiles = new Map<string, TFile>();

	const adapter = {
		exists: (p: string): Promise<boolean> => {
			const norm = normalizePath(p);
			return Promise.resolve(files.has(norm) || dirs.has(norm));
		},
		mkdir: (p: string): Promise<void> => {
			const norm = normalizePath(p);
			const parts = norm.split('/');
			let acc = '';
			for (const part of parts) {
				acc = acc ? `${acc}/${part}` : part;
				dirs.add(acc);
			}
			return Promise.resolve();
		},
		read: (p: string): Promise<string> => {
			const norm = normalizePath(p);
			const val = files.get(norm);
			if (val === undefined) {
				return Promise.reject(new Error(`ENOENT: ${norm}`));
			}
			return Promise.resolve(val);
		},
		write: (p: string, data: string): Promise<void> => {
			const norm = normalizePath(p);
			const slashIdx = norm.lastIndexOf('/');
			if (slashIdx > 0) {
				const dir = norm.slice(0, slashIdx);
				const parts = dir.split('/');
				let acc = '';
				for (const part of parts) {
					acc = acc ? `${acc}/${part}` : part;
					dirs.add(acc);
				}
			}
			files.set(norm, data);
			return Promise.resolve();
		},
		remove: (p: string): Promise<void> => {
			const norm = normalizePath(p);
			files.delete(norm);
			return Promise.resolve();
		},
		rmdir: (p: string, recursive: boolean): Promise<void> => {
			const norm = normalizePath(p);
			dirs.delete(norm);
			if (recursive) {
				const prefix = `${norm}/`;
				for (const key of Array.from(files.keys())) {
					if (key.startsWith(prefix)) {
						files.delete(key);
					}
				}
				for (const key of Array.from(dirs)) {
					if (key.startsWith(prefix)) {
						dirs.delete(key);
					}
				}
			}
			return Promise.resolve();
		},
		list: (
			p: string,
		): Promise<{ files: string[]; folders: string[] }> => {
			const norm = normalizePath(p);
			const prefix = norm === '/' || norm === '' ? '' : `${norm}/`;
			const childFiles: string[] = [];
			const childFolders = new Set<string>();

			for (const key of files.keys()) {
				if (!key.startsWith(prefix)) {
					continue;
				}
				const rest = key.slice(prefix.length);
				if (!rest.includes('/')) {
					childFiles.push(key);
				} else {
					const firstSeg = rest.split('/')[0];
					if (firstSeg) {
						childFolders.add(`${prefix}${firstSeg}`);
					}
				}
			}
			for (const dir of dirs) {
				if (!dir.startsWith(prefix) || dir === norm) {
					continue;
				}
				const rest = dir.slice(prefix.length);
				if (!rest.includes('/')) {
					childFolders.add(dir);
				}
			}
			return Promise.resolve({
				files: childFiles,
				folders: Array.from(childFolders),
			});
		},
		stat: (p: string): Promise<{ size: number } | null> => {
			const norm = normalizePath(p);
			const data = files.get(norm);
			if (data === undefined) {
				return Promise.resolve(null);
			}
			return Promise.resolve({ size: Buffer.byteLength(data, 'utf8') });
		},
	};

	const vault = {
		adapter,
		read: (file: TFile): Promise<string> => {
			const data = files.get(normalizePath(file.path));
			if (data === undefined) {
				return Promise.reject(new Error(`Missing note: ${file.path}`));
			}
			return Promise.resolve(data);
		},
		getAbstractFileByPath: (p: string): TFile | null => {
			return vaultFiles.get(normalizePath(p)) ?? null;
		},
	};

	const app = { vault } as unknown as App;

	const setNote = (path: string, content: string): TFile => {
		const norm = normalizePath(path);
		const file = createTestFile(norm);
		vaultFiles.set(norm, file);
		files.set(norm, content);
		return file;
	};

	const deleteNote = (path: string): void => {
		const norm = normalizePath(path);
		vaultFiles.delete(norm);
		files.delete(norm);
	};

	return { app, files, dirs, vaultFiles, setNote, deleteNote };
}

describe('VersionStore', () => {
	it('saves versions, deduplicates identical content, and reads back snapshots', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		await store.initialize();

		const file = harness.setNote('notes/hello.md', 'First version');
		const first = await store.saveVersion(file, {
			kind: 'manual',
			label: 'v1',
			description: 'Initial',
		});
		expect(first.saved).toBe(true);

		const dup = await store.saveVersion(file, { kind: 'manual' });
		expect(dup.saved).toBe(false);
		expect(dup.reason).toBe('duplicate');

		const content = await store.readVersionContent(file, first.version!.id);
		expect(content).toBe('First version');
	});

	it('enforces the 30 auto-backup cap across both standalone and auto-archive.md', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		await store.initialize();

		const file = harness.setNote('notes/cap.md', 'seed');

		// Create 20 auto-backups, then pack them into auto-archive.md via a manual save
		for (let i = 1; i <= 20; i++) {
			harness.setNote('notes/cap.md', `auto-batch-1-${i}`);
			await store.saveVersion(file, { kind: 'auto' });
		}
		harness.setNote('notes/cap.md', 'manual-1');
		await store.saveVersion(file, { kind: 'manual', label: 'M1' });

		// Create 15 more auto-backups (total would be 35 > 30)
		for (let i = 1; i <= 15; i++) {
			harness.setNote('notes/cap.md', `auto-batch-2-${i}`);
			await store.saveVersion(file, { kind: 'auto' });
		}

		const history = await store.getFileHistory(file);
		expect(history).not.toBeNull();
		const autos = history!.versions.filter((v) => v.kind === 'auto');
		expect(autos.length).toBe(30);

		// Every remaining auto version (both standalone and archived) must be readable
		for (const v of autos) {
			const body = await store.readVersionContent(file, v.id);
			expect(body).not.toBeNull();
		}
	});

	it('removes standalone snapshot file on deleteVersion even if another version has the same hash', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		await store.initialize();

		const file = harness.setNote('notes/dup-hash.md', 'State A');
		const v1 = await store.saveVersion(file, { kind: 'manual', label: 'v1' });

		harness.setNote('notes/dup-hash.md', 'State B');
		await store.saveVersion(file, { kind: 'manual', label: 'v2' });

		// Return to State A and save again (same hash as v1, different versionId)
		harness.setNote('notes/dup-hash.md', 'State A');
		const v3 = await store.saveVersion(file, { kind: 'manual', label: 'v3' });

		const historyBefore = await store.getFileHistory(file);
		const docId = historyBefore!.docId;
		const v3Path = `.metin-giti/history/${docId}/${v3.version!.id}.md`;
		expect(harness.files.has(v3Path)).toBe(true);

		const deleted = await store.deleteVersion(file.path, v3.version!.id);
		expect(deleted).toBe(true);
		expect(harness.files.has(v3Path)).toBe(false);

		// v1 must still be intact and readable
		expect(await store.readVersionContent(file, v1.version!.id)).toBe(
			'State A',
		);
	});

	it('edits manual version metadata and promotes archived auto-backup to manual', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		await store.initialize();

		const file = harness.setNote('notes/promote.md', 'Auto content');
		const autoRes = await store.saveVersion(file, { kind: 'auto' });

		// Pack the auto version into auto-archive.md with a manual save
		harness.setNote('notes/promote.md', 'Manual content');
		const manualRes = await store.saveVersion(file, {
			kind: 'manual',
			label: 'Old Label',
		});

		// Edit manual version label & description
		const edited = await store.updateVersionMetadata(
			file.path,
			manualRes.version!.id,
			{ label: 'New Label', description: 'Updated desc' },
		);
		expect(edited?.label).toBe('New Label');
		expect(edited?.description).toBe('Updated desc');

		// Promote the archived auto version to manual
		const promoted = await store.updateVersionMetadata(
			file.path,
			autoRes.version!.id,
			{
				label: 'Promoted Milestone',
				description: 'Saved from auto',
				promoteToManual: true,
			},
		);
		expect(promoted?.kind).toBe('manual');
		expect(promoted?.archive).toBeUndefined();
		expect(promoted?.label).toBe('Promoted Milestone');

		// Promoted version must still be readable from its new standalone snapshot
		const content = await store.readVersionContent(
			file,
			autoRes.version!.id,
		);
		expect(content).toBe('Auto content');
	});

	it('remaps all files inside a renamed folder', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		await store.initialize();

		const file = harness.setNote('projects/a/spec.md', 'Spec v1');
		await store.saveVersion(file, { kind: 'manual', label: 'v1' });

		await store.handleRename('projects/a', 'archive/a');

		const movedFile = createTestFile('archive/a/spec.md');
		const history = await store.getFileHistory(movedFile);
		expect(history).not.toBeNull();
		expect(history?.filePath).toBe('archive/a/spec.md');
		expect(history?.versions.length).toBe(1);
	});

	it('reports storage stats and cleans up orphan histories for deleted notes', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		await store.initialize();

		const alive = harness.setNote('notes/alive.md', 'Still here');
		const gone = harness.setNote('notes/gone.md', 'Will be deleted');
		await store.saveVersion(alive, { kind: 'manual', label: 'v1' });
		await store.saveVersion(gone, { kind: 'manual', label: 'v1' });

		// Simulate note deleted from vault while history remained
		harness.deleteNote('notes/gone.md');

		const statsBefore = await store.getStorageStats();
		expect(statsBefore.trackedNotes).toBe(1);
		expect(statsBefore.orphanHistoryCount).toBe(1);
		expect(statsBefore.totalBytes).toBeGreaterThan(0);

		const cleanup = await store.cleanupOrphanHistories();
		expect(cleanup.removedIndexEntries).toBe(1);
		expect(cleanup.removedDirs).toBe(1);

		const statsAfter = await store.getStorageStats();
		expect(statsAfter.trackedNotes).toBe(1);
		expect(statsAfter.orphanHistoryCount).toBe(0);
	});
});
