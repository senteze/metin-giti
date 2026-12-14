import { describe, expect, it } from 'vitest';
import { VersionStore } from '../src/storage/version-store';
import { computeContentHash } from '../src/utils/hash';
import { createMemoryVault, createTestFile } from './helpers/memory-vault';

/** Deterministic xorshift32 PRNG for reproducible fuzz sequences. */
function createRng(seed: number): () => number {
	let state = seed >>> 0;
	return () => {
		state ^= state << 13;
		state ^= state >>> 17;
		state ^= state << 5;
		return (state >>> 0) / 0x100000000;
	};
}

describe('Archive integrity, rollback safety & concurrency (Layer 1)', () => {
	it('maintains byte-for-byte integrity, exact offsets, 30-auto cap, and zero orphan snapshots across 80 mixed operations', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		store.setManualKeepSeparateCount(3);
		await store.initialize();

		const rng = createRng(0x20261214);
		let currentPath = 'notes/fuzz-doc.md';
		let file = harness.setNote(currentPath, 'initial-seed');
		const groundTruth = new Map<string, string>();
		let seq = 0;

		const verifyInvariants = async (stepLabel: string) => {
			const history = await store.getFileHistory(file);
			if (!history) {
				expect(groundTruth.size).toBe(0);
				return;
			}

			// 1. Auto-backup count must never exceed 30 (standalone + archived combined)
			const autos = history.versions.filter((v) => v.kind === 'auto');
			expect(
				autos.length,
				`${stepLabel}: auto count exceeded 30`,
			).toBeLessThanOrEqual(30);

			// 2. Every version must match ground truth byte-for-byte and hash-for-hash
			const activeStandaloneIds = new Set<string>();
			for (const v of history.versions) {
				const expected = groundTruth.get(v.id);
				expect(
					expected,
					`${stepLabel}: missing groundTruth for ${v.id}`,
				).toBeDefined();

				const actual = await store.readVersionContent(file, v.id);
				expect(actual, `${stepLabel}: content mismatch for ${v.id}`).toBe(
					expected,
				);

				const actualHash = await computeContentHash(actual ?? '');
				expect(actualHash, `${stepLabel}: hash mismatch for ${v.id}`).toBe(
					v.hash,
				);

				// 3. Fast-path offset verification for archived versions (no silent drift!)
				if (v.archive) {
					const archivePath = `.metin-giti/history/${history.docId}/${v.archive.file}`;
					const archiveText = harness.files.get(archivePath);
					expect(
						archiveText,
						`${stepLabel}: missing archive file ${archivePath}`,
					).toBeDefined();
					const fastSlice = archiveText!.slice(
						v.archive.offset,
						v.archive.offset + v.archive.length,
					);
					expect(
						fastSlice,
						`${stepLabel}: offset drift for ${v.id} in ${v.archive.file}`,
					).toBe(expected);
				} else {
					activeStandaloneIds.add(v.id);
				}
			}

			// 4. Zero orphan standalone .md snapshot files on disk
			const docPrefix = `.metin-giti/history/${history.docId}/`;
			for (const storedPath of harness.files.keys()) {
				if (!storedPath.startsWith(docPrefix)) {
					continue;
				}
				const fileName = storedPath.slice(docPrefix.length);
				if (
					fileName === 'meta.json' ||
					fileName === 'auto-archive.md' ||
					fileName === 'manual-archive.md' ||
					fileName.startsWith('meta.json.corrupt-')
				) {
					continue;
				}
				const idFromName = fileName.replace(/\.md$/, '');
				expect(
					activeStandaloneIds.has(idFromName),
					`${stepLabel}: orphan standalone snapshot ${storedPath}`,
				).toBe(true);
			}
		};

		for (let step = 1; step <= 80; step++) {
			const roll = rng();

			if (roll < 0.35) {
				// Save manual version
				seq += 1;
				const body = `# Başlık ${seq}\nSatır A — Türkçe ğüşıöç 🚀\nDeğer: ${seq}-${rng().toFixed(6)}`;
				file = harness.setNote(currentPath, body);
				const res = await store.saveVersion(file, {
					kind: 'manual',
					label: `M-${seq}`,
					description: `Adım ${step}`,
				});
				expect(res.saved).toBe(true);
				groundTruth.set(res.version!.id, body);
			} else if (roll < 0.72) {
				// Save auto-backup
				seq += 1;
				const body = `Otomatik kayıt #${seq}\n\nParagraf ${rng().toFixed(6)}\nSon satır.`;
				file = harness.setNote(currentPath, body);
				const res = await store.saveVersion(file, { kind: 'auto' });
				expect(res.saved).toBe(true);
				groundTruth.set(res.version!.id, body);
			} else if (roll < 0.86) {
				// Delete a random version (first, middle, or last — standalone or archived)
				const history = await store.getFileHistory(file);
				if (history && history.versions.length > 0) {
					const idx = Math.floor(rng() * history.versions.length);
					const target = history.versions[idx]!;
					const deleted = await store.deleteVersion(
						currentPath,
						target.id,
					);
					expect(deleted).toBe(true);
					groundTruth.delete(target.id);
				}
			} else if (roll < 0.94) {
				// Promote a random auto-backup to manual (or edit a manual version)
				const history = await store.getFileHistory(file);
				if (history && history.versions.length > 0) {
					const autoTarget = history.versions.find(
						(v) => v.kind === 'auto',
					);
					if (autoTarget) {
						const updated = await store.updateVersionMetadata(
							currentPath,
							autoTarget.id,
							{
								label: `Promoted-${step}`,
								description: 'Kalıcı yapıldı',
								promoteToManual: true,
							},
						);
						expect(updated?.kind).toBe('manual');
						expect(updated?.archive).toBeUndefined();
					}
				}
			} else {
				// Rename note to a new folder/name
				const nextPath = `folder-${step % 4}/fuzz-doc-${step}.md`;
				const body = harness.files.get(currentPath) ?? '';
				harness.deleteNote(currentPath);
				file = harness.setNote(nextPath, body);
				await store.handleRename(currentPath, nextPath);
				currentPath = nextPath;
			}

			// Verify invariants every 5 steps and at the very end
			if (step % 5 === 0 || step === 80) {
				await verifyInvariants(`step-${step}`);
			}
		}
	});

	it('handles adversarial content (fake markers, empty notes, mixed CRLF/LF, Unicode/emoji) and CRLF-converted archives', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		store.setManualKeepSeparateCount(1);
		await store.initialize();

		const path = 'notes/adversarial.md';
		const samples = [
			'',
			'   \n\n\t  ',
			'Fake markers inside note:\n<!-- MG_START: v_fake | 2026-01-01T00:00:00.000Z | manual -->\nspoofed\n<!-- MG_END: v_fake -->\nend',
			'Mixed\r\nCRLF and\nLF lines\r\nwith Turkish ğüşıöçĞÜŞİÖÇ and emoji 🚀👨‍👩‍👧‍👦 and 日本語',
			'Final standalone version',
		];

		const savedIds: Array<{ id: string; content: string }> = [];
		for (let i = 0; i < samples.length; i++) {
			const content = samples[i]!;
			const file = harness.setNote(path, content);
			const res = await store.saveVersion(file, {
				kind: 'manual',
				label: `Adv-${i}`,
			});
			expect(res.saved).toBe(true);
			savedIds.push({ id: res.version!.id, content });
		}

		const file = createTestFile(path);
		const history = await store.getFileHistory(file);
		expect(history?.versions.length).toBe(samples.length);

		// First 4 should be packed in manual-archive.md, last 1 standalone
		for (const { id, content } of savedIds) {
			expect(await store.readVersionContent(file, id)).toBe(content);
		}

		// Simulate an external sync tool converting LF -> CRLF in manual-archive.md
		// (this invalidates stored offsets; marker fallback must still recover the content!)
		const archivePath = `.metin-giti/history/${history!.docId}/manual-archive.md`;
		const rawArchive = harness.files.get(archivePath)!;
		const crlfArchive = rawArchive.replace(/(?<!\r)\n/g, '\r\n');
		harness.files.set(archivePath, crlfArchive);

		// Test recovery of the fake-marker note (index 2) and empty note (index 0)
		// (external CRLF conversion changes internal newlines to \r\n, so normalize for comparison)
		expect(await store.readVersionContent(file, savedIds[0]!.id)).toBe('');
		const recoveredFakeMarker = await store.readVersionContent(
			file,
			savedIds[2]!.id,
		);
		expect(recoveredFakeMarker?.replace(/\r\n/g, '\n')).toBe(samples[2]);
	});

	it('rolls back archives and preserves standalone snapshots if meta.json write fails during saveVersion', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		store.setManualKeepSeparateCount(2);
		await store.initialize();

		const path = 'notes/rollback.md';
		let file = harness.setNote(path, 'Manual 1');
		const m1 = await store.saveVersion(file, { kind: 'manual', label: 'M1' });
		file = harness.setNote(path, 'Auto 1');
		const a1 = await store.saveVersion(file, { kind: 'auto' });
		file = harness.setNote(path, 'Manual 2');
		const m2 = await store.saveVersion(file, { kind: 'manual', label: 'M2' });

		const historyBefore = await store.getFileHistory(file);
		const docId = historyBefore!.docId;
		const manualArchivePath = `.metin-giti/history/${docId}/manual-archive.md`;
		const autoArchivePath = `.metin-giti/history/${docId}/auto-archive.md`;

		const manualArchiveBefore = harness.files.get(manualArchivePath);
		const autoArchiveBefore = harness.files.get(autoArchivePath);

		// Add another auto-backup, then inject a failure on meta.json during M3 save
		file = harness.setNote(path, 'Auto 2');
		const a2 = await store.saveVersion(file, { kind: 'auto' });
		const a2SnapshotPath = `.metin-giti/history/${docId}/${a2.version!.id}.md`;
		const m1SnapshotPath = `.metin-giti/history/${docId}/${m1.version!.id}.md`;

		file = harness.setNote(path, 'Manual 3 (will fail meta write)');
		harness.setWriteFault({
			pathMatch: 'meta.json',
			message: 'Simulated disk full on meta.json',
			once: true,
		});

		await expect(
			store.saveVersion(file, { kind: 'manual', label: 'M3' }),
		).rejects.toThrow('Simulated disk full on meta.json');

		// Archives must be rolled back to exact pre-failure state
		expect(harness.files.get(manualArchivePath)).toBe(manualArchiveBefore);
		expect(harness.files.get(autoArchivePath)).toBe(autoArchiveBefore);

		// Standalone snapshots must NOT have been deleted!
		expect(harness.files.has(a2SnapshotPath)).toBe(true);
		expect(harness.files.has(m1SnapshotPath)).toBe(true);

		// All previously saved versions must remain readable
		expect(await store.readVersionContent(file, m1.version!.id)).toBe(
			'Manual 1',
		);
		expect(await store.readVersionContent(file, a1.version!.id)).toBe(
			'Auto 1',
		);
		expect(await store.readVersionContent(file, m2.version!.id)).toBe(
			'Manual 2',
		);
		expect(await store.readVersionContent(file, a2.version!.id)).toBe(
			'Auto 2',
		);
	});

	it('rolls back archive file if meta.json write fails during deleteVersion of an archived snapshot', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		store.setManualKeepSeparateCount(1);
		await store.initialize();

		const path = 'notes/delete-rollback.md';
		let file = harness.setNote(path, 'Archived content 1');
		const m1 = await store.saveVersion(file, { kind: 'manual', label: 'M1' });
		file = harness.setNote(path, 'Standalone content 2');
		await store.saveVersion(file, { kind: 'manual', label: 'M2' });

		const history = await store.getFileHistory(file);
		const archivePath = `.metin-giti/history/${history!.docId}/manual-archive.md`;
		const archiveBefore = harness.files.get(archivePath);
		expect(archiveBefore).toBeDefined();

		harness.setWriteFault({
			pathMatch: 'meta.json',
			message: 'Simulated meta write error on delete',
			once: true,
		});

		await expect(
			store.deleteVersion(path, m1.version!.id),
		).rejects.toThrow('Simulated meta write error on delete');

		expect(harness.files.get(archivePath)).toBe(archiveBefore);
		expect(await store.readVersionContent(file, m1.version!.id)).toBe(
			'Archived content 1',
		);
	});

	it('backs up corrupt meta.json without crashing', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		await store.initialize();

		const file = harness.setNote('notes/corrupt.md', 'Valid content');
		await store.saveVersion(file, { kind: 'manual', label: 'v1' });

		const historyBefore = await store.getFileHistory(file);
		const metaPath = `.metin-giti/history/${historyBefore!.docId}/meta.json`;
		harness.files.set(metaPath, '{not valid json!!!');

		const recovered = await store.getFileHistory(file);
		expect(recovered).not.toBeNull();
		expect(recovered?.versions).toEqual([]);

		const backupExists = Array.from(harness.files.keys()).some((k) =>
			k.startsWith(
				`.metin-giti/history/${historyBefore!.docId}/meta.json.corrupt-`,
			),
		);
		expect(backupExists).toBe(true);
	});

	it('serializes concurrent save, read, and metadata update calls cleanly via enqueue()', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		store.setManualKeepSeparateCount(3);
		await store.initialize();

		const path = 'notes/concurrent.md';
		const file = harness.setNote(path, 'seed');
		const first = await store.saveVersion(file, {
			kind: 'manual',
			label: 'v0',
		});

		const tasks: Promise<unknown>[] = [];
		for (let i = 1; i <= 15; i++) {
			tasks.push(
				(async () => {
					const f = harness.setNote(path, `Concurrent body #${i}`);
					return store.saveVersion(f, {
						kind: i % 3 === 0 ? 'manual' : 'auto',
					});
				})(),
			);
			tasks.push(store.readVersionContent(file, first.version!.id));
			tasks.push(store.getFileHistory(file));
		}
		tasks.push(
			store.updateVersionMetadata(path, first.version!.id, {
				label: 'v0-edited',
				description: 'Updated concurrently',
			}),
		);

		await Promise.all(tasks);

		const finalHistory = await store.getFileHistory(file);
		expect(finalHistory).not.toBeNull();
		const edited = finalHistory!.versions.find(
			(v) => v.id === first.version!.id,
		);
		expect(edited?.label).toBe('v0-edited');
		expect(
			await store.readVersionContent(file, first.version!.id),
		).toBe('seed');
	});
});
