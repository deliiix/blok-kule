# Kulego

Telefonda oynanan 3D fizikli blok kulesi oyunu. Oyun: `index.html`. Kütüphaneler (Three.js 0.160.0, Rapier 0.14.0, PeerJS 1.5.5, Baloo 2 yazı tipi) `vendor/` klasöründedir; internet olmadan da açılır. Lisanslar: `vendor/LICENSES.md`. Logo: `logo.webp`, simge: `icon.png`.

Oyna: https://karamukdigital.github.io/blok-kule/

Android (test APK): https://github.com/karamukdigital/blok-kule/releases/download/apk/Kulego.apk — `main`'e gönderilen her oyun değişikliğinde GitHub Actions (`.github/workflows/apk.yml`) yeniden derler. Uygulama `android/` klasöründeki WebView kabuğudur. Aynı iş Google Play için `Kulego.aab` da üretir.

Google Play imzası: depo ayarlarında (Settings → Secrets and variables → Actions) `KULEGO_KEYSTORE_BASE64`, `KULEGO_KEYSTORE_PASSWORD`, `KULEGO_KEY_ALIAS`, `KULEGO_KEY_PASSWORD` gizli değerleri eklenince APK/AAB bu anahtarla imzalanır. Eklenmezse depodaki herkese açık test anahtarı (`android/kulego-test.keystore`) kullanılır; bu yalnızca telefonda denemek içindir, mağazaya yüklenemez.

Gizlilik politikası: https://karamukdigital.github.io/blok-kule/privacy.html

Testler: `cd tests && npm ci && npx playwright install chromium && node e2e.cjs` (GitHub'da `.github/workflows/test.yml` her gönderimde çalıştırır).

- Bloğu tut ve dışarı sürükle. Kuleyi yanlardaki ok düğmeleriyle ya da boş alanda sürükleyerek döndür.
- Çekilen bloğu kulenin tepesinde parlayan yerlerden birine koy.
- Kuleyi deviren kaybeder.
- Modlar: tek oyuncu (Kolay/Orta/Zor), aynı telefonda iki kişi, online (rastgele rakip ya da 4 haneli oda koduyla arkadaş).
- Online oyun eşler arası (WebRTC, PeerJS) çalışır; kendi sunucusu yoktur, eşleştirme için PeerJS'in ücretsiz genel sunucusu kullanılır. Sırası gelen oyuncunun telefonu fiziği hesaplar, diğer telefon izler. Gelen her mesaj denetlenir (bozuk veri, sırası olmayan hamle, tekrar gönderilen tur yok sayılır); 20 sn ses gelmeyen rakip ayrılmış sayılır.
- **Cezalı oyun** (Çok Oyunculu → Oyun türü): bazı blokların görünmeyen yüzünde işaret vardır, blok çekilince ortaya çıkar. ⚠️ Pas (sonraki sıran atlanır), ⚠️ Yarım süre (sonraki hamlende), ⭐ Ekstra süre (+%50). İşaretler oyun tohumundan çıkar, online iki tarafta aynıdır. Aynı telefonda, Bot'a karşı ve arkadaş odasında (oda sahibinin seçimi) oynanır; rastgele online ve turnuva hep klasiktir. Cezalı oyun puan vermez.
- Ayarlar → Çekilen Blok: "Üste Ekle" ya da "Kutuya At" (blok masadaki kutuya atılır, kule uzamaz).
- Diller: Türkçe, İngilizce, Almanca, Fransızca, İspanyolca, Arapça (sağdan sola). İlk açılışta telefonun dili seçilir (yoksa İngilizce); Ayarlar → Dil ile değişir. Çeviriler `index.html` içindeki `TX` tablosundadır.
- Ayarlar → Gizlilik → Verilerimi Sil: cihazdaki tüm kayıtları ve online sıralamadaki kaydı siler.
- Ad girilmezse oyuncu "MisafirNNNN" olarak görünür. Avatar: hazır erkek/kadın avatar ya da kendi fotoğrafın.

Reklamlar (yalnızca Android uygulaması, Google AdMob; web sürümünde reklam yok):
- Tam ekran reklam yalnızca biten oyundan / seriden çıkarken, en fazla 3 dakikada bir. Oyun sırasında reklam çıkmaz.
- Ödüllü reklam: Cezalı oyunda ceza gelince oyuncu isterse izler, ceza kalkar. Online maçta bu seçenek yoktur.
- Avrupa/Birleşik Krallık izin ekranı Google UMP ile gösterilir; gerekirse Ayarlar → Reklam İzinleri satırı çıkar.
- Gerçek reklam kimlikleri depo ayarlarında **Variables** olarak girilir (Settings → Secrets and variables → Actions → Variables): `ADMOB_APP_ID`, `ADMOB_INTER`, `ADMOB_REWARD`. Girilmezse Google'ın test reklamları görünür.

Online sıralama (Firebase, proje `kulego-81126`): Skorlar → Rekor / Ülke / Dünya (Haftalık ya da Genel) / Turnuva.
- Seri galibiyeti: kazananın seride çektiği blok sayısı + 10 puan. Kaybedenden puan düşmez. İki oyuncu aynı gün birbirinden en fazla 3 kez puan alır (sonraki seriler istatistiğe yine yazılır).
- Seriyi yarıda bırakan (oyundan çıkan) kaybeder; rakibi 30 dakika sonra puanını alır.
- Rakip 18 sn içinde bulunamazsa oyuncu **Bot** ile oynar; Bot maçları puan ve istatistik vermez.
- Satıra dokununca oyuncunun istatistiği açılır: Dünya / Haftalık / Turnuva puanı, kazandığı, kaybettiği ve yarıda bıraktığı seriler. Sağ üstteki düğme kendi istatistiğini ve rakip listeni açar.
- Ülke: telefonun bölgesinden gelir, Ayarlar → Ülke ile değişir.
- Firebase konsolunda: Authentication → Sign-in method → **Anonymous**, **Email/Password** ve **Google** açık; Firestore Database (europe-west3) oluşturulmuş olmalı.
- Güvenlik kuralları `firestore.rules` dosyasındadır: Firestore Database → Rules sekmesine yapıştırıp **Publish**. Kurallar, iki oyuncunun bildirimleri uyuşmadan (ya da rakip seriyi bırakmadan) puan verilmesine izin vermez.
- Ülke sıralaması için iki birleşik dizin gerekir (Firestore Database → Indexes → Composite → Create index):
  1. Collection ID `players`, kapsam Collection: `cc` Ascending, `pts` Descending.
  2. Collection ID `p`, kapsam Collection: `cc` Ascending, `pts` Descending.
- Testler gerçek projeye dokunmaz; `tests/` içindeki Firebase emülatörüyle çalışır (Java 21 gerekir).

Haftalık turnuva (menü → Turnuva): eleme usulü, en fazla 64 oyuncu.
- Kayıt hafta boyunca açık, Cumartesi 20:00'de (Türkiye saati) başlar; her tur 20 dk, 3 maçta 2 kazanan seri.
- Eşleşme ağacı kayıt listesinden her telefonda aynı şekilde çıkar; oyuncu sayısı tutmazsa bazıları turu bay geçer.
- İki oyuncu da sonucu bildirir: aynı bildirim kazananı belirler; tur sonunda tek bildirim varsa (rakip gelmedi ya da çıktı) bildiren geçer; ikisi de kendini kazanan bildirirse ikisi de elenir.
- Turnuva puanı: kazanılan her tur 10 × tur numarası (1. tur 10, 2. tur 20…); bay geçişler puan vermez. Skorlar → Turnuva tablosunda görünür.
- Zamanlama `firestore.rules` (tOff/tRound/tGrace) ve `index.html` (TOUR) içinde aynı olmalıdır.

## Hesap (isteğe bağlı)

- Ayarlar → Hesap: e-posta/şifre ya da Google. Misafir kimliği hesaba bağlanır, puan korunur. Var olan bir hesaba geçilirse telefondaki misafirin puanı onayla silinir.
- Google girişi `index.html` içindeki `GID` (Firebase → Authentication → Google → Web client ID, gizli değildir) boşken görünmez. Android için Firebase'e `com.karamukdigital.kulego` uygulaması ve imza SHA-1'leri (yükleme anahtarı + Play App Signing anahtarı) eklenir; web için OAuth istemcisine `https://karamukdigital.github.io` JavaScript kaynağı eklenir.
- Telefon başına tek sıralama hesabı: `devs/{cihaz kimliğinin SHA-256 özeti}` = `{u, g}`. Yalnızca Android'de ve istemci tarafında uygulanır; web'de cihaz kimliği yoktur.
- Hesap silme sayfası: `delete.html` (Google Play "Veri silme" adresi).

## Şikâyet, engelleme ve yasaklama

- Online oyuna ilk girişte kurallar onaylanır (`terms.html`). Engellenenler yalnızca telefonda tutulur (`bk_blk`).
- Şikâyetler: Firebase konsolu → Firestore → `reports`. Alanlar: `by` şikâyet eden, `u` şikâyet edilen, `n` adı, `r` sebep (name/photo/cheat/other), `ph` şikâyet edilen fotoğraf (kopyalayıp tarayıcı adres çubuğuna yapıştırınca görünür), `t` zaman.
- Yasaklama: aynı yerde `bans` koleksiyonuna, belge kimliği şikâyet edilenin `u` değeri olan boş bir belge ekle. Uygunsuz ad için `players`, `weeks/{hafta}/p` ve `tp` altındaki aynı kimlikli belgeleri sil. Belgeyi silince yasak kalkar.
