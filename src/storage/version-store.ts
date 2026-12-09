import { App, TFile, normalizePath } from 'obsidian';
import {
	ArchiveFileName,
	DocHistoryMeta,
	FileNamingMode,
	IndexMap,
	SaveVersionOptions,
	SaveVersionResult,
	VersionCountSummary,
	VersionMeta,
} from '../types';
import { formatDateTimeLabel } from '../utils/date';
import { computeContentHash, generateId } from '../utils/hash';
import { makeUniqueLabel, nextSequentialLabel } from '../utils/label';
import {
	ArchiveAppendItem,
	buildAppendedArchive,
	extractArchivedContent,
	removeArchivedBlock,
	verifyArchiveBlocks,
} from './archive-pack';

const ROOT_DIR = '.metin-giti';
const INDEX_FILE = `${ROOT_DIR}/index.json`;
const HISTORY_DIR = `${ROOT_DIR}/history`;
const MAX_AUTO_VERSIONS = 30;

export class VersionStore {
	private readonly app: App;
	private queue: Promise<void> = Promise.resolve();
	private summaryCache: Map<string, VersionCountSummary> = new Map();
	private trackedCache: Set<string> = new Set();
	private manualKeepSeparateCount = 5;

	constructor(app: App) {
		this.app = app;
	}

	setManualKeepSeparateCount(count: number): void {
		if (Number.isFinite(count) && count >= 1) {
			this.manualKeepSeparateCount = Math.floor(count);
		}
	}

	/**
	 * Ensures the base .metin-giti directory structure exists and warms up the summary cache.
	 */
	async initialize(): Promise<void> {
		await this.enqueue(async () => {
			await this.ensureBaseStructure();
			await this.loadSummaryCache();
		});
	}

	/**
	 * Verifies that .metin-giti storage is writable without polluting any note's history.
	 */
	async verifyStorageAccess(): Promise<boolean> {
		return this.enqueue(async () => {
			try {
				await this.ensureBaseStructure();
				const probePath = normalizePath(`${ROOT_DIR}/.probe`);
				await this.app.vault.adapter.write(probePath, 'ok');
				await this.app.vault.adapter.remove(probePath);
				return true;
			} catch {
				return false;
			}
		});
	}

	/**
	 * Returns the cached manual/auto version counts for a file path without disk I/O.
	 */
	getCachedSummary(filePath: string): VersionCountSummary | null {
		return this.summaryCache.get(filePath) ?? null;
	}

	/**
	 * Returns true if the file's meta.json has autoBackupTracked === true (cached).
	 */
	isFileAutoBackupTrackedSync(filePath: string): boolean {
		return this.trackedCache.has(filePath);
	}

	/**
	 * Persists autoBackupTracked in the file's meta.json (creating docId/index entry if needed when tracked=true).
	 */
	async setFileAutoBackupTracked(
		filePath: string,
		tracked: boolean,
	): Promise<void> {
		if (!filePath.toLowerCase().endsWith('.md')) {
			return;
		}

		await this.enqueue(async () => {
			await this.ensureBaseStructure();
			const index = await this.readIndex();
			let docId = index[filePath];

			if (!tracked) {
				this.trackedCache.delete(filePath);
				if (!docId) {
					return;
				}
				const metaPath = this.getMetaPath(docId);
				if (!(await this.app.vault.adapter.exists(metaPath))) {
					return;
				}
				const meta = await this.readDocMeta(docId, filePath);
				meta.autoBackupTracked = false;
				await this.writeDocMeta(docId, meta);
				return;
			}

			if (!docId) {
				docId = generateId('doc');
				index[filePath] = docId;
				await this.writeIndex(index);
			}

			const docDir = this.getDocDir(docId);
			await this.ensureDir(docDir);

			const meta = await this.readDocMeta(docId, filePath);
			meta.filePath = filePath;
			meta.autoBackupTracked = true;
			await this.writeDocMeta(docId, meta);
			this.trackedCache.add(filePath);
		});
	}

	/**
	 * Reads the per-file namingMode from meta.json, falling back to the given default or 'date'.
	 */
	async getFileNamingMode(
		file: TFile,
		fallback: FileNamingMode = 'date',
	): Promise<FileNamingMode> {
		return this.enqueue(async () => {
			const index = await this.readIndex();
			const docId = index[file.path];
			if (!docId) {
				return fallback;
			}
			const meta = await this.readDocMeta(docId, file.path);
			if (meta.namingMode === 'date' || meta.namingMode === 'sequence') {
				return meta.namingMode;
			}
			return fallback;
		});
	}

	/**
	 * Persists the per-file namingMode preference into the file's meta.json.
	 */
	async setFileNamingMode(
		file: TFile,
		namingMode: FileNamingMode,
	): Promise<void> {
		if (file.extension.toLowerCase() !== 'md') {
			return;
		}

		await this.enqueue(async () => {
			await this.ensureBaseStructure();
			const index = await this.readIndex();

			let docId = index[file.path];
			if (!docId) {
				docId = generateId('doc');
				index[file.path] = docId;
				await this.writeIndex(index);
			}

			const docDir = this.getDocDir(docId);
			await this.ensureDir(docDir);

			const meta = await this.readDocMeta(docId, file.path);
			meta.filePath = file.path;
			meta.namingMode = namingMode;
			await this.writeDocMeta(docId, meta);
		});
	}

	/**
	 * Computes the next default label for a file based on the specified naming mode.
	 */
	async getDefaultLabel(
		file: TFile,
		namingMode: FileNamingMode,
	): Promise<string> {
		const now = new Date();
		return this.enqueue(async () => {
			const index = await this.readIndex();
			const docId = index[file.path];
			if (!docId) {
				return namingMode === 'sequence'
					? 'v1'
					: formatDateTimeLabel(now);
			}
			const meta = await this.readDocMeta(docId, file.path);
			if (namingMode === 'sequence') {
				return this.computeSequentialLabel(meta);
			}
			return makeUniqueLabel(
				formatDateTimeLabel(now),
				meta.versions.map((version) => version.label),
			);
		});
	}

	/**
	 * Reads the version history metadata for a file, or null if not yet tracked.
	 */
	async getFileHistory(file: TFile): Promise<DocHistoryMeta | null> {
		return this.enqueue(async () => {
			const index = await this.readIndex();
			const docId = index[file.path];
			if (!docId) {
				return null;
			}
			const metaPath = this.getMetaPath(docId);
			if (!(await this.app.vault.adapter.exists(metaPath))) {
				return null;
			}
			const meta = await this.readDocMeta(docId, file.path);
			return {
				...meta,
				versions: [...meta.versions].sort(
					(a, b) =>
						new Date(b.createdAt).getTime() -
						new Date(a.createdAt).getTime(),
				),
			};
		});
	}

	/**
	 * Checks whether the given content's hash already exists in any saved version of the file.
	 */
	async hasContentHash(file: TFile, content: string): Promise<boolean> {
		const hash = await computeContentHash(content);
		return this.enqueue(async () => {
			const index = await this.readIndex();
			const docId = index[file.path];
			if (!docId) {
				return false;
			}
			const metaPath = this.getMetaPath(docId);
			if (!(await this.app.vault.adapter.exists(metaPath))) {
				return false;
			}
			const meta = await this.readDocMeta(docId, file.path);
			return meta.versions.some((version) => version.hash === hash);
		});
	}

	/**
	 * Reads the full Markdown snapshot content for a specific version.
	 */
	async readVersionContent(
		file: TFile,
		versionId: string,
	): Promise<string | null> {
		return this.enqueue(async () => {
			const index = await this.readIndex();
			const docId = index[file.path];
			if (!docId) {
				return null;
			}

			const metaPath = this.getMetaPath(docId);
			if (await this.app.vault.adapter.exists(metaPath)) {
				const meta = await this.readDocMeta(docId, file.path);
				const version = meta.versions.find((v) => v.id === versionId);
				if (version?.archive) {
					const archivePath = this.getArchivePath(
						docId,
						version.archive.file,
					);
					if (!(await this.app.vault.adapter.exists(archivePath))) {
						return null;
					}
					const archiveText =
						await this.app.vault.adapter.read(archivePath);
					return extractArchivedContent(
						archiveText,
						versionId,
						version.archive,
					);
				}
			}

			const snapshotPath = this.getSnapshotPath(docId, versionId);
			if (!(await this.app.vault.adapter.exists(snapshotPath))) {
				return null;
			}
			return this.app.vault.adapter.read(snapshotPath);
		});
	}

	/**
	 * Saves a snapshot of the given Markdown file if its content changed since the latest version.
	 */
	async saveVersion(
		file: TFile,
		options: SaveVersionOptions,
	): Promise<SaveVersionResult> {
		if (file.extension.toLowerCase() !== 'md') {
			return { saved: false, reason: 'unsupported' };
		}

		return this.enqueue(async () => {
			await this.ensureBaseStructure();

			const content = await this.app.vault.read(file);
			const hash = await computeContentHash(content);
			const index = await this.readIndex();

			let docId = index[file.path];
			if (!docId) {
				docId = generateId('doc');
				index[file.path] = docId;
				await this.writeIndex(index);
			}

			const docDir = this.getDocDir(docId);
			await this.ensureDir(docDir);

			const meta = await this.readDocMeta(docId, file.path);
			const latest = meta.versions[0];
			if (latest && latest.hash === hash) {
				return { saved: false, reason: 'duplicate' };
			}

			const now = new Date();
			const versionId = `v_${now.getTime().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
			const effectiveMode: FileNamingMode =
				meta.namingMode ?? options.namingMode ?? 'date';
			const trimmedLabel = options.label?.trim();
			const label =
				trimmedLabel && trimmedLabel.length > 0
					? trimmedLabel
					: this.resolveDefaultLabel(
							meta,
							effectiveMode,
							now,
							options.kind,
						);

			const versionMeta: VersionMeta = {
				id: versionId,
				kind: options.kind,
				label,
				description: options.description?.trim() ?? '',
				createdAt: now.toISOString(),
				hash,
				size: content.length,
			};

			const snapshotPath = this.getSnapshotPath(docId, versionId);
			await this.app.vault.adapter.write(snapshotPath, content);

			meta.filePath = file.path;
			if (options.kind === 'manual' && !meta.namingMode) {
				meta.namingMode = effectiveMode;
			}
			meta.versions.unshift(versionMeta);

			const snapshotPathsToDelete: string[] = [];
			const archiveRollbacks: Array<() => Promise<void>> = [];

			if (options.kind === 'manual') {
				const autoToPack = meta.versions
					.filter((v) => v.kind === 'auto' && !v.archive)
					.reverse();
				if (autoToPack.length > 0) {
					try {
						const packed = await this.packVersionsIntoArchive(
							docId,
							'auto-archive.md',
							autoToPack,
						);
						if (packed) {
							snapshotPathsToDelete.push(...packed.snapshotPaths);
							archiveRollbacks.push(packed.rollback);
						}
					} catch (error) {
						console.warn(
							`Metin Giti: failed to pack auto versions into archive for ${file.path}`,
							error,
						);
					}
				}

				const keepCount = Math.max(
					1,
					options.manualKeepSeparateCount ??
						this.manualKeepSeparateCount,
				);
				const standaloneManuals = meta.versions.filter(
					(v) => v.kind === 'manual' && !v.archive,
				);
				if (standaloneManuals.length > keepCount) {
					const manualsToPack = standaloneManuals
						.slice(keepCount)
						.reverse();
					try {
						const packed = await this.packVersionsIntoArchive(
							docId,
							'manual-archive.md',
							manualsToPack,
						);
						if (packed) {
							snapshotPathsToDelete.push(...packed.snapshotPaths);
							archiveRollbacks.push(packed.rollback);
						}
					} catch (error) {
						console.warn(
							`Metin Giti: failed to pack manual versions into archive for ${file.path}`,
							error,
						);
					}
				}
			} else {
				snapshotPathsToDelete.push(
					...this.pruneAutoVersions(docId, meta),
				);
			}

			try {
				await this.writeDocMeta(docId, meta);
			} catch (error) {
				for (const rollback of archiveRollbacks) {
					await rollback();
				}
				throw error;
			}

			for (const oldSnapshotPath of snapshotPathsToDelete) {
				try {
					if (await this.app.vault.adapter.exists(oldSnapshotPath)) {
						await this.app.vault.adapter.remove(oldSnapshotPath);
					}
				} catch (error) {
					console.warn(
						`Metin Giti: failed to remove old snapshot ${oldSnapshotPath}`,
						error,
					);
				}
			}

			this.updateSummaryCache(file.path, meta);

			const standaloneAutoCount = meta.versions.filter(
				(v) => v.kind === 'auto' && !v.archive,
			).length;

			return {
				saved: true,
				version: versionMeta,
				standaloneAutoCount,
			};
		});
	}

	/**
	 * Updates index.json and doc metadata when a tracked file is renamed or moved.
	 */
	async handleRename(oldPath: string, newPath: string): Promise<void> {
		await this.enqueue(async () => {
			await this.ensureBaseStructure();
			const index = await this.readIndex();
			const docId = index[oldPath];
			if (!docId) {
				return;
			}

			delete index[oldPath];
			index[newPath] = docId;
			await this.writeIndex(index);

			const cached = this.summaryCache.get(oldPath);
			if (cached) {
				this.summaryCache.delete(oldPath);
				this.summaryCache.set(newPath, cached);
			}
			if (this.trackedCache.has(oldPath)) {
				this.trackedCache.delete(oldPath);
				this.trackedCache.add(newPath);
			}

			const metaPath = this.getMetaPath(docId);
			if (await this.app.vault.adapter.exists(metaPath)) {
				const meta = await this.readDocMeta(docId, newPath);
				meta.filePath = newPath;
				await this.writeDocMeta(docId, meta);
			}
		});
	}

	/**
	 * Returns the number of saved versions for a file path, or 0 if none exist.
	 */
	async getVersionCountByPath(filePath: string): Promise<number> {
		return this.enqueue(async () => {
			const index = await this.readIndex();
			const docId = index[filePath];
			if (!docId) {
				return 0;
			}
			const metaPath = this.getMetaPath(docId);
			if (!(await this.app.vault.adapter.exists(metaPath))) {
				return 0;
			}
			const meta = await this.readDocMeta(docId, filePath);
			return meta.versions.length;
		});
	}

	async getManualVersionCountByPath(filePath: string): Promise<number> {
		return this.enqueue(async () => {
			const index = await this.readIndex();
			const docId = index[filePath];
			if (!docId) {
				return 0;
			}
			const metaPath = this.getMetaPath(docId);
			if (!(await this.app.vault.adapter.exists(metaPath))) {
				return 0;
			}
			const meta = await this.readDocMeta(docId, filePath);
			return meta.versions.filter((version) => version.kind === 'manual')
				.length;
		});
	}

	/**
	 * Deletes a single version from meta.json and removes its snapshot file
	 * only if no remaining version shares the same content hash.
	 */
	async deleteVersion(
		filePath: string,
		versionId: string,
	): Promise<boolean> {
		return this.enqueue(async () => {
			await this.ensureBaseStructure();
			const index = await this.readIndex();
			const docId = index[filePath];
			if (!docId) {
				return false;
			}

			const metaPath = this.getMetaPath(docId);
			if (!(await this.app.vault.adapter.exists(metaPath))) {
				return false;
			}

			const meta = await this.readDocMeta(docId, filePath);
			const targetIndex = meta.versions.findIndex(
				(v) => v.id === versionId,
			);
			if (targetIndex < 0) {
				return false;
			}

			const removed = meta.versions[targetIndex];
			meta.versions.splice(targetIndex, 1);

			if (removed?.archive) {
				const archiveFile = removed.archive.file;
				const archivePath = this.getArchivePath(docId, archiveFile);
				let originalArchiveText: string | null = null;
				let archiveChanged = false;

				if (await this.app.vault.adapter.exists(archivePath)) {
					const currentText =
						await this.app.vault.adapter.read(archivePath);
					originalArchiveText = currentText;
					const { updatedText, removedStart, removedLength } =
						removeArchivedBlock(
							currentText,
							versionId,
							removed.archive,
						);
					if (updatedText.trim().length === 0) {
						await this.app.vault.adapter.remove(archivePath);
						archiveChanged = true;
					} else if (removedLength > 0) {
						await this.app.vault.adapter.write(
							archivePath,
							updatedText,
						);
						archiveChanged = true;
						const removedEnd = removedStart + removedLength;
						for (const v of meta.versions) {
							if (
								v.archive?.file === archiveFile &&
								v.archive.offset >= removedEnd
							) {
								v.archive.offset -= removedLength;
							}
						}
					}
				}

				try {
					await this.writeDocMeta(docId, meta);
				} catch (error) {
					if (archiveChanged && originalArchiveText !== null) {
						await this.rollbackArchiveFile(
							archivePath,
							true,
							originalArchiveText,
						);
					}
					throw error;
				}
			} else {
				await this.writeDocMeta(docId, meta);

				const hashStillUsed = removed
					? meta.versions.some(
							(v) => !v.archive && v.hash === removed.hash,
						)
					: false;
				if (!hashStillUsed) {
					const snapshotPath = this.getSnapshotPath(docId, versionId);
					if (await this.app.vault.adapter.exists(snapshotPath)) {
						await this.app.vault.adapter.remove(snapshotPath);
					}
				}
			}

			this.updateSummaryCache(filePath, meta);
			return true;
		});
	}

	/**
	 * Permanently deletes a file's index.json entry and its .metin-giti/history/<docId>/ folder.
	 */
	async deleteDocumentHistory(filePath: string): Promise<void> {
		await this.enqueue(async () => {
			await this.ensureBaseStructure();
			const index = await this.readIndex();
			const docId = index[filePath];

			if (filePath in index) {
				delete index[filePath];
				await this.writeIndex(index);
			}

			if (docId) {
				const docDir = this.getDocDir(docId);
				if (await this.app.vault.adapter.exists(docDir)) {
					await this.app.vault.adapter.rmdir(docDir, true);
				}
			}
			this.summaryCache.delete(filePath);
			this.trackedCache.delete(filePath);
		});
	}

	/**
	 * Removes a deleted file's path mapping from index.json.
	 */
	async handleDelete(filePath: string): Promise<void> {
		await this.enqueue(async () => {
			await this.ensureBaseStructure();
			const index = await this.readIndex();
			if (!(filePath in index)) {
				return;
			}

			delete index[filePath];
			await this.writeIndex(index);
			this.summaryCache.delete(filePath);
			this.trackedCache.delete(filePath);
		});
	}

	private async loadSummaryCache(): Promise<void> {
		this.summaryCache.clear();
		this.trackedCache.clear();
		const index = await this.readIndex();
		for (const [filePath, docId] of Object.entries(index)) {
			const metaPath = this.getMetaPath(docId);
			if (!(await this.app.vault.adapter.exists(metaPath))) {
				continue;
			}
			const meta = await this.readDocMeta(docId, filePath);
			this.updateSummaryCache(filePath, meta);
			if (meta.autoBackupTracked) {
				this.trackedCache.add(filePath);
			}
		}
	}

	private updateSummaryCache(filePath: string, meta: DocHistoryMeta): void {
		let manualCount = 0;
		let autoCount = 0;
		for (const version of meta.versions) {
			if (version.kind === 'manual') {
				manualCount += 1;
			} else {
				autoCount += 1;
			}
		}

		const latestKind = meta.versions[0]?.kind;
		if (manualCount === 0 && autoCount === 0) {
			this.summaryCache.delete(filePath);
		} else {
			this.summaryCache.set(filePath, {
				manualCount,
				autoCount,
				latestKind,
			});
		}
	}

	private resolveDefaultLabel(
		meta: DocHistoryMeta,
		namingMode: FileNamingMode,
		now: Date,
		kind: VersionMeta['kind'],
	): string {
		const existingLabels = meta.versions.map((version) => version.label);
		if (kind === 'auto') {
			if (namingMode === 'sequence') {
				const manualCount = meta.versions.filter(
					(version) => version.kind === 'manual',
				).length;
				return makeUniqueLabel(
					`v${manualCount} · ${formatDateTimeLabel(now)}`,
					existingLabels,
				);
			}
			return makeUniqueLabel(formatDateTimeLabel(now), existingLabels);
		}

		if (namingMode === 'sequence') {
			return this.computeSequentialLabel(meta);
		}
		return makeUniqueLabel(formatDateTimeLabel(now), existingLabels);
	}

	private computeSequentialLabel(meta: DocHistoryMeta): string {
		const manualCount = meta.versions.filter(
			(version) => version.kind === 'manual',
		).length;
		return nextSequentialLabel(
			meta.versions.map((version) => version.label),
			manualCount,
		);
	}

	private enqueue<T>(task: () => Promise<T>): Promise<T> {
		const run = this.queue.then(task, task);
		this.queue = run.then(
			() => undefined,
			() => undefined,
		);
		return run;
	}

	private async ensureBaseStructure(): Promise<void> {
		await this.ensureDir(ROOT_DIR);
		await this.ensureDir(HISTORY_DIR);
		const indexPath = normalizePath(INDEX_FILE);
		if (!(await this.app.vault.adapter.exists(indexPath))) {
			await this.app.vault.adapter.write(indexPath, '{}');
		}
	}

	private async ensureDir(dirPath: string): Promise<void> {
		const normalized = normalizePath(dirPath);
		if (!(await this.app.vault.adapter.exists(normalized))) {
			await this.app.vault.adapter.mkdir(normalized);
		}
	}

	private async readIndex(): Promise<IndexMap> {
		const indexPath = normalizePath(INDEX_FILE);
		if (!(await this.app.vault.adapter.exists(indexPath))) {
			return {};
		}
		try {
			const raw = await this.app.vault.adapter.read(indexPath);
			const parsed: unknown = JSON.parse(raw);
			if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
				return parsed as IndexMap;
			}
		} catch {
			// Fallback to empty index if file is corrupted
		}
		return {};
	}

	private async writeIndex(index: IndexMap): Promise<void> {
		const indexPath = normalizePath(INDEX_FILE);
		await this.app.vault.adapter.write(
			indexPath,
			JSON.stringify(index, null, 2),
		);
	}

	private async readDocMeta(
		docId: string,
		filePath: string,
	): Promise<DocHistoryMeta> {
		const metaPath = this.getMetaPath(docId);
		if (await this.app.vault.adapter.exists(metaPath)) {
			let raw: string | null = null;
			try {
				raw = await this.app.vault.adapter.read(metaPath);
				const parsed = JSON.parse(raw) as Partial<DocHistoryMeta>;
				if (
					parsed &&
					typeof parsed === 'object' &&
					Array.isArray(parsed.versions)
				) {
					return {
						docId,
						filePath: parsed.filePath ?? filePath,
						namingMode: parsed.namingMode,
						autoBackupTracked: parsed.autoBackupTracked,
						versions: parsed.versions,
					};
				}
			} catch {
				// Fallback to fresh metadata after backing up corrupt file
			}

			if (raw !== null) {
				await this.backupCorruptMeta(docId, raw);
			}
		}

		return {
			docId,
			filePath,
			versions: [],
		};
	}

	private async backupCorruptMeta(
		docId: string,
		rawContent: string,
	): Promise<void> {
		try {
			const corruptPath = normalizePath(
				`${HISTORY_DIR}/${docId}/meta.json.corrupt-${Date.now()}`,
			);
			await this.app.vault.adapter.write(corruptPath, rawContent);
		} catch {
			// Best-effort backup; ignore write errors
		}
	}

	private async writeDocMeta(
		docId: string,
		meta: DocHistoryMeta,
	): Promise<void> {
		const metaPath = this.getMetaPath(docId);
		await this.app.vault.adapter.write(
			metaPath,
			JSON.stringify(meta, null, 2),
		);
	}

	private pruneAutoVersions(docId: string, meta: DocHistoryMeta): string[] {
		let autoCount = 0;
		const kept: VersionMeta[] = [];
		const removed: VersionMeta[] = [];

		for (const version of meta.versions) {
			if (version.kind === 'manual' || version.archive) {
				kept.push(version);
				continue;
			}

			autoCount += 1;
			if (autoCount <= MAX_AUTO_VERSIONS) {
				kept.push(version);
			} else {
				removed.push(version);
			}
		}

		if (removed.length === 0) {
			return [];
		}

		meta.versions = kept;
		return removed.map((oldAuto) => this.getSnapshotPath(docId, oldAuto.id));
	}

	private async packVersionsIntoArchive(
		docId: string,
		archiveFile: ArchiveFileName,
		versions: VersionMeta[],
	): Promise<{
		snapshotPaths: string[];
		rollback: () => Promise<void>;
	} | null> {
		const items: ArchiveAppendItem[] = [];
		for (const version of versions) {
			const snapshotPath = this.getSnapshotPath(docId, version.id);
			if (!(await this.app.vault.adapter.exists(snapshotPath))) {
				continue;
			}
			const content = await this.app.vault.adapter.read(snapshotPath);
			items.push({ version, content });
		}

		if (items.length === 0) {
			return null;
		}

		const archivePath = this.getArchivePath(docId, archiveFile);
		const archiveExisted =
			await this.app.vault.adapter.exists(archivePath);
		const existingText = archiveExisted
			? await this.app.vault.adapter.read(archivePath)
			: '';

		const { updatedArchiveText, refs } = buildAppendedArchive(
			existingText,
			items,
			archiveFile,
		);

		let archiveWritten = false;
		try {
			await this.app.vault.adapter.write(archivePath, updatedArchiveText);
			archiveWritten = true;

			const writtenText = await this.app.vault.adapter.read(archivePath);
			const verified = await verifyArchiveBlocks(
				writtenText,
				items,
				refs,
			);
			if (!verified) {
				throw new Error(
					`Archive verification failed for ${archivePath}`,
				);
			}
		} catch (error) {
			if (archiveWritten) {
				await this.rollbackArchiveFile(
					archivePath,
					archiveExisted,
					existingText,
				);
			}
			throw error;
		}

		const snapshotPaths: string[] = [];
		for (const { version } of items) {
			const ref = refs.get(version.id);
			if (ref) {
				version.archive = ref;
			}
			snapshotPaths.push(this.getSnapshotPath(docId, version.id));
		}

		return {
			snapshotPaths,
			rollback: () =>
				this.rollbackArchiveFile(
					archivePath,
					archiveExisted,
					existingText,
				),
		};
	}

	private async rollbackArchiveFile(
		archivePath: string,
		existedBefore: boolean,
		previousText: string,
	): Promise<void> {
		try {
			if (existedBefore) {
				await this.app.vault.adapter.write(archivePath, previousText);
			} else if (await this.app.vault.adapter.exists(archivePath)) {
				await this.app.vault.adapter.remove(archivePath);
			}
		} catch (error) {
			console.warn(
				`Metin Giti: failed to rollback archive file ${archivePath}`,
				error,
			);
		}
	}

	private getDocDir(docId: string): string {
		return normalizePath(`${HISTORY_DIR}/${docId}`);
	}

	private getMetaPath(docId: string): string {
		return normalizePath(`${HISTORY_DIR}/${docId}/meta.json`);
	}

	private getSnapshotPath(docId: string, versionId: string): string {
		return normalizePath(`${HISTORY_DIR}/${docId}/${versionId}.md`);
	}

	private getArchivePath(
		docId: string,
		archiveFile: ArchiveFileName,
	): string {
		return normalizePath(`${HISTORY_DIR}/${docId}/${archiveFile}`);
	}
}
