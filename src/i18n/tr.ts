export const tr = {
	// Commands & Ribbon
	cmdShowHistory: 'Sürüm Geçmişini Göster',
	cmdSaveVersion: 'Sürüm Kaydet',
	cmdQuickSave: 'Hızlı Sürüm Kaydet',
	cmdToggleTracking: 'Bu dosya için sürüm takibini aç/kapat',

	// Notices
	noticeOpenNoteFirst: 'Sürüm kaydetmek için önce bir not açmalısınız.',
	noticeQuickSaved: 'Hızlı sürüm kaydedildi: {label}',
	noticeNoChangesQuick: 'Değişiklik yok, yeni sürüm alınmadı',
	noticeUnsupportedFile: 'Bu dosya türü desteklenmiyor.',
	noticeSaveError: 'Sürüm kaydedilirken bir hata oluştu.',
	noticeTrackingDisabled: '"{name}" için sürüm takibi kapatıldı.',
	noticeTrackingEnabled: '"{name}" sürüm takibine alındı.',
	noticeHistoryDeleted: 'Dosya sürüm geçmişi silindi',
	noticeVersionSaved: 'Sürüm kaydedildi.',
	noticeNoChangesSinceLast: 'Son sürümden bu yana değişiklik yok.',

	// Settings
	settingLanguageName: 'Dil / Language',
	settingLanguageDesc: 'Eklenti arayüzünün görüntüleneceği dili seçin.',
	settingLanguageAuto: 'Otomatik (Obsidian dili)',
	settingLanguageTr: 'Türkçe',
	settingLanguageEn: 'English',
	settingCanvasSupportName: 'Canvas dosyası desteği',
	settingCanvasSupportDesc:
		'Obsidian Canvas (.canvas) dosyaları için sürüm geçmişi, otomatik yedekleme ve dosya gezgini rozetlerini etkinleştirir.',
	settingAutoBackupName: 'Otomatik yedekleme',
	settingAutoBackupDesc:
		'Etkin notta değişiklik yapıldığında arka planda sessizce yedek alır.',
	settingIntervalName: 'Otomatik yedekleme bekleme süresi (dakika)',
	settingIntervalDesc:
		'Son değişiklikten sonra otomatik yedek alınmadan önce beklenecek süre (en az 1 dakika).',
	settingAutoNotifyThresholdName: 'Oto-kayıt bildirim eşiği',
	settingAutoNotifyThresholdDesc:
		'Bu sayıda tekil otomatik kayıt biriktiğinde manuel kayıtla arşivlemeniz için bildirim gösterilir.',
	settingManualKeepCountName: 'Tekil tutulacak son manuel kayıt sayısı',
	settingManualKeepCountDesc:
		'Son bu kadar manuel kayıt ayrı dosya olarak kalır; daha eskiler manual-archive.md dosyasına taşınır.',
	settingTrackingModeName: 'Takip modu',
	settingTrackingModeDesc:
		'Otomatik yedeklemenin tüm notlar için mi yoksa yalnızca seçtiğiniz notlar için mi çalışacağını belirleyin.',
	settingTrackingAll: 'Tüm dosyalar',
	settingTrackingOnly: 'Sadece takip edilen dosyalar',
	settingNamingFormatName: 'Varsayılan / Hızlı kayıt isimlendirme biçimi',
	settingNamingFormatDesc:
		'Yeni notlarda ve hızlı kayıtta kullanılacak etiket biçimi. Kayıt penceresinde en son seçtiğiniz biçim burada otomatik olarak hatırlanır.',
	namingOptionDate: 'Tarih ve saat (GG.AA.YYYY SS:DD)',
	namingOptionSequence: 'Sıra numarası (v1, v2, v3…)',
	settingAppearanceHeading: 'Görünüm',
	settingExplorerBadgesName: 'Dosya gezgininde sürüm rozetlerini göster',
	settingExplorerBadgesDesc:
		'Sol dosya gezgininde sürüm geçmişi olan notların yanında sürüm sayısı rozetini gösterir.',
	settingRootFileBadgesName: 'Klasör dışındaki (tek) notların rozetleri',
	settingRootFileBadgesDesc:
		'Kasa kökünde duran (klasör içinde olmayan) notların sürüm sayısı rozetinin ne zaman görüneceğini seçin.',
	settingFolderFileBadgesName: 'Klasör içindeki notların rozetleri',
	settingFolderFileBadgesDesc:
		'Klasörlerin altındaki notların sürüm rozetlerinin ne zaman görüneceğini belirleyin.',
	badgeVisibilityActiveOnly: 'Yalnızca nota tıklanınca (seçiliyken)',
	badgeVisibilityActiveOrHover: 'Seçili, üzerine gelince veya klasör odaklı',
	badgeVisibilityFolderFocus: 'Yalnızca klasör seçiliyken / odaklıyken',
	badgeVisibilityAlways: 'Her zaman göster',
	settingShowFolderShieldName: 'Klasörlerde oto-yedek kalkan ikonu',
	settingShowFolderShieldDesc:
		'Otomatik yedekleme kapsamındaki klasörlerin yanında koruma kalkanı ikonunu gösterir.',
	settingHideSingleVersionBadgesName: 'Tek kayıtlı (1) rozetleri gizle',
	settingHideSingleVersionBadgesDesc:
		'Yalnızca 1 manuel kaydı olan notlarda dosya gezgini rozetini gizleyerek görünümü sadeleştirir.',
	settingShowAutoOnlyBadgesName: 'Sadece oto-yedekli notlarda ikon göster',
	settingShowAutoOnlyBadgesDesc:
		'Henüz manuel sürümü olmayan, yalnızca otomatik yedeklenmiş notlarda küçük geçmiş ikonunu gösterir.',
	settingTrackedPathsName: 'Takip edilen dosya ve klasörler',
	settingTrackedPathsDesc:
		'Dosya yolu (örn. Notlar/tez.md) veya klasör yolu (örn. Projeler/ ya da Dersler/Mekatronik) ekleyin.',
	settingTrackedPathsPlaceholder: 'Örn. Projeler/ veya Notlar/tez.md',
	btnAddTrackedPath: 'Ekle',
	btnRemoveTrackedPath: 'Kaldır',
	btnTestTrackedPath: 'Test Et',
	settingTrackedPathsEmpty: 'Henüz takip edilen dosya veya klasör eklenmedi.',
	noticePathNotFound: 'Belirtilen dosya veya klasör kasada bulunamadı',
	noticeTestSuccess: '"{path}" için otomatik yedekleme bağlantısı doğrulandı.',
	noticeTestStorageError: 'Depolama erişimi doğrulanamadı.',
	tooltipAutoBackupConnected: 'Otomatik yedekleme bağlı ve aktif',
	tooltipPathNotFound: 'Klasör/dosya bulunamadı',
	tooltipFolderAutoBackupActive: 'Otomatik yedekleme aktif',

	// Status bar
	statusAutoBackupOff: 'Oto-yedek kapalı',
	statusLastBackupEmpty: 'Son yedek: —',
	statusLastBackupTime: 'Son yedek: {time}',

	// Save Version Modal
	modalSaveTitle: 'Sürüm Kaydet',
	modalNotePrefix: 'Not: ',
	modalCanvasPrefix: 'Canvas: ',
	modalVersionName: 'Sürüm adı',
	modalVersionNameDescSeq:
		'Boş bırakırsanız otomatik olarak "{label}" atanır.',
	modalVersionNameDescDate:
		'Boş bırakırsanız tarih ve saat etiketi ("{label}") atanır.',
	modalFileNamingName: 'Otomatik ad biçimi',
	modalFileNamingDesc:
		'Sürüm adı boş bırakılırsa ve hızlı kayıtta kullanılır. "Sıra numarası" bu notun manuel kayıtlarını v1, v2, v3… diye sayar. Seçiminiz sonraki kayıtlar için hatırlanır.',
	modalDescName: 'Açıklama',
	modalDescDesc:
		'İsteğe bağlı olarak bu sürümde neler değiştiğini yazın.',
	modalDescPlaceholder: 'Örn. Giriş bölümü yeniden düzenlendi',
	btnCancel: 'İptal',
	btnSave: 'Kaydet',

	// Restore Confirm Modal
	modalRestoreTitle: 'Eski Haline Dön',
	modalRestorePrefix: '"{name}" notunu ',
	modalRestoreSuffix:
		' ({date}) sürümüne döndürmek istediğinizden emin misiniz?',
	modalRestoreSafetyNote:
		'Güvenliğiniz için mevcut içerik önce sessizce otomatik yedek olarak kaydedilecektir.',
	modalRestoreCanvasLinkedNotesInfo:
		'Bu işlem yalnızca canvas düzenini ve kartlarını geri yükler; bağlı notların içerikleri kendi ayrı sürüm geçmişlerinden yönetilir.',
	btnRestore: 'Eski Haline Dön',

	// Delete History Modal
	modalDeleteHistoryTitle: 'Sürüm Geçmişi Silinsin mi?',
	modalDeleteHistorySuffix:
		' silindi. Bu dosyaya ait {count} adet kayıtlı sürüm geçmişi de kalıcı olarak silinsin mi?',
	modalDeleteHistoryBatchMessage:
		'{fileCount} adet silinen notun toplam {versionCount} kayıtlı sürümü bulunuyor. Bu notların sürüm geçmişleri de kalıcı olarak silinsin mi?',
	btnKeepHistory: 'Geçmişi Koru',
	btnDeleteHistory: 'Geçmişi de Sil',
	noticeBatchHistoryDeleted: '{count} notun sürüm geçmişi silindi.',

	// Edit / Promote Version Modal
	modalEditVersionTitle: 'Sürümü Düzenle',
	modalPromoteVersionTitle: 'Kalıcı Sürüme Dönüştür',
	modalPromoteVersionHint:
		'Bu otomatik yedek kalıcı bir manuel sürüme dönüştürülecek ve otomatik temizlemeden etkilenmeyecektir.',
	btnPromoteSave: 'Kalıcı Sürüm Yap',
	noticeVersionUpdated: 'Sürüm bilgileri güncellendi.',
	noticeVersionPromoted: 'Otomatik yedek "{label}" olarak kalıcı sürüme dönüştürüldü.',
	noticeVersionUpdateError: 'Sürüm güncellenirken bir hata oluştu.',
	tooltipEditVersion: 'Sürüm adını ve açıklamasını düzenle',
	tooltipPromoteVersion: 'Kalıcı manuel sürüme dönüştür',

	// Timeline Search & Filter
	timelineSearchPlaceholder: 'Sürüm ara…',
	timelineFilterAll: 'Tümü',
	timelineFilterManual: 'Manuel',
	timelineFilterEmpty: 'Arama veya filtreyle eşleşen sürüm bulunamadı.',

	// Storage & Maintenance Settings
	settingStorageHeading: 'Depolama ve bakım',
	settingStorageSummaryName: 'Depolama kullanımı',
	settingStorageSummaryLoading: 'Hesaplanıyor…',
	settingStorageSummaryDesc:
		'{notes} not, {versions} sürüm — toplam {size}',
	settingStorageOrphanSummary:
		' ({orphans} silinmiş nota ait sahipsiz geçmiş var)',
	settingStorageCleanupName: 'Sahipsiz geçmişleri temizle',
	settingStorageCleanupDesc:
		'Kasadan silinmiş notlara ait geride kalan sürüm geçmişi klasörlerini kalıcı olarak siler.',
	btnCleanupOrphans: 'Temizle',
	btnRefreshStats: 'Yenile',
	noticeOrphansCleaned:
		'Temizlik tamamlandı: {dirs} sahipsiz geçmiş klasörü silindi.',
	noticeNoOrphansFound: 'Temizlenecek sahipsiz geçmiş bulunamadı.',

	// File Explorer Context Menu
	menuShowHistory: 'Sürüm geçmişini göster',
	menuSaveVersion: 'Sürüm kaydet…',
	menuQuickSave: 'Hızlı sürüm kaydet',

	// Delete Version Modal
	modalDeleteVersionTitle: 'Sürümü Sil',
	modalDeleteVersionMessage:
		'"{label}" sürümü kalıcı olarak silinsin mi? Bu işlem geri alınamaz.',
	btnDelete: 'Sil',
	noticeVersionDeleted: '"{label}" sürümü silindi.',

	// Timeline View
	timelineDisplayText: 'Sürüm Geçmişi',
	timelineEmptyOpenNote: 'Sürüm geçmişini görmek için bir not açın.',
	timelineEmptyNoVersions: 'Bu not için henüz kayıtlı sürüm yok.',
	timelineNoActiveNote: 'Etkin not yok',
	btnQuickSave: 'Hızlı Kaydet',
	btnCompareTwo: '2 Sürüm Karşılaştır',
	btnCancelSelection: 'Seçimi İptal Et',
	labelCurrentVersion: 'Güncel Hal',
	labelSelectedCount: 'Seçilen: {count}/2',
	btnCompareSelected: 'Seçilenleri Karşılaştır',
	autoBackupGroupLabel: '{count} otomatik yedek',
	autoBackupCardTitle: 'Oto-yedek • {label}',
	btnCompare: 'Karşılaştır',
	btnExport: 'Dışa Aktar',
	btnRestoreShort: 'Geri yükle',
	timelineVersionCount: '{count} sürüm',
	tooltipCompareWithCurrent: 'Güncel hal ile karşılaştır',
	tooltipRestoreVersion: 'Notu bu sürüme geri döndür',
	tooltipExportVersion: 'Bu sürümü ayrı bir not olarak dışa aktar',
	tooltipDeleteVersion: 'Bu sürümü sil',
	tooltipShowAutoBackups: 'Otomatik yedekleri göster/gizle',
	noticeVersionReadError: 'Seçilen sürümün içeriği okunamadı.',
	noticeRestoredTo: 'Not "{label}" sürümüne döndürüldü.',
	noticeExported: 'Sürüm dışa aktarıldı: {fileName}',
	noticeExportError: 'Sürüm dışa aktarılırken bir hata oluştu.',
	noticeCanvasCompareNotReady:
		'Canvas görsel karşılaştırma özelliği yakında eklenecektir.',

	// Diff View
	diffTabTitle: '{basename} — Karşılaştırma',
	diffDisplayText: 'Sürüm Karşılaştırma',
	diffEmptySelect: 'Karşılaştırmak için sağ panelden bir sürüm seçin.',
	diffEmptyMissingFile: 'Karşılaştırılan dosya artık kasada bulunmuyor.',
	diffEmptyReadError: 'Seçilen sürümlerden birinin içeriği okunamadı.',
	diffUnknownVersion: 'Bilinmeyen Sürüm',
	diffHeaderTitle:
		'{fileName} — "{leftLabel}" ile "{rightLabel}" Karşılaştırması',
	diffStatChanged: '{count} değişen',
	diffStatRemoved: '{count} silinen',
	diffStatAdded: '{count} eklenen',
	diffLayoutSplit: 'Yan Yana',
	diffLayoutUnified: 'Tek Sütun',
	diffShowUnchanged: 'Değişmeyen bölümleri göster ({count})',
	diffLeftSelectorLabel: 'Sol (Yeni / Güncel):',
	diffRightSelectorLabel: 'Sağ (Eski / Karşılaştırılan):',
	diffSwapLabel: 'Yer Değiştir',
	diffNoDifferences: 'Seçilen iki sürüm arasında hiçbir fark yok.',
	btnCopySnippet: 'Parçayı Kopyala',
	tooltipCopySnippet:
		'Sağ sütundaki "{label}" sürümünden bu bölümü panoya kopyala',
	btnApplySnippet: 'Güncel Dosyaya Al',
	tooltipApplySnippet:
		'Sağ sütundaki "{label}" sürümünden bu bölümü güncel dosyaya al',
	diffSectionAbsentRight: 'Bu bölüm karşılaştırılan sürümde yok',
	diffSectionAbsentLeft: 'Bu bölüm sol taraftaki metinde yok',
	diffStatusChanged: 'Değişti',
	diffStatusRemoved: 'Silindi',
	diffStatusAdded: 'Eklendi',
	diffStatusUnchanged: 'Değişmedi',
	noticeCopiedSnippet: '"{label}" bölüm içeriği panoya kopyalandı.',
	noticeCopyError: 'Bölüm kopyalanamadı.',
	noticeAppliedSnippet:
		'"{title}" bölümü ("{label}") güncel dosyaya alındı.',
	noticeApplyError: 'Bölüm güncel dosyaya alınırken bir hata oluştu.',

	// Markdown sections
	introSectionTitle: 'Giriş / Başlıksız Bölüm',

	// File Explorer Badges
	badgeManualCount: '{count} manuel sürüm',
	badgeAutoCount: '{count} otomatik yedek',

	// Badge spotlight hint
	spotlightTitle: 'Rozetler kalabalıklaştı',
	spotlightMessage:
		'Burada fazla rozet birikti. İstersen ayarlardan rozetleri gizleyebilir veya yalnızca seçiliyken gösterebilirsin.',
	spotlightOpenSettings: 'Ayarları aç',
	spotlightGotIt: 'Anladım',
	spotlightClose: 'Kapat',

	// Baseline Confirm Modal
	modalBaselineTitle: 'Sürüm Takibini Başlat',
	modalBaselineMessage:
		'"{name}" dosyası için henüz başlangıç kaydı yok. Sürüm takibini başlatmak ister misiniz?',
	btnBaselineNotNow: 'Şimdi Değil',
	btnBaselineStart: 'Evet, Başlat',
	noticeMissingManualBaseline:
		'"{name}" için henüz elle alınmış bir başlangıç sürümü yok. Lütfen önce manuel bir sürüm kaydedin.',
	noticeAutoBackupThresholdReached:
		'{count} otomatik kayıt birikti. İstersen manuel kayıt alıp bunları arşivleyebilirsin.',

	// Canvas Diff Overlay
	canvasOverlayComparing: 'Karşılaştırılan: {label}',
	canvasOverlayStatMoved: '{count} taşınan',
	canvasOverlayShowMoved: 'Konum değişikliklerini göster',
	canvasOverlayPrevDiff: 'Önceki farka git',
	canvasOverlayNextDiff: 'Sonraki farka git',
	canvasOverlayNavCounter: '{current} / {total}',
	canvasOverlayClose: 'Kapat',
	canvasOverlayCloseTooltip: 'Karşılaştırma katmanını kapat (Esc)',
	canvasOverlayBadgeAdded: '+ Eklendi',
	canvasOverlayBadgeChanged: 'Değişti',
	canvasOverlayBadgeChangedTooltip: 'Eski ve yeni metni karşılaştır',
	canvasOverlayBadgeMoved: 'Taşındı',
	canvasOverlayBadgeRemoved: '- Silindi',
	canvasOverlayRevertText: 'Eski metne döndür',
	canvasOverlayRestoreCard: 'Geri Ekle',
	canvasOverlayPopoverOldLabel: 'Eski ({label})',
	canvasOverlayPopoverNewLabel: 'Güncel ({label})',
	canvasOverlayPopoverEmptyText: '(Boş)',
	canvasOverlayUntitledCard: 'Başlıksız kart',
	canvasOverlayNoDifferences: 'Bu haritada fark bulunamadı.',
	noticeCanvasOverlayAttachError:
		'Harita içi karşılaştırma görünümü açılamadı. Lütfen Canvas sekmesinin açık olduğundan emin olun.',
	noticeCanvasCardRestored: 'Kart güncel Canvas dosyasına geri eklendi.',
	noticeCanvasCardReverted: 'Kart içeriği eski sürümdeki haline döndürüldü.',
} as const;

export type TranslationKey = keyof typeof tr;
