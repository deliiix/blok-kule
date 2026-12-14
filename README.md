# Kulego

Telefonda oynanan 3D fizikli blok kulesi oyunu. Tek dosya: `index.html` (Three.js + Rapier, CDN'den yüklenir). Logo: `logo.webp`, simge: `icon.png`.

Oyna: https://deliiix.github.io/blok-kule/

Android (test APK): https://github.com/deliiix/blok-kule/releases/download/apk/Kulego.apk — `main`'e gönderilen her oyun değişikliğinde GitHub Actions (`.github/workflows/apk.yml`) yeniden derler. Uygulama `android/` klasöründeki WebView kabuğudur; test anahtarıyla imzalıdır, mağaza sürümü için ayrı anahtar gerekir.

- Bloğu tut ve dışarı sürükle. Kuleyi yanlardaki ok düğmeleriyle ya da boş alanda sürükleyerek döndür.
- Çekilen bloğu kulenin tepesinde parlayan yerlerden birine koy.
- Kuleyi deviren kaybeder.
- Modlar: tek oyuncu (Kolay/Orta/Zor), aynı telefonda iki kişi, online (rastgele rakip ya da 4 haneli oda koduyla arkadaş).
- Online oyun eşler arası (WebRTC, PeerJS) çalışır; kendi sunucusu yoktur, eşleştirme için PeerJS'in ücretsiz genel sunucusu kullanılır. Sırası gelen oyuncunun telefonu fiziği hesaplar, diğer telefon izler.
- Ayarlar → Çekilen Blok: "Üste Ekle" ya da "Kutuya At" (blok masadaki kutuya atılır, kule uzamaz).
- Ad girilmezse oyuncu "MisafirNNNN" olarak görünür. Avatar: hazır erkek/kadın avatar ya da kendi fotoğrafın.
