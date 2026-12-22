import {
	ItemView,
	Notice,
	TFile,
	WorkspaceLeaf,
	normalizePath,
	setIcon,
	setTooltip,
} from 'obsidian';
import { t } from '../i18n';
import { VersionStore } from '../storage/version-store';
import { VersionMeta } from '../types';
import { formatCompactTimestamp, formatDateTimeLabel } from '../utils/date';
import { isCanvasFile, isSupportedFile } from '../utils/file-type';
import { computeContentHash } from '../utils/hash';
import { CURRENT_SIDE_ID } from './diff-view';
import { DeleteVersionModal } from './delete-version-modal';
import { EditVersionModal } from './edit-version-modal';
import { RestoreConfirmModal } from './restore-confirm-modal';

export const TIMELINE_VIEW_TYPE = 'metin-giti-timeline';

export interface TimelineViewCallbacks {
	onSaveModal: () => Promise<void>;
	onQuickSave: () => Promise<void>;
	onCompareVersion: (
		file: TFile,
		leftId: string,
		rightId: string,
	) => Promise<void>;
	onBeforeRestore: (file: TFile, restoredHash: string) => void;
	onVersionRestored: () => void;
	onVersionDeleted: () => void;
	onVersionUpdated?: () => void;
}

type TimelineSegment =
	| { type: 'manual'; version: VersionMeta }
	| { type: 'auto-group'; key: string; versions: VersionMeta[] };

export class TimelineView extends ItemView {
	private readonly store: VersionStore;
	private readonly callbacks: TimelineViewCallbacks;
	private readonly expandedGroups: Set<string> = new Set();
	private renderToken = 0;
	private isCompareMode = false;
	private selectedCompareIds: string[] = [];
	private selectedFilePath: string | null = null;
	private currentVersions: VersionMeta[] = [];
	private searchQuery = '';
	private filterMode: 'all' | 'manual' = 'all';

	constructor(
		leaf: WorkspaceLeaf,
		store: VersionStore,
		callbacks: TimelineViewCallbacks,
	) {
		super(leaf);
		this.store = store;
		this.callbacks = callbacks;
	}

	getViewType(): string {
		return TIMELINE_VIEW_TYPE;
	}

	getDisplayText(): string {
		return t('timelineDisplayText');
	}

	getIcon(): string {
		return 'history';
	}

	async onOpen(): Promise<void> {
		await this.refresh();
	}

	async onClose(): Promise<void> {
		this.renderToken += 1;
		this.expandedGroups.clear();
		this.isCompareMode = false;
		this.selectedCompareIds = [];
		this.selectedFilePath = null;
		this.currentVersions = [];
		this.searchQuery = '';
		this.filterMode = 'all';
		this.contentEl.empty();
	}

	/**
	 * Re-renders the timeline for the currently active supported file.
	 */
	async refresh(): Promise<void> {
		const token = ++this.renderToken;
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('mg-timeline-root');

		const activeFile = this.getActiveSupportedFile();
		if (!activeFile || activeFile.path !== this.selectedFilePath) {
			this.isCompareMode = false;
			this.selectedCompareIds = [];
			this.searchQuery = '';
			this.filterMode = 'all';
			this.selectedFilePath = activeFile?.path ?? null;
		}

		const countPillEl = this.renderHeader(contentEl, activeFile);

		const bodyEl = contentEl.createDiv({ cls: 'mg-timeline-body' });

		if (!activeFile) {
			this.currentVersions = [];
			this.renderEmptyState(bodyEl, t('timelineEmptyOpenNote'));
			return;
		}

		const history = await this.store.getFileHistory(activeFile);
		if (token !== this.renderToken) {
			return;
		}

		if (!history || history.versions.length === 0) {
			this.currentVersions = [];
			this.renderEmptyState(bodyEl, t('timelineEmptyNoVersions'));
			return;
		}

		this.currentVersions = history.versions;
		if (countPillEl) {
			countPillEl.setText(
				t('timelineVersionCount', { count: history.versions.length }),
			);
			countPillEl.removeClass('mg-hidden');
		}
		if (this.isCompareMode) {
			this.renderCompareBar(bodyEl, activeFile);
		}

		const listContainerEl = bodyEl.createDiv({
			cls: 'mg-timeline-list-wrap',
		});
		const renderFilteredList = () => {
			listContainerEl.empty();
			const filtered = this.getFilteredVersions(this.currentVersions);
			if (filtered.length === 0) {
				this.renderEmptyState(
					listContainerEl,
					t('timelineFilterEmpty'),
				);
				return;
			}
			const segments = this.groupVersions(activeFile.path, filtered);
			const listEl = listContainerEl.createDiv({
				cls: 'mg-timeline-list',
			});
			for (const segment of segments) {
				if (segment.type === 'manual') {
					this.renderManualItem(listEl, activeFile, segment.version);
				} else {
					this.renderAutoGroup(listEl, activeFile, segment);
				}
			}
		};

		this.renderFilterBar(bodyEl, listContainerEl, renderFilteredList);
		renderFilteredList();
	}

	private renderFilterBar(
		bodyEl: HTMLElement,
		beforeEl: HTMLElement,
		onFilterChange: () => void,
	): void {
		const barEl = bodyEl.createDiv({ cls: 'mg-timeline-filter-bar' });
		bodyEl.insertBefore(barEl, beforeEl);

		const searchWrap = barEl.createDiv({ cls: 'mg-timeline-search-wrap' });
		const searchIcon = searchWrap.createSpan({
			cls: 'mg-timeline-search-icon',
		});
		setIcon(searchIcon, 'search');

		const searchInput = searchWrap.createEl('input', {
			type: 'search',
			cls: 'mg-timeline-search-input',
			attr: {
				placeholder: t('timelineSearchPlaceholder'),
				'aria-label': t('timelineSearchPlaceholder'),
			},
		});
		searchInput.value = this.searchQuery;
		searchInput.addEventListener('input', () => {
			this.searchQuery = searchInput.value;
			onFilterChange();
		});

		const pillsEl = barEl.createDiv({ cls: 'mg-timeline-filter-pills' });
		const allBtn = pillsEl.createEl('button', {
			text: t('timelineFilterAll'),
			cls:
				this.filterMode === 'all'
					? 'mg-filter-pill is-active'
					: 'mg-filter-pill',
			attr: { type: 'button' },
		});
		const manualBtn = pillsEl.createEl('button', {
			text: t('timelineFilterManual'),
			cls:
				this.filterMode === 'manual'
					? 'mg-filter-pill is-active'
					: 'mg-filter-pill',
			attr: { type: 'button' },
		});

		const setMode = (mode: 'all' | 'manual') => {
			if (this.filterMode === mode) {
				return;
			}
			this.filterMode = mode;
			allBtn.toggleClass('is-active', mode === 'all');
			manualBtn.toggleClass('is-active', mode === 'manual');
			onFilterChange();
		};

		allBtn.addEventListener('click', () => setMode('all'));
		manualBtn.addEventListener('click', () => setMode('manual'));
	}

	private getFilteredVersions(versions: VersionMeta[]): VersionMeta[] {
		const q = this.searchQuery.trim().toLocaleLowerCase();
		return versions.filter((v) => {
			if (this.filterMode === 'manual' && v.kind !== 'manual') {
				return false;
			}
			if (q.length === 0) {
				return true;
			}
			const labelMatch = v.label.toLocaleLowerCase().includes(q);
			const descMatch = v.description.toLocaleLowerCase().includes(q);
			return labelMatch || descMatch;
		});
	}

	private getActiveSupportedFile(): TFile | null {
		const file = this.app.workspace.getActiveFile();
		if (isSupportedFile(file, this.store.isCanvasSupportEnabled())) {
			return file;
		}
		return null;
	}

	private renderHeader(
		containerEl: HTMLElement,
		activeFile: TFile | null,
	): HTMLElement | null {
		const headerEl = containerEl.createDiv({ cls: 'mg-timeline-header' });

		const titleRow = headerEl.createDiv({ cls: 'mg-timeline-title-row' });
		const fileNameEl = titleRow.createDiv({
			text: activeFile ? activeFile.basename : t('timelineNoActiveNote'),
			cls: 'mg-timeline-filename',
		});
		if (activeFile) {
			fileNameEl.setAttribute('title', activeFile.path);
		}

		const countPillEl = activeFile
			? titleRow.createSpan({
					cls: 'mg-timeline-count-pill mg-hidden',
				})
			: null;

		const actionsEl = headerEl.createDiv({
			cls: 'mg-timeline-top-actions',
		});

		const saveBtn = actionsEl.createEl('button', {
			cls: 'mod-cta mg-timeline-save-btn',
			attr: { type: 'button', 'aria-label': t('cmdSaveVersion') },
		});
		const saveIconEl = saveBtn.createSpan({ cls: 'mg-btn-icon' });
		setIcon(saveIconEl, 'bookmark-plus');
		saveBtn.createSpan({ text: t('btnSave') });
		setTooltip(saveBtn, t('cmdSaveVersion'));
		saveBtn.disabled = !activeFile;
		saveBtn.addEventListener('click', () => {
			void this.callbacks.onSaveModal();
		});

		const quickBtn = actionsEl.createEl('button', {
			cls: 'clickable-icon mg-timeline-icon-btn',
			attr: { type: 'button', 'aria-label': t('btnQuickSave') },
		});
		setIcon(quickBtn, 'zap');
		setTooltip(quickBtn, t('btnQuickSave'));
		quickBtn.disabled = !activeFile;
		quickBtn.addEventListener('click', () => {
			void this.callbacks.onQuickSave();
		});

		const compareLabel = this.isCompareMode
			? t('btnCancelSelection')
			: t('btnCompareTwo');
		const compareModeBtn = actionsEl.createEl('button', {
			cls: this.isCompareMode
				? 'clickable-icon mg-timeline-icon-btn mg-btn-active'
				: 'clickable-icon mg-timeline-icon-btn',
			attr: {
				type: 'button',
				'aria-label': compareLabel,
				'aria-pressed': String(this.isCompareMode),
			},
		});
		setIcon(compareModeBtn, 'columns-2');
		setTooltip(compareModeBtn, compareLabel);
		compareModeBtn.disabled = !activeFile;
		compareModeBtn.addEventListener('click', () => {
			this.isCompareMode = !this.isCompareMode;
			this.selectedCompareIds = [];
			void this.refresh();
		});

		return countPillEl;
	}

	private renderCompareBar(bodyEl: HTMLElement, file: TFile): void {
		const barEl = bodyEl.createDiv({ cls: 'mg-compare-bar' });

		const currentRow = barEl.createEl('label', {
			cls: 'mg-compare-current-option',
		});
		const currentCb = currentRow.createEl('input', {
			type: 'checkbox',
			cls: 'mg-compare-checkbox',
		});
		const isCurrentSelected =
			this.selectedCompareIds.includes(CURRENT_SIDE_ID);
		currentCb.checked = isCurrentSelected;
		currentCb.disabled =
			!isCurrentSelected && this.selectedCompareIds.length >= 2;
		currentCb.addEventListener('change', () => {
			this.toggleCompareSelection(CURRENT_SIDE_ID, currentCb.checked);
		});
		currentRow.createSpan({ text: t('labelCurrentVersion') });

		const footerEl = barEl.createDiv({ cls: 'mg-compare-bar-footer' });
		footerEl.createSpan({
			text: t('labelSelectedCount', {
				count: this.selectedCompareIds.length,
			}),
			cls: 'mg-compare-count',
		});

		const runBtn = footerEl.createEl('button', {
			text: t('btnCompareSelected'),
			cls: 'mod-cta mg-btn-compact',
		});
		runBtn.type = 'button';
		runBtn.disabled = this.selectedCompareIds.length !== 2;
		runBtn.addEventListener('click', () => {
			void this.runTwoVersionCompare(file);
		});
	}

	private toggleCompareSelection(id: string, checked: boolean): void {
		if (checked) {
			if (
				!this.selectedCompareIds.includes(id) &&
				this.selectedCompareIds.length < 2
			) {
				this.selectedCompareIds.push(id);
			}
		} else {
			this.selectedCompareIds = this.selectedCompareIds.filter(
				(item) => item !== id,
			);
		}
		void this.refresh();
	}

	private async runTwoVersionCompare(file: TFile): Promise<void> {
		if (this.selectedCompareIds.length !== 2) {
			return;
		}
		const [firstId, secondId] = this.selectedCompareIds;
		if (!firstId || !secondId) {
			return;
		}

		const getTimestamp = (id: string): number => {
			if (id === CURRENT_SIDE_ID) {
				return Number.POSITIVE_INFINITY;
			}
			const meta = this.currentVersions.find((v) => v.id === id);
			return meta ? new Date(meta.createdAt).getTime() : 0;
		};

		const sorted = [firstId, secondId].sort(
			(a, b) => getTimestamp(b) - getTimestamp(a),
		);
		const newerId = sorted[0] ?? firstId;
		const olderId = sorted[1] ?? secondId;

		this.isCompareMode = false;
		this.selectedCompareIds = [];
		await this.refresh();
		await this.callbacks.onCompareVersion(file, newerId, olderId);
	}

	private renderEmptyState(containerEl: HTMLElement, message: string): void {
		const emptyEl = containerEl.createDiv({ cls: 'mg-timeline-empty' });
		emptyEl.createEl('p', { text: message });
	}

	private groupVersions(
		filePath: string,
		versions: VersionMeta[],
	): TimelineSegment[] {
		const segments: TimelineSegment[] = [];
		let pendingAutos: VersionMeta[] = [];

		const flushAutos = () => {
			if (pendingAutos.length === 0) {
				return;
			}
			const first = pendingAutos[0];
			if (first) {
				segments.push({
					type: 'auto-group',
					key: `${filePath}::${first.id}`,
					versions: pendingAutos,
				});
			}
			pendingAutos = [];
		};

		for (const version of versions) {
			if (version.kind === 'manual') {
				flushAutos();
				segments.push({ type: 'manual', version });
			} else {
				pendingAutos.push(version);
			}
		}
		flushAutos();

		return segments;
	}

	private renderManualItem(
		listEl: HTMLElement,
		file: TFile,
		version: VersionMeta,
	): void {
		const itemEl = listEl.createDiv({
			cls: 'mg-timeline-item mg-timeline-manual',
		});
		itemEl.createDiv({ cls: 'mg-timeline-dot mg-dot-manual' });

		const cardEl = itemEl.createDiv({
			cls: 'mg-version-card mg-version-card-manual',
		});
		this.renderVersionCardContent(cardEl, file, version, false);
	}

	private renderAutoGroup(
		listEl: HTMLElement,
		file: TFile,
		segment: Extract<TimelineSegment, { type: 'auto-group' }>,
	): void {
		const itemEl = listEl.createDiv({
			cls: 'mg-timeline-item mg-timeline-auto-group',
		});
		itemEl.createDiv({ cls: 'mg-timeline-dot mg-dot-auto' });

		const groupEl = itemEl.createDiv({ cls: 'mg-auto-group-container' });
		let isExpanded = this.expandedGroups.has(segment.key);

		const toggleBtn = groupEl.createEl('button', {
			cls: 'mg-auto-group-toggle',
			attr: { type: 'button' },
		});
		setTooltip(toggleBtn, t('tooltipShowAutoBackups'));

		const chevronEl = toggleBtn.createSpan({
			cls: 'mg-auto-group-chevron',
		});
		setIcon(chevronEl, 'chevron-right');

		const labelEl = toggleBtn.createSpan({
			cls: 'mg-auto-group-label',
			text: t('autoBackupGroupLabel', {
				count: segment.versions.length,
			}),
		});
		labelEl.setAttribute('aria-hidden', 'false');

		const cardsContainer = groupEl.createDiv({
			cls: 'mg-auto-group-list',
		});

		const syncState = () => {
			toggleBtn.toggleClass('is-expanded', isExpanded);
			toggleBtn.setAttribute('aria-expanded', String(isExpanded));
			cardsContainer.empty();
			if (!isExpanded) {
				cardsContainer.addClass('mg-hidden');
				return;
			}
			cardsContainer.removeClass('mg-hidden');
			for (const version of segment.versions) {
				const cardEl = cardsContainer.createDiv({
					cls: 'mg-version-card mg-version-card-auto',
				});
				this.renderVersionCardContent(cardEl, file, version, true);
			}
		};

		toggleBtn.addEventListener('click', () => {
			isExpanded = !isExpanded;
			if (isExpanded) {
				this.expandedGroups.add(segment.key);
			} else {
				this.expandedGroups.delete(segment.key);
			}
			syncState();
		});

		syncState();
	}

	private renderVersionCardContent(
		cardEl: HTMLElement,
		file: TFile,
		version: VersionMeta,
		isAuto: boolean,
	): void {
		const isSelected = this.selectedCompareIds.includes(version.id);
		if (this.isCompareMode && isSelected) {
			cardEl.addClass('mg-version-card-selected');
		}

		const topRow = cardEl.createDiv({
			cls: 'mg-version-card-top mg-version-card-clickable',
		});

		const titleGroup = topRow.createDiv({ cls: 'mg-version-title-group' });

		if (this.isCompareMode) {
			const cb = titleGroup.createEl('input', {
				type: 'checkbox',
				cls: 'mg-compare-checkbox',
			});
			cb.checked = isSelected;
			cb.disabled = !isSelected && this.selectedCompareIds.length >= 2;
			cb.addEventListener('click', (evt) => {
				evt.stopPropagation();
			});
			cb.addEventListener('change', () => {
				this.toggleCompareSelection(version.id, cb.checked);
			});
		}

		const titleText = isAuto
			? t('autoBackupCardTitle', { label: version.label })
			: version.label;
		const labelEl = titleGroup.createSpan({
			text: titleText,
			cls: 'mg-version-label',
		});
		labelEl.setAttribute('title', titleText);

		const createdDate = new Date(version.createdAt);
		const fullDateText = formatDateTimeLabel(createdDate);
		if (!version.label.includes(fullDateText)) {
			const dateEl = topRow.createSpan({
				text: formatCompactTimestamp(createdDate),
				cls: 'mg-version-date',
			});
			dateEl.setAttribute('title', fullDateText);
		}

		topRow.addEventListener('click', () => {
			if (this.isCompareMode) {
				if (isSelected || this.selectedCompareIds.length < 2) {
					this.toggleCompareSelection(version.id, !isSelected);
				}
				return;
			}
			void this.callbacks.onCompareVersion(
				file,
				CURRENT_SIDE_ID,
				version.id,
			);
		});

		if (version.description && version.description.trim().length > 0) {
			cardEl.createDiv({
				text: version.description,
				cls: 'mg-version-desc',
			});
		}

		const actionsEl = cardEl.createDiv({ cls: 'mg-version-actions' });
		const primaryGroup = actionsEl.createDiv({
			cls: 'mg-version-actions-primary',
		});

		const compareBtn = primaryGroup.createEl('button', {
			text: t('btnCompare'),
			cls: 'mg-btn-action',
			attr: { type: 'button' },
		});
		setTooltip(compareBtn, t('tooltipCompareWithCurrent'));
		compareBtn.addEventListener('click', () => {
			void this.callbacks.onCompareVersion(
				file,
				CURRENT_SIDE_ID,
				version.id,
			);
		});

		const restoreBtn = primaryGroup.createEl('button', {
			text: t('btnRestoreShort'),
			cls: 'mg-btn-action',
			attr: { type: 'button' },
		});
		setTooltip(restoreBtn, t('tooltipRestoreVersion'));
		restoreBtn.addEventListener('click', () => {
			this.promptRestore(file, version);
		});

		const secondaryGroup = actionsEl.createDiv({
			cls: 'mg-version-actions-secondary',
		});

		if (isAuto) {
			const promoteBtn = secondaryGroup.createEl('button', {
				cls: 'clickable-icon mg-icon-action',
				attr: {
					type: 'button',
					'aria-label': t('tooltipPromoteVersion'),
				},
			});
			setIcon(promoteBtn, 'bookmark-plus');
			setTooltip(promoteBtn, t('tooltipPromoteVersion'));
			promoteBtn.addEventListener('click', () => {
				this.promptEditVersion(file, version, true);
			});
		} else {
			const editBtn = secondaryGroup.createEl('button', {
				cls: 'clickable-icon mg-icon-action',
				attr: {
					type: 'button',
					'aria-label': t('tooltipEditVersion'),
				},
			});
			setIcon(editBtn, 'pencil');
			setTooltip(editBtn, t('tooltipEditVersion'));
			editBtn.addEventListener('click', () => {
				this.promptEditVersion(file, version, false);
			});
		}

		const exportBtn = secondaryGroup.createEl('button', {
			cls: 'clickable-icon mg-icon-action',
			attr: { type: 'button', 'aria-label': t('btnExport') },
		});
		setIcon(exportBtn, 'download');
		setTooltip(exportBtn, t('tooltipExportVersion'));
		exportBtn.addEventListener('click', () => {
			void this.exportVersion(file, version);
		});

		const deleteBtn = secondaryGroup.createEl('button', {
			cls: 'clickable-icon mg-icon-action mg-icon-action-danger',
			attr: { type: 'button', 'aria-label': t('btnDelete') },
		});
		setIcon(deleteBtn, 'trash-2');
		setTooltip(deleteBtn, t('tooltipDeleteVersion'));
		deleteBtn.addEventListener('click', () => {
			this.promptDeleteVersion(file, version);
		});
	}

	private promptEditVersion(
		file: TFile,
		version: VersionMeta,
		promoteToManual: boolean,
	): void {
		new EditVersionModal(
			this.app,
			file,
			version,
			this.store,
			promoteToManual,
			() => {
				void this.refresh();
				this.callbacks.onVersionUpdated?.();
			},
		).open();
	}

	private promptDeleteVersion(file: TFile, version: VersionMeta): void {
		new DeleteVersionModal(this.app, version.label, async () => {
			const deleted = await this.store.deleteVersion(
				file.path,
				version.id,
			);
			if (!deleted) {
				return;
			}
			this.selectedCompareIds = this.selectedCompareIds.filter(
				(id) => id !== version.id,
			);
			new Notice(t('noticeVersionDeleted', { label: version.label }));
			await this.refresh();
			this.callbacks.onVersionDeleted();
		}).open();
	}

	private promptRestore(file: TFile, version: VersionMeta): void {
		new RestoreConfirmModal(
			this.app,
			file.basename,
			version,
			async () => {
				const snapshot = await this.store.readVersionContent(
					file,
					version.id,
				);
				if (snapshot === null) {
					new Notice(t('noticeVersionReadError'));
					return;
				}

				const currentContent = await this.app.vault.read(file);
				const alreadySaved = await this.store.hasContentHash(
					file,
					currentContent,
				);
				if (!alreadySaved) {
					await this.store.saveVersion(file, { kind: 'auto' });
				}
				const restoredHash = await computeContentHash(snapshot);
				this.callbacks.onBeforeRestore(file, restoredHash);
				await this.app.vault.modify(file, snapshot);
				this.callbacks.onVersionRestored();
				new Notice(t('noticeRestoredTo', { label: version.label }));
			},
			isCanvasFile(file),
		).open();
	}

	private async exportVersion(
		file: TFile,
		version: VersionMeta,
	): Promise<void> {
		try {
			const snapshot = await this.store.readVersionContent(
				file,
				version.id,
			);
			if (snapshot === null) {
				new Notice(t('noticeVersionReadError'));
				return;
			}

			const targetPath = await this.buildUniqueExportPath(file, version);
			await this.app.vault.create(targetPath, snapshot);
			const fileName = targetPath.split('/').pop() ?? targetPath;
			new Notice(t('noticeExported', { fileName }));
		} catch (error) {
			console.error('Metin Giti export error:', error);
			new Notice(t('noticeExportError'));
		}
	}

	private async buildUniqueExportPath(
		file: TFile,
		version: VersionMeta,
	): Promise<string> {
		const folderPath =
			file.parent && file.parent.path !== '/' ? `${file.parent.path}/` : '';
		const safeSuffix = this.sanitizeFilenamePart(version.label);
		const baseName = `${file.basename}_${safeSuffix}`;
		const extension = file.extension ? `.${file.extension}` : '.md';

		let candidate = normalizePath(`${folderPath}${baseName}${extension}`);
		let counter = 1;
		while (await this.app.vault.adapter.exists(candidate)) {
			candidate = normalizePath(
				`${folderPath}${baseName}_${counter}${extension}`,
			);
			counter += 1;
		}
		return candidate;
	}

	private sanitizeFilenamePart(raw: string): string {
		const cleaned = raw
			.trim()
			.replace(/[\\/:*?"<>|]+/g, '-')
			.replace(/\./g, '-')
			.replace(/\s+/g, '_')
			.replace(/-+/g, '-')
			.replace(/^[-_]+|[-_]+$/g, '');
		return cleaned.length > 0 ? cleaned : 'surum';
	}
}
