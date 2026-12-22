// budget: four complete tools (repeating alarms with snooze, timer, stopwatch with laps, world clock) behind one icon
import { Fragment, useState, type ReactNode } from "react";
import { appStore, COMMON, formatDate, formatDuration, formatTime, locale, pick, useLang, useNow, useT, type AppDef, type AppProps, type Lang, type Os } from "../kernel";
import { BottomNav, Button, Checkbox, EmptyState, Icon, IconButton, ListItem, ProgressRing, Scaffold, SearchField, Sheet, Switch, useFrame, useLongPress, Wheel } from "../ui";

const S = {
  ...COMMON,
  name: ["Saat", "Clock"],
  description: ["Alarm, zamanlayıcı, kronometre ve dünya saatleri", "Alarms, timer, stopwatch and world clocks"],
  alarm: ["Alarm", "Alarm"],
  clock: ["Dünya saati", "World clock"],
  timer: ["Zamanlayıcı", "Timer"],
  stopwatch: ["Kronometre", "Stopwatch"],
  noAlarms: ["Alarm yok", "No alarms"],
  addAlarm: ["Alarm ekle", "Add alarm"],
  snooze: ["Ertele", "Snooze"],
  lap: ["Tur", "Lap"],
  lapTime: ["Tur süresi", "Lap times"],
  overall: ["Toplam süre", "Overall time"],
  resume: ["Sürdür", "Resume"],
  inHours: ["Alarm {h} saat {m} dakika sonra", "Alarm in {h} hours {m} minutes"],
  inMinutes: ["Alarm {m} dakika sonra", "Alarm in {m} minutes"],
  allOff: ["Tüm alarmlar kapalı", "All alarms are off"],
  selected: ["{n} seçildi", "{n} selected"],
  tomorrow: ["Yarın", "Tomorrow"],
  everyDay: ["Her gün", "Every day"],
  every: ["Her {days}", "Every {days}"],
  alarmName: ["Alarm adı", "Alarm name"],
  sound: ["Alarm sesi", "Alarm sound"],
  soundName: ["Varsayılan ses", "Default sound"],
  snoozeFor: ["10 dakika", "10 minutes"],
  hour: ["Saat", "Hours"],
  minute: ["Dakika", "Minutes"],
  second: ["Saniye", "Seconds"],
  sameTime: ["Yerel saatle aynı", "Same as local time"],
  ahead: ["{n} saat ileride", "{n} hours ahead"],
  behind: ["{n} saat geride", "{n} hours behind"],
  timesUp: ["Süre doldu", "Time's up"],
  setIn: ["Alarm {h} sa {m} dk sonra çalacak", "Alarm set for {h} h {m} min from now"],
  addCity: ["Şehir ekle", "Add city"],
  channel: ["Alarmlar ve zamanlayıcılar", "Alarms & timers"],
} as const;

/** `days`: 0 = Sunday … 6 = Saturday; empty means it rings once. */
type AlarmItem = {
  id: string;
  hour: number;
  minute: number;
  days: number[];
  label: string;
  enabled: boolean;
  /** Rings without a sound: the phone only shows and vibrates. */
  silent?: boolean;
  /** No snoozing. */
  once?: boolean;
};

const useClock = appStore("clock", {
  alarms: [] as AlarmItem[],
  cities: ["Europe/London", "America/New_York", "Asia/Tokyo"],
  timer: { duration: 300000, endsAt: 0, remaining: 300000 },
  watch: { startedAt: 0, elapsed: 0, laps: [] as number[] },
});

/** Next ring time strictly after `from`; local Date arithmetic keeps DST and month ends right. */
export function nextOccurrence(alarm: Pick<AlarmItem, "hour" | "minute" | "days">, from: number): number {
  const base = new Date(from);
  for (let offset = 0; offset <= 7; offset++) {
    const candidate = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset, alarm.hour, alarm.minute, 0, 0);
    if (candidate.getTime() > from && (!alarm.days.length || alarm.days.includes(candidate.getDay()))) return candidate.getTime();
  }
  throw new Error("unreachable: a week always contains a matching day");
}

function saveAlarm(os: Os, alarm: AlarmItem, announce = true): void {
  const minutesOfDay = (item: AlarmItem) => item.hour * 60 + item.minute;
  useClock.setState(({ alarms }) => ({ alarms: [...alarms.filter(item => item.id !== alarm.id), alarm].sort((a, b) => minutesOfDay(a) - minutesOfDay(b)) }));
  if (!alarm.enabled) return os.cancelAlarm(alarm.id);
  const at = nextOccurrence(alarm, Date.now());
  os.setAlarm(alarm.id, at, { action: "ALARM", extras: { id: alarm.id } });
  const minutes = Math.round((at - Date.now()) / 60000);
  if (announce) os.toast(pick(S.setIn, { h: Math.floor(minutes / 60), m: minutes % 60 }));
}

function removeAlarms(os: Os, ids: string[]): void {
  useClock.setState(({ alarms }) => ({ alarms: alarms.filter(alarm => !ids.includes(alarm.id)) }));
  for (const id of ids) os.cancelAlarm(id);
}

function ring(os: Os, id: string, title: string, text: string, options: Pick<AlarmItem, "silent" | "once"> = {}): void {
  os.notify({
    id, fullScreen: "alarm", silent: options.silent, channel: "alarms", icon: "alarm", title, text,
    actions: [
      ...(options.once ? [] : [{ label: pick(S.snooze), icon: "snooze", intent: { action: "SNOOZE", app: "clock", extras: { id } } }]),
      { label: pick(S.stop), icon: "alarm_off", intent: { action: "DISMISS", app: "clock", extras: { id } } },
    ],
  });
}

/** A big clock whose AM or PM, on a 12-hour phone, is small beside the digits. */
function ClockText({ time, zone, seconds }: { time: number; zone?: string; seconds?: boolean }) {
  const lang = useLang();
  const text = new Intl.DateTimeFormat(locale(lang), { hour: lang === "en" ? "numeric" : "2-digit", minute: "2-digit", second: seconds ? "2-digit" : undefined, hour12: lang === "en", timeZone: zone }).format(time);
  const [, digits, half] = /^(.*?)(?:\s([AP]M))?$/.exec(text) ?? [];
  return <>{digits}{half && <span className="ml-1 text-[0.4em] font-medium tracking-normal">{half}</span>}</>;
}

const HOUR = 3600000;
const byWeek = [1, 2, 3, 4, 5, 6, 0];
/** Weekday names, Monday first, as One UI shows them outside the US. */
const weekdayNames = (lang: Lang, weekday: "narrow" | "short") => byWeek.map(day => ({ day, name: formatDate(new Date(2024, 0, 7 + day), { weekday }, lang) }));

/** "Yarın - 24 Ara Per" for the day an alarm rings on. */
function useRingDay() {
  const t = useT(S);
  const lang = useLang();
  const now = useNow();
  return (at: number) => {
    const days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / (24 * HOUR));
    const date = formatDate(at, { day: "numeric", month: "short", weekday: "short" }, lang);
    if (days > 1) return date;
    return `${t(days ? "tomorrow" : "today")} - ${date}`;
  };
}

/** Time of the next alarm, or 0 while all of them are off. */
function useNextAlarm(): number {
  const alarms = useClock(state => state.alarms);
  const now = useNow();
  const times = alarms.filter(alarm => alarm.enabled).map(alarm => nextOccurrence(alarm, now));
  return times.length ? Math.min(...times) : 0;
}

function AlarmsTab({ os, selected, onSelect }: { os: Os; selected: string[]; onSelect: (ids: string[]) => void }) {
  const t = useT(S);
  const lang = useLang();
  const now = useNow();
  const ringDay = useRingDay();
  const alarms = useClock(state => state.alarms);
  if (!alarms.length) return <EmptyState icon="alarm" title={t("noAlarms")} />;
  const toggle = (id: string) => onSelect(selected.includes(id) ? selected.filter(item => item !== id) : [...selected, id]);
  return (
    <div className="flex flex-col gap-2.5 px-3 pb-6">
      {alarms.map(alarm => (
        <AlarmCard key={alarm.id} selected={selected.includes(alarm.id)} onClick={() => (selected.length ? toggle(alarm.id) : os.push(`alarm/${alarm.id}`))} onLongPress={() => toggle(alarm.id)}>
          {selected.length > 0 && <Checkbox checked={selected.includes(alarm.id)} onChange={() => toggle(alarm.id)} />}
          <span className={`min-w-0 flex-1 ${alarm.enabled ? "" : "text-on-surface-variant opacity-70"}`}>
            {alarm.label && <span className="block truncate text-body font-medium">{alarm.label}</span>}
            <span className="block text-[2.125rem] leading-10 tracking-tight tabular-nums"><ClockText time={new Date(2026, 0, 1, alarm.hour, alarm.minute).getTime()} /></span>
          </span>
          {alarm.days.length > 0 && alarm.days.length < 7 ? (
            <span className="flex gap-1.5 text-label-sm" aria-label={weekdayNames(lang, "short").filter(({ day }) => alarm.days.includes(day)).map(({ name }) => name).join(", ")}>
              {weekdayNames(lang, "narrow").map(({ day, name }) => {
                const on = alarm.days.includes(day);
                return (
                  <span key={day} className={`relative w-2.5 text-center ${on ? (alarm.enabled ? "font-bold text-primary" : "font-bold") : "text-on-surface-variant opacity-60"}`}>
                    {on && <span className="absolute -top-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-current" />}
                    {name}
                  </span>
                );
              })}
            </span>
          ) : (
            <span className="text-note text-on-surface-variant">{alarm.days.length ? t("everyDay") : ringDay(nextOccurrence(alarm, now))}</span>
          )}
          <Switch checked={alarm.enabled} label={t("alarm")} onChange={enabled => saveAlarm(os, { ...alarm, enabled })} />
        </AlarmCard>
      ))}
    </div>
  );
}

function AlarmCard({ selected, onClick, onLongPress, children }: { selected: boolean; onClick: () => void; onLongPress: () => void; children: ReactNode }) {
  const press = useLongPress(onLongPress);
  return (
    <div role="button" tabIndex={0} onClick={onClick} onKeyDown={event => event.key === "Enter" && onClick()} {...press} className={`ripple flex min-h-23 items-center gap-3 rounded-card px-5 py-4 ${selected ? "bg-surface-highest" : "bg-surface-container"}`}>
      {children}
    </div>
  );
}

/** The page behind an alarm: number wheels over a card with days, name and options. */
function AlarmPage({ os, id }: { os: Os; id: string }) {
  const t = useT(S);
  const lang = useLang();
  const now = useNow();
  const ringDay = useRingDay();
  const saved = useClock(state => state.alarms).find(alarm => alarm.id === id);
  const [draft, setDraft] = useState<AlarmItem>(() => saved ?? { id: crypto.randomUUID(), hour: 6, minute: 0, days: [], label: "", enabled: true });
  const edit = (patch: Partial<AlarmItem>) => setDraft(current => ({ ...current, ...patch }));
  const names = weekdayNames(lang, "short").filter(({ day }) => draft.days.includes(day)).map(({ name }) => name);
  const when = names.length === 7 ? t("everyDay") : names.length ? t("every", { days: names.join(", ") }) : ringDay(nextOccurrence(draft, now));
  const save = () => {
    saveAlarm(os, { ...draft, enabled: true });
    os.back();
  };
  return (
    <Scaffold
      bottom={
        <div className="flex gap-2 px-4 py-2 *:h-12 *:flex-1 *:text-title-lg">
          <Button variant="text" onClick={os.back}>{t("cancel")}</Button>
          <Button variant="text" onClick={save}>{t("save")}</Button>
        </div>
      }
    >
      <div className="flex min-h-full flex-col">
        <div className="grid flex-1 place-items-center py-6">
          <div className="flex items-center gap-3">
            <Wheel label={t("hour")} count={24} value={draft.hour} onChange={hour => edit({ hour })} />
            <span className="pb-1.5 text-[2.75rem] font-semibold">:</span>
            <Wheel label={t("minute")} count={60} value={draft.minute} onChange={minute => edit({ minute })} />
          </div>
        </div>
        <div className="rounded-t-[2rem] bg-surface-container px-6 pt-6 pb-4">
          <p className="text-body-lg font-medium">{when}</p>
          <div className="mt-4 flex justify-between">
            {weekdayNames(lang, "narrow").map(({ day, name }) => {
              const on = draft.days.includes(day);
              return (
                <button key={day} type="button" aria-label={formatDate(new Date(2024, 0, 7 + day), { weekday: "long" }, lang)} aria-pressed={on} onClick={() => edit({ days: on ? draft.days.filter(item => item !== day) : [...draft.days, day] })} className={`ripple grid size-9.5 place-items-center rounded-full border text-body-lg ${on ? "border-primary font-semibold text-primary" : `border-transparent ${day === 0 ? "text-[#e0483e]" : ""}`}`}>
                  {name}
                </button>
              );
            })}
          </div>
          <input value={draft.label} placeholder={t("alarmName")} aria-label={t("alarmName")} onChange={event => edit({ label: event.target.value })} className="mt-5 h-12 w-full border-b border-outline-variant bg-transparent text-row outline-none placeholder:text-on-surface-variant focus:border-primary" />
          <Option title={t("sound")} note={t("soundName")} checked={!draft.silent} onChange={on => edit({ silent: !on })} />
          <Option title={t("snooze")} note={t("snoozeFor")} checked={!draft.once} onChange={on => edit({ once: !on })} />
          {saved && (
            <button
              type="button"
              className="ripple mt-1 h-12 w-full rounded-full text-title text-error"
              onClick={() => {
                removeAlarms(os, [saved.id]);
                os.back();
              }}
            >
              {t("delete")}
            </button>
          )}
        </div>
      </div>
    </Scaffold>
  );
}

function Option({ title, note, checked, onChange }: { title: string; note: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex min-h-18 items-center gap-4 border-b border-outline-variant/70 last:border-0">
      <span className="min-w-0 flex-1">
        <span className="block text-row font-medium">{title}</span>
        <span className={`block text-note ${checked ? "text-primary" : "text-on-surface-variant"}`}>{note}</span>
      </span>
      <span className="h-6 w-px bg-outline-variant" />
      <Switch checked={checked} label={title} onChange={onChange} />
    </div>
  );
}

/** Hours between a zone and the phone's own clock, for "2 saat ileride". */
function offsetHours(zone: string, now: number): number {
  const wall = (timeZone?: string) => Date.parse(`${new Date(now).toLocaleString("sv-SE", { timeZone }).replace(" ", "T")}Z`);
  return Math.round((wall(zone) - wall()) / HOUR * 2) / 2;
}

function ClockTab({ adding, onClose }: { adding: boolean; onClose: () => void }) {
  const t = useT(S);
  const lang = useLang();
  const now = useNow("second");
  const cities = useClock(state => state.cities);
  const [query, setQuery] = useState("");
  const zones = Intl.supportedValuesOf("timeZone").filter(zone => zone.toLowerCase().includes(query.toLowerCase()) && !cities.includes(zone));
  const city = (zone: string) => zone.split("/").at(-1)?.replace(/_/g, " ") ?? zone;
  const difference = (zone: string) => {
    const hours = offsetHours(zone, now);
    if (!hours) return t("sameTime");
    return t(hours > 0 ? "ahead" : "behind", { n: Math.abs(hours) });
  };
  const addCity = (zone: string) => {
    useClock.setState({ cities: [...cities, zone] });
    onClose();
  };
  return (
    <div className="pb-6">
      <div className="pt-8 pb-12 text-center">
        <p className="text-[3.5rem] leading-none font-light tracking-tight tabular-nums"><ClockText time={now} seconds /></p>
        <p className="mt-3 text-body text-on-surface-variant">{new Intl.DateTimeFormat(locale(lang), { timeZoneName: "long" }).formatToParts(now).find(part => part.type === "timeZoneName")?.value}</p>
        <p className="mt-0.5 text-body text-on-surface-variant">{formatDate(now, { weekday: "short", day: "numeric", month: "long" }, lang)}</p>
      </div>
      <div className="flex flex-col gap-2.5">
        {cities.map(zone => (
          <div key={zone}>
            <ListItem
              headline={<span className="text-title-lg">{city(zone)}</span>}
              supporting={difference(zone)}
              trailing={<span className="text-[2.125rem] leading-10 font-normal tracking-tight text-on-surface tabular-nums"><ClockText time={now} zone={zone} /></span>}
              onLongPress={() => useClock.setState({ cities: cities.filter(item => item !== zone) })}
            />
          </div>
        ))}
      </div>
      <Sheet open={adding} onClose={onClose} title={t("addCity")}>
        <div className="px-4 pb-2">
          <SearchField value={query} onChange={setQuery} placeholder={t("search")} />
        </div>
        {zones.slice(0, 40).map(zone => (
          <ListItem key={zone} headline={city(zone)} supporting={zone} onClick={() => addCity(zone)} />
        ))}
      </Sheet>
    </div>
  );
}

/** The two pill buttons under the stopwatch and the timer. */
function Pills({ children }: { children: ReactNode }) {
  return <div className="flex w-full justify-center gap-4 px-8 pt-4 pb-7">{children}</div>;
}
const PILL = { plain: "bg-surface-high text-on-surface", go: "bg-primary text-white", stop: "bg-[#e5493f] text-white" };
function Pill({ tone, disabled, onClick, children }: { tone: keyof typeof PILL; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" disabled={disabled} onClick={onClick} className={`ripple h-12 min-w-36 rounded-full px-6 text-title-lg font-semibold active:scale-97 disabled:opacity-40 ${PILL[tone]}`}>{children}</button>;
}

const PRESETS = [10, 15, 30];

function TimerTab({ os }: { os: Os }) {
  const t = useT(S);
  const lang = useLang();
  const timer = useClock(state => state.timer);
  const now = useNow("second");
  const running = timer.endsAt > 0;
  const idle = !running && timer.remaining === timer.duration;
  const left = running ? Math.max(0, timer.endsAt - now) : timer.remaining;
  const set = (patch: Partial<typeof timer>) => useClock.setState({ timer: { ...timer, ...patch } });
  const start = () => {
    set({ endsAt: Date.now() + timer.remaining });
    os.setAlarm("timer", Date.now() + timer.remaining, { action: "TIMER" });
  };
  const pause = () => {
    set({ endsAt: 0, remaining: left });
    os.cancelAlarm("timer");
  };
  const reset = () => {
    set({ endsAt: 0, remaining: timer.duration });
    os.cancelAlarm("timer");
  };
  const choose = (duration: number) => set({ duration, remaining: duration });
  if (!idle) {
    return (
      <div className="flex h-full flex-col items-center">
        <div className="grid flex-1 place-items-center">
          <ProgressRing value={left / timer.duration}>
            <span className="relative flex flex-col items-center gap-2">
              <span className="text-[3rem] leading-none font-light tracking-tight tabular-nums">{formatDuration(Math.min(left + 999, timer.duration))}</span>
              {running && <span className="absolute top-full mt-3 flex items-center gap-1 text-body text-on-surface-variant"><Icon name="notifications" size={18} />{formatTime(timer.endsAt, lang)}</span>}
            </span>
          </ProgressRing>
        </div>
        <Pills>
          <Pill tone="plain" onClick={reset}>{t("cancel")}</Pill>
          {running ? <Pill tone="stop" onClick={pause}>{t("pause")}</Pill> : <Pill tone="go" onClick={start}>{t("resume")}</Pill>}
        </Pills>
      </div>
    );
  }
  const seconds = Math.round(timer.duration / 1000);
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  const change = (index: number, value: number) => {
    const next = parts.with(index, value);
    choose((next[0] * 3600 + next[1] * 60 + next[2]) * 1000);
  };
  return (
    <div className="flex h-full flex-col items-center">
      <div className="flex flex-1 items-center gap-2">
        {(["hour", "minute", "second"] as const).map((unit, index) => (
          <Fragment key={unit}>
            {index > 0 && <span className="pt-5 text-[2.75rem] font-semibold">:</span>}
            <span className="flex flex-col items-center gap-2"><span className="text-body text-on-surface-variant">{t(unit)}</span><Wheel label={t(unit)} count={index ? 60 : 100} value={parts[index]} onChange={value => change(index, value)} /></span>
          </Fragment>
        ))}
      </div>
      <div className="flex gap-4 pb-8">
        {PRESETS.map(minutes => (
          <button key={minutes} type="button" onClick={() => choose(minutes * 60000)} className={`ripple grid size-21 place-items-center rounded-full border text-body tabular-nums ${timer.duration === minutes * 60000 ? "border-primary font-semibold text-primary" : "border-outline-variant"}`}>00:{minutes}:00</button>
        ))}
      </div>
      <Pills><Pill tone="go" disabled={!timer.duration} onClick={start}>{t("start")}</Pill></Pills>
    </div>
  );
}

/** "01:23.45": the hours only once there are some, as on the phone. */
const stamp = (ms: number) => `${formatDuration(ms)}.${String(Math.floor((ms % 1000) / 10)).padStart(2, "0")}`;

function StopwatchTab() {
  const t = useT(S);
  const watch = useClock(state => state.watch);
  const running = watch.startedAt > 0;
  const total = watch.elapsed + (running ? Date.now() - watch.startedAt : 0);
  useFrame(running);
  const set = (patch: Partial<typeof watch>) => useClock.setState({ watch: { ...watch, ...patch } });
  return (
    <div className="flex h-full flex-col items-center">
      <div className={`flex w-full flex-col items-center ${watch.laps.length ? "pt-8" : "flex-1 justify-center"}`}>
        <p className="text-[3.75rem] leading-none font-light tracking-tight tabular-nums">{stamp(total)}</p>
        {watch.laps.length > 0 && <p className="mt-2 text-title text-on-surface-variant tabular-nums">{stamp(total - watch.laps[0])}</p>}
      </div>
      {watch.laps.length > 0 && (
        <div className="mt-7 min-h-0 w-full flex-1 overflow-y-auto px-8 text-body tabular-nums">
          <p className="grid grid-cols-3 border-b border-outline-variant pb-2 text-note text-on-surface-variant"><span>{t("lap")}</span><span className="text-center">{t("lapTime")}</span><span className="text-right">{t("overall")}</span></p>
          {watch.laps.map((lap, index) => (
            <p key={lap} className="grid grid-cols-3 py-2.5"><span>{String(watch.laps.length - index).padStart(2, "0")}</span><span className="text-center">{stamp(lap - (watch.laps[index + 1] ?? 0))}</span><span className="text-right">{stamp(lap)}</span></p>
          ))}
        </div>
      )}
      <Pills>
        <Pill tone="plain" disabled={!total} onClick={() => set(running ? { laps: [total, ...watch.laps] } : { elapsed: 0, laps: [] })}>{t(running || !total ? "lap" : "reset")}</Pill>
        <Pill tone={running ? "stop" : "go"} onClick={() => set(running ? { startedAt: 0, elapsed: total } : { startedAt: Date.now() })}>{t(running ? "stop" : total ? "resume" : "start")}</Pill>
      </Pills>
    </div>
  );
}

type Tab = "alarm" | "clock" | "stopwatch" | "timer";
const TABS: { value: Tab; icon: string }[] = [{ value: "alarm", icon: "alarm" }, { value: "clock", icon: "language" }, { value: "stopwatch", icon: "timer" }, { value: "timer", icon: "hourglass_empty" }];

function Clock({ os, intent, route }: AppProps) {
  const t = useT(S);
  const lang = useLang();
  const now = useNow();
  const [tab, setTab] = useState<Tab>(intent.extras?.tab === "timer" ? "timer" : "alarm");
  const [addingCity, setAddingCity] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const next = useNextAlarm();
  const alarms = useClock(state => state.alarms);
  if (route.startsWith("alarm/")) return <div className={ACCENT}><AlarmPage key={route} os={os} id={route.slice(6)} /></div>;
  const minutes = Math.ceil((next - now) / 60000);
  let title: string = t(tab);
  if (tab === "alarm" && next) title = minutes < 60 ? t("inMinutes", { m: minutes }) : t("inHours", { h: Math.floor(minutes / 60), m: minutes % 60 });
  if (tab === "alarm" && !next && alarms.length) title = t("allOff");
  if (selected.length) title = t("selected", { n: selected.length });
  const actions: Partial<Record<Tab, ReactNode>> = {
    alarm: <IconButton icon="add" label={t("addAlarm")} onClick={() => os.push("alarm/new")} />,
    clock: <IconButton icon="add" label={t("addCity")} onClick={() => setAddingCity(true)} />,
  };
  return (
    <div className={ACCENT}>
      <Scaffold
        title={title}
        large={tab === "alarm"}
        subtitle={tab === "alarm" && next > 0 && !selected.length ? `${formatDate(next, { day: "numeric", month: "short", weekday: "short" }, lang)}, ${formatTime(next, lang)}` : undefined}
        actions={selected.length ? undefined : actions[tab]}
        onBack={selected.length ? () => setSelected([]) : undefined}
        nav={selected.length ? (
          <div className="flex justify-center pt-1.5">
            <button
              type="button"
              className="ripple flex h-13.5 w-24 flex-col items-center justify-center gap-0.5 rounded-3xl text-[0.75rem] font-medium"
              onClick={() => {
                removeAlarms(os, selected);
                setSelected([]);
              }}
            >
              <Icon name="delete" />{t("delete")}
            </button>
          </div>
        ) : <BottomNav items={TABS.map(item => ({ ...item, label: t(item.value) }))} value={tab} onChange={setTab} />}
      >
        {tab === "alarm" && <AlarmsTab os={os} selected={selected} onSelect={setSelected} />}
        {tab === "clock" && <ClockTab adding={addingCity} onClose={() => setAddingCity(false)} />}
        {tab === "timer" && <TimerTab os={os} />}
        {tab === "stopwatch" && <StopwatchTab />}
      </Scaffold>
    </div>
  );
}

/** Samsung's Clock is violet whatever the theme is. */
const ACCENT = "h-full [--md-primary:#6e5ff0] dark:[--md-primary:#9a8eff]";

/** One UI digital clock card: weekday, large time, date. */
function ClockWidget() {
  const lang = useLang();
  const now = new Date(useNow());
  const hours = lang === "en" ? now.getHours() % 12 || 12 : now.getHours();
  return (
    <span className="flex aspect-square w-full flex-col justify-between rounded-[1.75rem] bg-surface-container p-5 text-left text-on-surface">
      <span className="text-title font-semibold text-primary">{formatDate(now, { weekday: "long" }, lang)}</span>
      <span>
        <span className="block text-[3.25rem] leading-none font-semibold tracking-tighter tabular-nums">{`${String(hours).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`}</span>
        <span className="mt-1.5 block text-body text-on-surface-variant">{formatDate(now, { day: "numeric", month: "long" }, lang)}</span>
      </span>
    </span>
  );
}

const resetTimer = () => useClock.setState(({ timer }) => ({ timer: { ...timer, endsAt: 0, remaining: timer.duration } }));

export default {
  id: "clock",
  name: S.name,
  icon: "schedule",
  tint: { hue: 275 },
  liveIcon: "clock",
  description: S.description,
  system: true,
  channels: { alarms: { name: S.channel, importance: "high" } },
  Component: Clock,
  Widget: ClockWidget,
  receivers: {
    // Runs from the kernel's AlarmManager even when the Clock app is not open.
    ALARM(intent, os) {
      const alarm = useClock.getState().alarms.find(item => item.id === intent.extras?.id);
      if (!alarm) return;
      ring(os, alarm.id, alarm.label || pick(S.alarm), formatTime(Date.now()), alarm);
      if (!intent.extras?.snoozed) saveAlarm(os, { ...alarm, enabled: alarm.days.length > 0 }, false);
    },
    SNOOZE(intent, os) {
      const id = String(intent.extras?.id);
      os.cancel(id);
      if (id === "timer") resetTimer();
      else os.setAlarm(`${id}-snooze`, Date.now() + 10 * 60000, { action: "ALARM", extras: { id, snoozed: true } });
    },
    DISMISS: (intent, os) => os.cancel(String(intent.extras?.id)),
    /** Requests from other apps (Bixby), like Android's AlarmClock intents. */
    SET_ALARM: (intent, os) => saveAlarm(os, { id: crypto.randomUUID(), hour: Number(intent.extras?.hour), minute: Number(intent.extras?.minute), days: [], label: "", enabled: true }, false),
    SET_TIMER(intent, os) {
      const duration = Number(intent.extras?.ms);
      const endsAt = Date.now() + duration;
      useClock.setState({ timer: { duration, remaining: duration, endsAt } });
      os.setAlarm("timer", endsAt, { action: "TIMER" });
    },
    TIMER(_, os) {
      resetTimer();
      ring(os, "timer", pick(S.timesUp), pick(S.timer));
    },
  },
} satisfies AppDef;
