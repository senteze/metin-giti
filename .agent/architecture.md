# Metin Giti — Architecture Map

Compact module map for fast orientation in `src/`.

## Module layout

```text
src/
├── main.ts                         # Plugin lifecycle, commands, ribbon icons, vault/workspace events, baseline prompt
├── settings.ts                     # DEFAULT_SETTINGS and MetinGitiSettingTab (Settings API + legacy fallback)
├── types.ts                        # Shared interfaces (VersionMeta, DocHistoryMeta, MetinGitiSettings, etc.)
├── storage/
│   ├── version-store.ts            # Serialized .metin-giti/ store, hash dedup, hybrid archiving, summary cache
│   └── archive-pack.ts             # Marker-delimited block pack/extract/remove/verify for auto-archive.md & manual-archive.md
├── backup/
│   └── auto-backup.ts              # Debounced per-file auto-backup timers, tracking rules, status bar, restore suppression
├── diff/
│   ├── markdown-sections.ts        # Heading-based Markdown section parser
│   ├── section-diff.ts             # Section-level and word-level Markdown diff engine (uses `diff` package)
│   └── canvas-diff.ts              # JSON Canvas parser, node/edge diff engine, and single-card restoreCanvasNode
├── i18n/
│   ├── index.ts                    # Language resolution (auto/tr/en via moment.locale) and `t(key, params)`
│   ├── tr.ts                       # Turkish dictionary (source of truth for TranslationKey)
│   └── en.ts                       # English dictionary (must match all keys in tr.ts)
├── ui/
│   ├── timeline-view.ts            # Right-sidebar ItemView listing versions, search, manual filter, restore, export, edit, delete, compare
│   ├── timeline-visibility.ts      # Timeline version filtering & visibility helpers
│   ├── diff-view.ts                # Tab ItemView for side-by-side / inline Markdown section diff & cherry-picking blocks
│   ├── canvas-diff-overlay.ts      # Inline Canvas DOM overlay (docked top bar, card borders, .canvas-menu diff button, word-diff popover, ghost cards)
│   ├── canvas-diff-controller.ts   # Orchestrates CanvasDiffOverlay with VersionStore, live refresh, single-card revert, and ghost restore
│   ├── file-explorer-badges.ts     # MutationObserver-driven version/tracking badges in Obsidian File Explorer
│   ├── badge-spotlight-hint.ts     # One-time contextual hint when many explorer badges appear
│   ├── save-version-modal.ts       # Named manual save modal (label, description, per-file naming mode)
│   ├── edit-version-modal.ts       # Edit saved manual version label & description
│   ├── baseline-confirm-modal.ts   # First-open prompt to create an initial manual baseline when auto-backup is on
│   ├── restore-confirm-modal.ts    # Confirmation modal before restoring a version (with safety snapshot option)
│   ├── delete-version-modal.ts     # Confirmation modal for deleting a single version
│   ├── delete-history-modal.ts     # Prompt when a tracked note/canvas is deleted (keep vs. delete history)
│   └── path-suggest.ts             # Vault file/folder autocomplete for tracked-only mode settings
└── utils/
    ├── date.ts                     # Locale-aware date/time formatting helpers
    ├── file-type.ts                # Markdown (.md) and Canvas (.canvas) file/path classification helpers
    ├── hash.ts                     # Content hashing (SHA-256 / fallback) and unique ID generation
    ├── label.ts                    # Sequential / date version label helpers
    ├── path.ts                     # Tracked path normalization, matching, and vault item resolution
    └── spotlight-layout.ts         # Positioning math for badge spotlight hint
```

## Test layout (`tests/`)
- **Unit & integration (`npm test`)**: `tests/*.test.ts` covering `VersionStore`, `archive-pack`, `archive-integrity`, `AutoBackupManager`, `markdown-sections`, `section-diff`, `canvas-core`, `canvas-diff`, `canvas-diff-overlay`, `canvas-diff-controller`, `i18n`, `path`, `hash`, and `ux-helpers`.
- **Stress & performance (`npm run test:stress`)**: `tests/stress/storage-and-diff.stress.test.ts` (large notes up to 500 KB, 500-note vault scaling, 180-save archive integrity) and `tests/stress/canvas-diff.stress.test.ts` (500-node + 700-edge Canvas diff & restore benchmark).

## Key data flows
1. **Manual save**: Ribbon / Command / Modal → `VersionStore.saveVersion(file, { kind: 'manual' })` → writes `<versionId>.md` → packs pending standalone auto-backups into `auto-archive.md` and older manual versions (beyond `manualKeepSeparateCount`) into `manual-archive.md` → updates `meta.json` & summary cache → refreshes `TimelineView` & `FileExplorerBadges`. Works identically for `.md` and `.canvas` files.
2. **Auto-backup**: `vault.on('modify')` → `AutoBackupManager.markDirty(file)` → debounced timer → `VersionStore.saveVersion(file, { kind: 'auto' })` → writes standalone `<versionId>.md`, prunes auto-backups beyond 30 → notifies user when standalone auto count reaches `autoBackupNotifyThreshold`.
3. **First-open baseline prompt**: When `autoBackupEnabled` is `true` and the user opens an eligible Markdown or Canvas file with 0 manual versions, `MetinGitiPlugin.maybePromptBaselineForActiveFile()` shows `BaselineConfirmModal` once per session (and a gentle notice on revisit).
4. **Restore & diff**:
   - **Markdown**: `TimelineView` / `DiffView` reads snapshots via `VersionStore.readVersionContent()` (transparently resolving standalone files or `archive-pack.ts` offsets) and calls `autoBackup.suppressAfterRestore()` before writing back to the note so restore does not trigger a redundant auto-backup.
   - **Obsidian Canvas**: `TimelineView` delegates comparison to `CanvasDiffController.openComparison()`, which attaches `CanvasDiffOverlay` directly on the open Canvas tab (color-coded borders, `.canvas-menu` word-diff popover with single-card revert, and red dashed ghost cards with one-click restore). Single-card revert/restore takes a silent safety backup if unsaved, suppresses auto-backup, writes via `vault.modify()`, and refreshes the overlay live.
