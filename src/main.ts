import { Notice, Plugin, TAbstractFile, TFile } from 'obsidian';
import { AutoBackupManager } from './backup/auto-backup';
import { setLanguagePreference, t } from './i18n';
import { DEFAULT_SETTINGS, MetinGitiSettingTab } from './settings';
import { VersionStore } from './storage/version-store';
import { MetinGitiSettings } from './types';
import { BaselineConfirmModal } from './ui/baseline-confirm-modal';
import { BadgeSpotlightHint } from './ui/badge-spotlight-hint';
import { DeleteHistoryModal } from './ui/delete-history-modal';
import {
	CURRENT_SIDE_ID,
	DIFF_VIEW_TYPE,
	DiffView,
} from './ui/diff-view';
import { FileExplorerBadges } from './ui/file-explorer-badges';
import { SaveVersionModal } from './ui/save-version-modal';
import { TIMELINE_VIEW_TYPE, TimelineView } from './ui/timeline-view';
import {
	expandLeafSidebar,
	getTimelineLeaf,
	hideTimeline,
	isTimelineVisible,
} from './ui/timeline-visibility';
import {
	remapPathOnRename,
	remapTrackedPathsOnRename,
} from './utils/path';

export default class MetinGitiPlugin extends Plugin {
	settings!: MetinGitiSettings;
	private versionStore!: VersionStore;
	private autoBackup!: AutoBackupManager;
	private explorerBadges!: FileExplorerBadges;
	private badgeSpotlight!: BadgeSpotlightHint;
	private baselinePromptedPaths: Set<string> = new Set();
	private isBaselinePromptOpen = false;
	private isLayoutReady = false;
	private lastEnteredFilePath: string | null = null;

	async onload(): Promise<void> {
		await this.loadSettings();
		setLanguagePreference(this.settings.language);

		this.versionStore = new VersionStore(this.app);
		this.versionStore.setManualKeepSeparateCount(
			this.settings.manualKeepSeparateCount,
		);
		await this.versionStore.initialize();

		const statusBarItemEl = this.addStatusBarItem();
		this.autoBackup = new AutoBackupManager(
			this.app,
			this.versionStore,
			statusBarItemEl,
			this.settings.autoBackupEnabled,
			this.settings.autoBackupIntervalMinutes,
			this.settings.autoBackupNotifyThreshold,
			this.settings.trackingMode,
			this.settings.trackedFiles,
			() => {
				void this.refreshTimelineViews();
				this.explorerBadges.refresh();
			},
		);

		this.badgeSpotlight = new BadgeSpotlightHint({
			isEligible: () =>
				this.isLayoutReady &&
				this.settings.showExplorerBadges &&
				!this.settings.badgeSpotlightDismissed,
			onDismiss: () => {
				if (!this.settings.badgeSpotlightDismissed) {
					this.settings.badgeSpotlightDismissed = true;
					void this.saveSettings();
				}
			},
			onOpenSettings: () => {
				this.openPluginSettings();
			},
		});

		this.explorerBadges = new FileExplorerBadges(
			this.app,
			this.versionStore,
			{
				enabled: this.settings.showExplorerBadges,
				rootVisibility: this.settings.rootFileBadgeVisibility,
				folderVisibility: this.settings.folderFileBadgeVisibility,
				showFolderShield: this.settings.showFolderShieldBadge,
				hideSingleVersion: this.settings.hideSingleVersionBadges,
				showAutoOnly: this.settings.showAutoOnlyBadges,
				autoBackupEnabled: this.settings.autoBackupEnabled,
				trackingMode: this.settings.trackingMode,
				trackedFiles: this.settings.trackedFiles,
			},
			(file) => {
				void this.handleExplorerBadgeClick(file);
			},
			(containers) => {
				this.badgeSpotlight.evaluate(containers);
			},
		);

		this.registerView(
			TIMELINE_VIEW_TYPE,
			(leaf) =>
				new TimelineView(leaf, this.versionStore, {
					onSaveModal: () => this.openSaveVersionModal(),
					onQuickSave: () => this.quickSaveActiveFile(),
					onCompareVersion: (file, leftId, rightId) =>
						this.openDiffView(file, leftId, rightId),
					onBeforeRestore: (file, restoredHash) => {
						this.autoBackup.suppressAfterRestore(
							file.path,
							restoredHash,
						);
					},
					onVersionRestored: () => {
						this.autoBackup.recordBackupTime(new Date());
						void this.refreshTimelineViews();
						void this.refreshDiffViews();
					},
					onVersionDeleted: () => {
						this.autoBackup.refreshStatusText();
						this.explorerBadges.refresh();
						void this.refreshDiffViews();
					},
				}),
		);

		this.registerView(
			DIFF_VIEW_TYPE,
			(leaf) =>
				new DiffView(leaf, this.versionStore, {
					onBeforeRestore: (file, restoredHash) => {
						this.autoBackup.suppressAfterRestore(
							file.path,
							restoredHash,
						);
					},
					onContentUpdated: () => {
						this.autoBackup.recordBackupTime(new Date());
						void this.refreshTimelineViews();
					},
				}),
		);

		this.addRibbonIcon('history', t('cmdShowHistory'), () => {
			void this.activateTimelineView();
		});

		this.addRibbonIcon('bookmark-plus', t('cmdSaveVersion'), () => {
			void this.openSaveVersionModal();
		});

		this.addRibbonIcon('zap', t('cmdQuickSave'), () => {
			void this.quickSaveActiveFile();
		});

		this.addCommand({
			id: 'show-version-history',
			name: t('cmdShowHistory'),
			callback: () => {
				void this.activateTimelineView();
			},
		});

		this.addCommand({
			id: 'save-version',
			name: t('cmdSaveVersion'),
			callback: () => {
				void this.openSaveVersionModal();
			},
		});

		this.addCommand({
			id: 'quick-save-version',
			name: t('cmdQuickSave'),
			callback: () => {
				void this.quickSaveActiveFile();
			},
		});

		this.addCommand({
			id: 'toggle-file-tracking',
			name: t('cmdToggleTracking'),
			checkCallback: (checking: boolean) => {
				const activeFile = this.app.workspace.getActiveFile();
				if (
					!(activeFile instanceof TFile) ||
					activeFile.extension.toLowerCase() !== 'md'
				) {
					return false;
				}
				if (!checking) {
					void this.toggleFileTracking(activeFile);
				}
				return true;
			},
		});

		this.registerEvent(
			this.app.workspace.on('active-leaf-change', () => {
				void this.syncTimelineAndBadges();
			}),
		);

		this.registerEvent(
			this.app.workspace.on('file-open', () => {
				void this.syncTimelineAndBadges();
			}),
		);

		this.registerEvent(
			this.app.workspace.on('layout-change', () => {
				this.explorerBadges.refresh();
			}),
		);

		this.registerEvent(
			this.app.workspace.on('resize', () => {
				this.explorerBadges.requestRefresh();
			}),
		);

		this.app.workspace.onLayoutReady(() => {
			this.isLayoutReady = true;
			this.explorerBadges.start();
			void this.maybePromptBaselineForActiveFile();
		});

		this.registerEvent(
			this.app.vault.on('modify', (file) => {
				this.autoBackup.markDirty(file);
			}),
		);

		this.registerEvent(
			this.app.vault.on('rename', (file, oldPath) => {
				void this.handleVaultRename(oldPath, file.path);
			}),
		);

		this.registerEvent(
			this.app.vault.on('delete', (file) => {
				void this.handleVaultDelete(file);
			}),
		);

		this.addSettingTab(new MetinGitiSettingTab(this.app, this));
	}

	onunload(): void {
		this.badgeSpotlight?.destroy();
		this.autoBackup?.destroy();
		this.explorerBadges?.destroy();
		this.baselinePromptedPaths.clear();
		this.isBaselinePromptOpen = false;
		this.lastEnteredFilePath = null;
	}

	async loadSettings(): Promise<void> {
		const loaded = (await this.loadData()) as Partial<MetinGitiSettings> | null;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded);
		if (!Array.isArray(this.settings.trackedFiles)) {
			this.settings.trackedFiles = [];
		}
		if (
			this.settings.explorerBadgeVisibility !== 'always' &&
			this.settings.explorerBadgeVisibility !== 'active-or-hover'
		) {
			this.settings.explorerBadgeVisibility =
				DEFAULT_SETTINGS.explorerBadgeVisibility;
		}
		if (
			this.settings.rootFileBadgeVisibility !== 'active-only' &&
			this.settings.rootFileBadgeVisibility !== 'active-or-hover' &&
			this.settings.rootFileBadgeVisibility !== 'always'
		) {
			this.settings.rootFileBadgeVisibility =
				DEFAULT_SETTINGS.rootFileBadgeVisibility;
		}
		if (
			this.settings.folderFileBadgeVisibility !== 'active-or-hover' &&
			this.settings.folderFileBadgeVisibility !== 'folder-focus' &&
			this.settings.folderFileBadgeVisibility !== 'active-only' &&
			this.settings.folderFileBadgeVisibility !== 'always'
		) {
			this.settings.folderFileBadgeVisibility =
				DEFAULT_SETTINGS.folderFileBadgeVisibility;
		}
		this.settings.showFolderShieldBadge = Boolean(
			this.settings.showFolderShieldBadge,
		);
		this.settings.hideSingleVersionBadges = Boolean(
			this.settings.hideSingleVersionBadges,
		);
		this.settings.showAutoOnlyBadges = Boolean(
			this.settings.showAutoOnlyBadges,
		);
		this.settings.badgeSpotlightDismissed = Boolean(
			this.settings.badgeSpotlightDismissed,
		);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
		setLanguagePreference(this.settings.language);
		this.versionStore?.setManualKeepSeparateCount(
			this.settings.manualKeepSeparateCount,
		);
		this.autoBackup?.configure(
			this.settings.autoBackupEnabled,
			this.settings.autoBackupIntervalMinutes,
			this.settings.autoBackupNotifyThreshold,
			this.settings.trackingMode,
			this.settings.trackedFiles,
		);
		this.autoBackup?.refreshStatusText();
		this.explorerBadges?.configure({
			enabled: this.settings.showExplorerBadges,
			rootVisibility: this.settings.rootFileBadgeVisibility,
			folderVisibility: this.settings.folderFileBadgeVisibility,
			showFolderShield: this.settings.showFolderShieldBadge,
			hideSingleVersion: this.settings.hideSingleVersionBadges,
			showAutoOnly: this.settings.showAutoOnlyBadges,
			autoBackupEnabled: this.settings.autoBackupEnabled,
			trackingMode: this.settings.trackingMode,
			trackedFiles: this.settings.trackedFiles,
		});
		this.explorerBadges?.refresh();
		void this.refreshTimelineViews();
		void this.refreshDiffViews();
	}

	private openPluginSettings(): void {
		const settingManager: unknown = Reflect.get(this.app, 'setting');
		if (!settingManager || typeof settingManager !== 'object') {
			return;
		}
		const openFn: unknown = Reflect.get(settingManager, 'open');
		if (typeof openFn === 'function') {
			(openFn as () => void).call(settingManager);
		}
		const openTabByIdFn: unknown = Reflect.get(
			settingManager,
			'openTabById',
		);
		if (typeof openTabByIdFn === 'function') {
			(openTabByIdFn as (id: string) => void).call(
				settingManager,
				this.manifest.id,
			);
		}
	}

	private async handleExplorerBadgeClick(file: TFile): Promise<void> {
		const activeFile = this.app.workspace.getActiveFile();
		const isSameFileVisible =
			isTimelineVisible(this.app) &&
			activeFile instanceof TFile &&
			activeFile.path === file.path;

		if (isSameFileVisible) {
			hideTimeline(this.app);
			this.explorerBadges.refresh();
			return;
		}

		await this.openFileAndTimeline(file);
		this.explorerBadges.refresh();
	}

	private async syncTimelineAndBadges(): Promise<void> {
		await this.refreshTimelineViews();
		this.explorerBadges.refresh();
		if (this.isLayoutReady) {
			await this.maybePromptBaselineForActiveFile();
		}
	}

	private async maybePromptBaselineForActiveFile(): Promise<void> {
		if (!this.settings.autoBackupEnabled || this.isBaselinePromptOpen) {
			return;
		}

		const activeFile = this.app.workspace.getActiveFile();
		if (
			!(activeFile instanceof TFile) ||
			activeFile.extension.toLowerCase() !== 'md'
		) {
			this.lastEnteredFilePath = null;
			return;
		}

		if (this.lastEnteredFilePath === activeFile.path) {
			return;
		}
		this.lastEnteredFilePath = activeFile.path;

		if (!this.autoBackup.isPathEligibleForAutoBackup(activeFile.path)) {
			return;
		}

		const manualCount =
			await this.versionStore.getManualVersionCountByPath(
				activeFile.path,
			);
		if (manualCount > 0) {
			return;
		}

		const currentActive = this.app.workspace.getActiveFile();
		if (
			!this.settings.autoBackupEnabled ||
			this.isBaselinePromptOpen ||
			!(currentActive instanceof TFile) ||
			currentActive.path !== activeFile.path
		) {
			return;
		}

		if (this.baselinePromptedPaths.has(activeFile.path)) {
			new Notice(
				t('noticeMissingManualBaseline', {
					name: activeFile.basename,
				}),
			);
			return;
		}

		this.baselinePromptedPaths.add(activeFile.path);
		this.isBaselinePromptOpen = true;
		new BaselineConfirmModal(
			this.app,
			activeFile.basename,
			async () => {
				await this.openSaveVersionModalForFile(activeFile);
			},
			() => {
				this.isBaselinePromptOpen = false;
			},
		).open();
	}

	private async openFileAndTimeline(file: TFile): Promise<void> {
		const activeFile = this.app.workspace.getActiveFile();
		if (!activeFile || activeFile.path !== file.path) {
			const leaf = this.app.workspace.getLeaf(false);
			await leaf.openFile(file);
		}
		await this.activateTimelineView();
	}

	private async activateTimelineView(): Promise<void> {
		const { workspace } = this.app;
		let leaf = getTimelineLeaf(this.app);
		if (!leaf) {
			const rightLeaf = workspace.getRightLeaf(false);
			if (rightLeaf) {
				await rightLeaf.setViewState({
					type: TIMELINE_VIEW_TYPE,
					active: true,
				});
				leaf = rightLeaf;
			}
		}

		if (leaf) {
			expandLeafSidebar(this.app, leaf);
			await workspace.revealLeaf(leaf);
			if (leaf.view instanceof TimelineView) {
				await leaf.view.refresh();
			}
		}
	}

	private async refreshTimelineViews(): Promise<void> {
		const leaves = this.app.workspace.getLeavesOfType(TIMELINE_VIEW_TYPE);
		for (const leaf of leaves) {
			if (leaf.view instanceof TimelineView) {
				await leaf.view.refresh();
			}
		}
	}

	private async openDiffView(
		file: TFile,
		leftId: string,
		rightId: string = CURRENT_SIDE_ID,
	): Promise<void> {
		const { workspace } = this.app;
		let leaf = workspace.getLeavesOfType(DIFF_VIEW_TYPE)[0];
		if (!leaf) {
			leaf = workspace.getLeaf('tab');
			await leaf.setViewState({
				type: DIFF_VIEW_TYPE,
				active: true,
			});
		}

		await workspace.revealLeaf(leaf);
		if (leaf.view instanceof DiffView) {
			await leaf.view.setTarget(file, leftId, rightId);
		}
	}

	private async refreshDiffViews(): Promise<void> {
		const leaves = this.app.workspace.getLeavesOfType(DIFF_VIEW_TYPE);
		for (const leaf of leaves) {
			if (leaf.view instanceof DiffView) {
				await leaf.view.refresh();
			}
		}
	}

	private getActiveMarkdownFile(): TFile | null {
		const activeFile = this.app.workspace.getActiveFile();
		if (
			!(activeFile instanceof TFile) ||
			activeFile.extension.toLowerCase() !== 'md'
		) {
			new Notice(t('noticeOpenNoteFirst'));
			return null;
		}
		return activeFile;
	}

	private async openSaveVersionModal(): Promise<void> {
		const activeFile = this.getActiveMarkdownFile();
		if (!activeFile) {
			return;
		}

		await this.openSaveVersionModalForFile(activeFile);
	}

	private async openSaveVersionModalForFile(file: TFile): Promise<void> {
		const [initialMode, datePlaceholder, sequencePlaceholder] =
			await Promise.all([
				this.versionStore.getFileNamingMode(
					file,
					this.settings.namingFormat,
				),
				this.versionStore.getDefaultLabel(file, 'date'),
				this.versionStore.getDefaultLabel(file, 'sequence'),
			]);

		new SaveVersionModal(
			this.app,
			file,
			this.versionStore,
			initialMode,
			datePlaceholder,
			sequencePlaceholder,
			(savedAt) => {
				this.autoBackup.resetNotifyThreshold(file.path);
				this.autoBackup.recordBackupTime(savedAt);
				void this.refreshTimelineViews();
				this.explorerBadges.refresh();
			},
			async (nextMode) => {
				if (this.settings.namingFormat !== nextMode) {
					this.settings.namingFormat = nextMode;
					await this.saveSettings();
				}
			},
		).open();
	}

	private async quickSaveActiveFile(): Promise<void> {
		const activeFile = this.getActiveMarkdownFile();
		if (!activeFile) {
			return;
		}

		try {
			const result = await this.versionStore.saveVersion(activeFile, {
				kind: 'manual',
				namingMode: this.settings.namingFormat,
			});

			if (result.saved && result.version) {
				this.autoBackup.resetNotifyThreshold(activeFile.path);
				this.autoBackup.recordBackupTime(new Date());
				void this.refreshTimelineViews();
				this.explorerBadges.refresh();
				new Notice(
					t('noticeQuickSaved', { label: result.version.label }),
				);
			} else if (result.reason === 'duplicate') {
				new Notice(t('noticeNoChangesQuick'));
			} else {
				new Notice(t('noticeUnsupportedFile'));
			}
		} catch (error) {
			console.error('Metin Giti quick save error:', error);
			new Notice(t('noticeSaveError'));
		}
	}

	async setPathAutoBackupTracked(
		filePath: string,
		tracked: boolean,
	): Promise<void> {
		await this.versionStore.setFileAutoBackupTracked(filePath, tracked);
	}

	async testTrackedPath(
		entry: string,
	): Promise<{ ok: boolean; reason?: 'missing' | 'storage' }> {
		return this.autoBackup.testTrackedEntry(entry);
	}

	private async toggleFileTracking(file: TFile): Promise<void> {
		const index = this.settings.trackedFiles.indexOf(file.path);
		if (index >= 0) {
			this.settings.trackedFiles.splice(index, 1);
			await this.versionStore.setFileAutoBackupTracked(file.path, false);
			await this.saveSettings();
			new Notice(t('noticeTrackingDisabled', { name: file.basename }));
		} else {
			this.settings.trackedFiles.push(file.path);
			await this.versionStore.setFileAutoBackupTracked(file.path, true);
			await this.saveSettings();
			new Notice(t('noticeTrackingEnabled', { name: file.basename }));
		}
	}

	private async handleVaultRename(
		oldPath: string,
		newPath: string,
	): Promise<void> {
		for (const promptedPath of Array.from(this.baselinePromptedPaths)) {
			const remapped = remapPathOnRename(promptedPath, oldPath, newPath);
			if (remapped !== null) {
				this.baselinePromptedPaths.delete(promptedPath);
				this.baselinePromptedPaths.add(remapped);
			}
		}

		if (this.lastEnteredFilePath !== null) {
			const remappedLast = remapPathOnRename(
				this.lastEnteredFilePath,
				oldPath,
				newPath,
			);
			if (remappedLast !== null) {
				this.lastEnteredFilePath = remappedLast;
			}
		}

		this.autoBackup.handleRename(oldPath, newPath);

		const remappedTracked = remapTrackedPathsOnRename(
			this.settings.trackedFiles,
			oldPath,
			newPath,
		);
		if (remappedTracked.changed) {
			this.settings.trackedFiles = remappedTracked.trackedFiles;
		}

		await this.versionStore.handleRename(oldPath, newPath);

		if (remappedTracked.changed) {
			await this.saveSettings();
		} else {
			await this.refreshTimelineViews();
			this.explorerBadges.refresh();
		}
	}

	private async handleVaultDelete(file: TAbstractFile): Promise<void> {
		this.autoBackup.cancelForFile(file.path);

		if (file instanceof TFile && file.extension.toLowerCase() === 'md') {
			const versionCount = await this.versionStore.getVersionCountByPath(
				file.path,
			);
			if (versionCount > 0) {
				new DeleteHistoryModal(
					this.app,
					file.basename,
					versionCount,
					async () => {
						await this.versionStore.deleteDocumentHistory(
							file.path,
						);
						const trackedIdx = this.settings.trackedFiles.indexOf(
							file.path,
						);
						if (trackedIdx >= 0) {
							this.settings.trackedFiles.splice(trackedIdx, 1);
							await this.saveSettings();
						}
						new Notice(t('noticeHistoryDeleted'));
						await this.refreshTimelineViews();
						this.explorerBadges.refresh();
					},
				).open();
			} else {
				await this.versionStore.handleDelete(file.path);
			}
		}

		await this.refreshTimelineViews();
		this.explorerBadges.refresh();
	}
}
