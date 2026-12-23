English | [Türkçe (Tam Dokümantasyon)](https://github.com/senteze/metin-giti/blob/master/README.tr.md)

<div align="center">

# Metin Giti

**Simple, linear version history and auto-backup for your Obsidian notes and Canvas maps — no Git required.**

Save snapshots with one click, inspect word-level differences side by side or directly inside Obsidian Canvas, and restore full files, individual sections, or deleted Canvas cards anytime. Desktop & mobile compatible.

[![Latest Release](https://img.shields.io/github/v/release/senteze/metin-giti?style=flat-square&label=version)](https://github.com/senteze/metin-giti/releases/latest)
[![Obsidian Downloads](https://img.shields.io/badge/dynamic/json?logo=obsidian&color=%237c3aed&label=downloads&query=%24%5B%22metin-giti%22%5D.downloads&url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&style=flat-square)](https://obsidian.md/plugins?id=metin-giti)
[![Mobile Compatible](https://img.shields.io/badge/mobile-iOS%20%26%20Android-2ea043?style=flat-square)](#)
[![License](https://img.shields.io/github/license/senteze/metin-giti?style=flat-square)](LICENSE)

</div>

<p align="center">
  <img src="https://raw.githubusercontent.com/senteze/metin-giti/master/assets/timeline.png" alt="Metin Giti — Version Timeline and File Explorer Badges" width="100%" />
  <br />
  <em>Version timeline sidebar with search, Manual-only filter, collapsible auto-backups, and customizable file explorer badges.</em>
</p>

<details>
<summary><b>🇹🇷 Türkçe Özet & Hızlı Başlangıç (Okumak için tıklayın)</b></summary>

**Metin Giti**, Obsidian'daki her Markdown notu için Git kurmadan sade ve doğrusal bir sürüm geçmişi tutar: kaydet, farkları başlık başlık gör, istediğin zaman geri dön. `commit`, `branch`, `merge` öğrenmene gerek yok.

- **Tek tıkla veya açıklamalı kayıt:** **Hızlı Sürüm Kaydet** ile anında kayıt alın ya da isim ve açıklama ekleyin (`Enter` / `Ctrl+Enter`). Dosya gezgininde sağ tık menüsünden de erişebilirsiniz.
- **Zaman çizelgesi:** Arama, **Tümü / Manuel** filtresi, sürüm düzenleme, otomatik yedeği kalıcı sürüme dönüştürme, dışa aktarma ve tek tıkla geri yükleme.
- **Yan yana bölüm karşılaştırma:** Değişen, eklenen ve silinen bölümleri kelime vurgularıyla görün; yalnızca tek bir bölümü güncel nota geri alın.
- **Obsidian Canvas desteği:** `.canvas` zihin haritalarınızın sürümlerini kaydedin; eklenen, değişen, taşınan ve silinen kartları doğrudan harita üzerinde görün, değişen kartların eski/yeni metnini inceleyip tek tıkla geri alın veya silinen hayalet kartları haritaya geri ekleyin.
- **Temiz ve güvenli depolama:** Tüm geçmiş gizli `.metin-giti/` klasöründe tutulur; notlarınıza ve YAML üst verisine dokunulmaz. **Ayarlar → Depolama ve bakım** altından boyut takibi ve sahipsiz geçmiş temizliği yapabilirsiniz.

Detaylı Türkçe rehber için [README.tr.md](https://github.com/senteze/metin-giti/blob/master/README.tr.md) dosyasına göz atın.

</details>

---

## Side-by-Side Comparison & Partial Restore

Compare any two saved versions — or an older snapshot against your current note — **section by section** in Side-by-Side or Single Column mode. Word-level highlights pinpoint exact edits, and **Copy Snippet** or **Apply to Current File** lets you bring back a single section without overwriting the rest of your note.

<p align="center">
  <img src="https://raw.githubusercontent.com/senteze/metin-giti/master/assets/diff.png" alt="Metin Giti — Side-by-Side Section Comparison" width="100%" />
  <br />
  <em>Heading-by-heading side-by-side diff with word-level highlights and one-click partial section restore.</em>
</p>

---

## Obsidian Canvas Version History & Inline Map Diff

Track `.canvas` files with the same timeline, auto-backup, and hybrid archiving workflow as Markdown notes. When comparing versions of a Canvas, Metin Giti overlays changes **directly on the live map** — no context switch required:

- **Color-coded card highlights:** Added cards in green, modified cards in orange, and optional position-change outlines in purple.
- **Inline word-diff popover:** Select any modified card and click the diff icon in Obsidian's card toolbar to inspect word-level changes and **Revert to old text** for that card alone.
- **Deleted ghost cards:** Removed cards appear as red dashed ghosts in their original position with a one-click **Restore card** button.
- **Docked comparison bar:** Step through every change (`< 1 / 4 >`), toggle position changes, or exit comparison cleanly at any time.

<p align="center">
  <img src="https://raw.githubusercontent.com/senteze/metin-giti/master/assets/canvas-diff.png" alt="Metin Giti — Inline Obsidian Canvas Diff Overlay" width="100%" />
  <br />
  <em>Inline Canvas diff overlay with docked top summary bar, green added cards, orange modified cards, and red dashed ghost cards with one-click restore.</em>
</p>

---

## Key Features

### Effortless Version Saving
- **Quick Save** takes a snapshot immediately via the ribbon icon, command palette, or **right-clicking any note** in the file explorer.
- **Save Version** lets you add a custom name and description (with `Enter` / `Ctrl+Enter` submit shortcuts).
- Choose between sequential numbering (`v1, v2, v3…`) or date/time labels (`DD.MM.YYYY HH:mm`). Your last choice is remembered automatically.
- **Edit** any saved manual version's name and description later, or **promote** an auto-backup into a permanent manual version with one click.

### Smart Timeline Sidebar
- Built for narrow sidebars: compact action buttons, version count pill, built-in **search**, and **All / Manual** filtering.
- **One-click Restore** automatically takes a silent safety backup of your current note if it has unsaved changes.
- **Export** any version as a standalone `.md` or `.canvas` file next to the original, or **Delete** individual versions cleanly.

### Opt-In Auto-Backup
- **Off by default** — Metin Giti never touches your vault until you enable it.
- Choose **All files** or **Tracked files only** (supports both individual notes and folders with autocomplete).
- Tracking, history, and pending backups automatically follow notes and folders when you rename or move them.
- Gentle reminder when standalone auto-backups reach your configured threshold (default: 10).

### Tidy Hybrid Storage & Maintenance
- Auto-backups are written immediately for crash safety, then packed into `auto-archive.md` on the next manual save (capped at the latest **30** auto-backups per note).
- Your most recent manual saves stay as standalone files (default: **5**, configurable); older ones are packed into `manual-archive.md`.
- SHA-256 deduplication skips identical saves automatically.
- Everything lives inside the hidden `.metin-giti/` folder — your notes and YAML frontmatter are **never modified**.
- Check total storage usage and clean up leftover histories from deleted notes under **Settings → Metin Giti → Storage and maintenance**.

### Customizable File Explorer Badges
- Subtle badges show each note's manual version count (plus a small history icon when the latest save is automatic).
- Click a badge to open that note's timeline; click it again to close the sidebar.
- Fine-tune visibility under **Settings → Metin Giti → Appearance** for root-level notes, nested folder notes, single-version (`1`) badges, auto-only icons, and folder shield icons.
- Deleting one or more notes with history opens a single confirmation prompt to **Keep History** or **Delete History**.

### Bilingual (English & Turkish)
Automatically matches your Obsidian language, or switch manually in **Settings → Metin Giti**.

---

## Installation

### Obsidian Community Plugins (Recommended)

1. Open **Settings → Community plugins** in Obsidian.
2. Select **Browse** and search for **Metin Giti**.
3. Select **Install**, then **Enable**.

<details>
<summary><b>Manual Installation & Developer Setup</b></summary>

#### Manual Installation
1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/senteze/metin-giti/releases/latest).
2. Copy them into `<YourVault>/.obsidian/plugins/metin-giti/`.
3. Reload Obsidian and enable **Metin Giti** under **Settings → Community plugins**.

#### Developer Setup
```bash
npm install
npm run build
npm test
npm run test:stress
```

</details>

---

## Feedback & Support

Contributions, bug reports, and feature ideas are welcome in **English or Turkish**:

- **Bug Reports:** [Open a Bug Report](https://github.com/senteze/metin-giti/issues/new?template=bug_report.md)
- **Feature Requests:** [Suggest a Feature](https://github.com/senteze/metin-giti/issues/new?template=feature_request.md)
- **Questions & Ideas:** [Join GitHub Discussions](https://github.com/senteze/metin-giti/discussions)

## License

Licensed under the [0-BSD](LICENSE) license.
