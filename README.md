English | [Türkçe (Tam Dokümantasyon)](https://github.com/senteze/metin-giti/blob/master/README.tr.md)

<details>
<summary><b>🇹🇷 Türkçe Özet & Hızlı Başlangıç (Okumak için tıklayın)</b></summary>

### Metin Giti Nedir?
Git kurmadan, notlarınızın geçmişini tek tıkla güvenle saklayın. **Metin Giti**, Obsidian'daki her Markdown notu için sade bir sürüm geçmişi tutar: kaydet, eski sürümlere göz at, farkları gör, istediğin zaman geri dön. `commit`, `branch`, `merge` gibi kavramlar yok.

### Neler Sunar?
- **Tek tıkla kayıt:** **Hızlı Sürüm Kaydet** ile anında kayıt alın ya da isim ve açıklama yazarak **Sürüm Kaydet** deyin (`Enter` / `Ctrl+Enter` ile hızlı onay). Dosya gezgininde nota sağ tıklayarak da erişebilirsiniz.
- **Zaman çizelgesi:** Dar panele uyumlu, arama ve **Tümü / Manuel** filtreli yan panelde notunuzun tüm geçmişi; tek tıkla karşılaştırın, geri yükleyin, düzenleyin, oto-yedeği kalıcı sürüme dönüştürün veya dışa aktarın.
- **Bölüm bazlı fark:** İki sürümü başlık başlık karşılaştırın, sadece işinize yarayan bölümü geri alın.
- **Akıllı otomatik kayıt:** Varsayılan olarak kapalıdır. Açtığınızda bir nota ilk girişte başlangıç kaydı için size sorar; oto-kayıtlar belli bir sayıya (varsayılan 10) ulaşınca nazikçe hatırlatır. Klasör ve dosya taşımalarında takip kopmaz.
- **Temiz kasa & bakım:** Yüzlerce küçük dosya biriktirmez. Manuel kayıt aldığınızda oto-kayıtlar tek bir `auto-archive.md` dosyasında toplanır (not başına en fazla 30 oto-yedek), eski manuel kayıtlar da düzenli biçimde arşivlenir. **Ayarlar → Depolama ve bakım** altından toplam boyutu görüp silinmiş notlardan kalan sahipsiz geçmişleri temizleyebilirsiniz.
- **Özelleştirilebilir dosya gezgini rozetleri:** Hangi notta kaç sürüm olduğunu gösterir; rozete tekrar tıklayınca sağ panel kapanır. **Ayarlar → Görünüm** altından kök notlar, klasör içi notlar, tek kayıtlı (`1`) rozetler ve klasör kalkanı için görünürlüğü dilediğiniz gibi ayarlayabilirsiniz.

### Hızlı Kurulum
1. Obsidian'da **Ayarlar → Topluluk eklentileri → Göz at** yolunu izleyin.
2. **Metin Giti** yazıp arayın, **Yükle** ve ardından **Etkinleştir** butonuna tıklayın.

### Geri Bildirim & İletişim (Türkçe veya İngilizce)
- **Hata Bildirimi:** [Yeni Hata Bildirimi Aç](https://github.com/senteze/metin-giti/issues/new?template=bug_report.md)
- **Özellik Önerisi:** [Yeni Özellik Öner](https://github.com/senteze/metin-giti/issues/new?template=feature_request.md)
- **Sorular & Tartışmalar:** [GitHub Discussions](https://github.com/senteze/metin-giti/discussions)

</details>

# Metin Giti

**Version history for your Obsidian notes, without installing Git.** Save a note's state with one click, see what changed, and go back whenever you like. No `commit`, `branch` or `merge` to learn.

## What you get

### Save versions your way
- **Quick Save** takes a snapshot instantly (ribbon icon, command palette, or file explorer right-click menu).
- **Save Version** lets you add a name and a short description, with `Enter` / `Ctrl+Enter` keyboard submit shortcuts.
- Pick how versions are named (`v1, v2, v3...` or date and time). Your last choice is remembered for future notes, and same-minute saves automatically avoid duplicate labels.

### A timeline for every note
- A compact, narrow-sidebar-friendly timeline lists every saved version, newest first, with built-in **search** and **All / Manual** filtering.
- **Edit** any manual version's name and description later, or **promote** an auto-backup into a permanent manual version with one click.
- **Restore** with one click. If your current note has unsaved changes, a safety copy is taken first.
- **Export** any version as a separate `.md` file next to your note, or **Delete** individual versions safely.

### See exactly what changed
- Compare two versions (or an old one against the current note) heading by heading, side by side or in a single column.
- Word-level highlights make edits easy to spot.
- Only need one paragraph from the past? Use **Copy Snippet** or **Apply to Current File**.

### Auto-save that stays out of your way
- **Off by default**, so it won't touch your vault until you ask for it.
- When it's on and you open a note that has no history yet, Metin Giti asks if you'd like to start tracking it.
- Once auto-saves pile up (10 by default, adjustable in settings), you get a gentle reminder to take a manual save.
- Choose **All files** or **Tracked files only**. Tracking and pending auto-saves follow both notes and folders when you rename or move them.

### A tidy vault
- Auto-saves are written as they happen (safe if Obsidian closes unexpectedly), then packed into a single `auto-archive.md` the next time you save manually (capped at the latest 30 auto-backups per note).
- Your most recent manual saves stay as separate files (5 by default, adjustable). Older ones move to `manual-archive.md`.
- Timeline, compare, restore and export work the same for archived versions.
- View total storage usage and clean up leftover histories from deleted notes under **Settings → Metin Giti → Storage and maintenance**.
- Everything lives in a hidden `.metin-giti/` folder. Your notes and their YAML frontmatter are never modified.

### Small, customizable badges in the file explorer
- A small badge in the top-right of each note shows how many manual versions it has.
- A little history icon means the latest save was automatic; no icon means it was manual.
- Click a badge to open that note's timeline; click the same badge again to close the right sidebar.
- Customize visibility under **Settings → Metin Giti → Appearance**: separate modes for root-level notes (selected-only by default) and notes inside folders (selected/hover/folder-focused by default), plus toggles to hide single-version (`1`) badges, auto-backup-only icons, and folder shield icons.
- Right-click any note in the file explorer to **Show version history**, **Save version…**, or **Quick save version**.
- When you delete one or more notes that have history, you choose in a single prompt whether to **Keep History** or **Delete History**.

### English and Turkish
Follows Obsidian's language automatically, or switch it in **Settings → Metin Giti**.

## Screenshots

| Version Timeline | Side-by-Side Comparison |
| :---: | :---: |
| ![Version Timeline](https://raw.githubusercontent.com/senteze/metin-giti/master/assets/timeline.png) | ![Side-by-Side Diff](https://raw.githubusercontent.com/senteze/metin-giti/master/assets/diff.png) |

## Installation

### Obsidian Community Plugins (Recommended)

1. Open **Settings → Community plugins** in Obsidian.
2. Select **Browse** and search for **Metin Giti**.
3. Select **Install**, then **Enable**.

<details>
<summary><b>Manual Installation & Developer Setup</b></summary>

#### Manual Installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest release.
2. Copy them into `<YourVault>/.obsidian/plugins/metin-giti/`.
3. Open **Settings → Community plugins** in Obsidian and enable **Metin Giti**.

#### Developer Setup

```bash
npm install
npm run build
```

</details>

## Feedback, Bug Reports & Feature Requests

You can reach out in **English or Turkish**:

- **Bug Report:** [Open a Bug Report](https://github.com/senteze/metin-giti/issues/new?template=bug_report.md)
- **Feature Request:** [Request a Feature](https://github.com/senteze/metin-giti/issues/new?template=feature_request.md)
- **Questions & Ideas:** [Join GitHub Discussions](https://github.com/senteze/metin-giti/discussions)

## License

This plugin is licensed under the [0-BSD](LICENSE) license.
