# Metin Giti — Teknik Şartname (SPEC) — v1.1.0

## 1. Proje Tanımı
**Metin Giti**, Obsidian içinde tek bir `.md` dosyası için doğrusal (branch/merge olmayan) sürüm kontrolü ve otomatik yedekleme sağlayan bir topluluk eklentisidir. Kullanıcıların notlarının geçmişini zahmetsizce saklamasını, adlandırılmış manuel sürümler oluşturmasını, sürümleri başlık ve kelime düzeyinde karşılaştırmasını ve isteğe bağlı olarak arka planda sessizce otomatik yedekler almasını amaçlar.

## 2. Dil, Çoklu Dil (i18n) ve Terminoloji
- Eklenti **Türkçe (`tr`) ve İngilizce (`en`)** dil desteği sunar (`src/i18n/tr.ts`, `src/i18n/en.ts`, `src/i18n/index.ts`).
- Varsayılan dil ayarı `'auto'` olup Obsidian'ın aktif yerel ayarından (`moment.locale()`) otomatik çözülür; kullanıcı **Ayarlar → Metin Giti** üzerinden dili Türkçe veya İngilizce olarak sabitleyebilir.
- Kullanıcıya dönük her yeni metin hem `src/i18n/tr.ts` hem de `src/i18n/en.ts` dosyalarına eklenmeli ve `t(...)` üzerinden çağrılmalıdır.
- Arayüz metinleri doğal, sade ve anlaşılır olmalıdır (ör. `"Sürüm Kaydet"`, `"Eski Haline Dön"`, `"Güncel Dosyaya Al"`).
- `commit`, `branch`, `repo`, `checkout`, `merge` gibi teknik Git terimleri kullanıcı arayüzünde **kesinlikle yasaktır**.

## 3. Mimari ve Teknoloji Kısıtları
- **Saf TypeScript** + **Obsidian DOM yardımcıları** (`createEl`, `createDiv`, `createSpan`, `setText`, `setIcon`) kullanılacaktır.
- React, Svelte veya benzeri harici UI kütüphaneleri **kullanılmayacaktır**.
- `innerHTML` ve `outerHTML` kullanımı **kesinlikle yasaktır**.
- Mobil uyumluluk (`isDesktopOnly: false`) için Node `fs` veya Electron'a özgü API'ler yerine Obsidian'ın yerleşik API'leri (`app.vault`, `app.vault.adapter`) kullanılacaktır.

## 4. Depolama Yapısı ve Hibrit Arşivleme
- Tüm veriler kasa (vault) kökünde `.metin-giti/` gizli klasöründe saklanır.
- Tüm dosya okuma, yazma, silme ve klasör oluşturma işlemleri Node `fs` yerine `app.vault.adapter` üzerinden ve `VersionStore` içindeki sıralı kuyruk (`enqueue`) aracılığıyla yapılacaktır.

```text
.metin-giti/
├── index.json
└── history/
    └── <docId>/
        ├── meta.json
        ├── <versionId>.md
        ├── auto-archive.md
        └── manual-archive.md
```

- **Ayrı Snapshot'lar (`<versionId>.md`)**: Yeni kaydedilen sürümler tam metin olarak ayrı `.md` dosyalarına yazılır.
- **Hibrit Otomatik Arşivleme (`auto-archive.md`)**: Otomatik yedekler çökme güvenliği için önce ayrı `<versionId>.md` dosyası olarak yazılır; bir sonraki manuel sürüm kaydında `<!-- MG_START: ... -->` / `<!-- MG_END: ... -->` işaretçileriyle tek bir `auto-archive.md` dosyasında paketlenir ve `meta.json` içinde `archive` (`file`, `offset`, `length`) referansı tutulur.
- **Hibrit Manuel Arşivleme (`manual-archive.md`)**: En son `manualKeepSeparateCount` adet (varsayılan `5`, ayarlardan değiştirilebilir) manuel sürüm ayrı `.md` dosyası olarak kalır; daha eski manuel sürümler `manual-archive.md` dosyasına taşınır.
- Zaman çizelgesi, karşılaştırma (diff), geri yükleme, dışa aktarma ve tekil sürüm silme işlemleri hem ayrı snapshot'lar hem de arşivlenmiş bloklar üzerinde şeffaf biçimde çalışır (`src/storage/archive-pack.ts`).

## 5. Dosya Takibi ve Yaşam Döngüsü
- Notların YAML frontmatter alanına **DOKUNULMAYACAKTIR**.
- `.metin-giti/index.json` içinde `dosyaYolu -> docId` eşleşmesi tutulacaktır.
- Dosya yeniden adlandırma ve silme işlemleri `vault.on('rename')` ve `vault.on('delete')` olayları ile dinlenerek `index.json` ve takip edilen dosya listesi güncel tutulacaktır.
- Geçmişi bulunan bir `.md` dosyası silindiğinde kullanıcıya geçmişi koruma veya tamamen silme seçeneği sunulur (`DeleteHistoryModal`).

## 6. Sürüm Saklama Kuralları
- Sürüm üst verileri (kimlik, tür, etiket, açıklama, tarih, içerik özeti/hash, boyut, varsa `archive` referansı) `.metin-giti/history/<docId>/meta.json` dosyasında tutulur.
- **İsimlendirme Biçimi**: Global varsayılan ve not bazında seçilebilir iki biçim desteklenir: tarih/saat (`date`) veya sıralı (`sequence` — `v1, v2, v3...`).
- **Hash Tekilleştirme:** İçerik hash kontrolü yapılarak son sürümle birebir aynı içeriğe sahip notlar tekrar kaydedilmeyecektir.
- **Otomatik Yedek Sınırı:** Otomatik yedekler dosya başına **son 30** adet ile sınırlı olacaktır; 30'u aşan en eski otomatik yedekler ve ilgili snapshot/arşiv kayıtları temizlenir.
- **Manuel Kayıt Koruması:** Kullanıcının elle kaydettiği sürümler **asla otomatik silinmeyecektir**.

## 7. Otomatik Yedekleme ve İlk Açılış Baseline Onayı
- **Varsayılan Kapalı:** Otomatik yedekleme varsayılan olarak **kapalıdır** (`autoBackupEnabled: false`); kullanıcı açıkça etkinleştirmedikçe arka planda kasa dosyalarına dokunulmaz.
- **İlk Açılış Baseline Onayı:** Otomatik yedekleme açıkken, takip kapsamındaki ve henüz hiç manuel sürümü olmayan bir `.md` notu açıldığında kullanıcıya ilk temel (baseline) manuel sürümü oluşturmak isteyip istemediğini soran onay penceresi (`BaselineConfirmModal`) oturum başına bir kez gösterilir; tekrar ziyaretlerde nazik bir bildirim gösterilir.
- **Takip Modları:** `'all'` (tüm Markdown notları) veya `'tracked-only'` (kullanıcının seçtiği dosya ve klasörler, komut paletinden veya ayarlardan yönetilebilir).
- **Hatırlatma Eşiği:** Ayrı biriken otomatik yedek sayısı `autoBackupNotifyThreshold` (varsayılan `10`) eşiğine ulaştığında kullanıcıya manuel sürüm alması için nazik bir bildirim gösterilir.
- **Geri Yükleme Bastırması:** Eski sürüme dönme işlemi sırasında gereksiz otomatik yedek tetiklenmesini önlemek için kısa süreli bastırma (`suppressAfterRestore`) uygulanır.

## 8. Dosya Gezgini Rozetleri ve Arayüz
- **Dosya Gezgini Rozetleri (`FileExplorerBadges`):** `showExplorerBadges` (varsayılan `true`) açıkken, geçmişi olan notların yanında manuel sürüm sayısını gösteren ve son kaydın otomatik olup olmadığını ayırt eden rozetler ile takip edilen klasörler için takip rozeti gösterilir. Rozete tıklandığında ilgili notun Zaman Çizelgesi paneli açılır/kapatılır.
- **Zaman Çizelgesi (`TimelineView`):** Aktif notun tüm sürümlerini en yeni en üstte olacak şekilde listeler; karşılaştırma, geri yükleme (gerekirse güvenlik yedeğiyle), ayrı `.md` olarak dışa aktarma ve tekil sürüm silme işlemlerini sunar.
- **Karşılaştırma Görünümü (`DiffView`):** İki sürümü veya eski bir sürümü güncel notla başlık başlık, yan yana veya tek sütunda kelime düzeyinde vurgularla karşılaştırır; tek bir bölümü kopyalama veya güncel dosyaya alma olanağı sağlar.

## 9. Stil ve CSS Kuralları
- Tüm CSS sınıfları `.mg-` ön eki alacaktır (ör. `.mg-modal-actions`, `.mg-status-bar`, `.mg-explorer-badge`).
- Sabit renk kodları yerine Obsidian CSS değişkenleri (`var(--background-primary)`, `var(--text-normal)`, `var(--text-muted)`, `var(--background-modifier-border)` vb.) kullanılacaktır.
