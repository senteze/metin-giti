import {
	App,
	Notice,
	PluginSettingTab,
	Setting,
	SettingDefinitionItem,
	TFile,
	TFolder,
	TextComponent,
	setIcon,
} from 'obsidian';
import { LanguagePreference, t } from './i18n';
import type MetinGitiPlugin from './main';
import {
	FileNamingMode,
	FolderBadgeVisibility,
	MetinGitiSettings,
	RootBadgeVisibility,
	TrackingMode,
} from './types';
import { VaultPathSuggest } from './ui/path-suggest';
import { isSupportedFile, isSupportedPath } from './utils/file-type';
import { normalizeTrackedEntry, resolveVaultItem } from './utils/path';

export const DEFAULT_SETTINGS: MetinGitiSettings = {
	language: 'auto',
	enableCanvasSupport: true,
	autoBackupEnabled: false,
	autoBackupIntervalMinutes: 2,
	autoBackupNotifyThreshold: 10,
	manualKeepSeparateCount: 5,
	trackingMode: 'all',
	trackedFiles: [],
	namingFormat: 'date',
	showExplorerBadges: true,
	explorerBadgeVisibility: 'active-or-hover',
	rootFileBadgeVisibility: 'active-only',
	folderFileBadgeVisibility: 'active-or-hover',
	showFolderShieldBadge: true,
	hideSingleVersionBadges: false,
	showAutoOnlyBadges: true,
	badgeSpotlightDismissed: false,
};

export class MetinGitiSettingTab extends PluginSettingTab {
	private readonly plugin: MetinGitiPlugin;

	constructor(app: App, plugin: MetinGitiPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem<
		keyof MetinGitiSettings
	>[] {
		return [
			{
				name: t('settingLanguageName'),
				desc: t('settingLanguageDesc'),
				control: {
					type: 'dropdown',
					key: 'language',
					options: {
						auto: t('settingLanguageAuto'),
						tr: t('settingLanguageTr'),
						en: t('settingLanguageEn'),
					},
				},
			},
			{
				name: t('settingCanvasSupportName'),
				desc: t('settingCanvasSupportDesc'),
				control: {
					type: 'toggle',
					key: 'enableCanvasSupport',
				},
			},
			{
				name: t('settingAutoBackupName'),
				desc: t('settingAutoBackupDesc'),
				control: {
					type: 'toggle',
					key: 'autoBackupEnabled',
				},
			},
			{
				name: t('settingIntervalName'),
				desc: t('settingIntervalDesc'),
				visible: () => this.plugin.settings.autoBackupEnabled,
				control: {
					type: 'number',
					key: 'autoBackupIntervalMinutes',
					placeholder: '2',
					min: 1,
					step: 1,
				},
			},
			{
				name: t('settingAutoNotifyThresholdName'),
				desc: t('settingAutoNotifyThresholdDesc'),
				visible: () => this.plugin.settings.autoBackupEnabled,
				control: {
					type: 'number',
					key: 'autoBackupNotifyThreshold',
					placeholder: '10',
					min: 1,
					step: 1,
				},
			},
			{
				name: t('settingTrackingModeName'),
				desc: t('settingTrackingModeDesc'),
				visible: () => this.plugin.settings.autoBackupEnabled,
				control: {
					type: 'dropdown',
					key: 'trackingMode',
					options: {
						all: t('settingTrackingAll'),
						'tracked-only': t('settingTrackingOnly'),
					},
				},
			},
			{
				name: t('settingTrackedPathsName'),
				desc: t('settingTrackedPathsDesc'),
				visible: () =>
					this.plugin.settings.autoBackupEnabled &&
					this.plugin.settings.trackingMode === 'tracked-only',
				render: (setting) => {
					this.configureTrackedPathsSetting(setting);
				},
			},
			{
				type: 'list',
				cls: 'mg-tracked-setting-list',
				emptyState: t('settingTrackedPathsEmpty'),
				visible: () =>
					this.plugin.settings.autoBackupEnabled &&
					this.plugin.settings.trackingMode === 'tracked-only',
				onDelete: (index) => {
					const entry = this.plugin.settings.trackedFiles[index];
					if (entry !== undefined) {
						void this.removeTrackedPath(entry);
					}
				},
				items: this.plugin.settings.trackedFiles.map((entry) => ({
					name: entry,
					render: (itemSetting) => {
						this.configureTrackedPathListItem(itemSetting, entry);
					},
				})),
			},
			{
				name: t('settingNamingFormatName'),
				desc: t('settingNamingFormatDesc'),
				control: {
					type: 'dropdown',
					key: 'namingFormat',
					options: {
						date: t('namingOptionDate'),
						sequence: t('namingOptionSequence'),
					},
				},
			},
			{
				name: t('settingManualKeepCountName'),
				desc: t('settingManualKeepCountDesc'),
				control: {
					type: 'number',
					key: 'manualKeepSeparateCount',
					placeholder: '5',
					min: 1,
					step: 1,
				},
			},
			{
				name: t('settingAppearanceHeading'),
				render: (setting) => {
					setting.setHeading();
				},
			},
			{
				name: t('settingExplorerBadgesName'),
				desc: t('settingExplorerBadgesDesc'),
				control: {
					type: 'toggle',
					key: 'showExplorerBadges',
				},
			},
			{
				name: t('settingRootFileBadgesName'),
				desc: t('settingRootFileBadgesDesc'),
				visible: () => this.plugin.settings.showExplorerBadges,
				control: {
					type: 'dropdown',
					key: 'rootFileBadgeVisibility',
					options: {
						'active-only': t('badgeVisibilityActiveOnly'),
						'active-or-hover': t('badgeVisibilityActiveOrHover'),
						always: t('badgeVisibilityAlways'),
					},
				},
			},
			{
				name: t('settingFolderFileBadgesName'),
				desc: t('settingFolderFileBadgesDesc'),
				visible: () => this.plugin.settings.showExplorerBadges,
				control: {
					type: 'dropdown',
					key: 'folderFileBadgeVisibility',
					options: {
						'active-or-hover': t('badgeVisibilityActiveOrHover'),
						'folder-focus': t('badgeVisibilityFolderFocus'),
						'active-only': t('badgeVisibilityActiveOnly'),
						always: t('badgeVisibilityAlways'),
					},
				},
			},
			{
				name: t('settingShowFolderShieldName'),
				desc: t('settingShowFolderShieldDesc'),
				visible: () => this.plugin.settings.autoBackupEnabled,
				control: {
					type: 'toggle',
					key: 'showFolderShieldBadge',
				},
			},
			{
				name: t('settingHideSingleVersionBadgesName'),
				desc: t('settingHideSingleVersionBadgesDesc'),
				visible: () => this.plugin.settings.showExplorerBadges,
				control: {
					type: 'toggle',
					key: 'hideSingleVersionBadges',
				},
			},
			{
				name: t('settingShowAutoOnlyBadgesName'),
				desc: t('settingShowAutoOnlyBadgesDesc'),
				visible: () => this.plugin.settings.showExplorerBadges,
				control: {
					type: 'toggle',
					key: 'showAutoOnlyBadges',
				},
			},
			{
				name: t('settingStorageHeading'),
				render: (setting) => {
					setting.setHeading();
				},
			},
			{
				name: t('settingStorageSummaryName'),
				desc: t('settingStorageSummaryLoading'),
				render: (setting) => {
					this.configureStorageSummarySetting(setting);
				},
			},
			{
				name: t('settingStorageCleanupName'),
				desc: t('settingStorageCleanupDesc'),
				render: (setting) => {
					this.configureStorageCleanupSetting(setting);
				},
			},
		];
	}

	override getControlValue(key: keyof MetinGitiSettings): unknown {
		return this.plugin.settings[key];
	}

	override async setControlValue(
		key: keyof MetinGitiSettings,
		value: unknown,
	): Promise<void> {
		switch (key) {
			case 'language':
				this.plugin.settings.language = value as LanguagePreference;
				await this.plugin.saveSettings();
				this.refreshUI();
				break;
			case 'enableCanvasSupport':
				this.plugin.settings.enableCanvasSupport = Boolean(value);
				await this.plugin.saveSettings();
				this.refreshUI();
				break;
			case 'autoBackupEnabled':
				this.plugin.settings.autoBackupEnabled = Boolean(value);
				await this.plugin.saveSettings();
				this.refreshUI();
				break;
			case 'autoBackupIntervalMinutes': {
				const parsed = this.parsePositiveInt(value);
				if (parsed !== null) {
					this.plugin.settings.autoBackupIntervalMinutes = parsed;
					await this.plugin.saveSettings();
				}
				break;
			}
			case 'autoBackupNotifyThreshold': {
				const parsed = this.parsePositiveInt(value);
				if (parsed !== null) {
					this.plugin.settings.autoBackupNotifyThreshold = parsed;
					await this.plugin.saveSettings();
				}
				break;
			}
			case 'manualKeepSeparateCount': {
				const parsed = this.parsePositiveInt(value);
				if (parsed !== null) {
					this.plugin.settings.manualKeepSeparateCount = parsed;
					await this.plugin.saveSettings();
				}
				break;
			}
			case 'trackingMode':
				this.plugin.settings.trackingMode = value as TrackingMode;
				await this.plugin.saveSettings();
				this.refreshUI();
				break;
			case 'namingFormat':
				this.plugin.settings.namingFormat = value as FileNamingMode;
				await this.plugin.saveSettings();
				break;
			case 'showExplorerBadges':
				this.plugin.settings.showExplorerBadges = Boolean(value);
				await this.plugin.saveSettings();
				this.refreshUI();
				break;
			case 'rootFileBadgeVisibility':
				this.plugin.settings.rootFileBadgeVisibility =
					value as RootBadgeVisibility;
				await this.plugin.saveSettings();
				break;
			case 'folderFileBadgeVisibility':
				this.plugin.settings.folderFileBadgeVisibility =
					value as FolderBadgeVisibility;
				this.plugin.settings.explorerBadgeVisibility =
					value === 'always' ? 'always' : 'active-or-hover';
				await this.plugin.saveSettings();
				break;
			case 'showFolderShieldBadge':
				this.plugin.settings.showFolderShieldBadge = Boolean(value);
				await this.plugin.saveSettings();
				break;
			case 'hideSingleVersionBadges':
				this.plugin.settings.hideSingleVersionBadges = Boolean(value);
				await this.plugin.saveSettings();
				break;
			case 'showAutoOnlyBadges':
				this.plugin.settings.showAutoOnlyBadges = Boolean(value);
				await this.plugin.saveSettings();
				break;
			default:
				break;
		}
	}

	private parsePositiveInt(value: unknown): number | null {
		const parsed =
			typeof value === 'number'
				? Math.floor(value)
				: Number.parseInt(String(value), 10);
		if (Number.isNaN(parsed) || parsed < 1) {
			return null;
		}
		return parsed;
	}

	private refreshUI(): void {
		const updateFn: unknown = Reflect.get(this, 'update');
		if (typeof updateFn === 'function') {
			(updateFn as () => void).call(this);
		} else {
			this.renderLegacySettings();
		}
	}

	display(): void {
		this.renderLegacySettings();
	}

	private renderLegacySettings(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName(t('settingLanguageName'))
			.setDesc(t('settingLanguageDesc'))
			.addDropdown((dropdown) =>
				dropdown
					.addOption('auto', t('settingLanguageAuto'))
					.addOption('tr', t('settingLanguageTr'))
					.addOption('en', t('settingLanguageEn'))
					.setValue(this.plugin.settings.language)
					.onChange(async (value) => {
						this.plugin.settings.language =
							value as LanguagePreference;
						await this.plugin.saveSettings();
						this.renderLegacySettings();
					}),
			);

		new Setting(containerEl)
			.setName(t('settingCanvasSupportName'))
			.setDesc(t('settingCanvasSupportDesc'))
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.enableCanvasSupport)
					.onChange(async (value) => {
						this.plugin.settings.enableCanvasSupport = value;
						await this.plugin.saveSettings();
						this.renderLegacySettings();
					}),
			);

		new Setting(containerEl)
			.setName(t('settingAutoBackupName'))
			.setDesc(t('settingAutoBackupDesc'))
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.autoBackupEnabled)
					.onChange(async (value) => {
						this.plugin.settings.autoBackupEnabled = value;
						await this.plugin.saveSettings();
						this.renderLegacySettings();
					}),
			);

		if (this.plugin.settings.autoBackupEnabled) {
			new Setting(containerEl)
				.setName(t('settingIntervalName'))
				.setDesc(t('settingIntervalDesc'))
				.addText((text) =>
					text
						.setPlaceholder('2')
						.setValue(
							String(
								this.plugin.settings.autoBackupIntervalMinutes,
							),
						)
						.onChange(async (value) => {
							const parsed = this.parsePositiveInt(value);
							if (parsed !== null) {
								this.plugin.settings.autoBackupIntervalMinutes =
									parsed;
								await this.plugin.saveSettings();
							}
						}),
				);

			new Setting(containerEl)
				.setName(t('settingAutoNotifyThresholdName'))
				.setDesc(t('settingAutoNotifyThresholdDesc'))
				.addText((text) =>
					text
						.setPlaceholder('10')
						.setValue(
							String(
								this.plugin.settings.autoBackupNotifyThreshold,
							),
						)
						.onChange(async (value) => {
							const parsed = this.parsePositiveInt(value);
							if (parsed !== null) {
								this.plugin.settings.autoBackupNotifyThreshold =
									parsed;
								await this.plugin.saveSettings();
							}
						}),
				);

			new Setting(containerEl)
				.setName(t('settingTrackingModeName'))
				.setDesc(t('settingTrackingModeDesc'))
				.addDropdown((dropdown) =>
					dropdown
						.addOption('all', t('settingTrackingAll'))
						.addOption('tracked-only', t('settingTrackingOnly'))
						.setValue(this.plugin.settings.trackingMode)
						.onChange(async (value) => {
							this.plugin.settings.trackingMode =
								value as TrackingMode;
							await this.plugin.saveSettings();
							this.renderLegacySettings();
						}),
				);

			if (this.plugin.settings.trackingMode === 'tracked-only') {
				this.renderTrackedPathsSection(containerEl);
			}
		}

		new Setting(containerEl)
			.setName(t('settingNamingFormatName'))
			.setDesc(t('settingNamingFormatDesc'))
			.addDropdown((dropdown) =>
				dropdown
					.addOption('date', t('namingOptionDate'))
					.addOption('sequence', t('namingOptionSequence'))
					.setValue(this.plugin.settings.namingFormat)
					.onChange(async (value) => {
						this.plugin.settings.namingFormat =
							value as FileNamingMode;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName(t('settingManualKeepCountName'))
			.setDesc(t('settingManualKeepCountDesc'))
			.addText((text) =>
				text
					.setPlaceholder('5')
					.setValue(
						String(this.plugin.settings.manualKeepSeparateCount),
					)
					.onChange(async (value) => {
						const parsed = this.parsePositiveInt(value);
						if (parsed !== null) {
							this.plugin.settings.manualKeepSeparateCount =
								parsed;
							await this.plugin.saveSettings();
						}
					}),
			);

		new Setting(containerEl)
			.setName(t('settingAppearanceHeading'))
			.setHeading();

		new Setting(containerEl)
			.setName(t('settingExplorerBadgesName'))
			.setDesc(t('settingExplorerBadgesDesc'))
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.showExplorerBadges)
					.onChange(async (value) => {
						this.plugin.settings.showExplorerBadges = value;
						await this.plugin.saveSettings();
						this.renderLegacySettings();
					}),
			);

		if (this.plugin.settings.showExplorerBadges) {
			new Setting(containerEl)
				.setName(t('settingRootFileBadgesName'))
				.setDesc(t('settingRootFileBadgesDesc'))
				.addDropdown((dropdown) =>
					dropdown
						.addOption(
							'active-only',
							t('badgeVisibilityActiveOnly'),
						)
						.addOption(
							'active-or-hover',
							t('badgeVisibilityActiveOrHover'),
						)
						.addOption('always', t('badgeVisibilityAlways'))
						.setValue(this.plugin.settings.rootFileBadgeVisibility)
						.onChange(async (value) => {
							this.plugin.settings.rootFileBadgeVisibility =
								value as RootBadgeVisibility;
							await this.plugin.saveSettings();
						}),
				);

			new Setting(containerEl)
				.setName(t('settingFolderFileBadgesName'))
				.setDesc(t('settingFolderFileBadgesDesc'))
				.addDropdown((dropdown) =>
					dropdown
						.addOption(
							'active-or-hover',
							t('badgeVisibilityActiveOrHover'),
						)
						.addOption(
							'folder-focus',
							t('badgeVisibilityFolderFocus'),
						)
						.addOption(
							'active-only',
							t('badgeVisibilityActiveOnly'),
						)
						.addOption('always', t('badgeVisibilityAlways'))
						.setValue(
							this.plugin.settings.folderFileBadgeVisibility,
						)
						.onChange(async (value) => {
							this.plugin.settings.folderFileBadgeVisibility =
								value as FolderBadgeVisibility;
							this.plugin.settings.explorerBadgeVisibility =
								value === 'always'
									? 'always'
									: 'active-or-hover';
							await this.plugin.saveSettings();
						}),
				);

			new Setting(containerEl)
				.setName(t('settingHideSingleVersionBadgesName'))
				.setDesc(t('settingHideSingleVersionBadgesDesc'))
				.addToggle((toggle) =>
					toggle
						.setValue(this.plugin.settings.hideSingleVersionBadges)
						.onChange(async (value) => {
							this.plugin.settings.hideSingleVersionBadges =
								value;
							await this.plugin.saveSettings();
						}),
				);

			new Setting(containerEl)
				.setName(t('settingShowAutoOnlyBadgesName'))
				.setDesc(t('settingShowAutoOnlyBadgesDesc'))
				.addToggle((toggle) =>
					toggle
						.setValue(this.plugin.settings.showAutoOnlyBadges)
						.onChange(async (value) => {
							this.plugin.settings.showAutoOnlyBadges = value;
							await this.plugin.saveSettings();
						}),
				);
		}

		if (this.plugin.settings.autoBackupEnabled) {
			new Setting(containerEl)
				.setName(t('settingShowFolderShieldName'))
				.setDesc(t('settingShowFolderShieldDesc'))
				.addToggle((toggle) =>
					toggle
						.setValue(this.plugin.settings.showFolderShieldBadge)
						.onChange(async (value) => {
							this.plugin.settings.showFolderShieldBadge = value;
							await this.plugin.saveSettings();
						}),
				);
		}

		new Setting(containerEl)
			.setName(t('settingStorageHeading'))
			.setHeading();

		const summarySetting = new Setting(containerEl)
			.setName(t('settingStorageSummaryName'))
			.setDesc(t('settingStorageSummaryLoading'));
		this.configureStorageSummarySetting(summarySetting);

		const cleanupSetting = new Setting(containerEl)
			.setName(t('settingStorageCleanupName'))
			.setDesc(t('settingStorageCleanupDesc'));
		this.configureStorageCleanupSetting(cleanupSetting);
	}

	private configureStorageSummarySetting(setting: Setting): void {
		const loadStats = async () => {
			setting.setDesc(t('settingStorageSummaryLoading'));
			try {
				const stats = await this.plugin.getStorageStats();
				const base = t('settingStorageSummaryDesc', {
					notes: stats.trackedNotes,
					versions: stats.totalVersions,
					size: this.formatBytes(stats.totalBytes),
				});
				const orphanSuffix =
					stats.orphanHistoryCount > 0
						? t('settingStorageOrphanSummary', {
								orphans: stats.orphanHistoryCount,
							})
						: '';
				setting.setDesc(`${base}${orphanSuffix}`);
			} catch {
				setting.setDesc(t('noticeTestStorageError'));
			}
		};

		setting.addButton((btn) =>
			btn.setButtonText(t('btnRefreshStats')).onClick(() => {
				void loadStats();
			}),
		);
		void loadStats();
	}

	private configureStorageCleanupSetting(setting: Setting): void {
		setting.addButton((btn) => {
			btn.setButtonText(t('btnCleanupOrphans'));
			btn.buttonEl.addClass('mod-warning');
			btn.onClick(() => {
				btn.setDisabled(true);
				void (async () => {
					try {
						const result =
							await this.plugin.cleanupOrphanHistories();
						if (
							result.removedDirs === 0 &&
							result.removedIndexEntries === 0
						) {
							new Notice(t('noticeNoOrphansFound'));
						} else {
							new Notice(
								t('noticeOrphansCleaned', {
									dirs: Math.max(
										result.removedDirs,
										result.removedIndexEntries,
									),
								}),
							);
						}
						this.refreshUI();
					} finally {
						btn.setDisabled(false);
					}
				})();
			});
		});
	}

	private formatBytes(bytes: number): string {
		if (bytes < 1024) {
			return `${bytes} B`;
		}
		if (bytes < 1024 * 1024) {
			return `${(bytes / 1024).toFixed(1)} KB`;
		}
		return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
	}

	private renderTrackedPathsSection(containerEl: HTMLElement): void {
		const setting = new Setting(containerEl)
			.setName(t('settingTrackedPathsName'))
			.setDesc(t('settingTrackedPathsDesc'));
		this.configureTrackedPathsSetting(setting);
		this.renderTrackedPathsList(containerEl);
	}

	private configureTrackedPathsSetting(setting: Setting): void {
		let pathInput: TextComponent | null = null;
		let pendingPath = '';

		const addEntry = async () => {
			const rawPath = pathInput ? pathInput.getValue() : pendingPath;
			const normalized = normalizeTrackedEntry(rawPath);
			if (!normalized) {
				return;
			}

			const resolved = resolveVaultItem(this.app, normalized);
			if (
				!resolved ||
				(resolved instanceof TFile &&
					!isSupportedFile(
						resolved,
						this.plugin.settings.enableCanvasSupport,
					))
			) {
				new Notice(t('noticePathNotFound'));
				return;
			}

			const canonicalEntry =
				resolved instanceof TFolder &&
				!normalized.endsWith('/') &&
				normalized !== '/'
					? `${normalized}/`
					: normalized;

			if (!this.plugin.settings.trackedFiles.includes(canonicalEntry)) {
				this.plugin.settings.trackedFiles.push(canonicalEntry);
				if (resolved instanceof TFile) {
					await this.plugin.setPathAutoBackupTracked(
						resolved.path,
						true,
					);
				}
				await this.plugin.saveSettings();
			}

			pendingPath = '';
			pathInput?.setValue('');
			this.refreshUI();
		};

		setting
			.addText((text) => {
				pathInput = text;
				text.setPlaceholder(
					t('settingTrackedPathsPlaceholder'),
				).onChange((value) => {
					pendingPath = value;
				});
				new VaultPathSuggest(
					this.app,
					text.inputEl,
					(selected) => {
						pendingPath = selected;
					},
					() => this.plugin.settings.enableCanvasSupport,
				);
			})
			.addButton((btn) =>
				btn
					.setButtonText(t('btnAddTrackedPath'))
					.setCta()
					.onClick(() => {
						void addEntry();
					}),
			);
	}

	private isTrackedEntryValid(entry: string): boolean {
		const resolved = resolveVaultItem(this.app, entry);
		return (
			resolved !== null &&
			!(
				resolved instanceof TFile &&
				!isSupportedFile(
					resolved,
					this.plugin.settings.enableCanvasSupport,
				)
			)
		);
	}

	private createTrackedEntryLeft(
		parentEl: HTMLElement,
		entry: string,
	): void {
		const leftEl = parentEl.createDiv({ cls: 'mg-tracked-left' });
		const isValid = this.isTrackedEntryValid(entry);

		const statusEl = leftEl.createSpan({
			cls: isValid
				? 'mg-tracked-status-icon mg-status-ok'
				: 'mg-tracked-status-icon mg-status-warn',
		});
		setIcon(statusEl, isValid ? 'check-circle' : 'alert-circle');
		const statusTooltip = isValid
			? t('tooltipAutoBackupConnected')
			: t('tooltipPathNotFound');
		statusEl.setAttribute('title', statusTooltip);
		statusEl.setAttribute('aria-label', statusTooltip);

		leftEl.createSpan({ text: entry, cls: 'mg-tracked-path' });
	}

	private configureTrackedPathListItem(
		setting: Setting,
		entry: string,
	): void {
		setting.settingEl.addClass('mg-tracked-list-row');
		setting.nameEl.empty();
		this.createTrackedEntryLeft(setting.nameEl, entry);

		setting.addButton((btn) =>
			btn
				.setButtonText(t('btnTestTrackedPath'))
				.onClick(() => {
					void this.testTrackedPath(entry);
				}),
		);
	}

	private renderTrackedPathsList(containerEl: HTMLElement): HTMLElement {
		const listEl = containerEl.createDiv({ cls: 'mg-tracked-list' });
		if (this.plugin.settings.trackedFiles.length === 0) {
			listEl.createDiv({
				text: t('settingTrackedPathsEmpty'),
				cls: 'mg-tracked-empty',
			});
			return listEl;
		}

		for (const entry of this.plugin.settings.trackedFiles) {
			const itemEl = listEl.createDiv({ cls: 'mg-tracked-item' });
			this.createTrackedEntryLeft(itemEl, entry);

			const actionsEl = itemEl.createDiv({ cls: 'mg-tracked-actions' });

			const testBtn = actionsEl.createEl('button', {
				text: t('btnTestTrackedPath'),
				cls: 'mg-btn-action',
			});
			testBtn.type = 'button';
			testBtn.addEventListener('click', () => {
				void this.testTrackedPath(entry);
			});

			const removeBtn = actionsEl.createEl('button', {
				text: t('btnRemoveTrackedPath'),
				cls: 'mg-btn-action',
			});
			removeBtn.type = 'button';
			removeBtn.addEventListener('click', () => {
				void this.removeTrackedPath(entry);
			});
		}

		return listEl;
	}

	private async testTrackedPath(entry: string): Promise<void> {
		const result = await this.plugin.testTrackedPath(entry);
		if (result.ok) {
			new Notice(t('noticeTestSuccess', { path: entry }));
		} else if (result.reason === 'storage') {
			new Notice(t('noticeTestStorageError'));
		} else {
			new Notice(t('noticePathNotFound'));
		}
		this.refreshUI();
	}

	private async removeTrackedPath(entry: string): Promise<void> {
		this.plugin.settings.trackedFiles =
			this.plugin.settings.trackedFiles.filter((item) => item !== entry);
		if (isSupportedPath(entry, true)) {
			await this.plugin.setPathAutoBackupTracked(entry, false);
		}
		await this.plugin.saveSettings();
		this.refreshUI();
	}
}
