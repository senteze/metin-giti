import { App, TFile, normalizePath } from 'obsidian';
import {
	ArchiveFileName,
	DocHistoryMeta,
	FileNamingMode,
	IndexMap,
	OrphanCleanupResult,
	SaveVersionOptions,
	SaveVersionResult,
	StorageStats,
	UpdateVersionMetadataOptions,
	VersionCountSummary,
	VersionMeta,
} from '../types';
import { formatDateTimeLabel } from '../utils/date';
import { isSupportedFile, isSupportedPath } from '../utils/file-type';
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
const CACHE_WARMUP_CONCURRENCY = 16;

export class VersionStore {
	private readonly app: App;
	private queue: Promise<void> = Promise.resolve();
	private indexCache: IndexMap | null = null;
	private summaryCache: Map<string, VersionCountSummary> = new Map();
	private trackedCache: Set<string> = new Set();
	private manualKeepSeparateCount = 5;
	private canvasSupportEnabled = true;

	constructor(app: App) {
		this.app = app;
	}

	setManualKeepSeparateCount(count: number): void {
		if (Number.isFinite(count) && count >= 1) {
			this.manualKeepSeparateCount = Math.floor(count);
		}
	}

	setCanvasSupportEnabled(enabled: boolean): void {
		this.canvasSupportEnabled = enabled;
	}

	isCanvasSupportEnabled(): boolean {
		return this.canvasSupportEnabled;
	}

	/**
	 * Ensures the base .metin-giti directory structure exists and loads index.json into memory.
	 */
	async initialize(): Promise<void> {
		await this.enqueue(async () => {
			await this.ensureBaseStructure();
			await this.readIndex();
		});
	}

	/**
	 * Warms up the per-file summary and tracked caches with bounded concurrency.
	 * Safe to defer to workspace.onLayoutReady() so plugin startup stays fast.
	 */
	async warmSummaryCache(): Promise<void> {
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
		if (
			!isSupportedPath(
				filePath,
				tracked ? this.canvasSupportEnabled : true,
			)
		) {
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
		if (!isSupportedFile(file, this.canvasSupportEnabled)) {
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
	 * Saves a snapshot of the given supported file if its content changed since the latest version.
	 */
	async saveVersion(
		file: TFile,
		options: SaveVersionOptions,
	): Promise<SaveVersionResult> {
		if (!isSupportedFile(file, this.canvasSupportEnabled)) {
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
			}

			const pruned = await this.pruneAutoVersions(docId, meta);
			snapshotPathsToDelete.push(...pruned.snapshotPaths);
			if (pruned.rollback) {
				archiveRollbacks.push(pruned.rollback);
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
	 * Updates index.json and doc metadata when a tracked file or folder is renamed or moved.
	 */
	async handleRename(oldPath: string, newPath: string): Promise<void> {
		await this.enqueue(async () => {
			await this.ensureBaseStructure();
			const index = await this.readIndex();
			const prefix = `${oldPath}/`;
			const remaps: Array<{ from: string; to: string; docId: string }> =
				[];

			for (const [entryPath, docId] of Object.entries(index)) {
				if (entryPath === oldPath) {
					remaps.push({ from: entryPath, to: newPath, docId });
				} else if (entryPath.startsWith(prefix)) {
					remaps.push({
						from: entryPath,
						to: `${newPath}/${entryPath.slice(prefix.length)}`,
						docId,
					});
				}
			}

			if (remaps.length === 0) {
				return;
			}

			for (const { from, to, docId } of remaps) {
				delete index[from];
				index[to] = docId;

				const cached = this.summaryCache.get(from);
				if (cached) {
					this.summaryCache.delete(from);
					this.summaryCache.set(to, cached);
				}
				if (this.trackedCache.has(from)) {
					this.trackedCache.delete(from);
					this.trackedCache.add(to);
				}
			}
			await this.writeIndex(index);

			for (const { to, docId } of remaps) {
				const metaPath = this.getMetaPath(docId);
				if (await this.app.vault.adapter.exists(metaPath)) {
					const meta = await this.readDocMeta(docId, to);
					meta.filePath = to;
					await this.writeDocMeta(docId, meta);
				}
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

				const snapshotPath = this.getSnapshotPath(docId, versionId);
				if (await this.app.vault.adapter.exists(snapshotPath)) {
					await this.app.vault.adapter.remove(snapshotPath);
				}
			}

			this.updateSummaryCache(filePath, meta);
			return true;
		});
	}

	/**
	 * Updates a version's label and/or description, and optionally promotes an
	 * auto-backup into a permanent manual version (extracting it from auto-archive.md
	 * if it was archived).
	 */
	async updateVersionMetadata(
		filePath: string,
		versionId: string,
		options: UpdateVersionMetadataOptions,
	): Promise<VersionMeta | null> {
		return this.enqueue(async () => {
			await this.ensureBaseStructure();
			const index = await this.readIndex();
			const docId = index[filePath];
			if (!docId) {
				return null;
			}

			const metaPath = this.getMetaPath(docId);
			if (!(await this.app.vault.adapter.exists(metaPath))) {
				return null;
			}

			const meta = await this.readDocMeta(docId, filePath);
			const version = meta.versions.find((v) => v.id === versionId);
			if (!version) {
				return null;
			}

			const trimmedLabel = options.label?.trim();
			if (trimmedLabel && trimmedLabel.length > 0) {
				version.label = trimmedLabel;
			}
			if (options.description !== undefined) {
				version.description = options.description.trim();
			}

			let archiveRollback: (() => Promise<void>) | null = null;
			let createdStandalonePath: string | null = null;

			if (options.promoteToManual && version.kind === 'auto') {
				if (version.archive) {
					const archiveFile = version.archive.file;
					const archivePath = this.getArchivePath(docId, archiveFile);
					if (!(await this.app.vault.adapter.exists(archivePath))) {
						return null;
					}
					const originalArchiveText =
						await this.app.vault.adapter.read(archivePath);
					const content = extractArchivedContent(
						originalArchiveText,
						versionId,
						version.archive,
					);
					if (content === null) {
						return null;
					}

					const snapshotPath = this.getSnapshotPath(docId, versionId);
					await this.app.vault.adapter.write(snapshotPath, content);
					createdStandalonePath = snapshotPath;

					const { updatedText, removedStart, removedLength } =
						removeArchivedBlock(
							originalArchiveText,
							versionId,
							version.archive,
						);

					if (updatedText.trim().length === 0) {
						await this.app.vault.adapter.remove(archivePath);
					} else if (removedLength > 0) {
						await this.app.vault.adapter.write(
							archivePath,
							updatedText,
						);
						const removedEnd = removedStart + removedLength;
						for (const v of meta.versions) {
							if (
								v.id !== versionId &&
								v.archive?.file === archiveFile &&
								v.archive.offset >= removedEnd
							) {
								v.archive.offset -= removedLength;
							}
						}
					}

					archiveRollback = () =>
						this.rollbackArchiveFile(
							archivePath,
							true,
							originalArchiveText,
						);
					delete version.archive;
				}
				version.kind = 'manual';
			}

			try {
				await this.writeDocMeta(docId, meta);
			} catch (error) {
				if (archiveRollback) {
					await archiveRollback();
				}
				if (
					createdStandalonePath &&
					(await this.app.vault.adapter.exists(createdStandalonePath))
				) {
					await this.app.vault.adapter.remove(createdStandalonePath);
				}
				throw error;
			}

			this.updateSummaryCache(filePath, meta);
			return { ...version };
		});
	}

	/**
	 * Computes storage usage, tracked note count, total version count, and orphan histories.
	 */
	async getStorageStats(): Promise<StorageStats> {
		return this.enqueue(async () => {
			await this.ensureBaseStructure();
			const index = await this.readIndex();
			const validDocIds = new Set<string>();
			let trackedNotes = 0;
			let totalVersions = 0;
			let orphanHistoryCount = 0;

			for (const [filePath, docId] of Object.entries(index)) {
				const existsInVault =
					this.app.vault.getAbstractFileByPath(filePath) !== null;
				if (!existsInVault) {
					orphanHistoryCount += 1;
					continue;
				}
				validDocIds.add(docId);
				trackedNotes += 1;
				const metaPath = this.getMetaPath(docId);
				if (await this.app.vault.adapter.exists(metaPath)) {
					const meta = await this.readDocMeta(docId, filePath);
					totalVersions += meta.versions.length;
				}
			}

			const historyDirPath = normalizePath(HISTORY_DIR);
			if (await this.app.vault.adapter.exists(historyDirPath)) {
				const listing =
					await this.app.vault.adapter.list(historyDirPath);
				const indexedDocIds = new Set(Object.values(index));
				for (const folderPath of listing.folders) {
					const docId = folderPath.split('/').pop();
					if (docId && !indexedDocIds.has(docId)) {
						orphanHistoryCount += 1;
					}
				}
			}

			const totalBytes = await this.computeDirectorySize(
				normalizePath(ROOT_DIR),
			);

			return {
				totalBytes,
				trackedNotes,
				totalVersions,
				orphanHistoryCount,
			};
		});
	}

	/**
	 * Removes history directories and index entries for notes that no longer exist in the vault.
	 */
	async cleanupOrphanHistories(): Promise<OrphanCleanupResult> {
		return this.enqueue(async () => {
			await this.ensureBaseStructure();
			const index = await this.readIndex();
			let removedIndexEntries = 0;
			let removedDirs = 0;
			let indexChanged = false;

			const activeDocIds = new Set<string>();
			for (const [filePath, docId] of Object.entries(index)) {
				const existsInVault =
					this.app.vault.getAbstractFileByPath(filePath) !== null;
				if (!existsInVault) {
					delete index[filePath];
					this.summaryCache.delete(filePath);
					this.trackedCache.delete(filePath);
					removedIndexEntries += 1;
					indexChanged = true;

					const docDir = this.getDocDir(docId);
					if (await this.app.vault.adapter.exists(docDir)) {
						await this.app.vault.adapter.rmdir(docDir, true);
						removedDirs += 1;
					}
				} else {
					activeDocIds.add(docId);
				}
			}

			if (indexChanged) {
				await this.writeIndex(index);
			}

			const historyDirPath = normalizePath(HISTORY_DIR);
			if (await this.app.vault.adapter.exists(historyDirPath)) {
				const listing =
					await this.app.vault.adapter.list(historyDirPath);
				for (const folderPath of listing.folders) {
					const docId = folderPath.split('/').pop();
					if (docId && !activeDocIds.has(docId)) {
						await this.app.vault.adapter.rmdir(folderPath, true);
						removedDirs += 1;
					}
				}
			}

			return { removedDirs, removedIndexEntries };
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
		const entries = Object.entries(index);

		for (let i = 0; i < entries.length; i += CACHE_WARMUP_CONCURRENCY) {
			const chunk = entries.slice(i, i + CACHE_WARMUP_CONCURRENCY);
			await Promise.all(
				chunk.map(async ([filePath, docId]) => {
					const metaPath = this.getMetaPath(docId);
					if (!(await this.app.vault.adapter.exists(metaPath))) {
						return;
					}
					const meta = await this.readDocMeta(docId, filePath);
					this.updateSummaryCache(filePath, meta);
					if (meta.autoBackupTracked) {
						this.trackedCache.add(filePath);
					}
				}),
			);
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
		if (this.indexCache !== null) {
			return { ...this.indexCache };
		}
		const indexPath = normalizePath(INDEX_FILE);
		if (!(await this.app.vault.adapter.exists(indexPath))) {
			this.indexCache = {};
			return {};
		}
		try {
			const raw = await this.app.vault.adapter.read(indexPath);
			const parsed: unknown = JSON.parse(raw);
			if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
				this.indexCache = parsed as IndexMap;
				return { ...this.indexCache };
			}
		} catch {
			// Fallback to empty index if file is corrupted
		}
		this.indexCache = {};
		return {};
	}

	private async writeIndex(index: IndexMap): Promise<void> {
		const indexPath = normalizePath(INDEX_FILE);
		await this.app.vault.adapter.write(
			indexPath,
			JSON.stringify(index, null, 2),
		);
		this.indexCache = { ...index };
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

	private async pruneAutoVersions(
		docId: string,
		meta: DocHistoryMeta,
	): Promise<{
		snapshotPaths: string[];
		rollback: (() => Promise<void>) | null;
	}> {
		let autoCount = 0;
		const kept: VersionMeta[] = [];
		const removedStandalone: VersionMeta[] = [];
		const removedArchived: VersionMeta[] = [];

		for (const version of meta.versions) {
			if (version.kind === 'manual') {
				kept.push(version);
				continue;
			}

			autoCount += 1;
			if (autoCount <= MAX_AUTO_VERSIONS) {
				kept.push(version);
			} else if (version.archive) {
				removedArchived.push(version);
			} else {
				removedStandalone.push(version);
			}
		}

		if (removedStandalone.length === 0 && removedArchived.length === 0) {
			return { snapshotPaths: [], rollback: null };
		}

		meta.versions = kept;

		let rollback: (() => Promise<void>) | null = null;
		if (removedArchived.length > 0) {
			const archivePath = this.getArchivePath(docId, 'auto-archive.md');
			if (await this.app.vault.adapter.exists(archivePath)) {
				const originalText =
					await this.app.vault.adapter.read(archivePath);
				let currentText = originalText;
				let anyRemoved = false;

				for (const oldAuto of removedArchived) {
					const { updatedText, removedStart, removedLength } =
						removeArchivedBlock(
							currentText,
							oldAuto.id,
							oldAuto.archive,
						);
					if (removedLength > 0) {
						currentText = updatedText;
						anyRemoved = true;
						const removedEnd = removedStart + removedLength;
						for (const v of meta.versions) {
							if (
								v.archive?.file === 'auto-archive.md' &&
								v.archive.offset >= removedEnd
							) {
								v.archive.offset -= removedLength;
							}
						}
					}
				}

				if (anyRemoved) {
					if (currentText.trim().length === 0) {
						await this.app.vault.adapter.remove(archivePath);
					} else {
						await this.app.vault.adapter.write(
							archivePath,
							currentText,
						);
					}
					rollback = () =>
						this.rollbackArchiveFile(
							archivePath,
							true,
							originalText,
						);
				}
			}
		}

		return {
			snapshotPaths: removedStandalone.map((oldAuto) =>
				this.getSnapshotPath(docId, oldAuto.id),
			),
			rollback,
		};
	}

	private async computeDirectorySize(dirPath: string): Promise<number> {
		if (!(await this.app.vault.adapter.exists(dirPath))) {
			return 0;
		}
		let total = 0;
		const listing = await this.app.vault.adapter.list(dirPath);
		for (const filePath of listing.files) {
			try {
				const stat = await this.app.vault.adapter.stat(filePath);
				if (stat) {
					total += stat.size;
				}
			} catch {
				// Ignore unreadable entries
			}
		}
		for (const folderPath of listing.folders) {
			total += await this.computeDirectorySize(folderPath);
		}
		return total;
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
