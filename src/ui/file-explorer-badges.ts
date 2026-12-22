import { App, TFile, setIcon } from 'obsidian';
import { t } from '../i18n';
import { VersionStore } from '../storage/version-store';
import {
	FolderBadgeVisibility,
	RootBadgeVisibility,
	TrackingMode,
	VersionCountSummary,
} from '../types';
import { isSupportedFile, isSupportedPath } from '../utils/file-type';
import { isFolderTracked } from '../utils/path';
import { isTimelineVisible } from './timeline-visibility';

export const BADGE_CLASS = 'mg-explorer-badge';
export const QUIET_BADGE_CLASS = 'mg-explorer-badge-quiet';
export const ACTIVE_ONLY_BADGE_CLASS = 'mg-explorer-badge-active-only';
export const FOLDER_FOCUS_BADGE_CLASS = 'mg-explorer-badge-folder-focus';
const ACTIVE_BADGE_CLASS = 'mg-explorer-badge-active';
const AUTO_ONLY_CLASS = 'mg-explorer-badge-auto-only';
const FOLDER_BADGE_CLASS = 'mg-folder-auto-badge';
const FOLDER_FOCUSED_CLASS = 'mg-folder-focused';
const OBSERVER_DEBOUNCE_MS = 120;

export interface FileExplorerBadgesConfig {
	enabled: boolean;
	enableCanvasSupport: boolean;
	rootVisibility: RootBadgeVisibility;
	folderVisibility: FolderBadgeVisibility;
	showFolderShield: boolean;
	hideSingleVersion: boolean;
	showAutoOnly: boolean;
	autoBackupEnabled: boolean;
	trackingMode: TrackingMode;
	trackedFiles: string[];
}

export class FileExplorerBadges {
	private readonly app: App;
	private readonly store: VersionStore;
	private readonly onBadgeClick: (file: TFile) => void;
	private readonly onAfterRender?: (containers: HTMLElement[]) => void;

	private enabled: boolean;
	private enableCanvasSupport: boolean;
	private rootVisibility: RootBadgeVisibility;
	private folderVisibility: FolderBadgeVisibility;
	private showFolderShield: boolean;
	private hideSingleVersion: boolean;
	private showAutoOnly: boolean;
	private autoBackupEnabled: boolean;
	private trackingMode: TrackingMode;
	private trackedFiles: string[];
	private observers: Map<HTMLElement, MutationObserver> = new Map();
	private clickHandlers: Map<HTMLElement, (evt: MouseEvent) => void> =
		new Map();
	private debounceTimer: number | null = null;

	constructor(
		app: App,
		store: VersionStore,
		config: FileExplorerBadgesConfig,
		onBadgeClick: (file: TFile) => void,
		onAfterRender?: (containers: HTMLElement[]) => void,
	) {
		this.app = app;
		this.store = store;
		this.enabled = config.enabled;
		this.enableCanvasSupport = config.enableCanvasSupport;
		this.rootVisibility = config.rootVisibility;
		this.folderVisibility = config.folderVisibility;
		this.showFolderShield = config.showFolderShield;
		this.hideSingleVersion = config.hideSingleVersion;
		this.showAutoOnly = config.showAutoOnly;
		this.autoBackupEnabled = config.autoBackupEnabled;
		this.trackingMode = config.trackingMode;
		this.trackedFiles = config.trackedFiles;
		this.onBadgeClick = onBadgeClick;
		this.onAfterRender = onAfterRender;
	}

	start(): void {
		this.attachObservers();
		this.renderAllBadges();
	}

	configure(config: FileExplorerBadgesConfig): void {
		this.enabled = config.enabled;
		this.enableCanvasSupport = config.enableCanvasSupport;
		this.rootVisibility = config.rootVisibility;
		this.folderVisibility = config.folderVisibility;
		this.showFolderShield = config.showFolderShield;
		this.hideSingleVersion = config.hideSingleVersion;
		this.showAutoOnly = config.showAutoOnly;
		this.autoBackupEnabled = config.autoBackupEnabled;
		this.trackingMode = config.trackingMode;
		this.trackedFiles = config.trackedFiles;

		if (!this.enabled && !this.autoBackupEnabled) {
			this.clearDebounce();
			this.disconnectObservers();
			this.removeAllBadges();
			return;
		}
		this.attachObservers();
		this.renderAllBadges();
	}

	refresh(): void {
		if (!this.enabled && !this.autoBackupEnabled) {
			return;
		}
		this.attachObservers();
		this.renderAllBadges();
	}

	/**
	 * Debounced variant of {@link refresh} for high-frequency events (resize).
	 */
	requestRefresh(): void {
		if (!this.enabled && !this.autoBackupEnabled) {
			return;
		}
		this.scheduleRefresh();
	}

	destroy(): void {
		this.clearDebounce();
		this.disconnectObservers();
		this.removeAllBadges();
	}

	private attachObservers(): void {
		const containers = this.getExplorerContainers();
		const activeSet = new Set(containers);

		for (const [el, observer] of this.observers.entries()) {
			if (!activeSet.has(el)) {
				observer.disconnect();
				this.observers.delete(el);
				const handler = this.clickHandlers.get(el);
				if (handler) {
					el.removeEventListener('click', handler, true);
					this.clickHandlers.delete(el);
				}
			}
		}

		for (const container of containers) {
			if (this.observers.has(container)) {
				continue;
			}
			const observer = new MutationObserver((mutations) => {
				if (
					(!this.enabled && !this.autoBackupEnabled) ||
					!this.hasRelevantMutation(mutations)
				) {
					return;
				}
				this.scheduleRefresh();
			});
			observer.observe(container, {
				childList: true,
				subtree: true,
			});
			this.observers.set(container, observer);

			const onContainerClick = (evt: MouseEvent) => {
				this.handleContainerClick(container, evt);
			};
			container.addEventListener('click', onContainerClick, true);
			this.clickHandlers.set(container, onContainerClick);
		}
	}

	private handleContainerClick(
		container: HTMLElement,
		evt: MouseEvent,
	): void {
		const target = evt.target;
		if (!(target instanceof HTMLElement)) {
			return;
		}

		const badgeEl = target.closest<HTMLElement>(`.${BADGE_CLASS}`);
		if (badgeEl) {
			evt.stopPropagation();
			evt.preventDefault();
			const titleEl = badgeEl.closest<HTMLElement>(
				'.nav-file-title[data-path]',
			);
			const targetPath = titleEl?.getAttribute('data-path');
			if (targetPath) {
				const abstractFile =
					this.app.vault.getAbstractFileByPath(targetPath);
				if (abstractFile instanceof TFile) {
					this.onBadgeClick(abstractFile);
				}
			}
			return;
		}

		const folderTitle = target.closest<HTMLElement>('.nav-folder-title');
		const clickedFolder = folderTitle?.closest<HTMLElement>('.nav-folder');

		const previousFocused = container.querySelectorAll<HTMLElement>(
			`.${FOLDER_FOCUSED_CLASS}`,
		);
		for (const el of Array.from(previousFocused)) {
			if (el !== clickedFolder) {
				el.removeClass(FOLDER_FOCUSED_CLASS);
			}
		}

		if (clickedFolder) {
			clickedFolder.addClass(FOLDER_FOCUSED_CLASS);
		}
	}

	private hasRelevantMutation(mutations: MutationRecord[]): boolean {
		for (const mutation of mutations) {
			for (const node of Array.from(mutation.addedNodes)) {
				if (
					node.instanceOf(HTMLElement) &&
					!node.hasClass(BADGE_CLASS) &&
					!node.hasClass(FOLDER_BADGE_CLASS)
				) {
					return true;
				}
			}
			for (const node of Array.from(mutation.removedNodes)) {
				if (
					node.instanceOf(HTMLElement) &&
					!node.hasClass(BADGE_CLASS) &&
					!node.hasClass(FOLDER_BADGE_CLASS)
				) {
					return true;
				}
			}
		}
		return false;
	}

	private scheduleRefresh(): void {
		this.clearDebounce();
		this.debounceTimer = window.setTimeout(() => {
			this.debounceTimer = null;
			this.renderAllBadges();
		}, OBSERVER_DEBOUNCE_MS);
	}

	private clearDebounce(): void {
		if (this.debounceTimer !== null) {
			window.clearTimeout(this.debounceTimer);
			this.debounceTimer = null;
		}
	}

	private disconnectObservers(): void {
		for (const observer of this.observers.values()) {
			observer.disconnect();
		}
		this.observers.clear();
		for (const [el, handler] of this.clickHandlers.entries()) {
			el.removeEventListener('click', handler, true);
		}
		this.clickHandlers.clear();
	}

	private getExplorerContainers(): HTMLElement[] {
		const leaves = this.app.workspace.getLeavesOfType('file-explorer');
		const containers: HTMLElement[] = [];
		for (const leaf of leaves) {
			if (leaf.view?.containerEl) {
				containers.push(leaf.view.containerEl);
			}
		}
		return containers;
	}

	private getActiveTimelineFilePath(): string | null {
		if (!isTimelineVisible(this.app)) {
			return null;
		}
		const activeFile = this.app.workspace.getActiveFile();
		if (isSupportedFile(activeFile, this.enableCanvasSupport)) {
			return activeFile.path;
		}
		return null;
	}

	/**
	 * Resolves the visibility CSS class for a note's badge based on whether it
	 * sits at the vault root or inside a folder.
	 */
	private resolveVisibilityMode(
		filePath: string,
	): 'always' | 'active-or-hover' | 'folder-focus' | 'active-only' {
		const isInsideFolder = filePath.includes('/');
		if (!isInsideFolder) {
			return this.rootVisibility;
		}
		return this.folderVisibility;
	}

	private renderAllBadges(): void {
		const activeTimelinePath = this.getActiveTimelineFilePath();
		const containers = this.getExplorerContainers();
		for (const container of containers) {
			const titleEls = container.querySelectorAll<HTMLElement>(
				'.nav-file-title[data-path]',
			);
			for (const titleEl of Array.from(titleEls)) {
				if (this.enabled) {
					this.syncBadgeForElement(titleEl, activeTimelinePath);
				} else {
					titleEl.querySelector(`.${BADGE_CLASS}`)?.remove();
				}
			}

			const folderEls = container.querySelectorAll<HTMLElement>(
				'.nav-folder-title[data-path]',
			);
			for (const folderEl of Array.from(folderEls)) {
				this.syncFolderBadgeForElement(folderEl);
			}
		}

		if (this.enabled && containers.length > 0) {
			this.onAfterRender?.(containers);
		}
	}

	private syncBadgeForElement(
		titleEl: HTMLElement,
		activeTimelinePath: string | null,
	): void {
		const filePath = titleEl.getAttribute('data-path');
		const existing = titleEl.querySelector<HTMLElement>(`.${BADGE_CLASS}`);

		if (!filePath || !isSupportedPath(filePath, this.enableCanvasSupport)) {
			existing?.remove();
			return;
		}

		const summary = this.store.getCachedSummary(filePath);
		if (!summary || (summary.manualCount === 0 && summary.autoCount === 0)) {
			existing?.remove();
			return;
		}

		const isAutoOnly = summary.manualCount === 0;
		if (isAutoOnly && !this.showAutoOnly) {
			existing?.remove();
			return;
		}
		if (
			this.hideSingleVersion &&
			summary.manualCount === 1 &&
			summary.latestKind !== 'auto'
		) {
			existing?.remove();
			return;
		}

		const isLatestAuto = summary.latestKind === 'auto';
		const nextState = `${isLatestAuto ? 'auto' : 'manual'}:${summary.manualCount}`;
		const isActive =
			activeTimelinePath !== null && filePath === activeTimelinePath;
		const visMode = this.resolveVisibilityMode(filePath);
		const isQuiet = visMode === 'active-or-hover';
		const isActiveOnly = visMode === 'active-only';
		const isFolderFocus = visMode === 'folder-focus';
		const tooltip = this.formatTooltip(summary);

		if (existing) {
			if (existing.dataset.mgState !== nextState) {
				this.renderBadgeContent(existing, summary);
			}
			existing.toggleClass(AUTO_ONLY_CLASS, isAutoOnly);
			existing.toggleClass(ACTIVE_BADGE_CLASS, isActive);
			existing.toggleClass(QUIET_BADGE_CLASS, isQuiet);
			existing.toggleClass(ACTIVE_ONLY_BADGE_CLASS, isActiveOnly);
			existing.toggleClass(FOLDER_FOCUS_BADGE_CLASS, isFolderFocus);
			if (existing.getAttribute('title') !== tooltip) {
				existing.setAttribute('title', tooltip);
				existing.setAttribute('aria-label', tooltip);
			}
			return;
		}

		const badgeEl = titleEl.createSpan({
			cls: isAutoOnly ? `${BADGE_CLASS} ${AUTO_ONLY_CLASS}` : BADGE_CLASS,
		});
		this.renderBadgeContent(badgeEl, summary);
		badgeEl.toggleClass(ACTIVE_BADGE_CLASS, isActive);
		badgeEl.toggleClass(QUIET_BADGE_CLASS, isQuiet);
		badgeEl.toggleClass(ACTIVE_ONLY_BADGE_CLASS, isActiveOnly);
		badgeEl.toggleClass(FOLDER_FOCUS_BADGE_CLASS, isFolderFocus);
		badgeEl.setAttribute('title', tooltip);
		badgeEl.setAttribute('aria-label', tooltip);
	}

	private renderBadgeContent(
		badgeEl: HTMLElement,
		summary: VersionCountSummary,
	): void {
		const isLatestAuto = summary.latestKind === 'auto';
		badgeEl.empty();
		badgeEl.dataset.mgState = `${isLatestAuto ? 'auto' : 'manual'}:${summary.manualCount}`;

		if (isLatestAuto) {
			const iconEl = badgeEl.createSpan({
				cls: 'mg-explorer-badge-icon',
			});
			setIcon(iconEl, 'history');
		}

		if (summary.manualCount > 0) {
			badgeEl.createSpan({
				cls: 'mg-explorer-badge-count',
				text: String(summary.manualCount),
			});
		}
	}

	private syncFolderBadgeForElement(folderEl: HTMLElement): void {
		const folderPath = folderEl.getAttribute('data-path');
		const existing = folderEl.querySelector<HTMLElement>(
			`.${FOLDER_BADGE_CLASS}`,
		);

		const isCovered =
			this.autoBackupEnabled &&
			this.showFolderShield &&
			Boolean(folderPath) &&
			folderPath !== '/' &&
			!folderPath?.startsWith('.metin-giti') &&
			(this.trackingMode === 'all' ||
				isFolderTracked(folderPath ?? '', this.trackedFiles));

		if (!isCovered) {
			existing?.remove();
			return;
		}

		const tooltip = t('tooltipFolderAutoBackupActive');
		if (existing) {
			if (existing.getAttribute('title') !== tooltip) {
				existing.setAttribute('title', tooltip);
				existing.setAttribute('aria-label', tooltip);
			}
			return;
		}

		const badgeEl = folderEl.createSpan({ cls: FOLDER_BADGE_CLASS });
		setIcon(badgeEl, 'shield-check');
		badgeEl.setAttribute('title', tooltip);
		badgeEl.setAttribute('aria-label', tooltip);
	}

	private formatTooltip(summary: VersionCountSummary): string {
		const parts: string[] = [];
		if (summary.manualCount > 0) {
			parts.push(
				t('badgeManualCount', { count: summary.manualCount }),
			);
		}
		if (summary.autoCount > 0) {
			parts.push(t('badgeAutoCount', { count: summary.autoCount }));
		}
		return parts.join(', ');
	}

	private removeAllBadges(): void {
		for (const container of this.getExplorerContainers()) {
			const fileBadges = container.querySelectorAll(`.${BADGE_CLASS}`);
			for (const badge of Array.from(fileBadges)) {
				badge.remove();
			}
			const folderBadges = container.querySelectorAll(
				`.${FOLDER_BADGE_CLASS}`,
			);
			for (const badge of Array.from(folderBadges)) {
				badge.remove();
			}
			const focusedFolders = container.querySelectorAll<HTMLElement>(
				`.${FOLDER_FOCUSED_CLASS}`,
			);
			for (const folder of Array.from(focusedFolders)) {
				folder.removeClass(FOLDER_FOCUSED_CLASS);
			}
		}
	}
}
