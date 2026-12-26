# Kulego – Google Play rehberi

Sırayla git, cevapları olduğu gibi gir. Cevaplar oyunun kodundan çıkarıldı.

**Sürüm notu:** Bu rehber, isteğe bağlı hesap ile şikâyet/engelleme/koşul onayı olan sürüme göredir. İkisi de `main`'de; 26 Aralık 2026 07:32 (UTC) ve sonrasında üretilen AAB'yi kullan.

**Kaynak notu:** Google'ın yardım sayfaları bu çalışma ortamından doğrudan açılamadı. Kurallar, yalnızca Google'ın resmi sitelerinde yapılan arama sonuçlarından alındı. "🔎" işaretli yerlerde konsoldaki yazı farklıysa konsola uy ya da bana sor.

---

## 0. Yayından önce çözülmesi gerekenler

| # | Konu | Neden | Kim |
|---|---|---|---|
| 1 | ~~Şikâyet et / engelle / koşul onayı~~ | Tamam, yayında. | – |
| 2 | **Yeni kurallar Firebase'de yayınlanmalı** | Yayınlanmazsa şikâyetler sunucuya ulaşmaz. `firestore.rules` içeriğini Firebase konsolu → Firestore Database → Rules'a yapıştır → **Publish**. | Sen |
| 3 | **Reklamlar test reklamı** | AdMob hesabı ve reklam birimleri açıldı, hesap onayı bekleniyor. Gerçek kimlikler üretimden önce girilecek (bölüm 8). | Üretimden önce |
| 4 | **İletişim e-postası** | Play mağaza sayfasında zorunlu ve herkese görünür. Kişisel adresin yerine marka için ayrı bir adres aç. | Sen |

---

## 1. Hesap açma

1. https://play.google.com/console/signup adresine gir, **Kişisel** (Personal) hesabı seç.
2. Geliştirici adı: `Karamuk Digital`
3. Bir kerelik 25 ABD doları öde. Kart ve kimlik senin yasal adına olmalı; bilgiler geçersizse ücret iade edilmiyor ([kaynak](https://support.google.com/googleplay/android-developer/answer/6112435)).
4. Kimliğini doğrula. Yeni kişisel hesaplarda ayrıca Play Console mobil uygulamasıyla gerçek bir Android telefon doğrulaması isteniyor.

**Bilmen gereken:** Kişisel hesapta yasal adın, ülken ve geliştirici e-postan Google Play'de görünür. Uygulamadan para kazanıyorsan **açık adresin** de görünür ([kaynak](https://support.google.com/googleplay/android-developer/answer/13628312)). 🔎 Reklam gelirinin buna girip girmediğini hesap açarken ekrandaki yazıdan kontrol et. AB'de "tacir" (trader) sayılırsan telefon ve adres de gösterilebilir. Ev adresinin görünmesini istemiyorsan bu kararı hesap açmadan önce ver.

**Satıcı beyanı (karar: Avrupa sonra):** Hesap kurulumunda sorulan satıcı statüsü **satıcı değil** olarak beyan edilir. Bu, hiçbir oyun Avrupa Ekonomik Alanı ve Birleşik Krallık'ta dağıtılmadığı sürece geçerlidir ([kaynak](https://support.google.com/googleplay/android-developer/answer/17594752)). O ülkeleri açmadan önce beyanı **satıcı** yap; o zaman adresin ve telefonun Google Play'de görünür. Karar hesaptaki bütün oyunları bağlar.

---

## 2. Uygulamayı oluşturma

**Uygulama oluştur** (Create app):

| Soru | Cevap |
|---|---|
| Uygulama adı | `Kulego: Blok Kule Oyunu` |
| Varsayılan dil | Türkçe (tr-TR) |
| Uygulama mı oyun mu | Oyun |
| Ücretsiz mi ücretli mi | Ücretsiz (sonradan ücretliye çevrilemez) |
| Beyanlar | Okuyup işaretle |

---

## 3. Uygulama içeriği formları (App content)

### 3.1 Gizlilik politikası
`https://karamukdigital.github.io/blok-kule/privacy.html`

### 3.2 Reklamlar
- Uygulamanızda reklam var mı? → **Evet**

### 3.3 Uygulama erişimi
- **Tüm işlevler özel erişim olmadan kullanılabilir**. Giriş isteğe bağlı; oyun, sıralama ve turnuva girişsiz de çalışıyor.
- Not alanı çıkarsa yapıştır:
  `No login is needed. Signing in (Settings > Account) is optional and only keeps ranking points on a new phone. Online play: if no opponent is found within about 18 seconds, the game starts a match against a bot. The weekly tournament starts on Saturday 20:00 (Turkey time).`

### 3.4 Reklam kimliği (Advertising ID)
- Reklam kimliği kullanıyor mu? → **Evet** (`AD_ID` izni AAB'de var, AdMob ekliyor)
- Kullanım amaçları: **Reklamcılık veya pazarlama**, **Analiz**, **Dolandırıcılık önleme, güvenlik ve uygunluk**

### 3.5 Hedef kitle
- Yaş grupları: yalnızca **16-17** ve **18 yaş ve üzeri**
- Mağaza sayfası istemeden çocukların ilgisini çekebilir mi? (sorulursa) → **Evet** de. Renkli blok oyunu için dürüst cevap bu. 🔎

**Neden böyle?**

| Seçim | Sonucu |
|---|---|
| 13 yaş altını eklersen | Aileler politikası başlar: çocuklara yalnızca Google'ın onayladığı aile uyumlu reklam gösterilir, reklam kimliği çocuktan ya da yaşı bilinmeyenden gönderilemez, karışık kitlede yaş sorma ekranı gerekir ([kaynak](https://support.google.com/googleplay/android-developer/answer/9867159)). Oyunda bunların hiçbiri yok. **Seçme.** |
| 13-15'i eklersen | "Çocuk" yaşı ülkeye göre değişebiliyor; Avrupa'da bazı ülkelerde kişisel reklam için veli onayı yaşı 16'ya kadar çıkıyor. Oyun yaş sormadığı için riskli. |
| **16-17 ve 18+** (önerim) | Bugünkü koda uyan seçim. Reklam geliri açısından da en az kısıtlı olan. |

Bu seçim küçüklerin oyunu indirmesini kendiliğinden engellemez. Google mağaza sayfasını çocuklara yönelik bulursa seçimi değiştirmeni isteyebilir. Bu yüzden tanıtımda çocuk görseli ya da "çocuklar için" ifadesi kullanma.

### 3.6 İçerik derecelendirmesi
E-posta: marka e-postan. Kategori: **Oyun**. 🔎 Soruların yazısı biraz farklı olabilir.

| Konu | Cevap | Dayanak |
|---|---|---|
| Şiddet, kan, korku | Hayır | Yalnızca ahşap bloklar |
| Cinsellik, çıplaklık | Hayır | |
| Küfür, kaba dil | Hayır | Oyunun kendi metinlerinde yok |
| Alkol, tütün, uyuşturucu | Hayır | |
| Kumar ya da kumar benzeri | Hayır | Para, bahis, şans kutusu yok |
| Kullanıcılar etkileşime girebiliyor ya da içerik paylaşabiliyor mu? | **Evet** | Online rakibe takma ad ve seçilirse fotoğraf gider; sıralamada ad görünür. Sohbet yok |
| Kullanıcının konumu diğer kullanıcılarla paylaşılıyor mu? | **Hayır** | GPS yok. Sıralamadaki ülke, telefonun bölge ayarından gelir ve elle değiştirilebilir |
| Uygulama içi dijital ürün satışı var mı? | Hayır | Satın alma yok |
| İçerik denetimi / şikâyet / engelleme var mı? (sorulursa) | **Evet** | Online oyundan önce koşul onayı (https://karamukdigital.github.io/blok-kule/terms.html); duraklat, sonuç ve istatistik ekranında Şikâyet Et / Engelle. Şikâyetleri sen Firebase konsolundan incelersin (bölüm 8b) |

### 3.7 Diğer beyanlar
Haber uygulaması, sağlık, finans, devlet uygulaması → **Hayır / hiçbiri**.
Ön plan hizmeti ya da tam zamanlı alarm sorulursa → oyun bunları kullanmıyor. (`FOREGROUND_SERVICE` izni AAB'de bir kütüphaneden geliyor.)

---

## 4. Veri güvenliği formu

**Genel sorular**

| Soru | Cevap |
|---|---|
| Uygulama kullanıcı verisi topluyor ya da paylaşıyor mu? | **Evet** |
| Veriler aktarılırken şifreleniyor mu? | **Evet** (HTTPS ve şifreli WebRTC; şifresiz bağlantı kapalı) |
| Hesap oluşturma yöntemi | **Kullanıcı adı ve şifre** (e-posta + şifre) ve **OAuth** (Google ile giriş) |
| Hesap silme adresi | `https://karamukdigital.github.io/blok-kule/delete.html` (göndermeden önce açıldığını kontrol et) |
| Kullanıcı verilerinin silinmesini isteyebiliyor mu? | **Evet**, aynı adres. Uygulamada: Ayarlar → Hesap → Hesabı Sil, girişsiz oyuncu için Gizlilik → Verilerimi Sil. Bitmiş maç sonuçları rastgele kimlikle kalıyor; silme sayfası bunu açıkça yazıyor. Şikâyet kayıtları da silinmez; gizlilik metni bunu yazıyor |

**Veri türleri** (listede olmayan her şey: Hayır)

| Google'daki tür | Toplanıyor | Paylaşılıyor | Zorunlu mu | Amaç | Nereden geliyor |
|---|---|---|---|---|---|
| Kişisel bilgiler → **Ad** | Evet | Hayır | İsteğe bağlı | Uygulama işlevi | Oyuncu takma adı (Firestore) |
| Kişisel bilgiler → **E-posta adresi** | Evet | Hayır | İsteğe bağlı | Hesap yönetimi | Yalnızca giriş yapanlar (Firebase Authentication) |
| Kişisel bilgiler → **Kullanıcı kimlikleri** | Evet | Hayır | İsteğe bağlı | Uygulama işlevi, Hesap yönetimi | Firebase kimliği, yalnızca online bölümlerde ve hesapta |
| Konum → **Yaklaşık konum** | Evet | Evet | Zorunlu | Reklam, Analiz, Dolandırıcılık önleme; Uygulama işlevi | AdMob IP'den tahmin eder; ülke sıralaması |
| Fotoğraf ve video → **Fotoğraflar** | Evet (geçici **değil**) | Hayır | İsteğe bağlı | Uygulama işlevi; Dolandırıcılık önleme, güvenlik ve uyumluluk | 96×96 profil fotoğrafı doğrudan rakibe gider. Rakip fotoğrafı şikâyet ederse bir kopyası incelenmek üzere Firestore'da saklanır |
| Uygulama etkinliği → **Uygulama etkileşimleri** | Evet | Evet | Zorunlu | Reklam, Analiz, Dolandırıcılık önleme | AdMob |
| Uygulama etkinliği → **Diğer işlemler** | Evet | Hayır | İsteğe bağlı | Uygulama işlevi; Dolandırıcılık önleme, güvenlik ve uyumluluk | Online maç sonuçları, puan, turnuva kaydı, şikâyet kayıtları |
| Uygulama bilgileri ve performans → **Kilitlenme günlükleri** ve **Teşhis** | Evet | Evet | Zorunlu | Reklam, Analiz, Dolandırıcılık önleme | AdMob |
| Cihaz veya diğer kimlikler | Evet | Evet | Zorunlu | Reklam, Analiz, Dolandırıcılık önleme | Reklam kimliği (AdMob, paylaşılır). Cihaz kimliğinin SHA-256 özeti (Firestore, yalnızca hile önleme, paylaşılmaz) |

- AdMob satırları Google'ın kendi [AdMob veri açıklamasına](https://developers.google.com/admob/android/privacy/play-data-disclosure) dayanır. Uygulama 24.4.0 sürümünü kullanıyor; o sayfa en yeni sürümü anlatır.
- Takma ad ve puanın sıralamada görünmesi "paylaşım" sayılmadı: kullanıcı online bölüme kendi giriyor ve sunucu (Firebase) bizim adımıza çalışıyor. Google bu iki durumu paylaşım dışında tutuyor ([kaynak](https://support.google.com/googleplay/android-developer/answer/10787469)).
- Fotoğraf yalnızca şikâyet edilirse sunucuda saklanır. Bu yüzden "geçici olarak işleniyor" işaretlenmez.

---

## 5. Gizlilik politikası

İlk incelemede kodla çelişen ya da eksik 8 yer bulundu; 7'si yeni metinde düzeltildi (yeni Türkçe metni kodla karşılaştırdım). Kalan:

- **İletişim e-postası yok**, yalnızca herkese açık GitHub sayfası var. Marka e-postan hazır olunca eklenmeli.

---

## 6. Mağaza sayfası

- Kategori: **Oyun → Masa oyunları** (Board). Etiketlerde listede çıkanlardan masa oyunu, basit eğlence ve çok oyunculu olanları seç.
- E-posta: marka e-postan. Web sitesi: `https://karamukdigital.github.io/`
- Diğer diller: **Çevirileri yönet** → en-US, de-DE, es-ES, fr-FR, ar ekle.

| Alan | Dosya |
|---|---|
| Uygulama adı | `store/metinler/<dil>/ad.txt` |
| Kısa açıklama | `store/metinler/<dil>/kisa.txt` |
| Uzun açıklama | `store/metinler/<dil>/uzun.txt` |
| Uygulama simgesi | `store/gorseller/ikon-512.png` |
| Öne çıkan grafik | `store/gorseller/tanitim-1024x500.png` |
| Telefon ekran görüntüleri | `store/ekran-goruntuleri/<dil>/` (numara sırasıyla; Arapçada 5 tane) |

Ekran görüntüleri oyunun gerçek ekranlarıdır. Oyuncu adları ve turnuva listesi örnektir; gerçek sunucuya bağlanılmadı.

---

## 7. AAB yükleme ve kapalı test

1. İndir: https://github.com/karamukdigital/blok-kule/releases/download/apk/Kulego.aab
2. **Test etme ve yayınlama → Test → Kapalı test** → yeni kanal → sürüm oluştur.
3. **Play App Signing** açık kalsın (varsayılan: anahtarı Google oluşturur). Senin yükleme anahtarın zaten ayarlı, başka bir şey yapma.
4. AAB'yi yükle (şikâyet özelliği `main`'e girdikten sonra üretilen dosyayı). Google girişi kullanılacaksa Play Console'daki **uygulama imzalama anahtarı SHA-1** değeri Firebase'e eklenmeli; yoksa Play'den kurulan oyunda Google girişi çalışmaz. Sürüm notu:
   `<tr-TR>İlk test sürümü.</tr-TR>`
5. Test kullanıcıları: e-posta listesi oluştur, **15-18 kişi** ekle. En az 12 gerekiyor; ayrılan olabilir.
6. Ülkeleri seç (en az test kullanıcılarının ülkeleri), incelemeye gönder. **Seçme:** 27 AB ülkesi, İzlanda, Lihtenştayn, Norveç ve Birleşik Krallık (satıcı beyanı, bölüm 1). Aynı kural üretim sürümünde de geçerli; "tüm ülkeler"i seçme.
7. Onaylanınca katılım bağlantısını gönder. Herkes bağlantıdan **katılmalı**, oyunu Play'den kurmalı ve ara ara oynamalı.

**Kural:** En az 12 kişi **kesintisiz 14 gün** katılmış kalmalı. Çıkıp tekrar giren kişinin 14 günü baştan başlar ([kaynak](https://support.google.com/googleplay/android-developer/answer/14151465)).

Test boyunca gelen yorumları ve yaptığın düzeltmeleri kısa kısa not et; başvuruda sorulacak.

---

## 8. Üretim erişimi başvurusu

14 gün dolunca Play Console kontrol panelinde **Üretim erişimi için başvur**. Üç konu sorulur; test bitince gerçek bilgilerle doldur:

1. **Kapalı test:** Test kullanıcılarını nasıl buldun, ne kadar oynadılar, ne dediler?
2. **Oyun:** Kimin için? → `16 yaş ve üzeri, kısa süreli beceri ve denge oyunlarını seven oyuncular.` Farkı ne? → `Gerçek fizikle çalışan 3D blok kulesi; tek başına, aynı telefonda ya da online oynanır, haftalık turnuvası vardır.`
3. **Hazırlık:** Testten sonra neyi değiştirdin, neden hazır?

İnceleme genellikle yaklaşık 7 gün içinde biter. Test yetersiz görülürse devam etmen istenir.

**Üretimden önce AdMob:**
1. AdMob hesabı aç, Android uygulaması ekle, bir **geçiş** ve bir **ödüllü** reklam birimi oluştur.
2. AdMob → Gizlilik ve mesajlaşma → Avrupa (GDPR) mesajını yayınla. Yoksa uygulamadaki izin ekranı çıkmaz.
3. AdMob → Engelleme kontrolleri → en yüksek reklam içerik derecesini **PG** yap ki reklamlar oyunun yaş derecesini aşmasın.
4. Kimlikleri GitHub'da **Settings → Secrets and variables → Actions → Variables** altına gir: `ADMOB_APP_ID`, `ADMOB_INTER`, `ADMOB_REWARD`. Sonra Android derlemesini yeniden çalıştır, yeni AAB'yi yükle.
   - `ADMOB_APP_ID` = `ca-app-pub-5797014255608989~5936564679`
   - `ADMOB_INTER` = `ca-app-pub-5797014255608989/5959460454`
   - `ADMOB_REWARD` = `ca-app-pub-5797014255608989/6674931273`
   - Bu değerler gizli değildir. **Kapalı test bitmeden girme**: testte Google'ın test reklamları kalsın.
5. Gerçek reklamlar açılınca kendi reklamlarına tıklama; hesabın kapanabilir.

---

## 8b. Şikâyetleri takip etme

Google, şikâyetlerin gerçekten incelenmesini bekler. Haftada en az bir kez bak:

1. Firebase konsolu → Firestore Database → `reports`. `n` şikâyet edilen ad, `r` sebep, `u` şikâyet edilen oyuncunun kimliği. `ph` doluysa kopyalayıp tarayıcının adres çubuğuna yapıştır, fotoğraf açılır.
2. Şikâyet haklıysa `bans` koleksiyonuna, belge kimliği o `u` değeri olan boş bir belge ekle. Yasağı kaldırmak için belgeyi sil.
3. Uygunsuz ad sıralamada görünüyorsa `players`, `weeks/{hafta}/p` ve `tp` içindeki aynı kimlikli belgeyi sil.

---

## 9. Şirket kurulunca

- Kişisel hesap kuruluş hesabına çevrilmez: yeni bir **kuruluş** hesabı açılır (25 dolar) ve uygulama ona aktarılır ([kaynak](https://support.google.com/googleplay/android-developer/answer/6230247)).
- İki hesabın kayıt işlem numarası (transaction ID) istenir; 25 dolarlık ödemenin makbuzunu sakla.
- Test kullanıcı grupları aktarılmaz, yeniden kurulur.
- Paket adı `com.karamukdigital.kulego` değişmez.
