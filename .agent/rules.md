# Metin Giti — Agent Rules

Quick-reference rules for AI agents working in this repository. Follow these without exception alongside [AGENTS.md](../AGENTS.md) and [SPEC.md](../SPEC.md).

## 1. Hard prohibitions
- **No YAML frontmatter edits**: Never read, write, or inject tracking metadata into note frontmatter. Track files only via `.metin-giti/index.json` and `history/<docId>/meta.json`.
- **No `innerHTML` / `outerHTML`**: Build all DOM nodes with Obsidian helpers (`createEl`, `createDiv`, `createSpan`, `setText`, `empty`, `setIcon`). No React, Svelte, or external UI frameworks.
- **No Node `fs` or Electron APIs**: `isDesktopOnly` is `false`. Use `app.vault` and `app.vault.adapter` for all file I/O so mobile (iOS/Android) keeps working.
- **No Git jargon in UI copy**: Never expose `commit`, `branch`, `repo`, `checkout`, or `merge` in user-facing text, labels, notices, or settings.
- **No unsolicited Git writes**: Never run `git commit`, `git merge`, or `git push` unless explicitly instructed by the user.

## 2. Storage & versioning invariants
- Store all data under `.metin-giti/` at the vault root:
  - `.metin-giti/index.json` — `filePath -> docId` mapping.
  - `.metin-giti/history/<docId>/meta.json` — document & version metadata (`DocHistoryMeta`).
  - `.metin-giti/history/<docId>/<versionId>.md` — standalone full-text snapshots.
  - `.metin-giti/history/<docId>/auto-archive.md` — packed auto-backups.
  - `.metin-giti/history/<docId>/manual-archive.md` — packed older manual versions beyond `manualKeepSeparateCount` (default `5`).
- Keep `VersionStore` writes serialized through its internal `enqueue` queue.
- Preserve hash deduplication (skip saving when content hash matches latest version).
- Never auto-delete manual versions; cap auto-backups at the latest 30 per file.
- Default `autoBackupEnabled` is `false`; do not silently back up vault files when disabled.

## 3. UI, styling & i18n
- **CSS**: Prefix all custom classes with `.mg-` and use Obsidian CSS variables (`var(--...)`) rather than hardcoded colors.
- **i18n**: Every user-facing string must exist in **both** `src/i18n/tr.ts` and `src/i18n/en.ts` and be accessed via `t(...)`.
- **Cleanup**: Register all workspace/vault/DOM events and intervals with `this.register*` helpers (or clean them up in `onunload()` / `destroy()`).
- **Keep `src/main.ts` focused**: Delegate storage, diff, backup, and UI logic to dedicated modules (see [architecture.md](architecture.md)).

## 4. Verification before handoff
Run and verify both commands succeed with zero errors before finishing:
```bash
npm run lint
npm run build
```
Check `git status` to confirm no unintended files or commits were created.
