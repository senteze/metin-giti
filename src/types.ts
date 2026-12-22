import type { LanguagePreference } from './i18n';

export type VersionKind = 'manual' | 'auto';

export type TrackingMode = 'all' | 'tracked-only';

export type FileNamingMode = 'date' | 'sequence';

export type ArchiveFileName = 'auto-archive.md' | 'manual-archive.md';

export interface VersionArchiveRef {
	file: ArchiveFileName;
	offset: number;
	length: number;
}

export interface VersionMeta {
	id: string;
	kind: VersionKind;
	label: string;
	description: string;
	createdAt: string;
	hash: string;
	size: number;
	archive?: VersionArchiveRef;
}

export interface DocHistoryMeta {
	docId: string;
	filePath: string;
	namingMode?: FileNamingMode;
	autoBackupTracked?: boolean;
	versions: VersionMeta[];
}

export type IndexMap = Record<string, string>;

export interface SaveVersionOptions {
	kind: VersionKind;
	label?: string;
	description?: string;
	namingMode?: FileNamingMode;
	manualKeepSeparateCount?: number;
}

export interface SaveVersionResult {
	saved: boolean;
	reason?: 'duplicate' | 'unsupported';
	version?: VersionMeta;
	standaloneAutoCount?: number;
}

export interface VersionCountSummary {
	manualCount: number;
	autoCount: number;
	latestKind?: VersionKind;
}

export interface StorageStats {
	totalBytes: number;
	trackedNotes: number;
	totalVersions: number;
	orphanHistoryCount: number;
}

export interface OrphanCleanupResult {
	removedDirs: number;
	removedIndexEntries: number;
}

export interface UpdateVersionMetadataOptions {
	label?: string;
	description?: string;
	promoteToManual?: boolean;
}

export interface MetinGitiSettings {
	language: LanguagePreference;
	enableCanvasSupport: boolean;
	autoBackupEnabled: boolean;
	autoBackupIntervalMinutes: number;
	autoBackupNotifyThreshold: number;
	manualKeepSeparateCount: number;
	trackingMode: TrackingMode;
	trackedFiles: string[];
	namingFormat: FileNamingMode;
	showExplorerBadges: boolean;
	/**
	 * Legacy visibility setting kept for backwards compatibility.
	 */
	explorerBadgeVisibility: ExplorerBadgeVisibility;
	/** Visibility mode for standalone notes outside folders (vault root). */
	rootFileBadgeVisibility: RootBadgeVisibility;
	/** Visibility mode for notes inside folders. */
	folderFileBadgeVisibility: FolderBadgeVisibility;
	/** Show shield icon on folders covered by auto-backup. */
	showFolderShieldBadge: boolean;
	/** Hide the badge when a note only has a single manual save (count === 1). */
	hideSingleVersionBadges: boolean;
	/** Show clock icon badge for notes that only have auto-backups. */
	showAutoOnlyBadges: boolean;
	/** True once the user has closed the one-time "too many badges" hint. */
	badgeSpotlightDismissed: boolean;
}

export type ExplorerBadgeVisibility = 'always' | 'active-or-hover';
export type RootBadgeVisibility = 'active-only' | 'active-or-hover' | 'always';
export type FolderBadgeVisibility =
	| 'active-or-hover'
	| 'folder-focus'
	| 'active-only'
	| 'always';
