import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { parseMarkdownSections } from '../../src/diff/markdown-sections';
import {
	buildSplitDiffRows,
	computeSectionDiff,
} from '../../src/diff/section-diff';
import { VersionStore } from '../../src/storage/version-store';
import { createMemoryVault } from '../helpers/memory-vault';

function generateMultiHeadingMarkdown(
	targetBytes: number,
	seedSuffix = '',
): string {
	const paragraph =
		'Metin Giti, Obsidian notlarınız için sade ve doğrusal bir sürüm geçmişi sunar. ' +
		'Büyük tezler, kitap taslakları ve teknik dokümanlar üzerinde güvenle çalışmak için ' +
		'her değişiklik düzenli olarak arşivlenir ve gerektiğinde bölüm bazlı geri alınabilir. ';
	const parts: string[] = [];
	let currentBytes = 0;
	let sectionIdx = 1;

	while (currentBytes < targetBytes) {
		const block =
			`## Bölüm ${sectionIdx}: Araştırma ve Bulgular\n\n` +
			`${paragraph}${seedSuffix}\n\n` +
			`- Madde ${sectionIdx}.1: Önemli ölçüm sonucu ve açıklama metni.\n` +
			`- Madde ${sectionIdx}.2: Karşılaştırma verileri ve notlar.\n\n`;
		parts.push(block);
		currentBytes += Buffer.byteLength(block, 'utf8');
		sectionIdx += 1;
	}
	return parts.join('');
}

function generateHeadinglessMarkdown(
	targetBytes: number,
	mutatedLineEvery = 0,
): string {
	const baseLine =
		'Bu satır uzun, başlıksız bir roman veya günlük metninin bir parçasıdır ve paragraflar arasında doğal akışı temsil eder.';
	const lines: string[] = [];
	let currentBytes = 0;
	let lineIdx = 1;

	while (currentBytes < targetBytes) {
		const line =
			mutatedLineEvery > 0 && lineIdx % mutatedLineEvery === 0
				? `${lineIdx}. [DÜZENLENDİ] ${baseLine} Eklenen detaylar burada yer alır.`
				: `${lineIdx}. ${baseLine}`;
		lines.push(line);
		currentBytes += Buffer.byteLength(line, 'utf8') + 1;
		lineIdx += 1;
	}
	return lines.join('\n');
}

function formatMs(ms: number): string {
	return `${ms.toFixed(1)} ms`;
}

function formatKb(bytes: number): string {
	return `${(bytes / 1024).toFixed(1)} KB`;
}

describe('Stress & Performance Benchmarks (Layers 2 & 3)', () => {
	it('handles large multi-heading notes (50 KB, 200 KB, 500 KB) across storage and diff', async () => {
		const sizes = [50_000, 200_000, 500_000];
		const rows: string[] = [];

		for (const targetBytes of sizes) {
			const harness = createMemoryVault();
			const store = new VersionStore(harness.app);
			store.setManualKeepSeparateCount(1);
			await store.initialize();

			const docV1 = generateMultiHeadingMarkdown(targetBytes, '(v1)');
			const docV2 = docV1
				.replace('Bölüm 3: Araştırma ve Bulgular', 'Bölüm 3: Araştırma ve Bulgular')
				.replace('(v1)', '(v2 — giriş revize edildi)');
			// Also mutate one section in the middle
			const midIdx = Math.floor(docV2.length / 2);
			const docV2Edited =
				docV2.slice(0, midIdx) +
				' [ORTA BÖLÜM DEĞİŞİKLİĞİ] ' +
				docV2.slice(midIdx);

			const file = harness.setNote('notes/large.md', docV1);

			const tSave1 = performance.now();
			const s1 = await store.saveVersion(file, {
				kind: 'manual',
				label: 'v1',
			});
			const save1Ms = performance.now() - tSave1;
			expect(s1.saved).toBe(true);

			// Second manual save forces v1 into manual-archive.md
			harness.setNote('notes/large.md', docV2Edited);
			const tSave2 = performance.now();
			const s2 = await store.saveVersion(file, {
				kind: 'manual',
				label: 'v2',
			});
			const save2Ms = performance.now() - tSave2;
			expect(s2.saved).toBe(true);

			const tRead = performance.now();
			const readBack = await store.readVersionContent(
				file,
				s1.version!.id,
			);
			const readMs = performance.now() - tRead;
			expect(readBack).toBe(docV1);

			const tParse = performance.now();
			const sections = parseMarkdownSections(docV1);
			const parseMs = performance.now() - tParse;
			expect(sections.length).toBeGreaterThan(20);

			const tDiff = performance.now();
			const diffItems = computeSectionDiff(docV1, docV2Edited);
			const changed = diffItems.filter((d) => d.status !== 'unchanged');
			let totalSplitRows = 0;
			for (const item of changed) {
				totalSplitRows += buildSplitDiffRows(item).length;
			}
			const diffMs = performance.now() - tDiff;

			expect(changed.length).toBeGreaterThan(0);
			expect(totalSplitRows).toBeGreaterThan(0);

			rows.push(
				`  [${formatKb(Buffer.byteLength(docV1, 'utf8'))}] save1=${formatMs(save1Ms)} | save2(pack)=${formatMs(save2Ms)} | read(archived)=${formatMs(readMs)} | parse=${formatMs(parseMs)} | diff+split=${formatMs(diffMs)} (${changed.length} changed sections)`,
			);
		}

		console.info('\n[Stress Layer 2 — Large Multi-Heading Notes]\n' + rows.join('\n'));
	}, 30_000);

	it('handles a 150 KB headingless single-block note in diff + split view', () => {
		const docOld = generateHeadinglessMarkdown(150_000, 0);
		const docNew = generateHeadinglessMarkdown(150_000, 50);

		const t0 = performance.now();
		const diffItems = computeSectionDiff(docOld, docNew);
		const diffMs = performance.now() - t0;

		expect(diffItems.length).toBe(1);
		expect(diffItems[0]!.status).toBe('changed');

		const t1 = performance.now();
		const splitRows = buildSplitDiffRows(diffItems[0]!);
		const splitMs = performance.now() - t1;

		expect(splitRows.length).toBeGreaterThan(500);
		console.info(
			`\n[Stress Layer 2 — 150 KB Headingless Note]\n  size=${formatKb(Buffer.byteLength(docOld, 'utf8'))} | computeSectionDiff=${formatMs(diffMs)} | buildSplitDiffRows=${formatMs(splitMs)} (${splitRows.length} rows)`,
		);

		// Worst-case word diff: two heavily rewritten 20,000-char single-line paragraphs
		const bigParaOld = Array.from(
			{ length: 2500 },
			(_, i) => `kelime${i}`,
		).join(' ');
		const bigParaNew = Array.from({ length: 2500 }, (_, i) =>
			i % 5 === 0 ? `degisen${i}` : `kelime${i}`,
		).join(' ');
		const tWord = performance.now();
		const wordDiffItems = computeSectionDiff(bigParaOld, bigParaNew);
		const wordSplit = buildSplitDiffRows(wordDiffItems[0]!);
		const wordMs = performance.now() - tWord;
		expect(wordSplit.length).toBe(1);
		console.info(
			`  [Worst-case 2,500-word single paragraph] diff+wordDiff=${formatMs(wordMs)}`,
		);
	}, 30_000);

	it('benchmarks 120 manual saves + 60 auto-backups on a ~15 KB note and verifies archive integrity', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		store.setManualKeepSeparateCount(5);
		await store.initialize();

		const baseDoc = generateMultiHeadingMarkdown(15_000);
		const path = 'notes/high-count.md';
		const manualIds: Array<{ id: string; content: string }> = [];
		const sampleLatencies: Record<number, number> = {};

		for (let i = 1; i <= 120; i++) {
			// Every 2 manual saves, also save an auto-backup first (60 autos total)
			if (i % 2 === 0) {
				const autoContent = `${baseDoc}\n<!-- auto-${i} -->\nAuto revision ${i}`;
				const autoFile = harness.setNote(path, autoContent);
				await store.saveVersion(autoFile, { kind: 'auto' });
			}

			const content = `${baseDoc}\n\n### Sürüm Notu ${i}\nRevizyon içeriği #${i}.`;
			const file = harness.setNote(path, content);

			const t0 = performance.now();
			const res = await store.saveVersion(file, {
				kind: 'manual',
				label: `v${i}`,
			});
			const elapsed = performance.now() - t0;

			expect(res.saved).toBe(true);
			manualIds.push({ id: res.version!.id, content });

			if (i === 10 || i === 50 || i === 100 || i === 120) {
				sampleLatencies[i] = elapsed;
			}
		}

		const file = harness.vaultFiles.get(path)!;
		const history = await store.getFileHistory(file);
		expect(history).not.toBeNull();

		const manuals = history!.versions.filter((v) => v.kind === 'manual');
		const autos = history!.versions.filter((v) => v.kind === 'auto');
		expect(manuals.length).toBe(120);
		expect(autos.length).toBe(30); // Strictly capped at 30!

		const docId = history!.docId;
		const manualArchiveBytes = Buffer.byteLength(
			harness.files.get(`.metin-giti/history/${docId}/manual-archive.md`) ??
				'',
			'utf8',
		);
		const autoArchiveBytes = Buffer.byteLength(
			harness.files.get(`.metin-giti/history/${docId}/auto-archive.md`) ??
				'',
			'utf8',
		);

		// Read oldest archived version (#1)
		const tReadOldest = performance.now();
		const oldestRead = await store.readVersionContent(
			file,
			manualIds[0]!.id,
		);
		const readOldestMs = performance.now() - tReadOldest;
		expect(oldestRead).toBe(manualIds[0]!.content);

		// Delete a version from the middle of manual-archive.md (#60) and verify neighbors & #120
		const tDelMid = performance.now();
		const deleted = await store.deleteVersion(path, manualIds[59]!.id);
		const delMidMs = performance.now() - tDelMid;
		expect(deleted).toBe(true);

		expect(await store.readVersionContent(file, manualIds[58]!.id)).toBe(
			manualIds[58]!.content,
		);
		expect(await store.readVersionContent(file, manualIds[60]!.id)).toBe(
			manualIds[60]!.content,
		);
		expect(await store.readVersionContent(file, manualIds[119]!.id)).toBe(
			manualIds[119]!.content,
		);

		console.info(
			`\n[Stress Layer 3 — 120 Manual + 60 Auto Saves (~15 KB note)]\n` +
				`  save#10=${formatMs(sampleLatencies[10]!)} | save#50=${formatMs(sampleLatencies[50]!)} | save#100=${formatMs(sampleLatencies[100]!)} | save#120=${formatMs(sampleLatencies[120]!)}\n` +
				`  manual-archive.md=${formatKb(manualArchiveBytes)} | auto-archive.md=${formatKb(autoArchiveBytes)} (autos kept=${autos.length})\n` +
				`  read oldest(#1)=${formatMs(readOldestMs)} | delete middle(#60)=${formatMs(delMidMs)}`,
		);
	}, 30_000);

	it('benchmarks warmSummaryCache() and getStorageStats() across a 500-note vault', async () => {
		const harness = createMemoryVault();
		const store = new VersionStore(harness.app);
		await store.initialize();

		for (let i = 1; i <= 500; i++) {
			const path = `vault/folder-${i % 10}/note-${i}.md`;
			let file = harness.setNote(path, `# Note ${i}\nBody v1`);
			await store.saveVersion(file, { kind: 'manual', label: 'v1' });
			file = harness.setNote(path, `# Note ${i}\nBody v2`);
			await store.saveVersion(file, { kind: 'auto' });
		}

		// Simulate fresh Obsidian startup with a brand-new VersionStore instance
		const coldStore = new VersionStore(harness.app);
		const tInit = performance.now();
		await coldStore.initialize();
		const initMs = performance.now() - tInit;

		const tWarm = performance.now();
		await coldStore.warmSummaryCache();
		const warmMs = performance.now() - tWarm;

		const tStats = performance.now();
		const stats = await coldStore.getStorageStats();
		const statsMs = performance.now() - tStats;

		expect(stats.trackedNotes).toBe(500);
		expect(stats.totalVersions).toBe(1000);
		expect(stats.orphanHistoryCount).toBe(0);
		expect(coldStore.getCachedSummary('vault/folder-1/note-1.md')).toEqual({
			manualCount: 1,
			autoCount: 1,
			latestKind: 'auto',
		});

		console.info(
			`\n[Stress Layer 3 — 500-Note Vault (1,000 versions)]\n` +
				`  initialize(onload)=${formatMs(initMs)} | warmSummaryCache(onLayoutReady)=${formatMs(warmMs)} | getStorageStats=${formatMs(statsMs)} | totalSize=${formatKb(stats.totalBytes)}`,
		);
	}, 30_000);
});
