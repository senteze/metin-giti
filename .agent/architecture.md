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
│   └── section-diff.ts             # Section-level and word-level diff engine (uses `diff` package)
├── i18n/
│   ├── index.ts                    # Language resolution (auto/tr/en via moment.locale) and `t(key, params)`
│   ├── tr.ts                       # Turkish dictionary (source of truth for TranslationKey)
│   └── en.ts                       # English dictionary (must match all keys in tr.ts)
├── ui/
│   ├── timeline-view.ts            # Right-sidebar ItemView listing versions, restore, export, delete, compare
│   ├── diff-view.ts                # Tab ItemView for side-by-side / inline section diff & cherry-picking blocks
│   ├── file-explorer-badges.ts     # MutationObserver-driven version/tracking badges in Obsidian File Explorer
│   ├── save-version-modal.ts       # Named manual save modal (label, description, per-file naming mode)
│   ├── baseline-confirm-modal.ts   # First-open prompt to create an initial manual baseline when auto-backup is on
│   ├── restore-confirm-modal.ts    # Confirmation modal before restoring a version (with safety snapshot option)
│   ├── delete-version-modal.ts     # Confirmation modal for deleting a single version
│   ├── delete-history-modal.ts     # Prompt when a tracked note is deleted (keep vs. delete history)
│   └── path-suggest.ts             # Vault file/folder autocomplete for tracked-only mode settings
└── utils/
    ├── date.ts                     # Locale-aware date/time formatting helpers
    ├── hash.ts                     # Content hashing (SHA-256 / fallback) and unique ID generation
    └── path.ts                     # Tracked path normalization, matching, and vault item resolution
```

## Key data flows
1. **Manual save**: Ribbon / Command / Modal → `VersionStore.saveVersion(file, { kind: 'manual' })` → writes `<versionId>.md` → packs pending standalone auto-backups into `auto-archive.md` and older manual versions (beyond `manualKeepSeparateCount`) into `manual-archive.md` → updates `meta.json` & summary cache → refreshes `TimelineView` & `FileExplorerBadges`.
2. **Auto-backup**: `vault.on('modify')` → `AutoBackupManager.markDirty(file)` → debounced timer → `VersionStore.saveVersion(file, { kind: 'auto' })` → writes standalone `<versionId>.md`, prunes auto-backups beyond 30 → notifies user when standalone auto count reaches `autoBackupNotifyThreshold`.
3. **First-open baseline prompt**: When `autoBackupEnabled` is `true` and the user opens an eligible Markdown file with 0 manual versions, `MetinGitiPlugin.maybePromptBaselineForActiveFile()` shows `BaselineConfirmModal` once per session (and a gentle notice on revisit).
4. **Restore & diff**: `TimelineView` / `DiffView` reads snapshots via `VersionStore.readVersionContent()` (transparently resolving standalone files or `archive-pack.ts` offsets) and calls `autoBackup.suppressAfterRestore()` before writing back to the note so restore does not trigger a redundant auto-backup.
