[English](https://github.com/senteze/metin-giti/blob/master/README.md) | **Türkçe**

# Metin Giti

**Git kurmadan, notlarınızın geçmişini tek tıkla güvenle saklayın.** Metin Giti, Obsidian'daki her Markdown notu için sade bir sürüm geçmişi tutar: kaydedin, farkları görün, istediğiniz zaman geri dönün. `commit`, `branch`, `merge` öğrenmenize gerek yok.

## Neler Sunar?

### Sürümleri istediğiniz gibi kaydedin
- **Hızlı Sürüm Kaydet** ile tek tıkla anında kayıt alın (sol şerit, komut paleti veya dosya gezgini sağ tık menüsü).
- **Sürüm Kaydet** ile isim ve kısa bir açıklama ekleyin (`Enter` / `Ctrl+Enter` ile anında kaydedin).
- Adlandırma biçimini seçin: `v1, v2, v3...` ya da tarih ve saat. Kayıt penceresinde en son seçtiğiniz biçim sonraki notlar için otomatik olarak hatırlanır ve aynı dakika içinde alınan kayıtlarda etiketler çakışmaz.

### Her not için bir zaman çizelgesi
- Dar yan panellere de rahatça sığan zaman çizelgesi, tüm sürümleri en yeni en üstte olacak şekilde listeler; dahili **arama** ve **Tümü / Manuel** filtreleriyle aradığınız sürümü hızla bulabilirsiniz.
- Kayıtlı manuel sürümlerin adını ve açıklamasını sonradan **Düzenle**yin ya da önemli bir otomatik yedeği tek tıkla **kalıcı manuel sürüme dönüştürün**.
- Tek tıkla **Eski Haline Dön**. Notunuzda kaydedilmemiş değişiklik varsa önce bir güvenlik kopyası alınır.
- İstediğiniz sürümü notunuzun yanına ayrı bir `.md` dosyası olarak **Dışa Aktar**ın ya da tekil sürümleri güvenle **Sil**in.

### Tam olarak neyin değiştiğini görün
- İki sürümü (veya eski bir sürümü güncel notla) başlık başlık, yan yana ya da tek sütunda karşılaştırın.
- Kelime düzeyindeki vurgular değişiklikleri kolayca gösterir.
- Geçmişten sadece bir paragrafa mı ihtiyacınız var? **Parçayı Kopyala** veya **Güncel Dosyaya Al** yeterli.

### Sizi rahatsız etmeyen otomatik kayıt
- **Varsayılan olarak kapalıdır**; siz istemedikçe kasanıza dokunmaz.
- Açıkken, henüz geçmişi olmayan bir nota girdiğinizde Metin Giti sürüm takibini başlatmak isteyip istemediğinizi sorar.
- Oto-kayıtlar birikince (varsayılan 10, ayarlardan değiştirilebilir) manuel kayıt almanız için nazikçe hatırlatır.
- **Tüm dosyalar** veya **Sadece takip edilen dosyalar** modunu seçin. Notları veya klasörleri yeniden adlandırsanız ya da taşısanız da takip listesi ve bekleyen oto-kayıtlar kesintisiz taşınır.

### Derli toplu bir kasa
- Oto-kayıtlar anında yazılır (Obsidian beklenmedik kapansa bile güvende kalır), sonraki manuel kayıtta tek bir `auto-archive.md` dosyasında paketlenir (not başına en güncel 30 oto-yedek saklanır).
- En son manuel kayıtlarınız ayrı dosya olarak kalır (varsayılan 5, ayarlardan değiştirilebilir); daha eskileri `manual-archive.md` dosyasına taşınır.
- Zaman çizelgesi, karşılaştırma, geri yükleme ve dışa aktarma arşivlenmiş sürümlerde de aynı şekilde çalışır.
- **Ayarlar → Metin Giti → Depolama ve bakım** altından toplam depolama boyutunu görüntüleyin ve silinmiş notlardan kalan sahipsiz geçmişleri tek tıkla temizleyin.
- Her şey gizli `.metin-giti/` klasöründe durur. Notlarınıza ve YAML üst verisine dokunulmaz.

### Dosya gezgininde özelleştirilebilir küçük rozetler
- Her notun sağ üst köşesindeki küçük rozet manuel sürüm sayısını gösterir.
- Küçük bir geçmiş ikonu, son kaydın otomatik olduğunu belirtir; ikon yoksa son kayıt manueldir.
- Rozete tıklayınca notun zaman çizelgesi açılır; aynı notun rozetine tekrar tıklayınca sağ panel kapanır.
- **Ayarlar → Metin Giti → Görünüm** altından rozet davranışını ince ayarlayın: klasör dışındaki tek notlar (varsayılan: yalnızca tıklanınca/seçiliyken) ve klasör içindeki notlar (varsayılan: seçili, üzerine gelince veya klasör odaklı) için ayrı görünürlük modları; tek kayıtlı (`1`) rozetleri gizleme, sadece oto-yedekli not ikonu ve klasör kalkan ikonu seçenekleri.
- Dosya gezgininde herhangi bir nota sağ tıklayarak **Sürüm geçmişini göster**, **Sürüm kaydet…** veya **Hızlı sürüm kaydet** işlemlerine doğrudan ulaşabilirsiniz.
- Geçmişi olan bir veya birden fazla notu sildiğinizde tek bir onay penceresinde **Geçmişi Koru** veya **Geçmişi de Sil** seçeneğini siz belirlersiniz.

### Türkçe ve İngilizce
Obsidian dilinize otomatik uyum sağlar; isterseniz **Ayarlar → Metin Giti** üzerinden değiştirebilirsiniz.

## Ekran Görüntüleri

| Zaman Çizelgesi | Yan Yana Karşılaştırma |
| :---: | :---: |
| ![Zaman Çizelgesi](https://raw.githubusercontent.com/senteze/metin-giti/master/assets/timeline.png) | ![Yan Yana Karşılaştırma](https://raw.githubusercontent.com/senteze/metin-giti/master/assets/diff.png) |

## Kurulum

### Obsidian Topluluk Eklentileri (Önerilen)

1. Obsidian'da **Ayarlar → Topluluk eklentileri** bölümünü açın.
2. **Göz at** butonuna tıklayıp **Metin Giti** eklentisini arayın.
3. **Yükle** ve ardından **Etkinleştir** butonuna tıklayın.

<details>
<summary><b>Manuel Kurulum ve Geliştirici Kurulumu</b></summary>

#### Manuel Kurulum

1. Son sürümden `main.js`, `manifest.json` ve `styles.css` dosyalarını indirin.
2. Bu dosyaları `<Kasanız>/.obsidian/plugins/metin-giti/` klasörüne kopyalayın.
3. Obsidian'da **Ayarlar → Topluluk eklentileri** bölümünden **Metin Giti** eklentisini etkinleştirin.

#### Geliştirici Kurulumu

```bash
npm install
npm run build
```

</details>

## Geri Bildirim, Hata Bildirimi ve Özellik Önerileri

Bize **Türkçe veya İngilizce** olarak ulaşabilirsiniz:

- **Hata Bildirimi:** [Hata Bildirimi Oluştur](https://github.com/senteze/metin-giti/issues/new?template=bug_report.md)
- **Özellik Önerisi:** [Özellik Önerisi Oluştur](https://github.com/senteze/metin-giti/issues/new?template=feature_request.md)
- **Sorular ve Fikirler:** [GitHub Discussions'a Katıl](https://github.com/senteze/metin-giti/discussions)

## Lisans

Bu eklenti [0-BSD](LICENSE) lisansı ile lisanslanmıştır.
