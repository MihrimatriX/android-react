import { dayKey, formatDate, getApp, pick, usageOf, useBattery, useInstalledApps, useLang, useNow, useSettings, useT, useUsage, type AppDef, type AppProps } from "../kernel";
import { AppGlyph, Icon, Scaffold } from "../ui";


const S = {
  name: ["Now Brief", "Now Brief"],
  description: ["Hava, takvim, anımsatıcı ve sağlık verilerinizden günün özeti", "Your day at a glance from weather, calendar, reminders and health"],
  goodNight: ["İyi geceler", "Good night"], goodMorning: ["Günaydın", "Good morning"], goodDay: ["İyi günler", "Good afternoon"], goodEvening: ["İyi akşamlar", "Good evening"],
  morningText: ["Güne başlarken bilmeniz gerekenler", "What to know as you start the day"],
  dayText: ["Gününüzün bugüne kadarki özeti", "Your day so far"],
  eveningText: ["Bugünün özeti ve yarın sizi bekleyenler", "Today in review and what's ahead tomorrow"],
  charge: ["Pil %{n}", "Battery {n}%"], chargeLow: ["Yatmadan önce telefonunuzu şarja takın", "Plug in your phone before bed"], chargeFine: ["Günün kalanı için yeterli", "Enough for the rest of the day"], charging: ["Şarj oluyor", "Charging"],
  screenTime: ["Bugünkü ekran süresi", "Screen time today"], hours: ["{h} sa {m} dk", "{h} hr {m} min"], minutes: ["{m} dk", "{m} min"], mostUsed: ["En çok {app}", "Mostly {app}"],
  more: ["Takvime etkinlik ve Anımsatıcı'ya görev ekledikçe özetiniz zenginleşir.", "Your brief gets richer as you add events and reminders."],
} as const;

type Part = "goodNight" | "goodMorning" | "goodDay" | "goodEvening";
const SKY: Record<Part, string> = {
  goodMorning: "linear-gradient(170deg, #7fb6ff, #c5b6ff 45%, #ffc2a1)",
  goodDay: "linear-gradient(170deg, #4d9bff, #8fc4ff 50%, #ffe0b5)",
  goodEvening: "linear-gradient(170deg, #3c3f9e, #a45fc0 50%, #ff9a7a)",
  goodNight: "linear-gradient(170deg, #12163f, #3a2f7d 55%, #7a55b5)",
};
const partOf = (hour: number): Part => {
  if (hour < 5 || hour >= 22) return "goodNight";
  if (hour < 12) return "goodMorning";
  return hour < 18 ? "goodDay" : "goodEvening";
};

/** Every installed app may bring its own card (`Brief` in its definition); the brief only orders and frames them. */
function Brief({ os }: AppProps) {
  const t = useT(S);
  const lang = useLang();
  const now = useNow();
  const name = useSettings(state => state.userName);
  const apps = useInstalledApps();
  const battery = useBattery();
  const usage = useUsage(state => usageOf(state.days, dayKey(now)).apps);
  const part = partOf(new Date(now).getHours());
  const late = part === "goodEvening" || part === "goodNight";
  const seconds = Object.values(usage).reduce((sum, value) => sum + value, 0);
  const favourite = getApp(Object.entries(usage).sort(([, a], [, b]) => b - a)[0]?.[0] ?? "");
  const level = Math.round(battery.level * 100);
  let batteryText = t(late && level < 50 ? "chargeLow" : "chargeFine");
  if (battery.charging) batteryText = t("charging");
  const card = "rise rounded-card bg-surface-container/85 p-5 text-on-surface backdrop-blur-xl";
  return (
    <div className="h-full" style={{ background: SKY[part] }}>
      <Scaffold title="" onBack={os.back} dark={part === "goodNight" || part === "goodEvening"} className="bg-transparent!">
        <div className="flex flex-col gap-3 px-4 pb-10">
          <header className={`px-3 pt-4 pb-5 ${part === "goodDay" || part === "goodMorning" ? "text-[#1d2247]" : "text-white"}`}>
            <p className="text-label opacity-80">{formatDate(now, { weekday: "long", day: "numeric", month: "long" }, lang)}</p>
            <h1 className="mt-1 text-[2.25rem] leading-tight font-bold tracking-tight">{t(part)}{name && `, ${name}`}</h1>
            <p className="mt-1 text-body-lg opacity-85">{t(late ? "eveningText" : part === "goodMorning" ? "morningText" : "dayText")}</p>
          </header>
          {apps.map(app => app.Brief && (
            <button key={app.id} type="button" onClick={() => void os.startActivity({ app: app.id, action: "MAIN" })} className={`${card} text-left empty:hidden`}>
              <app.Brief />
            </button>
          ))}
          <div className={`${card} flex items-center gap-4`}>
            <Icon name={battery.charging ? "battery_charging_full" : "battery_5_bar"} filled size={32} className={level <= 20 ? "text-error" : "text-[#1ea557]"} />
            <div><p className="text-title font-semibold">{t("charge", { n: level })}</p><p className="text-body text-on-surface-variant">{batteryText}</p></div>
          </div>
          {seconds >= 60 && (
            <button type="button" onClick={() => void os.startActivity({ app: "settings", action: "MAIN", extras: { page: "wellbeing" } })} className={`${card} flex items-center gap-4 text-left`}>
              {favourite ? <AppGlyph app={favourite} size={40} /> : <Icon name="hourglass_top" />}
              <div>
                <p className="text-body text-on-surface-variant">{t("screenTime")}</p>
                <p className="text-title font-semibold">{t(seconds >= 3600 ? "hours" : "minutes", { h: Math.floor(seconds / 3600), m: Math.floor(seconds / 60) % 60 })}{favourite && ` • ${t("mostUsed", { app: pick(favourite.name, undefined, lang) })}`}</p>
              </div>
            </button>
          )}
          <p className={`px-3 pt-2 text-center text-body-sm ${part === "goodDay" || part === "goodMorning" ? "text-[#1d2247]/75" : "text-white/70"}`}>{t("more")}</p>
        </div>
      </Scaffold>
    </div>
  );
}

export default {
  id: "brief",
  name: S.name,
  icon: "wb_twilight",
  tint: { hue: 285 },
  description: S.description,
  system: true,
  Component: Brief,
} satisfies AppDef;
