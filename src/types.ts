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

export interface MetinGitiSettings {
	language: LanguagePreference;
	autoBackupEnabled: boolean;
	autoBackupIntervalMinutes: number;
	autoBackupNotifyThreshold: number;
	manualKeepSeparateCount: number;
	trackingMode: TrackingMode;
	trackedFiles: string[];
	namingFormat: FileNamingMode;
	showExplorerBadges: boolean;
	/**
	 * Controls badge visibility for notes covered by auto-backup.
	 * `active-or-hover` keeps them hidden until the note is selected,
	 * hovered or its folder is focused.
	 */
	explorerBadgeVisibility: ExplorerBadgeVisibility;
	/** True once the user has closed the one-time "too many badges" hint. */
	badgeSpotlightDismissed: boolean;
}

export type ExplorerBadgeVisibility = 'always' | 'active-or-hover';
