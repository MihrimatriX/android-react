import { useEffect, useState } from "react";
import { appStore, COMMON, formatDate, formatPercent, formatTime, pick, useLang, useLightStatusBar, useNow, useOnline, useT, type AppDef, type AppProps, type Os } from "../kernel";
import { Button, EmptyState, ErrorState, Icon, IconButton, ListItem, Loading, OfflineState, Scaffold, SearchField, Sheet } from "../ui";

const S = {
  ...COMMON,
  name: ["Hava Durumu", "Weather"],
  description: ["Konumunuza göre anlık, saatlik ve 7 günlük tahmin", "Current, hourly and 7-day forecast for your location"],
  useLocation: ["Konumumu kullan", "Use my location"],
  chooseCity: ["Şehir seçin", "Choose a city"],
  noPlace: ["Hava durumunu görmek için bir konum seçin", "Choose a location to see the weather"],
  feelsLike: ["Hissedilen {n}°", "Feels like {n}°"],
  humidity: ["Nem", "Humidity"],
  wind: ["Rüzgâr", "Wind"],
  speed: ["{n} km/sa", "{n} km/h"],
  uv: ["UV endeksi", "UV index"],
  sun: ["Gün doğumu ve batımı", "Sunrise and sunset"],
  low: ["Düşük", "Low"], moderate: ["Orta", "Moderate"], high: ["Yüksek", "High"], veryHigh: ["Çok yüksek", "Very high"],
  dry: ["Kuru", "Dry"], comfortable: ["Rahat", "Comfortable"], humid: ["Nemli", "Humid"],
  breeze: ["Hafif esinti", "Light breeze"], windy: ["Rüzgârlı", "Windy"], strongWind: ["Kuvvetli rüzgâr", "Strong wind"],
  myLocation: ["Konumum", "My location"],
  updated: ["Güncellendi {time}", "Updated {time}"],
  clear: ["Açık", "Clear"], cloudy: ["Parçalı bulutlu", "Partly cloudy"], overcast: ["Kapalı", "Overcast"], fog: ["Sisli", "Fog"], drizzle: ["Çisenti", "Drizzle"],
  rain: ["Yağmurlu", "Rain"], snow: ["Karlı", "Snow"], showers: ["Sağanak", "Showers"], storm: ["Gök gürültülü fırtına", "Thunderstorm"],
} as const;

type Condition = "clear" | "cloudy" | "overcast" | "fog" | "drizzle" | "rain" | "snow" | "showers" | "storm";
const ICONS: Record<Condition, string> = { clear: "sunny", cloudy: "partly_cloudy_day", overcast: "cloud", fog: "foggy", drizzle: "rainy_light", rain: "rainy", snow: "weather_snowy", showers: "rainy_heavy", storm: "thunderstorm" };

/** WMO weather interpretation codes, grouped the way forecast apps present them. */
export function conditionOf(code: number): Condition {
  if (code === 0) return "clear";
  if (code <= 2) return "cloudy";
  if (code === 3) return "overcast";
  if (code <= 48) return "fog";
  if (code <= 57) return "drizzle";
  if (code <= 67) return "rain";
  if (code <= 77 || code === 85 || code === 86) return "snow";
  if (code <= 82) return "showers";
  return "storm";
}

interface Forecast {
  current: { temperature_2m: number; apparent_temperature: number; relative_humidity_2m: number; wind_speed_10m: number; weather_code: number };
  hourly: { time: string[]; temperature_2m: number[]; weather_code: number[]; precipitation_probability?: number[] };
  daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max?: number[]; uv_index_max?: number[]; sunrise?: string[]; sunset?: string[] };
}
type Place = { name: string; lat: number; lng: number };
const isNight = () => {
  const hour = new Date().getHours();
  return hour < 6 || hour >= 20;
};

const useWeather = appStore("weather", { place: null as Place | null, forecast: null as Forecast | null, updated: 0 });
const STALE_MS = 30 * 60000;
const CLOUD = "M20 52a13 13 0 0 1-1-26 18 18 0 0 1 34-4 15 15 0 0 1 4 30z";

/** One UI's weather pictures: a warm sun or moon behind round white clouds, with rain, snow or lightning below. */
export function WeatherArt({ condition, size, night }: { condition: Condition; size: number; night?: boolean }) {
  const sun = condition === "clear" || condition === "cloudy" || condition === "drizzle" || condition === "showers";
  const cloud = condition !== "clear";
  const heavy = condition === "overcast" || condition === "rain" || condition === "storm";
  const drops = { drizzle: 2, rain: 4, showers: 3, storm: 2, snow: 0, clear: 0, cloudy: 0, overcast: 0, fog: 0 }[condition];
  return (
    <svg viewBox="0 0 88 72" className="overflow-visible" style={{ width: `${size / 16}rem` }} aria-hidden>
      {sun && (night
        ? <path d="M46 6a22 22 0 1 0 20 31A19 19 0 0 1 46 6z" fill="#ffe9a8" />
        : <><circle cx="44" cy="28" r={cloud ? 23 : 27} fill="#e8b04a" /><circle cx="44" cy="28" r={cloud ? 18 : 21} fill="#f8cf6e" /></>)}
      {cloud && <path d={CLOUD} transform="translate(18 14) scale(.92)" fill={heavy ? "#dfe6ef" : "#fff"} />}
      {heavy && <path d={CLOUD} transform="translate(2 20) scale(.62)" fill="#fff" />}
      {condition === "fog" && <g stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".85"><path d="M16 64h50M26 71h34" /></g>}
      {Array.from({ length: drops }, (_, index) => <path key={index} d={`M${30 + index * 11} 63v6`} stroke="#8fd0ff" strokeWidth="4" strokeLinecap="round" />)}
      {condition === "snow" && [30, 43, 56].map(x => <circle key={x} cx={x} cy="66" r="3" fill="#fff" />)}
      {condition === "storm" && <path d="M56 58 48 68h7l-3 9 11-12h-7l4-7z" fill="#ffd257" />}
    </svg>
  );
}

/** Widget backdrops follow the sky, so the home screen changes with the weather. */
const SKIES: Record<Condition, string> = {
  clear: "bg-gradient-to-b from-[#4a80d8] to-[#76a3da]", cloudy: "bg-gradient-to-b from-[#5487d4] to-[#83a6d2]", overcast: "bg-gradient-to-b from-[#6d86a8] to-[#93a5bd]",
  fog: "bg-gradient-to-br from-zinc-400 to-slate-500", drizzle: "bg-gradient-to-br from-sky-500 to-slate-600", rain: "bg-gradient-to-br from-slate-500 to-indigo-700",
  snow: "bg-gradient-to-br from-sky-200 to-indigo-400", showers: "bg-gradient-to-br from-slate-600 to-blue-800", storm: "bg-gradient-to-br from-slate-700 to-purple-900",
};

async function refresh(os: Os, place: Place): Promise<void> {
  const fields = "current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code&hourly=temperature_2m,weather_code,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset";
  const response = await os.fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lng}&${fields}&timezone=auto&forecast_days=7`);
  if (!response.ok) throw new Error(String(response.status));
  useWeather.setState({ place, forecast: (await response.json()) as Forecast, updated: Date.now() });
}

const CARD = "rounded-card bg-[#0f2c5a]/28 px-5 py-4.5 backdrop-blur-xl";

/** The next 24 hours: a line through the temperatures, with the hour, the sky and the chance of rain. */
function Hourly({ forecast, from }: { forecast: Forecast; from: number }) {
  const lang = useLang();
  const { time, temperature_2m: temperatures, weather_code: codes, precipitation_probability: rain } = forecast.hourly;
  const hours = Array.from({ length: Math.min(24, time.length - from) }, (_, index) => from + index);
  const shown = hours.map(hour => temperatures[hour]);
  const [low, high] = [Math.min(...shown), Math.max(...shown)];
  const step = 58;
  const point = (index: number): [number, number] => [index * step + step / 2, 44 - ((shown[index] - low) / (high - low || 1)) * 26];
  const line = hours.map((_, index) => {
    const [x, y] = point(index);
    if (!index) return `M${x} ${y}`;
    const [px, py] = point(index - 1);
    return `C${px + step / 2} ${py} ${x - step / 2} ${y} ${x} ${y}`;
  }).join("");
  return (
    <div className="-mx-5 overflow-x-auto">
      <div className="relative" style={{ width: hours.length * step }}>
        <svg width={hours.length * step} height={62} className="absolute top-[5.25rem]" aria-hidden>
          <path d={line} fill="none" stroke="#ffd35c" strokeWidth={2.5} strokeLinecap="round" />
          {hours.map((hour, index) => <circle key={hour} cx={point(index)[0]} cy={point(index)[1]} r={index ? 2.5 : 4.5} fill={index ? "#ffd35c" : "#fff"} />)}
        </svg>
        <div className="flex">
          {hours.map(hour => {
            const at = new Date(time[hour]);
            return (
              <span key={hour} className="flex shrink-0 flex-col items-center text-center" style={{ width: step }}>
                <span className="text-label-sm text-white/80">{lang === "en" ? formatDate(at, { hour: "numeric" }, lang) : formatTime(at, lang)}</span>
                <span className="my-1.5 grid h-8 place-items-center"><WeatherArt condition={conditionOf(codes[hour])} size={30} night={at.getHours() < 6 || at.getHours() >= 20} /></span>
                <span className="text-title font-semibold tabular-nums">{Math.round(temperatures[hour])}°</span>
                <span className="mt-14 flex items-center gap-0.5 text-label-sm text-white/80"><Icon name="water_drop" filled size={12} className="text-[#8fd0ff]" />{formatPercent(rain?.[hour] ?? 0, lang)}</span>
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** The sun's way over the day, with the sun where it is now. */
function SunArc({ rise, set }: { rise: Date; set: Date }) {
  const now = useNow();
  const part = Math.min(1, Math.max(0, (now - rise.getTime()) / (set.getTime() - rise.getTime())));
  const angle = Math.PI * (1 - part);
  return (
    <svg viewBox="0 0 120 52" className="mt-2 w-full" aria-hidden>
      <path d="M10 46a50 40 0 0 1 100 0" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="2" strokeDasharray="3 4" />
      <path d="M2 46h116" stroke="#fff" strokeOpacity=".35" strokeWidth="1.5" />
      <circle cx={60 + Math.cos(angle) * 50} cy={46 - Math.sin(angle) * 40} r="6" fill="#ffd35c" />
    </svg>
  );
}

function Weather({ os }: AppProps) {
  const t = useT(S);
  const lang = useLang();
  const online = useOnline();
  const { place, forecast, updated } = useWeather();
  const clock = useNow();
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState("");
  const [cities, setCities] = useState<Place[]>([]);
  useLightStatusBar(!!forecast);

  const load = async (target: Place | null = place) => {
    if (!target) return;
    setState("loading");
    try {
      await refresh(os, target);
      setState("idle");
    } catch {
      setState("error");
    }
  };
  useEffect(() => {
    // A forecast saved before the app knew the chance of rain is fetched again.
    if (online && place && (Date.now() - updated > STALE_MS || !forecast?.daily.sunrise)) void load();
  }, [online]);

  const locateMe = async () => {
    setPicking(false);
    try {
      const { lat, lng } = await os.locate();
      const reverse = await os.fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=${lang}&lat=${lat}&lon=${lng}`).then(response => response.json() as Promise<{ name?: string }>).catch(() => ({ name: undefined }));
      await load({ name: reverse.name ?? pick(S.myLocation), lat, lng });
    } catch {
      setState("error");
    }
  };
  const chooseCity = (city: Place) => {
    setPicking(false);
    void load(city);
  };
  const searchCities = async (text: string) => {
    setQuery(text);
    if (text.trim().length < 2) return setCities([]);
    const response = await os.fetch(`https://geocoding-api.open-meteo.com/v1/search?count=8&language=${lang}&name=${encodeURIComponent(text)}`).catch(() => null);
    const data = (await response?.json().catch(() => null)) as { results?: { name: string; country?: string; latitude: number; longitude: number }[] } | null;
    setCities((data?.results ?? []).map(city => ({ name: [city.name, city.country].filter(Boolean).join(", "), lat: city.latitude, lng: city.longitude })));
  };

  const picker = (
    <Sheet open={picking} onClose={() => setPicking(false)} title={t("chooseCity")}>
      <div className="px-4 pb-2">
        <SearchField value={query} onChange={text => void searchCities(text)} placeholder={t("search")} />
      </div>
      <ListItem icon="my_location" headline={t("useLocation")} onClick={() => void locateMe()} />
      {cities.map(city => <ListItem key={`${city.lat},${city.lng}`} icon="location_city" headline={city.name} onClick={() => chooseCity(city)} />)}
    </Sheet>
  );
  if (!forecast || !place) {
    let body = <EmptyState icon="location_on" title={t("noPlace")} action={<div className="flex flex-col gap-3"><Button icon="my_location" onClick={() => void locateMe()}>{t("useLocation")}</Button><Button variant="text" onClick={() => setPicking(true)}>{t("chooseCity")}</Button></div>} />;
    if (!online) body = <OfflineState onRetry={() => void load()} />;
    else if (state === "loading") body = <Loading />;
    else if (state === "error") body = <ErrorState onRetry={() => (place ? void load() : setState("idle"))} />;
    return <Scaffold title={t("name")}>{body}{picker}</Scaffold>;
  }

  const { current, daily } = forecast;
  const condition = conditionOf(current.weather_code);
  const now = Math.max(0, forecast.hourly.time.findIndex(time => new Date(time).getTime() > clock - 3600000));
  const range = `↑${Math.round(daily.temperature_2m_max[0])}° / ↓${Math.round(daily.temperature_2m_min[0])}°`;
  const uv = daily.uv_index_max?.[0];
  const uvWord = uv === undefined ? "" : t(uv < 3 ? "low" : uv < 6 ? "moderate" : uv < 8 ? "high" : "veryHigh");
  const [rise, set] = [daily.sunrise?.[0], daily.sunset?.[0]].map(time => time && new Date(time));
  const small = (icon: string, label: string, value: string, note: string) => (
    <div className={`${CARD} flex min-h-34 flex-col`}>
      <span className="flex items-center gap-1.5 text-label text-white/85"><Icon name={icon} filled size={18} />{label}</span>
      <span className="mt-3 text-headline font-semibold tabular-nums">{value}</span>
      <span className="mt-auto text-body text-white/80">{note}</span>
    </div>
  );
  return (
    <div className={`h-full text-white ${isNight() ? "bg-gradient-to-b from-[#142850] to-[#3b5485]" : SKIES[condition]}`} style={{ paddingTop: "var(--inset-top)" }}>
      <div className="h-full overflow-y-auto" style={{ paddingBottom: "calc(var(--inset-bottom) + 1rem)" }}>
        <header className="flex h-14 items-center justify-end px-3">
          <IconButton icon="refresh" label={t("retry")} disabled={state === "loading"} onClick={() => void load()} />
          <IconButton icon="add_location_alt" label={t("chooseCity")} onClick={() => setPicking(true)} />
        </header>
        <div className="flex items-center justify-between px-7 pt-6 pb-10">
          <div className="min-w-0">
            <p className="text-[5.5rem] leading-none font-light tracking-tighter tabular-nums">{Math.round(current.temperature_2m)}°</p>
            <p className="mt-3 text-title-lg font-semibold">{t(condition)}</p>
            <p className="mt-1 flex items-center gap-1 text-title"><span className="truncate">{place.name.split(",")[0]}</span><Icon name="location_on" filled size={18} /></p>
            <p className="mt-2 text-body text-white/85 tabular-nums">{range} · {t("feelsLike", { n: Math.round(current.apparent_temperature) })}</p>
          </div>
          <WeatherArt condition={condition} size={132} night={isNight()} />
        </div>
        <div className="flex flex-col gap-2.5 px-3">
          {!online && <p className={`${CARD} text-center text-body`}>{t("offline")}</p>}
          <section className={CARD}><Hourly forecast={forecast} from={now} /></section>
          <section className={CARD}>
            {daily.time.map((day, index) => (
              <p key={day} className="flex h-11 items-center gap-2 text-title font-medium tabular-nums">
                <span className="flex-1 truncate">{index ? formatDate(new Date(day), { weekday: "long" }, lang) : t("today")}</span>
                <span className="flex w-14 items-center gap-1 text-label text-white/80"><Icon name="water_drop" filled size={14} className="text-[#8fd0ff]" />{formatPercent(daily.precipitation_probability_max?.[index] ?? 0, lang)}</span>
                <span className="grid w-11 place-items-center"><WeatherArt condition={conditionOf(daily.weather_code[index])} size={30} /></span>
                <span className="w-10 text-right">{Math.round(daily.temperature_2m_max[index])}°</span>
                <span className="w-10 text-right text-white/70">{Math.round(daily.temperature_2m_min[index])}°</span>
              </p>
            ))}
          </section>
          <div className="grid grid-cols-2 gap-2.5">
            {uv !== undefined && small("sunny", t("uv"), String(Math.round(uv)), uvWord)}
            {small("humidity_percentage", t("humidity"), formatPercent(current.relative_humidity_2m, lang), t(current.relative_humidity_2m < 40 ? "dry" : current.relative_humidity_2m < 70 ? "comfortable" : "humid"))}
            {small("air", t("wind"), t("speed", { n: Math.round(current.wind_speed_10m) }), t(current.wind_speed_10m < 20 ? "breeze" : current.wind_speed_10m < 40 ? "windy" : "strongWind"))}
            {rise && set && (
              <div className={`${CARD} min-h-34`}>
                <span className="flex items-center gap-1.5 text-label text-white/85"><Icon name="wb_twilight" filled size={18} />{t("sun")}</span>
                <SunArc rise={rise} set={set} />
                <span className="mt-1.5 flex justify-between text-label-sm tabular-nums"><span>{formatTime(rise, lang)}</span><span>{formatTime(set, lang)}</span></span>
              </div>
            )}
          </div>
          <p className="pt-2 text-center text-label-sm text-white/70">Open-Meteo · {t("updated", { time: formatTime(updated, lang) })}</p>
        </div>
      </div>
      {picker}
    </div>
  );
}

/** Launcher "at a glance" weather; refreshes itself when the cached forecast is stale. */
function WeatherWidget({ os }: { os: Os }) {
  const { place, forecast, updated } = useWeather();
  const online = useOnline();
  useEffect(() => {
    if (online && place && Date.now() - updated > STALE_MS) void refresh(os, place).catch(() => undefined);
  }, [online, place, updated, os]);
  const t = useT(S);
  const card = "relative flex size-full flex-col rounded-[1.75rem] p-4.5 text-left";
  if (!forecast || !place) {
    return (
      <span className={`${card} items-center justify-center gap-2 text-center text-white ${SKIES.clear}`}>
        <Icon name="add_location_alt" size={36} />
        <span className="text-label">{t("useLocation")}</span>
      </span>
    );
  }
  const condition = conditionOf(forecast.current.weather_code);
  return (
    <span className={`${card} justify-end text-white ${SKIES[condition]}`}>
      <span className="absolute top-3.5 right-3.5"><WeatherArt condition={condition} size={80} night={isNight()} /></span>
      <span className="text-[1.9375rem] leading-10 font-semibold tabular-nums">{Math.round(forecast.current.temperature_2m)}°</span>
      <span className="line-clamp-2 text-[0.9375rem] leading-5 font-medium">{t(condition)}</span>
      <span className="text-body opacity-80 tabular-nums">{Math.round(forecast.daily.temperature_2m_max[0])}° / {Math.round(forecast.daily.temperature_2m_min[0])}°</span>
      <span className="truncate pt-0.5 text-body opacity-75">{place.name.split(",")[0]}</span>
    </span>
  );
}

/** Now Brief: the sky now and today's range. */
function WeatherBrief() {
  const t = useT(S);
  const { place, forecast } = useWeather();
  if (!forecast || !place) return null;
  const condition = conditionOf(forecast.current.weather_code);
  return (
    <span className="flex items-center gap-4">
      <Icon name={ICONS[condition]} filled size={52} className="text-[#4d9bff]" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body text-on-surface-variant">{place.name.split(",")[0]}</span>
        <span className="block truncate text-title font-semibold">{t(condition)}</span>
        <span className="block text-body text-on-surface-variant tabular-nums">{Math.round(forecast.daily.temperature_2m_max[0])}° / {Math.round(forecast.daily.temperature_2m_min[0])}°</span>
      </span>
      <span className="text-[2.75rem] leading-none font-semibold tracking-tight tabular-nums">{Math.round(forecast.current.temperature_2m)}°</span>
    </span>
  );
}

export default {
  id: "weather",
  name: S.name,
  icon: "partly_cloudy_day",
  tint: { hue: 230 },
  description: S.description,
  permissions: ["location"],
  Component: Weather,
  Widget: WeatherWidget,
  Brief: WeatherBrief,
} satisfies AppDef;
