import type { ReactNode } from "react";
import { COMMON, useSettings, type LockKind, type SystemSettings } from "../../kernel";
import { Icon, ListItem, Radio, Switch } from "../../ui";

/* String table: one line per screen keeps the texts scannable. */
export const S = {
  ...COMMON,
  name: ["Ayarlar", "Settings"], description: ["Telefonunuzu yapılandırın", "Configure your phone"],
  noResults: ["Sonuç bulunamadı", "No results found"],
  connections: ["Bağlantılar", "Connections"], wifi: ["Wi-Fi", "Wi-Fi"], connected: ["Galaxy-5G ağına bağlı", "Connected to Galaxy-5G"], bluetooth: ["Bluetooth", "Bluetooth"], nfc: ["NFC ve temassız ödemeler", "NFC and contactless payments"], airplane: ["Uçak modu", "Airplane mode"], mobileData: ["Mobil veri", "Mobile data"], mobileDataHint: ["Wi-Fi kapalıyken internete mobil ağ üzerinden bağlanır", "Uses the mobile network when Wi-Fi is off"], hotspot: ["Mobil Erişim Noktası", "Mobile Hotspot"],
  modes: ["Modlar ve Rutinler", "Modes and Routines"], modesSection: ["Modlar", "Modes"], routinesSection: ["Rutinler", "Routines"], running: ["Çalışıyor", "Running"],
  sound: ["Sesler ve titreşim", "Sounds and vibration"], media: ["Medya", "Media"], ring: ["Zil sesi ve bildirimler", "Ringtone and notifications"], alarm: ["Alarm", "Alarm"], ringer: ["Ses modu", "Sound mode"], volume: ["Ses düzeyi", "Volume"], ringerSound: ["Ses", "Sound"], ringerVibrate: ["Titreşim", "Vibrate"], ringerSilent: ["Sessiz", "Mute"], touchSounds: ["Dokunma sesleri", "Touch interactions"], haptics: ["Dokunma titreşimi", "Touch vibration"],
  notifications: ["Bildirimler", "Notifications"], dnd: ["Rahatsız Etmeyin", "Do Not Disturb"], lockScreenNotes: ["Kilit ekranında bildirimler", "Lock screen notifications"], appNotes: ["Uygulama bildirimleri", "App notifications"], panels: ["Bildirim ve hızlı panel", "Notification and quick panels"], separate: ["Ayrı: sağdan hızlı panel, soldan bildirimler", "Separate: quick panel from the right"], together: ["Birlikte", "Together"],
  display: ["Ekran", "Display"], light: ["Açık", "Light"], dark: ["Koyu", "Dark"], auto: ["Bilgisayarın temasını kullan", "Follow the computer's theme"], brightness: ["Parlaklık", "Brightness"], eyeComfort: ["Göz konforu kalkanı", "Eye comfort shield"], eyeComfortHint: ["Mavi ışığı azaltarak ekranı ısıtır", "Limits blue light with warmer colours"], temperature: ["Renk sıcaklığı", "Color temperature"], timeout: ["Ekran zaman aşımı", "Screen timeout"], seconds: ["{n} saniye", "{n} seconds"], minutes: ["{n} dakika", "{n} minutes"], edge: ["Kenar panelleri", "Edge panels"], edgeHint: ["Sağ kenardaki tutamaçtan favori uygulamalar", "Favourite apps from the handle on the right edge"], navigation: ["Gezinme çubuğu", "Navigation bar"], gesture: ["Kaydırma hareketleri", "Swipe gestures"], buttons: ["Düğmeler", "Buttons"],
  wallpaper: ["Duvar kağıdı ve stil", "Wallpaper and style"], fromGallery: ["Galeri", "Gallery"], palette: ["Renk paleti", "Color palette"], paletteHint: ["Menü ve düğmeler duvar kağıdının renklerini alır", "Menus and buttons take colours from your wallpaper"], themedIcons: ["Paleti uygulama simgelerine uygula", "Apply palette to app icons"],
  home: ["Ana ekran", "Home screen"], labels: ["Uygulama etiketleri", "App labels"], labelsHint: ["Ana ekranda simgelerin altında adlarını gösterir", "Shows names under icons on the Home screen"],
  lockscreen: ["Kilit ekranı ve AOD", "Lock screen and AOD"], lockType: ["Ekran kilidi türü", "Screen lock type"], aod: ["Always On Display", "Always On Display"], aodHint: ["Ekran kapalıyken saati ve bildirimleri gösterir", "Shows the clock and notifications while the screen is off"], clockStyle: ["Saat stili", "Clock style"], none: ["Yok", "None"], swipe: ["Kaydır", "Swipe"], pin: ["PIN", "PIN"], pattern: ["Desen", "Pattern"], current: ["Mevcut kilidi doğrulayın", "Confirm your current lock"], choose: ["Yeni kilidi girin (en az 4)", "Enter the new lock (at least 4)"], repeat: ["Tekrar girin", "Enter it again"], mismatch: ["Eşleşmedi, tekrar deneyin", "Didn't match, try again"],
  security: ["Güvenlik ve gizlilik", "Security and privacy"], permissionManager: ["İzin yöneticisi", "Permission manager"], allowedCount: ["{n} / {total} uygulamaya izin verildi", "{n} of {total} apps allowed"], looksGood: ["İyi görünüyor", "Looks good"], needsLock: ["Güvenli ekran kilidi yok", "No secure screen lock"], secured: ["Ekran kilidi açık", "Screen lock is on"],
  location: ["Konum", "Location"], useLocation: ["Konum", "Location"],
  battery: ["Pil", "Battery"], level: ["%{n}", "{n}%"], charging: ["Şarj oluyor", "Charging"], onBattery: ["Pil kullanılıyor", "On battery power"], saver: ["Güç tasarrufu", "Power saving"], saverHint: ["Koyu modu açar, Always On Display'i kapatır", "Turns on Dark mode, turns off Always On Display"],
  care: ["Cihaz bakımı", "Device care"], optimize: ["Şimdi optimize et", "Optimize now"], optimized: ["{n} arka plan uygulaması kapatıldı", "Closed {n} background apps"], allGood: ["Telefonunuz iyi durumda", "Your phone is in good condition"], couldImprove: ["Optimize edilebilir", "Could be optimized"], memory: ["Bellek", "Memory"], openApps: ["{n} açık uygulama", "{n} open apps"], restart: ["Yeniden başlat", "Restart"],
  storage: ["Depolama", "Storage"], images: ["Görüntüler", "Images"], videos: ["Videolar", "Videos"], audio: ["Ses", "Audio"], documents: ["Belgeler", "Documents"], other: ["Diğer dosyalar", "Other files"],
  apps: ["Uygulamalar", "Apps"], openApp: ["Aç", "Open"], forceStop: ["Durmaya zorla", "Force stop"], uninstall: ["Kaldır", "Uninstall"], permissions: ["İzinler", "Permissions"], clearData: ["Verileri temizle", "Clear data"], cleared: ["Veriler temizlendi", "Data cleared"],
  permCamera: ["Kamera", "Camera"], permMicrophone: ["Mikrofon", "Microphone"], permLocation: ["Konum", "Location"], permStorage: ["Fotoğraflar ve videolar", "Photos and videos"], permNotifications: ["Bildirimler", "Notifications"], granted: ["İzin verildi", "Allowed"], once: ["Yalnızca bu sefer", "Only this time"], denied: ["İzin verilmedi", "Not allowed"], blocked: ["İzin verilmedi", "Not allowed"],
  general: ["Genel yönetim", "General management"], language: ["Dil", "Language"], dateTime: ["Tarih ve saat", "Date and time"], langTr: ["Türkçe", "Türkçe"], langEn: ["English (United States)", "English (United States)"], reset: ["Fabrika verilerine sıfırla", "Factory data reset"], resetConfirm: ["Tüm uygulamalar, dosyalar ve ayarlar silinecek.", "All apps, files and settings will be erased."],
  accessibility: ["Erişilebilirlik", "Accessibility"], fontSize: ["Yazı boyutu", "Font size"], sample: ["Örnek metin böyle görünecek", "This is how your text will look"], boldFont: ["Kalın yazı tipi", "Bold font"], reduceMotion: ["Animasyonları azalt", "Reduce animations"], showTaps: ["Dokunmaları göster", "Show taps"],
  update: ["Yazılım güncelleme", "Software update"], checking: ["Güncellemeler denetleniyor…", "Checking for updates…"], upToDate: ["Yazılımınız güncel", "Your software is up to date"], checkNow: ["Tekrar denetle", "Check again"],
  about: ["Telefon hakkında", "About phone"], model: ["Galaxy S22", "Galaxy S22"], modelNumber: ["Model numarası", "Model number"], serial: ["Seri numarası", "Serial number"], edit: ["Düzenle", "Edit"], ownersPhone: ["{name} - S22", "{name}'s S22"], kernel: ["Çekirdek sürümü", "Kernel version"], baseband: ["Ana bant sürümü", "Baseband version"], knox: ["Knox sürümü", "Knox version"], securityPatch: ["Android güvenlik yaması düzeyi", "Android security patch level"], batteryInfo: ["Pil bilgileri", "Battery information"], capacity: ["Pil kapasitesi 3700 mAh (tipik)", "Battery capacity 3700 mAh (typical)"], legal: ["Yasal bilgiler", "Legal information"], softwareHint: ["Android ve One UI sürümü, yapım numarası", "Android and One UI version, build number"], modelName: ["Model adı", "Model name"], phoneNumber: ["Telefon numarası", "Phone number"], oneUi: ["One UI sürümü", "One UI version"], version: ["Android sürümü", "Android version"], build: ["Yapım numarası", "Build number"], stepsAway: ["Geliştirici modu için {n} dokunuş kaldı", "{n} more taps to turn on Developer mode"], nowDeveloper: ["Geliştirici modu açıldı", "Developer mode has been turned on"],
  developer: ["Geliştirici seçenekleri", "Developer options"], animScale: ["Animasyon ölçeği", "Animation scale"],
  account: ["Samsung hesabı", "Samsung account"], accountName: ["Profil adı", "Profile name"], nameSaved: ["Ad kaydedildi", "Name saved"], thisDevice: ["Bu telefon", "This phone"],
  devices: ["Bağlı cihazlar", "Connected devices"], smartthings: ["SmartThings", "SmartThings"], smartthingsHint: ["Işıkları, prizi ve termostatı telefondan yönetin", "Control lights, plugs and the thermostat from your phone"], secondPhone: ["Başka bir telefon aç", "Open another phone"], secondPhoneHint: ["Yeni sekmede kendi numarası olan ikinci bir telefon başlatır; birbirinizi arayıp mesajlaşabilirsiniz", "Starts a second phone with its own number in a new tab; the two can call and text each other"],
  galaxyAi: ["Galaxy AI", "Galaxy AI"], aiNote: ["Buradaki özellikler telefonunuzdaki takvim, hatırlatıcı ve kullanım verileriyle bu cihazda çalışır. Yalnızca sesli komutlar, tarayıcınızın konuşma tanıma hizmetini kullanır.", "These features work on this device with the calendar, reminders and usage data on your phone. Only voice commands use your browser's speech recognition service."], brief: ["Now Brief", "Now Brief"], briefHint: ["Gününüzün özetini kilit ekranında gösterir", "Shows a summary of your day on the lock screen"], openBrief: ["Now Brief'i aç", "Open Now Brief"], bixby: ["Bixby", "Bixby"], bixbyHint: ["Ayarları, alarmları ve uygulamaları konuşarak veya yazarak yönetin", "Control settings, alarms and apps by voice or text"],
  advanced: ["Gelişmiş özellikler", "Advanced features"], sideKey: ["Yan tuş", "Side button"], sideDouble: ["İki kez basınca Kamera", "Double press for Camera"], sideDoubleHint: ["Ekran kapalıyken de çalışır", "Works while the screen is off too"], sideHold: ["Basılı tutunca", "Press and hold"], sideBixby: ["Bixby'yi uyandır", "Wake Bixby"], sidePower: ["Kapatma menüsü", "Power off menu"], motions: ["Hareketler", "Motions and gestures"], oneHanded: ["Tek elle kullanım modu", "One-handed mode"], oneHandedHint: ["Ekranı küçültmek için alt kenarın ortasından aşağı kaydırın", "Swipe down on the middle of the bottom edge to shrink the screen"], doubleTap: ["Ekranı kapatmak için çift dokunun", "Double tap to turn off screen"], doubleTapHint: ["Ana ekranda veya kilit ekranında boş bir yere", "On an empty area of the Home or Lock screen"], multiWindow: ["Çoklu pencere", "Multi window"], multiWindowHint: ["Son uygulamalar ekranında uygulama simgesine dokunun: bölünmüş ekran veya açılır pencere", "Tap an app icon in Recents for split screen or pop-up view"],
  finder: ["Bulucu arama çubuğu", "Finder search bar"], finderHint: ["Favori uygulamaların üstünde", "Above your favourite apps"],
  wellbeing: ["Dijital sağlık", "Digital Wellbeing"], today: ["Bugün", "Today"], screenTime: ["Ekran süresi", "Screen time"], unlocks: ["Kilit açma", "Unlocks"], received: ["Bildirim", "Notifications"], mostUsed: ["En çok kullanılan uygulamalar", "Most used apps"], noUsage: ["Bu gün için kullanım kaydı yok", "No usage recorded for this day"], timer: ["Uygulama zamanlayıcısı", "App timer"], timerFor: ["{app} için günlük süre", "Daily time for {app}"], noTimer: ["Zamanlayıcı yok", "No timer"], timerLeft: ["Günlük sınır {time}", "Daily limit {time}"], spentHours: ["{h} sa {m} dk", "{h} hr {m} min"], spentMinutes: ["{m} dk", "{m} min"], spentSeconds: ["{s} sn", "{s} sec"], usageToday: ["Bugünkü kullanım", "Usage today"], usageShare: ["Ekran süresine göre", "By screen time"],
  diagnostics: ["Tanılama", "Diagnostics"], diagnosticsHint: ["Dokunmatik ekranı, ekranı, hoparlörü ve titreşimi sınayın", "Test the touch screen, display, speaker and vibration"], askBixby: ["Bixby'ye sor", "Ask Bixby"], testTouch: ["Dokunmatik ekran", "Touch screen"], testTouchHint: ["Tüm kareleri boyayın", "Paint every square"], testDisplay: ["Ekran renkleri", "Display colours"], testDisplayHint: ["Sonraki renk için dokunun", "Tap for the next colour"], testSpeaker: ["Hoparlör", "Speaker"], testVibration: ["Titreşim", "Vibration"], testCamera: ["Kamera", "Camera"], testMicrophone: ["Mikrofon", "Microphone"], runTest: ["Sına", "Test"], passed: ["Normal", "Normal"], notFound: ["Bulunamadı", "Not found"], played: ["Çalındı", "Played"],
  precise: ["Kesin konumu kullan", "Use precise location"], preciseHint: ["Kapalıyken yaklaşık konum paylaşılır", "When off, the approximate location is shared"], tips: ["İpuçları ve kullanıcı kılavuzu", "Tips and user manual"],
  checkUpdates: ["Güncellemeleri denetle", "Check for updates"], currentVersion: ["Geçerli sürüm", "Current version"], osNote: ["Android 16 tabanlı", "Based on Android 16"], software: ["Yazılım bilgileri", "Software information"],
  themes: ["Temalar", "Themes"], safety: ["Güvenlik ve acil durum", "Safety and emergency"], medical: ["Tıbbi bilgiler", "Medical info"], medicalHint: ["Kan grubu, alerjiler, ilaçlar", "Blood type, allergies, medication"], emergencyContacts: ["Acil durum kişileri", "Emergency contacts"], emergencyCall: ["112'yi ara", "Call 112"], accounts: ["Hesaplar ve yedekleme", "Accounts and backup"], google: ["Google", "Google"], googleSearch: ["Google'da ara", "Search Google"], maps: ["Haritalar", "Maps"],
  quickShare: ["Quick Share", "Quick Share"], quickShareHint: ["Yakındaki cihazlar bu telefonla paylaşım yapabilir", "Nearby devices can share with this phone"], windowsLink: ["Windows ile bağlantı", "Link to Windows"], windowsLinkHint: ["Bildirimler bu sayfa arka plandayken bilgisayarınızda da görünür", "Notifications also appear on your computer while this page is in the background"], autoRotate: ["Otomatik döndür", "Auto rotate"], disclaimer: ["Bir hobi simülasyonudur; Samsung veya Google ile bağlantısı yoktur.", "A hobby simulation, not affiliated with Samsung or Google."],
} as const;

export type Key = keyof typeof S;

export const set = (patch: Partial<SystemSettings>) => useSettings.setState(patch);
export const toggleIn = (list: string[], item: string, present: boolean) => (present ? [...new Set([...list, item])] : list.filter(entry => entry !== item));
export const isSecure = (kind: LockKind) => kind === "pin" || kind === "pattern";
/** An empty element between list items starts a new card. */
export const Gap = () => <div className="h-5.5" />;

/** Round icon at the start of a settings row: a fixed One UI colour, or one made from a hue. */
export function Badge({ icon, hue = 255, color }: { icon: string; hue?: number; color?: string }) {
  return (
    <span className="grid size-7.5 shrink-0 place-items-center rounded-full text-white" style={{ background: color ?? `oklch(0.62 0.17 ${hue})` }}>
      <Icon name={icon} filled size={18} />
    </span>
  );
}

export function Toggle({ label, hint, value, onChange, icon, leading }: { label: string; hint?: string; value: boolean; onChange: (value: boolean) => void; icon?: string; leading?: ReactNode }) {
  return <ListItem icon={icon} leading={leading} headline={label} supporting={hint} trailing={<Switch checked={value} label={label} onChange={onChange} />} onClick={() => onChange(!value)} />;
}

export function Choice<T extends string | number>({ options, value, onChange }: { options: Array<[T, string]>; value: T; onChange: (value: T) => void }) {
  return options.map(([option, label]) => (
    <ListItem key={String(option)} leading={<Radio checked={value === option} onChange={() => onChange(option)} label={label} />} headline={label} onClick={() => onChange(option)} />
  ));
}

/** A slider with its label, styled as a row of the surrounding card. */
export function SliderRow({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="card-row px-5 py-3.5">
      {label && <p className="pb-2 text-row font-medium">{label}</p>}
      {children}
    </div>
  );
}


/** [back glass light, back glass, metal] of the S22's launch colours. */
const BODY = { white: ["#ffffff", "#ebe9e6", "#c9bdb8"], black: ["#34353a", "#17181b", "#46474d"], green: ["#3f6354", "#22392f", "#5f8373"], pink: ["#fbe3da", "#efc8ba", "#dcb09f"] } as const;

/** The S22's back, drawn small for the care and about pages: three lenses on a metal island that grows out of the frame. */
export function PhonePicture({ className = "h-36" }: { className?: string }) {
  const [light, glass, metal] = BODY[useSettings(state => state.bodyColor)];
  return (
    <svg viewBox="0 0 90 184" aria-hidden className={className}>
      <defs>
        <linearGradient id="phone-back" x2="1" y2="1"><stop stopColor={light} /><stop offset="1" stopColor={glass} /></linearGradient>
        <radialGradient id="phone-lens"><stop offset=".3" stopColor="#26324f" /><stop offset=".62" stopColor="#0c0d12" /><stop offset=".85" stopColor="#23252c" /><stop offset="1" stopColor="#0a0b0d" /></radialGradient>
      </defs>
      <rect x="1.5" y="1.5" width="87" height="181" rx="12" fill="url(#phone-back)" stroke={metal} strokeWidth="2.5" />
      <path d="M13.5 1.5H26c5 0 8.5 3.5 8.5 8.5v53c0 6-3.5 9.5-9.5 9.5H1.5v-59a12 12 0 0 1 12-12z" fill={metal} />
      {[16, 37, 58].map(y => <circle key={y} cx="17.5" cy={y} r="8.2" fill="url(#phone-lens)" stroke="#fff" strokeOpacity=".25" />)}
      <circle cx="42.5" cy="16" r="3" fill="#fff6d8" stroke="#000" strokeOpacity=".18" />
    </svg>
  );
}

/** Time spent, in the two largest units that say something. */
export function spent(t: (key: Key, vars?: Record<string, number>) => string, seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes >= 60) return t("spentHours", { h: Math.floor(minutes / 60), m: minutes % 60 });
  return minutes ? t("spentMinutes", { m: minutes }) : t("spentSeconds", { s: Math.floor(seconds) });
}
