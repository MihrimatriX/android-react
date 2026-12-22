# WebDroid

<p align="center"><img src="docs/screenshot.jpg" width="420" alt="WebDroid ana ekranı / home screen" /></p>

[Türkçe](#türkçe) · [English](#english)

## Türkçe

Tarayıcıda çalışan bir Android telefonu. Kasasını Galaxy S22'ye, görünüşünü ve hareketlerini o telefonun son sürümü olan One UI 8'e olabildiğince yaklaştırdık. İçindeki uygulamalar da çalışıyor: iki sekme açıp birbirinizi arayabilir, mesajlaşabilir, bilgisayarınızın kamerasıyla fotoğraf çekip galeride görebilirsiniz.

Kurmadan denemek için: https://mihrimatrix.github.io/android-react/. Bu sürümün sunucusu yok, veriler tarayıcınızda kalır. Arama ve mesaj yalnızca aynı tarayıcıdaki sekmeler arasında çalışır, İnternet uygulaması da çoğu siteyi açamaz.

### Çalıştırmak

```bash
bun install
bun dev
```

Ardından http://localhost:4321 adresini açın. İlk açılışta dil, ad, ekran kilidi ve duvar kağıdı için kısa bir kurulum var.

### Telefonda neler var

- Sağ üstten aşağı kaydırınca hızlı panel, sol üstten kaydırınca bildirimler açılır. Tek panel isterseniz Ayarlar > Bildirimler'den değiştirin.
- Sağ kenardaki tutamaç kenar panelini, yan tuşa uzun basmak güç menüsünü, ana ekranda boş bir yere uzun basmak düzenleme ekranını açar.
- Ekran kapanınca Always On Display saati ve bildirimleri gösterir. Saat stilini Ayarlar > Kilit ekranı ve AOD'den seçin.
- Modlar ve Rutinler ayarları topluca değiştirir, bitince eski hâline getirir.
- Notlar'da kalemle yazabilir, Galeri'de fotoğraf düzenleyebilir, Hesap Makinesi'nde birim çevirebilirsiniz. Haritalar ve Ses Kaydedici'yi Galaxy Store'dan yükleyin.
- Samsung Health'te adım sensörü yoktur: yürüyüş ve koşular süreye göre tahmini adım ekler, adımı elle de girebilirsiniz.

### Bilmekte fayda var

- İkinci bir telefon için telefonun yanındaki araç çubuğunda en alttaki düğmeye basın ya da adrese `?device=bir-isim` ekleyin. Her cihazın kendi numarası olur.
- Klavye: `Esc` geri, `F7` güç, `F8` / `F9` ses, `F7` + `F8` ekran görüntüsü.
- Veriler sunucuda, `data/` klasöründeki SQLite dosyasında cihaz başına tutulur.
- Her uygulama `src/apps/` altında tek bir dosya. Yeni bir uygulama için mevcut birini (ör. `calculator.tsx`) örnek alıp `src/apps/index.ts`'e ekleyin. Uygulamalar birbirini import etmez, intent'lerle konuşur.
- Testler `bun test`, kurallar `bun run lint`.
- `bun run build:pages` sunucusuz sürümü `dist/` klasörüne derler. Orada `src/static/sw.ts` adlı Service Worker, sunucunun `/api` adreslerini IndexedDB ile yanıtlar. `main`'e yapılan her push bu sürümü GitHub Pages'e yayınlar.

Bun, React 19, TypeScript, Tailwind ve Zustand ile yazıldı. Harita OpenStreetMap, hava durumu Open-Meteo kullanıyor; ikisi de API anahtarı istemiyor.

Bu bir hobi projesidir; Samsung veya Google ile bağlantısı yoktur. Samsung, Galaxy ve One UI, Samsung Electronics'in; Google ve Android, Google LLC'nin markalarıdır.

## English

An Android phone that runs in your browser. Its body follows the Galaxy S22, and its look and motion follow One UI 8, the last version that phone received, as closely as we could get. Its apps work: open two tabs and you can call each other, text, or take a photo with your computer's camera and find it in the gallery.

To try it without installing anything: https://mihrimatrix.github.io/android-react/. That version has no server, so your data stays in your browser. Calls and messages only reach other tabs in the same browser, and the Internet app can't open most sites.

### Running it

```bash
bun install
bun dev
```

Then open http://localhost:4321. The first launch walks you through language, name, screen lock and wallpaper.

### What the phone does

- Swipe down from the top right for the quick panel, from the top left for notifications. For a single panel, change it in Settings > Notifications.
- The handle on the right edge opens the edge panel, holding the side key opens the power menu, and holding an empty spot on the home screen opens the home editor.
- When the screen goes off, Always On Display shows the clock and notifications. Pick a clock style in Settings > Lock screen and AOD.
- Modes and Routines change several settings at once and restore them afterwards.
- Write with a pen in Notes, edit photos in Gallery, and convert units in Calculator. Maps and Voice Recorder come from the Galaxy Store.
- Samsung Health has no step sensor: walks and runs add estimated steps from their duration, and you can enter steps yourself.

### Good to know

- For a second phone, press the bottom button on the toolbar next to the phone, or add `?device=some-name` to the URL. Every device gets its own number.
- Keyboard: `Esc` back, `F7` power, `F8` / `F9` volume, `F7` + `F8` screenshot.
- Data lives on the server, one SQLite file in `data/`, kept per device.
- Each app is a single file in `src/apps/`. To add one, copy an existing app (say `calculator.tsx`) and register it in `src/apps/index.ts`. Apps never import each other; they talk through intents.
- Tests: `bun test`. Project rules: `bun run lint`.
- `bun run build:pages` builds the serverless version into `dist/`. There a service worker, `src/static/sw.ts`, answers the server's `/api` routes from IndexedDB. Every push to `main` publishes it to GitHub Pages.

Built with Bun, React 19, TypeScript, Tailwind and Zustand. Maps come from OpenStreetMap and weather from Open-Meteo. Neither needs an API key.

This is a hobby project and is not affiliated with Samsung or Google. Samsung, Galaxy and One UI are trademarks of Samsung Electronics; Google and Android are trademarks of Google LLC.
