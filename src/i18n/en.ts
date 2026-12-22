import type { TranslationKey } from './tr';

export const en: Record<TranslationKey, string> = {
	// Commands & Ribbon
	cmdShowHistory: 'Show Version History',
	cmdSaveVersion: 'Save Version',
	cmdQuickSave: 'Quick Save',
	cmdToggleTracking: 'Toggle version tracking for this file',

	// Notices
	noticeOpenNoteFirst: 'Please open a note first to save a version.',
	noticeQuickSaved: 'Quick version saved: {label}',
	noticeNoChangesQuick: 'No changes, no new version saved',
	noticeUnsupportedFile: 'This file type is not supported.',
	noticeSaveError: 'An error occurred while saving the version.',
	noticeTrackingDisabled: 'Version tracking disabled for "{name}".',
	noticeTrackingEnabled: 'Version tracking enabled for "{name}".',
	noticeHistoryDeleted: 'File version history deleted',
	noticeVersionSaved: 'Version saved.',
	noticeNoChangesSinceLast: 'No changes since the last version.',

	// Settings
	settingLanguageName: 'Dil / Language',
	settingLanguageDesc: 'Choose the display language for the plugin interface.',
	settingLanguageAuto: 'Auto (Obsidian language)',
	settingLanguageTr: 'Türkçe',
	settingLanguageEn: 'English',
	settingCanvasSupportName: 'Canvas file support',
	settingCanvasSupportDesc:
		'Enable version history, auto-backup, and file explorer badges for Obsidian Canvas (.canvas) files.',
	settingAutoBackupName: 'Auto-backup',
	settingAutoBackupDesc:
		'Silently saves a backup in the background when the active note is modified.',
	settingIntervalName: 'Auto-backup wait time (minutes)',
	settingIntervalDesc:
		'Time to wait after the last edit before taking an auto-backup (at least 1 minute).',
	settingAutoNotifyThresholdName: 'Auto-backup notification threshold',
	settingAutoNotifyThresholdDesc:
		'Show a reminder to archive auto-backups with a manual save every time this many standalone auto-backups accumulate.',
	settingManualKeepCountName: 'Recent manual saves kept separately',
	settingManualKeepCountDesc:
		'Keep this many latest manual saves as separate files; older ones are packed into manual-archive.md.',
	settingTrackingModeName: 'Tracking mode',
	settingTrackingModeDesc:
		'Choose whether auto-backup runs for all notes or only the notes you select.',
	settingTrackingAll: 'All files',
	settingTrackingOnly: 'Tracked files only',
	settingNamingFormatName: 'Default / Quick save naming format',
	settingNamingFormatDesc:
		'Label format used for new notes and quick saves. The format you last picked in the save dialog is remembered here automatically.',
	namingOptionDate: 'Date and time (DD.MM.YYYY HH:mm)',
	namingOptionSequence: 'Version number (v1, v2, v3…)',
	settingAppearanceHeading: 'Appearance',
	settingExplorerBadgesName: 'Show version badges in file explorer',
	settingExplorerBadgesDesc:
		'Displays a version count badge next to notes with saved history in the file explorer.',
	settingRootFileBadgesName: 'Badges for root-level (standalone) notes',
	settingRootFileBadgesDesc:
		'Choose when version badges appear next to notes outside any folder.',
	settingFolderFileBadgesName: 'Badges for notes inside folders',
	settingFolderFileBadgesDesc:
		'Choose when version badges appear next to notes nested inside folders.',
	badgeVisibilityActiveOnly: 'Only when note is selected (clicked)',
	badgeVisibilityActiveOrHover: 'Selected, on hover, or folder focused',
	badgeVisibilityFolderFocus: 'Only when folder is focused or note selected',
	badgeVisibilityAlways: 'Always show',
	settingShowFolderShieldName: 'Folder auto-backup shield icon',
	settingShowFolderShieldDesc:
		'Displays a shield icon next to folders covered by auto-backup.',
	settingHideSingleVersionBadgesName: 'Hide single-version (1) badges',
	settingHideSingleVersionBadgesDesc:
		'Hides the file explorer badge on notes that only have 1 manual version to keep the sidebar clean.',
	settingShowAutoOnlyBadgesName: 'Show icon on auto-backup-only notes',
	settingShowAutoOnlyBadgesDesc:
		'Displays a subtle history icon next to notes that only have automatic backups and no manual saves yet.',
	settingTrackedPathsName: 'Tracked files and folders',
	settingTrackedPathsDesc:
		'Add a file path (e.g. Notes/thesis.md) or folder path (e.g. Projects/ or Courses/Mechatronics).',
	settingTrackedPathsPlaceholder: 'e.g. Projects/ or Notes/thesis.md',
	btnAddTrackedPath: 'Add',
	btnRemoveTrackedPath: 'Remove',
	btnTestTrackedPath: 'Test',
	settingTrackedPathsEmpty: 'No tracked files or folders added yet.',
	noticePathNotFound: 'The specified file or folder was not found in the vault',
	noticeTestSuccess: 'Auto-backup connection verified for "{path}".',
	noticeTestStorageError: 'Could not verify storage access.',
	tooltipAutoBackupConnected: 'Auto-backup connected and active',
	tooltipPathNotFound: 'Folder/file not found',
	tooltipFolderAutoBackupActive: 'Auto-backup active',

	// Status bar
	statusAutoBackupOff: 'Auto-backup off',
	statusLastBackupEmpty: 'Last backup: —',
	statusLastBackupTime: 'Last backup: {time}',

	// Save Version Modal
	modalSaveTitle: 'Save Version',
	modalNotePrefix: 'Note: ',
	modalCanvasPrefix: 'Canvas: ',
	modalVersionName: 'Version name',
	modalVersionNameDescSeq:
		'If left blank, "{label}" will be assigned automatically.',
	modalVersionNameDescDate:
		'If left blank, a date and time label ("{label}") will be assigned.',
	modalFileNamingName: 'Automatic name format',
	modalFileNamingDesc:
		'Used when the version name is left blank and for quick saves. "Version number" counts this note\'s manual saves as v1, v2, v3…. Your choice is remembered for next time.',
	modalDescName: 'Description',
	modalDescDesc: 'Optionally describe what changed in this version.',
	modalDescPlaceholder: 'e.g. Reorganized the introduction',
	btnCancel: 'Cancel',
	btnSave: 'Save',

	// Restore Confirm Modal
	modalRestoreTitle: 'Restore',
	modalRestorePrefix: 'Are you sure you want to restore "{name}" to ',
	modalRestoreSuffix: ' ({date})?',
	modalRestoreSafetyNote:
		'For your safety, the current content will be silently backed up first.',
	modalRestoreCanvasLinkedNotesInfo:
		'This only restores the canvas layout and cards; linked note contents have their own separate version history.',
	btnRestore: 'Restore',

	// Delete History Modal
	modalDeleteHistoryTitle: 'Delete Version History?',
	modalDeleteHistorySuffix:
		' was deleted. Permanently delete its {count} saved version(s) as well?',
	modalDeleteHistoryBatchMessage:
		'{fileCount} deleted notes have {versionCount} saved version(s) in total. Permanently delete their version histories as well?',
	btnKeepHistory: 'Keep History',
	btnDeleteHistory: 'Delete History',
	noticeBatchHistoryDeleted: 'Deleted version history for {count} note(s).',

	// Edit / Promote Version Modal
	modalEditVersionTitle: 'Edit Version',
	modalPromoteVersionTitle: 'Promote to Manual Version',
	modalPromoteVersionHint:
		'This auto-backup will be converted into a permanent manual version and will never be auto-pruned.',
	btnPromoteSave: 'Promote to Manual',
	noticeVersionUpdated: 'Version details updated.',
	noticeVersionPromoted: 'Auto-backup promoted to manual version "{label}".',
	noticeVersionUpdateError: 'An error occurred while updating the version.',
	tooltipEditVersion: 'Edit version name and description',
	tooltipPromoteVersion: 'Promote to a permanent manual version',

	// Timeline Search & Filter
	timelineSearchPlaceholder: 'Search versions…',
	timelineFilterAll: 'All',
	timelineFilterManual: 'Manual',
	timelineFilterEmpty: 'No versions match the current search or filter.',

	// Storage & Maintenance Settings
	settingStorageHeading: 'Storage and maintenance',
	settingStorageSummaryName: 'Storage usage',
	settingStorageSummaryLoading: 'Calculating…',
	settingStorageSummaryDesc:
		'{notes} note(s), {versions} version(s) — {size} total',
	settingStorageOrphanSummary:
		' ({orphans} orphan history entry/entries from deleted notes)',
	settingStorageCleanupName: 'Clean up orphan histories',
	settingStorageCleanupDesc:
		'Permanently removes leftover version history folders belonging to notes that no longer exist in the vault.',
	btnCleanupOrphans: 'Clean up',
	btnRefreshStats: 'Refresh',
	noticeOrphansCleaned:
		'Cleanup complete: removed {dirs} orphan history folder(s).',
	noticeNoOrphansFound: 'No orphan histories found to clean up.',

	// File Explorer Context Menu
	menuShowHistory: 'Show version history',
	menuSaveVersion: 'Save version…',
	menuQuickSave: 'Quick save version',

	// Delete Version Modal
	modalDeleteVersionTitle: 'Delete Version',
	modalDeleteVersionMessage:
		'Permanently delete version "{label}"? This action cannot be undone.',
	btnDelete: 'Delete',
	noticeVersionDeleted: 'Version "{label}" deleted.',

	// Timeline View
	timelineDisplayText: 'Version History',
	timelineEmptyOpenNote: 'Open a note to view its version history.',
	timelineEmptyNoVersions: 'No saved versions for this note yet.',
	timelineNoActiveNote: 'No active note',
	btnQuickSave: 'Quick Save',
	btnCompareTwo: 'Compare 2 Versions',
	btnCancelSelection: 'Cancel Selection',
	labelCurrentVersion: 'Current Version',
	labelSelectedCount: 'Selected: {count}/2',
	btnCompareSelected: 'Compare Selected',
	autoBackupGroupLabel: '{count} auto-backups',
	autoBackupCardTitle: 'Auto-backup • {label}',
	btnCompare: 'Compare',
	btnExport: 'Export',
	btnRestoreShort: 'Restore',
	timelineVersionCount: '{count} versions',
	tooltipCompareWithCurrent: 'Compare with the current note',
	tooltipRestoreVersion: 'Restore the note to this version',
	tooltipExportVersion: 'Export this version as a separate note',
	tooltipDeleteVersion: 'Delete this version',
	tooltipShowAutoBackups: 'Show/hide auto-backups',
	noticeVersionReadError: "Could not read the selected version's content.",
	noticeRestoredTo: 'Note restored to "{label}".',
	noticeExported: 'Version exported: {fileName}',
	noticeExportError: 'An error occurred while exporting the version.',
	noticeCanvasCompareNotReady: 'Visual Canvas comparison is coming soon.',

	// Diff View
	diffTabTitle: '{basename} — Compare',
	diffDisplayText: 'Version Comparison',
	diffEmptySelect: 'Select a version from the right sidebar to compare.',
	diffEmptyMissingFile: 'The compared file no longer exists in the vault.',
	diffEmptyReadError: 'Could not read one of the selected versions.',
	diffUnknownVersion: 'Unknown Version',
	diffHeaderTitle:
		'{fileName} — Comparing "{leftLabel}" with "{rightLabel}"',
	diffStatChanged: '{count} changed',
	diffStatRemoved: '{count} removed',
	diffStatAdded: '{count} added',
	diffLayoutSplit: 'Side-by-Side',
	diffLayoutUnified: 'Single Column',
	diffShowUnchanged: 'Show unchanged sections ({count})',
	diffLeftSelectorLabel: 'Left (New / Current):',
	diffRightSelectorLabel: 'Right (Old / Compared):',
	diffSwapLabel: 'Swap',
	diffNoDifferences: 'No differences between the two selected versions.',
	btnCopySnippet: 'Copy Snippet',
	tooltipCopySnippet:
		'Copy this section from "{label}" (right column) to clipboard',
	btnApplySnippet: 'Apply to Current File',
	tooltipApplySnippet:
		'Apply this section from "{label}" (right column) to the current file',
	diffSectionAbsentRight:
		'This section does not exist in the compared version',
	diffSectionAbsentLeft: 'This section does not exist in the left-hand text',
	diffStatusChanged: 'Changed',
	diffStatusRemoved: 'Removed',
	diffStatusAdded: 'Added',
	diffStatusUnchanged: 'Unchanged',
	noticeCopiedSnippet: 'Section content from "{label}" copied to clipboard.',
	noticeCopyError: 'Could not copy section.',
	noticeAppliedSnippet:
		'Section "{title}" from "{label}" applied to current file.',
	noticeApplyError:
		'An error occurred while applying the section to the current file.',

	// Markdown sections
	introSectionTitle: 'Introduction / Untitled Section',

	// File Explorer Badges
	badgeManualCount: '{count} manual version(s)',
	badgeAutoCount: '{count} auto-backup(s)',

	// Badge spotlight hint
	spotlightTitle: 'Lots of badges here',
	spotlightMessage:
		'Quite a few badges have piled up here. You can hide them in settings or show them only when a note is selected.',
	spotlightOpenSettings: 'Open settings',
	spotlightGotIt: 'Got it',
	spotlightClose: 'Close',

	// Baseline Confirm Modal
	modalBaselineTitle: 'Start Version Tracking',
	modalBaselineMessage:
		'"{name}" does not have a baseline version yet. Would you like to start version tracking?',
	btnBaselineNotNow: 'Not Now',
	btnBaselineStart: 'Yes, Start',
	noticeMissingManualBaseline:
		'No manual baseline version saved for "{name}" yet. Please save a manual version first.',
	noticeAutoBackupThresholdReached:
		'{count} auto-backups accumulated. You can take a manual save to archive them.',

	// Canvas Diff Overlay
	canvasOverlayComparing: 'Comparing: {label}',
	canvasOverlayStatMoved: '{count} moved',
	canvasOverlayShowMoved: 'Show position changes',
	canvasOverlayPrevDiff: 'Previous difference',
	canvasOverlayNextDiff: 'Next difference',
	canvasOverlayNavCounter: '{current} / {total}',
	canvasOverlayClose: 'Close',
	canvasOverlayCloseTooltip: 'Close comparison overlay (Esc)',
	canvasOverlayBadgeAdded: '+ Added',
	canvasOverlayBadgeChanged: 'Changed',
	canvasOverlayBadgeChangedTooltip: 'Compare old and new text',
	canvasOverlayBadgeMoved: 'Moved',
	canvasOverlayBadgeRemoved: '- Removed',
	canvasOverlayRevertText: 'Revert to old text',
	canvasOverlayRestoreCard: 'Restore card',
	canvasOverlayPopoverOldLabel: 'Old ({label})',
	canvasOverlayPopoverNewLabel: 'Current ({label})',
	canvasOverlayPopoverEmptyText: '(Empty)',
	canvasOverlayUntitledCard: 'Untitled card',
	canvasOverlayNoDifferences: 'No differences found on this canvas.',
	noticeCanvasOverlayAttachError:
		'Could not attach the inline canvas comparison overlay. Make sure the Canvas tab is open.',
	noticeCanvasCardRestored: 'Card restored to the current Canvas.',
	noticeCanvasCardReverted: 'Card content reverted to the compared version.',
};
