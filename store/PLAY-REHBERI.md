# Kulego – Google Play rehberi

Sırayla git, cevapları olduğu gibi gir. Cevaplar oyunun kodundan ve yayındaki AAB dosyasından (derleme 24) çıkarıldı.

**Kaynak notu:** Google'ın yardım sayfaları bu çalışma ortamından doğrudan açılamadı. Kurallar, yalnızca Google'ın resmi sitelerinde yapılan arama sonuçlarından alındı. "🔎" işaretli yerlerde konsoldaki yazı farklıysa konsola uy ya da bana sor.

---

## 0. Yayından önce çözülmesi gerekenler

| # | Konu | Neden | Kim |
|---|---|---|---|
| 1 | **Şikâyet et / engelle / kullanım koşulu yok** | Online oyunda rakibin takma adı ve fotoğrafı görünüyor. Google, başka kullanıcının içeriğini gösteren uygulamalardan koşulların kabulünü, uygulama içi şikâyeti ve engellemeyi istiyor ([kural](https://support.google.com/googleplay/android-developer/answer/9876937)). Oyunda bunlar yok; ret sebebi olabilir. | Kod değişikliği, senin onayınla |
| 2 | **Gizlilik politikası düzeltilmeli** | Kodla çelişen yerler var (bölüm 5). | Metin değişikliği, senin onayınla |
| 3 | **Reklamlar test reklamı** | AAB'de Google'ın test kimliği var. Kapalı test için sorun değil, üretimden önce gerçek kimlikler girilmeli. | AdMob hesabını sen açacaksın |
| 4 | **İletişim e-postası** | Play mağaza sayfasında zorunlu ve herkese görünür. Kişisel adresin yerine marka için ayrı bir adres aç. | Sen |

---

## 1. Hesap açma

1. https://play.google.com/console/signup adresine gir, **Kişisel** (Personal) hesabı seç.
2. Geliştirici adı: `Karamuk Digital`
3. Bir kerelik 25 ABD doları öde. Kart ve kimlik senin yasal adına olmalı; bilgiler geçersizse ücret iade edilmiyor ([kaynak](https://support.google.com/googleplay/android-developer/answer/6112435)).
4. Kimliğini doğrula. Yeni kişisel hesaplarda ayrıca Play Console mobil uygulamasıyla gerçek bir Android telefon doğrulaması isteniyor.

**Bilmen gereken:** Kişisel hesapta yasal adın, ülken ve geliştirici e-postan Google Play'de görünür. Uygulamadan para kazanıyorsan **açık adresin** de görünür ([kaynak](https://support.google.com/googleplay/android-developer/answer/13628312)). 🔎 Reklam gelirinin buna girip girmediğini hesap açarken ekrandaki yazıdan kontrol et. AB'de "tacir" (trader) sayılırsan telefon ve adres de gösterilebilir. Ev adresinin görünmesini istemiyorsan bu kararı hesap açmadan önce ver.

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
- **Tüm işlevler özel erişim olmadan kullanılabilir** (giriş, şifre, üyelik yok).
- Not alanı çıkarsa yapıştır:
  `No login is needed. Online play: if no opponent is found within about 18 seconds, the game starts a match against a bot. The weekly tournament starts on Saturday 20:00 (Turkey time).`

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
| İçerik denetimi / şikâyet / engelleme var mı? (sorulursa) | **Hayır** | Bölüm 0, madde 1 eklenirse Evet olur |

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
| Hesap oluşturma yöntemi | **Uygulamam kullanıcıların hesap oluşturmasına izin vermiyor**. Arka planda oluşan anonim kimlikte kullanıcı kayıt olmuyor. 🔎 Google'ın sayfası anonim kimliği açıkça yazmıyor, bu benim yorumum |
| Kullanıcı verilerinin silinmesini isteyebiliyor mu? | Şimdilik **Hayır**. Oyundaki "Verilerimi Sil" bazı maç kayıtlarını sunucuda bırakıyor (bölüm 5, madde 2). O düzelince Evet yap |

**Veri türleri** (listede olmayan her şey: Hayır)

| Google'daki tür | Toplanıyor | Paylaşılıyor | Zorunlu mu | Amaç | Nereden geliyor |
|---|---|---|---|---|---|
| Kişisel bilgiler → **Ad** | Evet | Hayır | İsteğe bağlı | Uygulama işlevi | Oyuncu takma adı (Firestore) |
| Kişisel bilgiler → **Kullanıcı kimlikleri** | Evet | Hayır | İsteğe bağlı | Uygulama işlevi | Firebase anonim kimliği, yalnızca online bölümlerde |
| Konum → **Yaklaşık konum** | Evet | Evet | Zorunlu | Reklam, Analiz, Dolandırıcılık önleme; Uygulama işlevi | AdMob IP'den tahmin eder; ülke sıralaması |
| Fotoğraf ve video → **Fotoğraflar** | Evet, **geçici işleniyor** | Hayır | İsteğe bağlı | Uygulama işlevi | 96×96 profil fotoğrafı doğrudan rakibe gider, sunucuda saklanmaz |
| Uygulama etkinliği → **Uygulama etkileşimleri** | Evet | Evet | Zorunlu | Reklam, Analiz, Dolandırıcılık önleme | AdMob |
| Uygulama etkinliği → **Diğer işlemler** | Evet | Hayır | İsteğe bağlı | Uygulama işlevi | Online maç sonuçları, puan, turnuva kaydı |
| Uygulama bilgileri ve performans → **Kilitlenme günlükleri** ve **Teşhis** | Evet | Evet | Zorunlu | Reklam, Analiz, Dolandırıcılık önleme | AdMob |
| Cihaz veya diğer kimlikler | Evet | Evet | Zorunlu | Reklam, Analiz, Dolandırıcılık önleme | Reklam kimliği (AdMob) |

- AdMob satırları Google'ın kendi [AdMob veri açıklamasına](https://developers.google.com/admob/android/privacy/play-data-disclosure) dayanır. Uygulama 24.4.0 sürümünü kullanıyor; o sayfa en yeni sürümü anlatır.
- Takma ad ve puanın sıralamada görünmesi "paylaşım" sayılmadı: kullanıcı online bölüme kendi giriyor ve sunucu (Firebase) bizim adımıza çalışıyor. Google bu iki durumu paylaşım dışında tutuyor ([kaynak](https://support.google.com/googleplay/android-developer/answer/10787469)).
- Fotoğraf sunucuya hiç uğramıyor. Yine de telefondan çıktığı için beyan etmek daha güvenli.

---

## 5. Gizlilik politikasının kodla çeliştiği yerler

1. **"Takma ad dışında kişisel veri toplamaz" (Çocuklar bölümü):** Yanlış. Anonim kimlik, ülke, maç sonuçları, IP ve AdMob'un reklam kimliği de işleniyor.
2. **"Verilerimi Sil bu kayıtları siler":** Eksik. Oyuncu, haftalık puan ve turnuva puanı kayıtları ile anonim kimlik siliniyor. Maç sonuçları (`matches`), günlük eşleşme sayacı (`pairs`) ve başlamış turnuvaların kayıtları sunucuda kalıyor; sunucu kuralları bunların silinmesine izin vermiyor.
3. **"Veriler Avrupa'da saklanır":** Sıralama verisi için doğru (europe-west3), ama anonim kimliği tutan Firebase Authentication yalnızca ABD'de çalışıyor ([kaynak](https://firebase.google.com/support/privacy)).
4. **Ülke:** Yalnızca ayardan geliyormuş gibi yazıyor. Kod, ilk açılışta telefonun bölgesinden otomatik dolduruyor.
5. **IP adresi:** PeerJS ve STUN için yazılmış, Firebase için yazılmamış. Firebase giriş güvenliği için IP'yi kısa süre tutuyor.
6. **"Analiz ya da izleme aracı kullanmaz":** Ayrı bir analiz aracı yok, ama AdMob reklam ölçümü yapıyor. Cümle yumuşatılmalı.
7. **Anonim kimliğin oluştuğu an:** Turnuva ekranını açmak da kimlik oluşturuyor; metinde yalnızca online oyun ve sıralama var.
8. **Eksikler:** Verilerin ne kadar saklandığı ve bir iletişim e-postası yok (yalnızca GitHub bağlantısı var).

---

## 6. Mağaza sayfası

- Kategori: **Oyun → Masa oyunları** (Board). Etiketlerde listede çıkanlardan masa oyunu, basit eğlence ve çok oyunculu olanları seç.
- E-posta: marka e-postan. Web sitesi: `https://karamukdigital.github.io/blok-kule/`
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
4. AAB'yi yükle. Sürüm notu:
   `<tr-TR>İlk test sürümü.</tr-TR>`
5. Test kullanıcıları: e-posta listesi oluştur, **15-18 kişi** ekle. En az 12 gerekiyor; ayrılan olabilir.
6. Ülkeleri seç (en az test kullanıcılarının ülkeleri), incelemeye gönder.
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
5. Gerçek reklamlar açılınca kendi reklamlarına tıklama; hesabın kapanabilir.

---

## 9. Şirket kurulunca

- Kişisel hesap kuruluş hesabına çevrilmez: yeni bir **kuruluş** hesabı açılır (25 dolar) ve uygulama ona aktarılır ([kaynak](https://support.google.com/googleplay/android-developer/answer/6230247)).
- İki hesabın kayıt işlem numarası (transaction ID) istenir; 25 dolarlık ödemenin makbuzunu sakla.
- Test kullanıcı grupları aktarılmaz, yeniden kurulur.
- Paket adı `com.karamukdigital.kulego` değişmez.
