import { App, Notice, TAbstractFile, TFile, TFolder } from 'obsidian';
import { t } from '../i18n';
import { VersionStore } from '../storage/version-store';
import { TrackingMode } from '../types';
import { formatTimeShort } from '../utils/date';
import {
	isCanvasPath,
	isSupportedFile,
	isSupportedPath,
} from '../utils/file-type';
import { computeContentHash } from '../utils/hash';
import {
	matchesTrackedPath,
	remapPathOnRename,
	remapTrackedPathsOnRename,
	resolveVaultItem,
} from '../utils/path';

const RESTORE_SUPPRESS_TTL_MS = 3500;
const RECENT_ACTIVE_GRACE_MS = 5000;

export class AutoBackupManager {
	private readonly app: App;
	private readonly store: VersionStore;
	private readonly statusEl: HTMLElement;
	private readonly onBackupSaved?: () => void;

	private enabled: boolean;
	private intervalMs: number;
	private notifyThreshold: number;
	private trackingMode: TrackingMode;
	private trackedFiles: Set<string>;
	private canvasSupportEnabled: boolean;
	private timers: Map<string, number> = new Map();
	private suppressedUntil: Map<string, number> = new Map();
	private restoredHashes: Map<string, string> = new Map();
	private lastNotifiedThresholdMultiple: Map<string, number> = new Map();
	private recentActiveUntil: Map<string, number> = new Map();
	private currentActivePath: string | null = null;
	private runningFiles: Set<string> = new Set();
	private lastBackupDate: Date | null = null;

	constructor(
		app: App,
		store: VersionStore,
		statusEl: HTMLElement,
		enabled: boolean,
		intervalMinutes: number,
		notifyThreshold: number,
		trackingMode: TrackingMode,
		trackedFiles: string[],
		onBackupSaved?: () => void,
		canvasSupportEnabled = true,
	) {
		this.app = app;
		this.store = store;
		this.statusEl = statusEl;
		this.onBackupSaved = onBackupSaved;
		this.enabled = enabled;
		this.intervalMs = Math.max(1, intervalMinutes) * 60 * 1000;
		this.notifyThreshold = Math.max(1, notifyThreshold);
		this.trackingMode = trackingMode;
		this.trackedFiles = new Set(trackedFiles);
		this.canvasSupportEnabled = canvasSupportEnabled;
		this.statusEl.addClass('mg-status-bar');
		this.renderInitialStatus();
	}

	/**
	 * Updates runtime configuration when plugin settings change.
	 */
	configure(
		enabled: boolean,
		intervalMinutes: number,
		notifyThreshold: number,
		trackingMode: TrackingMode,
		trackedFiles: string[],
		canvasSupportEnabled = this.canvasSupportEnabled,
	): void {
		this.enabled = enabled;
		this.intervalMs = Math.max(1, intervalMinutes) * 60 * 1000;
		this.notifyThreshold = Math.max(1, notifyThreshold);
		this.trackingMode = trackingMode;
		this.trackedFiles = new Set(trackedFiles);
		this.canvasSupportEnabled = canvasSupportEnabled;

		if (!this.enabled) {
			this.clearAllTimers();
			this.statusEl.setText(t('statusAutoBackupOff'));
			return;
		}

		if (!this.canvasSupportEnabled) {
			for (const filePath of Array.from(this.timers.keys())) {
				if (isCanvasPath(filePath)) {
					this.clearTimerForFile(filePath);
				}
			}
		}

		this.renderInitialStatus();
	}

	/**
	 * Tests whether a tracked file/folder exists in the vault, matches rules,
	 * and has writable .metin-giti storage without creating any backup entry.
	 */
	async testTrackedEntry(
		entry: string,
	): Promise<{ ok: boolean; reason?: 'missing' | 'storage' }> {
		const resolved = resolveVaultItem(this.app, entry);
		if (!resolved) {
			return { ok: false, reason: 'missing' };
		}
		if (
			resolved instanceof TFile &&
			!isSupportedFile(resolved, this.canvasSupportEnabled)
		) {
			return { ok: false, reason: 'missing' };
		}

		const samplePath =
			resolved instanceof TFolder
				? `${resolved.path}/__probe__.md`
				: resolved.path;
		if (!matchesTrackedPath(samplePath, [entry])) {
			return { ok: false, reason: 'missing' };
		}

		const storageOk = await this.store.verifyStorageAccess();
		if (!storageOk) {
			return { ok: false, reason: 'storage' };
		}

		return { ok: true };
	}

	/**
	 * Re-renders the status bar text using the current active language.
	 */
	refreshStatusText(): void {
		this.renderInitialStatus();
	}

	/**
	 * Records active file transitions so a note edited right before switching tabs
	 * still receives Obsidian's debounced modify event within a short grace window.
	 */
	notifyActiveFile(filePath: string | null): void {
		if (
			this.currentActivePath &&
			this.currentActivePath !== filePath
		) {
			this.recentActiveUntil.set(
				this.currentActivePath,
				Date.now() + RECENT_ACTIVE_GRACE_MS,
			);
		}
		this.currentActivePath = filePath;
	}

	/**
	 * Cancels any pending auto-backup timer and clears transient state for a file.
	 */
	cancelForFile(filePath: string): void {
		this.clearTimerForFile(filePath);
		this.suppressedUntil.delete(filePath);
		this.restoredHashes.delete(filePath);
		this.lastNotifiedThresholdMultiple.delete(filePath);
		this.recentActiveUntil.delete(filePath);
		if (this.currentActivePath === filePath) {
			this.currentActivePath = null;
		}
	}

	/**
	 * Remaps pending timers and transient per-file state when a file or folder is renamed or moved.
	 */
	handleRename(oldPath: string, newPath: string): void {
		this.remapTrackedFilesOnRename(oldPath, newPath);
		this.remapMapKeys(this.suppressedUntil, oldPath, newPath);
		this.remapMapKeys(this.restoredHashes, oldPath, newPath);
		this.remapMapKeys(this.lastNotifiedThresholdMultiple, oldPath, newPath);
		this.remapMapKeys(this.recentActiveUntil, oldPath, newPath);
		if (this.currentActivePath !== null) {
			const remappedActive = remapPathOnRename(
				this.currentActivePath,
				oldPath,
				newPath,
			);
			if (remappedActive !== null) {
				this.currentActivePath = remappedActive;
			}
		}

		for (const filePath of Array.from(this.timers.keys())) {
			const remappedPath = remapPathOnRename(filePath, oldPath, newPath);
			if (remappedPath === null) {
				continue;
			}
			this.clearTimerForFile(filePath);
			if (this.enabled) {
				this.scheduleDebounceForFile(remappedPath);
			}
		}
	}

	resetNotifyThreshold(filePath: string): void {
		this.lastNotifiedThresholdMultiple.delete(filePath);
	}

	/**
	 * Cancels any pending auto-backup timer for the file and ignores modify events
	 * for at least 3 seconds after a programmatic restore.
	 */
	suppressAfterRestore(filePath: string, restoredContentHash?: string): void {
		this.clearTimerForFile(filePath);
		this.suppressedUntil.set(
			filePath,
			Date.now() + RESTORE_SUPPRESS_TTL_MS,
		);
		if (restoredContentHash) {
			this.restoredHashes.set(filePath, restoredContentHash);
		}
	}

	/**
	 * Marks a modified supported file as pending automatic backup using a single debounce timer.
	 */
	markDirty(file: TAbstractFile): void {
		if (
			!this.enabled ||
			!isSupportedFile(file, this.canvasSupportEnabled)
		) {
			return;
		}

		const suppressExpiry = this.suppressedUntil.get(file.path);
		if (suppressExpiry !== undefined) {
			if (Date.now() <= suppressExpiry) {
				return;
			}
			this.suppressedUntil.delete(file.path);
		}

		if (!this.isFileTracked(file.path)) {
			return;
		}

		const activeFile = this.app.workspace.getActiveFile();
		const isActive = activeFile !== null && activeFile.path === file.path;
		if (!isActive) {
			const graceExpiry = this.recentActiveUntil.get(file.path);
			if (graceExpiry === undefined || Date.now() > graceExpiry) {
				if (graceExpiry !== undefined) {
					this.recentActiveUntil.delete(file.path);
				}
				return;
			}
		}

		this.scheduleDebounceForFile(file.path);
	}

	/**
	 * Updates the status bar timestamp after a manual or automatic save.
	 */
	recordBackupTime(date: Date): void {
		this.lastBackupDate = date;
		if (!this.enabled) {
			this.statusEl.setText(t('statusAutoBackupOff'));
			return;
		}
		this.statusEl.setText(
			t('statusLastBackupTime', { time: formatTimeShort(date) }),
		);
	}

	/**
	 * Clears all pending timers and state on plugin unload.
	 */
	destroy(): void {
		this.clearAllTimers();
		this.suppressedUntil.clear();
		this.restoredHashes.clear();
		this.lastNotifiedThresholdMultiple.clear();
		this.recentActiveUntil.clear();
		this.currentActivePath = null;
		this.runningFiles.clear();
	}

	/**
	 * Returns true if auto-backup is enabled and the given path is eligible for tracking.
	 */
	isPathEligibleForAutoBackup(filePath: string): boolean {
		if (
			!this.enabled ||
			filePath.startsWith('.metin-giti/') ||
			!isSupportedPath(filePath, this.canvasSupportEnabled)
		) {
			return false;
		}
		return this.isFileTracked(filePath);
	}

	private remapTrackedFilesOnRename(oldPath: string, newPath: string): void {
		const { trackedFiles, changed } = remapTrackedPathsOnRename(
			Array.from(this.trackedFiles),
			oldPath,
			newPath,
		);
		if (changed) {
			this.trackedFiles = new Set(trackedFiles);
		}
	}

	private remapMapKeys<T>(
		map: Map<string, T>,
		oldPath: string,
		newPath: string,
	): void {
		for (const [key, value] of Array.from(map.entries())) {
			const remappedKey = remapPathOnRename(key, oldPath, newPath);
			if (remappedKey === null) {
				continue;
			}
			map.delete(key);
			map.set(remappedKey, value);
		}
	}

	private isFileTracked(filePath: string): boolean {
		if (this.trackingMode === 'all') {
			return true;
		}
		if (matchesTrackedPath(filePath, this.trackedFiles)) {
			return true;
		}
		return this.store.isFileAutoBackupTrackedSync(filePath);
	}

	private renderInitialStatus(): void {
		if (!this.enabled) {
			this.statusEl.setText(t('statusAutoBackupOff'));
			return;
		}
		if (this.lastBackupDate) {
			this.statusEl.setText(
				t('statusLastBackupTime', {
					time: formatTimeShort(this.lastBackupDate),
				}),
			);
			return;
		}
		this.statusEl.setText(t('statusLastBackupEmpty'));
	}

	private scheduleDebounceForFile(filePath: string): void {
		this.clearTimerForFile(filePath);
		const timerId = window.setTimeout(() => {
			this.timers.delete(filePath);
			void this.runBackupForFile(filePath);
		}, this.intervalMs);
		this.timers.set(filePath, timerId);
	}

	private clearTimerForFile(filePath: string): void {
		const existing = this.timers.get(filePath);
		if (existing !== undefined) {
			window.clearTimeout(existing);
			this.timers.delete(filePath);
		}
	}

	private clearAllTimers(): void {
		for (const timerId of this.timers.values()) {
			window.clearTimeout(timerId);
		}
		this.timers.clear();
	}

	private async runBackupForFile(filePath: string): Promise<void> {
		if (!this.enabled || this.runningFiles.has(filePath)) {
			return;
		}
		if (!this.isFileTracked(filePath)) {
			return;
		}

		const abstractFile = this.app.vault.getAbstractFileByPath(filePath);
		if (!isSupportedFile(abstractFile, this.canvasSupportEnabled)) {
			return;
		}

		this.runningFiles.add(filePath);
		try {
			if (
				this.trackingMode === 'tracked-only' &&
				matchesTrackedPath(filePath, this.trackedFiles) &&
				!this.store.isFileAutoBackupTrackedSync(filePath)
			) {
				await this.store.setFileAutoBackupTracked(filePath, true);
			}

			const restoredHash = this.restoredHashes.get(filePath);
			if (restoredHash) {
				const currentContent = await this.app.vault.read(abstractFile);
				const currentHash = await computeContentHash(currentContent);
				if (currentHash === restoredHash) {
					return;
				}
				this.restoredHashes.delete(filePath);
			}

			const result = await this.store.saveVersion(abstractFile, {
				kind: 'auto',
			});
			if (result.saved) {
				this.recordBackupTime(new Date());
				this.onBackupSaved?.();
				this.maybeNotifyAutoThreshold(
					filePath,
					result.standaloneAutoCount,
				);
			}
		} catch (error) {
			console.error('Metin Giti otomatik yedekleme hatası:', error);
		} finally {
			this.runningFiles.delete(filePath);
		}
	}

	private maybeNotifyAutoThreshold(
		filePath: string,
		standaloneAutoCount?: number,
	): void {
		if (standaloneAutoCount === undefined || standaloneAutoCount <= 0) {
			return;
		}
		const threshold = Math.max(1, this.notifyThreshold);
		if (
			standaloneAutoCount < threshold ||
			standaloneAutoCount % threshold !== 0
		) {
			return;
		}
		const lastNotified =
			this.lastNotifiedThresholdMultiple.get(filePath) ?? 0;
		if (standaloneAutoCount <= lastNotified) {
			return;
		}
		this.lastNotifiedThresholdMultiple.set(filePath, standaloneAutoCount);
		new Notice(
			t('noticeAutoBackupThresholdReached', {
				count: standaloneAutoCount,
			}),
		);
	}
}
