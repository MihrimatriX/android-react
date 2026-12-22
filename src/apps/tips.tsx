import { pick, useLang, useT, type AppDef, type AppProps, type Intent, type Text } from "../kernel";
import { Button, Icon, Scaffold } from "../ui";

const S = {
  name: ["İpuçları", "Tips"],
  description: ["Telefonunuzun hareketleri, tuşları ve One UI 8 özellikleri", "Gestures, keys and One UI 8 features of your phone"],
  tryIt: ["Dene", "Try it"],
} as const;

interface Tip {
  icon: string;
  title: Text;
  text: Text;
  intent?: Intent;
}

const page = (name: string): Intent => ({ app: "settings", action: "MAIN", extras: { page: name } });
const SECTIONS: { title: Text; tone: string; tips: Tip[] }[] = [
  {
    title: ["One UI 8'de yenilikler", "New in One UI 8"], tone: "from-[#4d8dff] to-[#8a5cff]",
    tips: [
      { icon: "dashboard_customize", title: ["Hızlı ayarları düzenleyin", "Arrange the quick settings"], text: ["Sağ üstten aşağı kaydırıp kaleme dokunun; düğmeleri sürükleyerek yerlerini değiştirin.", "Swipe down from the top right, tap the pencil and drag the buttons to where you want them."] },
      { icon: "wb_twilight", title: ["Now Brief", "Now Brief"], text: ["Hava, takvim ve anımsatıcılarınız tek sayfada. Kilit ekranındaki Now bar'a dokunarak da açılır.", "Weather, calendar and reminders on one page. The Now bar on the lock screen opens it too."], intent: { app: "brief", action: "MAIN" } },
      { icon: "graphic_eq", title: ["Bixby ile konuşun", "Talk to Bixby"], text: ["Yan tuşu basılı tutun ve isteyin: \"7:30'a alarm kur\", \"karanlık modu aç\".", "Hold the side key and ask: \"set an alarm for 7:30\", \"turn on dark mode\"."], intent: { app: "bixby", action: "MAIN" } },
    ],
  },
  {
    title: ["Çoklu görev", "Multitasking"], tone: "from-[#12b5a0] to-[#2f86f6]",
    tips: [
      { icon: "splitscreen", title: ["Bölünmüş ekran", "Split screen"], text: ["Son uygulamalar ekranında uygulama simgesine dokunun ve \"Bölünmüş ekranda aç\"ı seçin. Çizgiyi sürükleyerek boyutu değiştirin.", "Tap an app icon in Recents and choose split screen. Drag the divider to resize."] },
      { icon: "picture_in_picture", title: ["Açılır pencere", "Pop-up view"], text: ["Kenar panelindeki bir uygulamayı basılı tutun; pencereyi üstünden taşıyın, köşesinden boyutlandırın.", "Hold an app in the Edge panel; move the window by its bar and resize it from the corner."], intent: page("advanced") },
      { icon: "mobile_hand", title: ["Tek elle kullanım", "One-handed mode"], text: ["Alt kenarın ortasından aşağı kaydırın. Çıkmak için ekranın dışına dokunun.", "Swipe down on the middle of the bottom edge. Tap outside the screen to leave."], intent: page("advanced") },
    ],
  },
  {
    title: ["Tuşlar ve kısayollar", "Keys and shortcuts"], tone: "from-[#ff8a4a] to-[#e0559a]",
    tips: [
      { icon: "photo_camera", title: ["Kamerayı hızla açın", "Open the camera fast"], text: ["Yan tuşa iki kez basın (bilgisayarda F7).", "Press the side key twice (F7 on a computer)."] },
      { icon: "screenshot", title: ["Ekran görüntüsü ve hızlı kilit", "Screenshot and quick lock"], text: ["Yan tuş ile Sesi kısma tuşuna birlikte kısa basın: ekran görüntüsü. Basılı tutun: telefon hemen kilitlenir. Bilgisayarda F7 ve F8.", "Press the side key and Volume down together for a screenshot; hold them to lock at once. F7 and F8 on a computer."] },
      { icon: "touch_app", title: ["Çift dokunup kapatın", "Double tap to sleep"], text: ["Ana ekranda boş bir yere iki kez dokunun.", "Tap an empty spot on the Home screen twice."], intent: page("advanced") },
    ],
  },
  {
    title: ["Kişiselleştirme", "Personalise"], tone: "from-[#8a5cff] to-[#e0559a]",
    tips: [
      { icon: "format_paint", title: ["Yeni bir tema deneyin", "Try a new theme"], text: ["Duvar kağıdı, saat ve simge rengi birlikte değişir.", "Wallpaper, clock and icon colours change together."], intent: { app: "themes", action: "MAIN" } },
      { icon: "routine", title: ["Rutin oluşturun", "Set up a routine"], text: ["Gece rutini ekranı ısıtır ve bildirimleri susturur.", "The night routine warms the screen and mutes notifications."], intent: page("modes") },
      { icon: "hourglass_top", title: ["Uygulamalara süre sınırı koyun", "Limit time in apps"], text: ["Dijital sağlık bölümünde günlük süre belirleyin.", "Set a daily limit in Digital Wellbeing."], intent: page("wellbeing") },
    ],
  },
];

function Tips({ os }: AppProps) {
  const t = useT(S);
  const lang = useLang();
  return (
    <Scaffold title={t("name")} large>
      {SECTIONS.map(section => (
        <section key={section.title[1]} className="mx-3 mb-4 overflow-hidden rounded-card bg-surface-container">
          <h2 className={`bg-gradient-to-r px-5 py-6 text-title-lg font-bold text-white ${section.tone}`}>{pick(section.title, undefined, lang)}</h2>
          <div className="divide-y divide-outline-variant px-5">
            {section.tips.map(tip => (
              <div key={tip.icon} className="flex gap-4 py-5">
                <Icon name={tip.icon} size={28} className="text-primary" />
                <div className="min-w-0 flex-1">
                  <h3 className="text-title font-semibold">{pick(tip.title, undefined, lang)}</h3>
                  <p className="pt-1 text-body text-on-surface-variant">{pick(tip.text, undefined, lang)}</p>
                  {tip.intent && <Button variant="tonal" className="mt-3" onClick={() => tip.intent && void os.startActivity(tip.intent)}>{t("tryIt")}</Button>}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </Scaffold>
  );
}

export default {
  id: "tips",
  name: S.name,
  icon: "lightbulb",
  tint: { hue: 85 },
  description: S.description,
  Component: Tips,
} satisfies AppDef;
