[English](https://github.com/senteze/metin-giti/blob/master/README.md) | **Türkçe**

<div align="center">

# Metin Giti

**Git kurmadan, Obsidian notlarınız ve Canvas zihin haritalarınız için sade, doğrusal sürüm geçmişi ve otomatik yedekleme.**

Tek tıkla sürüm kaydedin, değişiklikleri yan yana kelime vurgularıyla veya doğrudan Obsidian Canvas haritası üzerinde inceleyin; istediğiniz zaman tüm dosyayı, tek bir bölümü ya da silinen bir Canvas kartını geri yükleyin. Masaüstü ve mobil uyumlu.

[![Son Sürüm](https://img.shields.io/github/v/release/senteze/metin-giti?style=flat-square&label=s%C3%BCr%C3%BCm)](https://github.com/senteze/metin-giti/releases/latest)
[![Obsidian İndirmeleri](https://img.shields.io/badge/dynamic/json?logo=obsidian&color=%237c3aed&label=indirme&query=%24%5B%22metin-giti%22%5D.downloads&url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&style=flat-square)](https://obsidian.md/plugins?id=metin-giti)
[![Mobil Uyumlu](https://img.shields.io/badge/mobil-iOS%20%26%20Android-2ea043?style=flat-square)](#)
[![Lisans](https://img.shields.io/github/license/senteze/metin-giti?style=flat-square)](LICENSE)

</div>

<p align="center">
  <img src="https://raw.githubusercontent.com/senteze/metin-giti/master/assets/timeline.png" alt="Metin Giti — Sürüm Zaman Çizelgesi ve Dosya Gezgini Rozetleri" width="100%" />
  <br />
  <em>Arama, sadece manuel filtresi, açılır-kapanır otomatik yedekler ve özelleştirilebilir dosya gezgini rozetleriyle zaman çizelgesi.</em>
</p>

---

## Yan Yana Karşılaştırma ve Bölüm Bazlı Geri Alma

İki kayıtlı sürümü — ya da eski bir sürümü güncel notunuzla — **başlık başlık**, Yan Yana veya Tek Sütun görünümünde karşılaştırın. Kelime düzeyindeki vurgular değişen yerleri anında gösterir; **Parçayı Kopyala** veya **Güncel Dosyaya Al** ile notun geri kalanına dokunmadan yalnızca tek bir bölümü geri alabilirsiniz.

<p align="center">
  <img src="https://raw.githubusercontent.com/senteze/metin-giti/master/assets/diff.png" alt="Metin Giti — Yan Yana Bölüm Karşılaştırma" width="100%" />
  <br />
  <em>Başlık bazlı yan yana fark görünümü, kelime vurguları ve tek tıkla bölüm geri yükleme.</em>
</p>

---

## Obsidian Canvas Sürüm Geçmişi ve Harita İçi Karşılaştırma

`.canvas` dosyalarınızı Markdown notlarınızla aynı zaman çizelgesi, otomatik yedekleme ve hibrit arşivleme akışıyla takip edin. Bir Canvas sürümünü karşılaştırdığınızda Metin Giti farkları **doğrudan canlı harita üzerinde** gösterir — ayrı bir ekrana geçmenize gerek kalmaz:

- **Renk kodlu kart vurguları:** Yeni eklenen kartlar yeşil, içeriği değişen kartlar turuncu, isteğe bağlı olarak konumu değişen kartlar mor çerçeveyle vurgulanır.
- **Kart içi kelime farkı penceresi:** Değişen bir karta tıklayıp Obsidian'ın kart araç çubuğundaki fark ikonunu seçerek eski/yeni metni kelime vurgularıyla inceleyin ve yalnızca o kartı **Eski metne döndür** ile geri alın.
- **Silinen hayalet kartlar:** Kaldırılan kartlar eski konumlarında kırmızı kesikli hayalet kart olarak görünür ve tek tıkla **Geri Ekle** butonuyla haritaya geri alınabilir.
- **Üste sabitlenen karşılaştırma çubuğu:** Değişiklikler arasında sırayla gezinin (`< 1 / 4 >`), konum değişikliklerini açıp kapatın veya tek tıkla karşılaştırmadan çıkın.

<p align="center">
  <img src="https://raw.githubusercontent.com/senteze/metin-giti/master/assets/canvas-diff.png" alt="Metin Giti — Obsidian Canvas Harita İçi Karşılaştırma" width="100%" />
  <br />
  <em>Üste sabitlenen özet çubuğu, yeşil eklenen kartlar, turuncu değişen kartlar ve tek tıkla geri eklenebilen kırmızı hayalet kartlarla harita içi Canvas karşılaştırması.</em>
</p>

---

## Öne Çıkan Özellikler

### Sürümleri İstediğiniz Gibi Kaydedin
- **Hızlı Sürüm Kaydet** ile sol şeritten, komut paletinden veya dosya gezgininde **nota sağ tıklayarak** anında kayıt alın.
- **Sürüm Kaydet** ile özel isim ve açıklama ekleyin (`Enter` / `Ctrl+Enter` klavye kısayollarıyla hızlı onay).
- Sıra numarası (`v1, v2, v3…`) veya tarih/saat (`GG.AA.YYYY SS:DD`) biçimini seçin; son seçiminiz sonraki kayıtlar için otomatik hatırlanır.
- Kayıtlı manuel sürümlerin adını ve açıklamasını sonradan **Düzenle**yin ya da önemli bir otomatik yedeği tek tıkla **kalıcı manuel sürüme dönüştürün**.

### Akıllı Zaman Çizelgesi
- Dar yan panellere tam uyumlu kompakt tasarım, toplam sürüm sayısı etiketi, dahili **arama** kutusu ve **Tümü / Manuel** filtresi.
- Tek tıkla **Eski Haline Dön**: Notunuzda kaydedilmemiş değişiklik varsa önce sessizce bir güvenlik kopyası alınır.
- İstediğiniz sürümü dosyanızın yanına ayrı bir `.md` veya `.canvas` dosyası olarak **Dışa Aktar**ın veya tekil sürümleri güvenle **Sil**in.

### Sizi Rahatsız Etmeyen Otomatik Yedekleme
- **Varsayılan olarak kapalıdır** — siz açmadıkça kasanıza dokunmaz.
- **Tüm dosyalar** veya **Sadece takip edilen dosyalar** modunu seçin (otomatik tamamlamalı dosya ve klasör desteği).
- Notları veya klasörleri yeniden adlandırdığınızda ya da taşıdığınızda sürüm geçmişi ve bekleyen oto-kayıtlar kesintisiz taşınır.
- Tekil oto-kayıtlar belirlediğiniz eşiğe ulaşınca (varsayılan: 10) manuel kayıt almanız için nazikçe hatırlatır.

### Derli Toplu Hibrit Depolama ve Bakım
- Oto-kayıtlar anında yazılır (beklenmedik kapanmalarda veri kaybı olmaz), sonraki manuel kayıtta `auto-archive.md` içine paketlenir (not başına en güncel **30** oto-yedek saklanır).
- En son manuel kayıtlarınız ayrı dosya olarak kalır (varsayılan: **5**, ayarlardan değiştirilebilir); daha eskileri `manual-archive.md` dosyasına taşınır.
- SHA-256 içerik özeti kontrolü sayesinde değişiklik yoksa gereksiz kopya oluşturulmaz.
- Tüm veriler gizli `.metin-giti/` klasöründe tutulur — notlarınıza ve YAML üst verisine **asla dokunulmaz**.
- **Ayarlar → Metin Giti → Depolama ve bakım** altından toplam depolama kullanımını görün ve silinmiş notlardan kalan sahipsiz geçmişleri tek tıkla temizleyin.

### Özelleştirilebilir Dosya Gezgini Rozetleri
- Her notun yanındaki küçük rozet manuel sürüm sayısını gösterir (son kayıt otomatikse küçük bir geçmiş ikonu eşlik eder).
- Rozete tıklayınca zaman çizelgesi açılır; aynı rozete tekrar tıklayınca yan panel kapanır.
- **Ayarlar → Metin Giti → Görünüm** altından kök notlar, klasör içi notlar, tek kayıtlı (`1`) rozetler, sadece oto-yedekli not ikonu ve klasör kalkanı görünürlüğünü ayrı ayrı ayarlayın.
- Geçmişi olan bir veya birden fazla notu sildiğinizde tek bir onay penceresinde **Geçmişi Koru** veya **Geçmişi de Sil** seçeneğini belirlersiniz.

### Türkçe ve İngilizce
Obsidian dilinize otomatik uyum sağlar; isterseniz **Ayarlar → Metin Giti** üzerinden değiştirebilirsiniz.

---

## Kurulum

### Obsidian Topluluk Eklentileri (Önerilen)

1. Obsidian'da **Ayarlar → Topluluk eklentileri** bölümünü açın.
2. **Göz at** butonuna tıklayıp **Metin Giti** eklentisini arayın.
3. **Yükle** ve ardından **Etkinleştir** butonuna tıklayın.

<details>
<summary><b>Manuel Kurulum ve Geliştirici Kurulumu</b></summary>

#### Manuel Kurulum
1. [Son sürümden](https://github.com/senteze/metin-giti/releases/latest) `main.js`, `manifest.json` ve `styles.css` dosyalarını indirin.
2. Bu dosyaları `<Kasanız>/.obsidian/plugins/metin-giti/` klasörüne kopyalayın.
3. Obsidian'ı yeniden yükleyin ve **Ayarlar → Topluluk eklentileri** altından **Metin Giti** eklentisini etkinleştirin.

#### Geliştirici Kurulumu
```bash
npm install
npm run build
npm test
npm run test:stress
```

</details>

---

## Geri Bildirim ve Destek

Hata bildirimleri ve özellik önerileri için **Türkçe veya İngilizce** yazabilirsiniz:

- **Hata Bildirimi:** [Hata Bildirimi Oluştur](https://github.com/senteze/metin-giti/issues/new?template=bug_report.md)
- **Özellik Önerisi:** [Özellik Önerisi Oluştur](https://github.com/senteze/metin-giti/issues/new?template=feature_request.md)
- **Sorular ve Fikirler:** [GitHub Discussions'a Katıl](https://github.com/senteze/metin-giti/discussions)

## Lisans

Bu eklenti [0-BSD](LICENSE) lisansı ile lisanslanmıştır.
