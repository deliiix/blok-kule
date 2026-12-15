# Kulego

Telefonda oynanan 3D fizikli blok kulesi oyunu. Oyun: `index.html`. Kütüphaneler (Three.js 0.160.0, Rapier 0.14.0, PeerJS 1.5.5, Baloo 2 yazı tipi) `vendor/` klasöründedir; internet olmadan da açılır. Lisanslar: `vendor/LICENSES.md`. Logo: `logo.webp`, simge: `icon.png`.

Oyna: https://deliiix.github.io/blok-kule/

Android (test APK): https://github.com/deliiix/blok-kule/releases/download/apk/Kulego.apk — `main`'e gönderilen her oyun değişikliğinde GitHub Actions (`.github/workflows/apk.yml`) yeniden derler. Uygulama `android/` klasöründeki WebView kabuğudur. Aynı iş Google Play için `Kulego.aab` da üretir.

Google Play imzası: depo ayarlarında (Settings → Secrets and variables → Actions) `KULEGO_KEYSTORE_BASE64`, `KULEGO_KEYSTORE_PASSWORD`, `KULEGO_KEY_ALIAS`, `KULEGO_KEY_PASSWORD` gizli değerleri eklenince APK/AAB bu anahtarla imzalanır. Eklenmezse depodaki herkese açık test anahtarı (`android/kulego-test.keystore`) kullanılır; bu yalnızca telefonda denemek içindir, mağazaya yüklenemez.

Gizlilik politikası: https://deliiix.github.io/blok-kule/privacy.html

Testler: `cd tests && npm ci && npx playwright install chromium && node e2e.cjs` (GitHub'da `.github/workflows/test.yml` her gönderimde çalıştırır).

- Bloğu tut ve dışarı sürükle. Kuleyi yanlardaki ok düğmeleriyle ya da boş alanda sürükleyerek döndür.
- Çekilen bloğu kulenin tepesinde parlayan yerlerden birine koy.
- Kuleyi deviren kaybeder.
- Modlar: tek oyuncu (Kolay/Orta/Zor), aynı telefonda iki kişi, online (rastgele rakip ya da 4 haneli oda koduyla arkadaş).
- Online oyun eşler arası (WebRTC, PeerJS) çalışır; kendi sunucusu yoktur, eşleştirme için PeerJS'in ücretsiz genel sunucusu kullanılır. Sırası gelen oyuncunun telefonu fiziği hesaplar, diğer telefon izler. Gelen her mesaj denetlenir (bozuk veri, sırası olmayan hamle, tekrar gönderilen tur yok sayılır); 20 sn ses gelmeyen rakip ayrılmış sayılır.
- Ayarlar → Çekilen Blok: "Üste Ekle" ya da "Kutuya At" (blok masadaki kutuya atılır, kule uzamaz).
- Diller: Türkçe, İngilizce, Almanca, Fransızca, İspanyolca, Arapça (sağdan sola). İlk açılışta telefonun dili seçilir (yoksa İngilizce); Ayarlar → Dil ile değişir. Çeviriler `index.html` içindeki `TX` tablosundadır.
- Ayarlar → Gizlilik → Verilerimi Sil: cihazdaki tüm kayıtları ve online sıralamadaki kaydı siler.
- Ad girilmezse oyuncu "MisafirNNNN" olarak görünür. Avatar: hazır erkek/kadın avatar ya da kendi fotoğrafın.

Online sıralama (Firebase, proje `kulego-81126`): online seri galibiyeti 3 puan; Skorlar → Haftalık / Dünya.
- Firebase konsolunda: Authentication → Sign-in method → **Anonymous** açık; Firestore Database (europe-west3) oluşturulmuş olmalı.
- Güvenlik kuralları `firestore.rules` dosyasındadır: Firestore Database → Rules sekmesine yapıştırıp **Publish**. Kurallar, iki oyuncu aynı kazananı bildirmeden puan verilmesine izin vermez.
- Testler gerçek projeye dokunmaz; `tests/` içindeki Firebase emülatörüyle çalışır (Java 21 gerekir).

Haftalık turnuva (menü → Turnuva): eleme usulü, en fazla 64 oyuncu.
- Kayıt hafta boyunca açık, Cumartesi 20:00'de (Türkiye saati) başlar; her tur 20 dk, 3 maçta 2 kazanan seri.
- Eşleşme ağacı kayıt listesinden her telefonda aynı şekilde çıkar; oyuncu sayısı tutmazsa bazıları turu bay geçer.
- İki oyuncu da sonucu bildirir: aynı bildirim kazananı belirler; tur sonunda tek bildirim varsa (rakip gelmedi ya da çıktı) bildiren geçer; ikisi de kendini kazanan bildirirse ikisi de elenir.
- Zamanlama `firestore.rules` (tOff/tRound/tGrace) ve `index.html` (TOUR) içinde aynı olmalıdır.
