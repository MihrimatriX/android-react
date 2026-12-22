import { useEffect, useRef, useState } from "react";
import { appStore, COMMON, formatDate, formatTime, pick, useBackHandler, useLang, useNow, usePermission, useT, type AppDef, type AppProps, type Os } from "../kernel";
import { Button, Chip, EmptyState, Icon, IconButton, ListItem, PanelItem, Scaffold, SearchField, SidePanel, Switch, useDrag } from "../ui";

const S = {
  ...COMMON,
  name: ["Takvim", "Calendar"],
  description: ["Yıl, ay, hafta ve gün görünümleri, hatırlatıcılar", "Year, month, week and day views with reminders"],
  year: ["Yıl", "Year"],
  menu: ["Menü", "Menu"],
  color: ["Renk", "Colour"],
  notes: ["Notlar", "Notes"],
  reminders: ["Anımsatıcı", "Reminder"],
  searchEvents: ["Etkinliklerde ara", "Search events"],
  addOn: ["{date} etkinliği ekle", "Add event on {date}"],
  month: ["Ay", "Month"],
  week: ["Hafta", "Week"],
  day: ["Gün", "Day"],
  newEvent: ["Yeni etkinlik", "New event"],
  title: ["Başlık", "Title"],
  location: ["Konum", "Location"],
  allDay: ["Tüm gün", "All day"],

  starts: ["Başlangıç", "Starts"],
  ends: ["Bitiş", "Ends"],
  reminder: ["Hatırlatıcı", "Reminder"],
  none: ["Yok", "None"],
  minutesBefore: ["{n} dk önce", "{n} min before"],
  atStart: ["Başladığında", "At start"],
  noEvents: ["Etkinlik yok", "No events"],

  channel: ["Etkinlik hatırlatıcıları", "Event reminders"],
  startsAt: ["{time} başlıyor", "Starts at {time}"],
} as const;

interface CalendarEvent {
  id: string;
  title: string;
  start: number;
  end: number;
  allDay: boolean;
  /** Minutes before start; -1 = no reminder. */
  reminder: number;
  location: string;
  color?: string;
  note?: string;
}

const useCalendar = appStore("calendar", { events: [] as CalendarEvent[] });
const startOfDay = (time: number) => new Date(new Date(time).setHours(0, 0, 0, 0)).getTime();
const addDays = (time: number, days: number) => new Date(new Date(time).setDate(new Date(time).getDate() + days)).getTime();
const sameDay = (a: number, b: number) => startOfDay(a) === startOfDay(b);
const eventsOn = (events: CalendarEvent[], day: number) => events.filter(event => event.start < addDays(startOfDay(day), 1) && event.end >= startOfDay(day)).sort((a, b) => a.start - b.start);
/** Turkish weeks start on Monday, US weeks on Sunday. */
const weekStart = (time: number, lang: string) => addDays(startOfDay(time), -((new Date(time).getDay() + (lang === "tr" ? 6 : 0)) % 7));
const toInput = (time: number) => new Date(time - new Date(time).getTimezoneOffset() * 60000).toISOString().slice(0, 16);

function saveEvent(os: Os, event: CalendarEvent): void {
  useCalendar.setState(({ events }) => ({ events: [...events.filter(item => item.id !== event.id), event] }));
  const at = event.start - event.reminder * 60000;
  if (event.reminder >= 0 && at > Date.now()) os.setAlarm(event.id, at, { action: "REMIND", extras: { id: event.id } });
  else os.cancelAlarm(event.id);
}

/** Samsung Calendar's event colours. */
const COLORS = ["#12a58c", "#3f7ff0", "#7d62e8", "#d6569c", "#e8504f", "#ee8a2f", "#d9a514", "#7a8290"];
const HOUR = 3600000;
const colorOf = (event: CalendarEvent) => event.color ?? COLORS[0];
const isKnown = (id: string) => useCalendar.getState().events.some(item => item.id === id);
/** Sundays are red and Saturdays blue on Samsung's calendar. */
const dayTone = (day: number) => ({ 0: "text-[#e2524b]", 6: "text-[#3f7ff0]" })[new Date(day).getDay()] ?? "";

function EventEditor({ event, os }: { event: CalendarEvent; os: Os }) {
  const t = useT(S);
  const lang = useLang();
  const [draft, setDraft] = useState(event);
  const [palette, setPalette] = useState(false);
  const known = isKnown(event.id);
  const set = (patch: Partial<CalendarEvent>) => setDraft({ ...draft, ...patch });
  const setFrom = (start: number) => set({ start, end: Math.max(start + 1800000, draft.end + (start - draft.start)) });
  const remove = () => {
    useCalendar.setState(({ events }) => ({ events: events.filter(item => item.id !== event.id) }));
    os.cancelAlarm(event.id);
    os.back();
  };
  const save = () => {
    saveEvent(os, { ...draft, title: draft.title.trim() || pick(S.untitled) });
    os.back();
  };
  const reminderLabel = (minutes: number) => {
    if (minutes < 0) return t("none");
    return minutes ? t("minutesBefore", { n: minutes }) : t("atStart");
  };
  // The whole block is the native picker: One UI also opens its date and time wheels from here.
  const when = (label: string, value: number, onChange: (time: number) => void) => (
    <label className="ripple relative flex flex-1 flex-col items-center rounded-3xl py-2 text-center">
      <span className="text-body text-on-surface-variant">{formatDate(value, { weekday: "short", day: "numeric", month: "short" }, lang)}</span>
      <span className="text-[1.75rem] leading-9 font-medium tabular-nums">{draft.allDay ? formatDate(value, { year: "numeric" }, lang) : formatTime(value, lang)}</span>
      <input
        type={draft.allDay ? "date" : "datetime-local"}
        aria-label={label}
        value={draft.allDay ? toInput(value).slice(0, 10) : toInput(value)}
        onClick={click => click.currentTarget.showPicker()}
        onChange={change => {
          const time = new Date(draft.allDay ? `${change.target.value}T${toInput(value).slice(11)}` : change.target.value).getTime();
          if (Number.isFinite(time)) onChange(time);
        }}
        className="absolute inset-0 opacity-0"
      />
    </label>
  );
  const card = "mx-3 rounded-card bg-surface-container px-5";
  return (
    <Scaffold
      bottom={
        <div className="flex gap-2 px-4 py-2 *:h-12 *:flex-1 *:text-title-lg">
          <Button variant="text" onClick={os.back}>{t("cancel")}</Button>
          <Button variant="text" onClick={save}>{t("save")}</Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3 pt-6 pb-4">
        <div className={card}>
          <div className="flex h-17 items-center gap-3">
            <input value={draft.title} aria-label={t("title")} placeholder={t("title")} autoFocus={!known} onChange={change => set({ title: change.target.value })} className="min-w-0 flex-1 bg-transparent text-title-lg font-semibold outline-none placeholder:text-on-surface-variant" />
            <button type="button" aria-label={t("color")} aria-expanded={palette} onClick={() => setPalette(!palette)} className="ripple grid size-10 place-items-center rounded-full"><span className="size-6 rounded-full" style={{ background: colorOf(draft) }} /></button>
          </div>
          {palette && (
            <div className="enter flex justify-between pb-5">
              {COLORS.map(color => <button key={color} type="button" aria-label={color} aria-pressed={colorOf(draft) === color} onClick={() => set({ color })} className="grid size-8 place-items-center rounded-full text-white" style={{ background: color }}>{colorOf(draft) === color && <Icon name="check" size={18} />}</button>)}
            </div>
          )}
        </div>
        <div className={`${card} pb-3`}>
          <div className="flex h-15 items-center gap-4"><Icon name="schedule" className="text-on-surface-variant" /><span className="flex-1 text-row font-medium">{t("allDay")}</span><Switch checked={draft.allDay} label={t("allDay")} onChange={allDay => set({ allDay })} /></div>
          <div className="flex items-center">
            {when(t("starts"), draft.start, setFrom)}
            <Icon name="arrow_forward_ios" size={16} className="text-on-surface-variant" />
            {when(t("ends"), draft.end, end => set({ end: Math.max(draft.start, end) }))}
          </div>
        </div>
        <label className={`${card} flex h-15 items-center gap-4`}><Icon name="location_on" className="text-on-surface-variant" /><input value={draft.location} aria-label={t("location")} placeholder={t("location")} onChange={change => set({ location: change.target.value })} className="min-w-0 flex-1 bg-transparent text-row outline-none placeholder:text-on-surface-variant" /></label>
        <div className={`${card} py-4.5`}>
          <p className="flex items-center gap-4 text-row font-medium"><Icon name="notifications" className="text-on-surface-variant" />{t("reminder")}</p>
          <div className="flex flex-wrap gap-2 pt-3.5 pl-10">
            {[-1, 0, 10, 30, 60].map(minutes => <Chip key={minutes} selected={draft.reminder === minutes} label={reminderLabel(minutes)} onClick={() => set({ reminder: minutes })} />)}
          </div>
        </div>
        <label className={`${card} flex items-start gap-4 py-4.5`}><Icon name="notes" className="text-on-surface-variant" /><textarea value={draft.note ?? ""} rows={2} aria-label={t("notes")} placeholder={t("notes")} onChange={change => set({ note: change.target.value })} className="min-w-0 flex-1 resize-none bg-transparent text-row outline-none placeholder:text-on-surface-variant" /></label>
        {known && <button type="button" onClick={remove} className={`${card} ripple h-14 text-left text-row font-medium text-error`}>{t("delete")}</button>}
      </div>
    </Scaffold>
  );
}

/** One day on a card over the month: the times on the left, coloured bars, and a field to add with. */
function DayCard({ day, events, onOpen, onAdd, onMove, onClose }: { day: number; events: CalendarEvent[]; onOpen: (id: string) => void; onAdd: (title?: string) => void; onMove: (days: number) => void; onClose: () => void }) {
  const t = useT(S);
  const lang = useLang();
  const [quick, setQuick] = useState("");
  useBackHandler(onClose, true);
  const drag = useDrag({ axis: "x", onEnd: ({ dx }) => Math.abs(dx) > 50 && onMove(dx < 0 ? 1 : -1) });
  const list = eventsOn(events, day);
  return (
    <div className="enter fixed inset-0 z-40 grid place-items-center bg-black/40 px-7" onClick={onClose}>
      <div role="dialog" aria-modal {...drag} onClick={event => event.stopPropagation()} className="pop flex h-[62%] w-full touch-pan-y flex-col rounded-[2rem] bg-surface-container pt-6 shadow-2xl">
        <p className={`flex items-baseline gap-2.5 px-6 pb-4 ${dayTone(day)}`}><span className="text-[2.25rem] leading-none font-bold">{new Date(day).getDate()}</span><span className="text-title-lg font-semibold">{formatDate(day, { weekday: "long" }, lang)}</span></p>
        <div className="min-h-0 flex-1 overflow-y-auto px-3">
          {!list.length && <p className="grid h-full place-items-center text-body-lg text-on-surface-variant">{t("noEvents")}</p>}
          {list.map(event => (
            <button key={event.id} type="button" onClick={() => onOpen(event.id)} className="ripple flex w-full items-stretch gap-3 rounded-2xl px-3 py-2.5 text-left">
              <span className="w-13 shrink-0 text-right text-label tabular-nums">{event.allDay ? t("allDay") : <><span className="block">{formatTime(event.start, lang)}</span><span className="block text-on-surface-variant">{formatTime(event.end, lang)}</span></>}</span>
              <span className="w-1 shrink-0 rounded-full" style={{ background: colorOf(event) }} />
              <span className="min-w-0 flex-1 self-center"><span className="block truncate text-row font-semibold">{event.title}</span>{event.location && <span className="block truncate text-note text-on-surface-variant">{event.location}</span>}</span>
              {event.reminder >= 0 && <Icon name="notifications" size={18} className="self-center text-on-surface-variant" />}
            </button>
          ))}
        </div>
        <form className="flex items-center gap-2 p-3.5" onSubmit={event => {
          event.preventDefault();
          onAdd(quick);
          setQuick("");
        }}>
          <input value={quick} onChange={event => setQuick(event.target.value)} aria-label={t("newEvent")} placeholder={t("addOn", { date: formatDate(day, { day: "numeric", month: "long" }, lang) })} className="h-12 min-w-0 flex-1 rounded-full bg-surface-high px-5 text-body outline-none placeholder:text-on-surface-variant" />
          <button type="submit" aria-label={t("add")} className="ripple grid size-12 shrink-0 place-items-center rounded-full bg-[#12a58c] text-white"><Icon name={quick.trim() ? "check" : "add"} /></button>
        </form>
      </div>
    </div>
  );
}

function MonthGrid({ cursor, today, events, onPick }: { cursor: number; today: number; events: CalendarEvent[]; onPick: (day: number) => void }) {
  const lang = useLang();
  const first = weekStart(new Date(new Date(cursor).setDate(1)).getTime(), lang);
  const month = new Date(cursor).getMonth();
  const weeks = new Date(addDays(first, 35)).getMonth() === month ? 6 : 5;
  return (
    <div className="grid min-h-0 flex-1 grid-cols-7 px-1.5" style={{ gridAutoRows: "minmax(0, 1fr)" }}>
      {Array.from({ length: weeks * 7 }, (_, index) => addDays(first, index)).map(day => {
        const list = eventsOn(events, day);
        const room = list.length > 4 ? 3 : 4;
        return (
          <button key={day} type="button" aria-label={formatDate(day, { day: "numeric", month: "long", year: "numeric" }, lang)} onClick={() => onPick(day)} className={`flex min-w-0 flex-col items-stretch gap-[2px] overflow-hidden rounded-xl border px-px pt-1 pb-0.5 ${new Date(day).getMonth() === month ? "" : "opacity-35"} ${sameDay(day, cursor) && !sameDay(day, today) ? "border-outline" : "border-transparent"}`}>
            <span className={`mx-auto grid size-6 shrink-0 place-items-center rounded-full text-note font-semibold ${sameDay(day, today) ? "bg-on-surface text-surface" : dayTone(day)}`}>{new Date(day).getDate()}</span>
            {list.slice(0, room).map(event => <span key={event.id} className="block truncate rounded-[0.25rem] px-1 text-left text-[0.625rem] leading-[1.0625rem] font-medium" style={event.allDay ? { background: colorOf(event), color: "#fff" } : { background: `color-mix(in srgb, ${colorOf(event)} 20%, transparent)`, boxShadow: `inset 2px 0 ${colorOf(event)}` }}>{event.title}</span>)}
            {list.length > room && <span className="text-center text-[0.625rem] leading-3 text-on-surface-variant">+{list.length - room}</span>}
          </button>
        );
      })}
    </div>
  );
}

const ROW = 3.25;

/** Hours of one day or a week, with the events on their time and a line at the present. */
function TimeGrid({ days, now, events, onOpen, onAdd }: { days: number[]; now: number; events: CalendarEvent[]; onOpen: (id: string) => void; onAdd: (start: number) => void }) {
  const t = useT(S);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) box.current.scrollTop = (box.current.scrollHeight / 24) * 7;
  }, []);
  const allDay = days.flatMap(day => eventsOn(events, day).filter(event => event.allDay));
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {allDay.length > 0 && <div className="flex gap-1.5 overflow-x-auto px-3 pb-2"><span className="w-9 shrink-0 text-[0.625rem] leading-6 text-on-surface-variant">{t("allDay")}</span>{[...new Set(allDay)].map(event => <button key={event.id} type="button" onClick={() => onOpen(event.id)} className="h-6 shrink-0 rounded-md px-2 text-label-sm text-white" style={{ background: colorOf(event) }}>{event.title}</button>)}</div>}
      <div ref={box} className="min-h-0 flex-1 overflow-y-auto border-t border-outline-variant">
        <div className="relative flex pr-2" style={{ height: `${24 * ROW}rem` }}>
          <div className="w-12 shrink-0">{Array.from({ length: 24 }, (_, hour) => <span key={hour} className="block pr-2 text-right text-[0.6875rem] leading-none text-on-surface-variant tabular-nums" style={{ height: `${ROW}rem` }}>{hour > 0 && <span className="relative -top-1.5">{String(hour).padStart(2, "0")}:00</span>}</span>)}</div>
          {days.map(day => (
            <div
              key={day}
              className="relative min-w-0 flex-1 border-l border-outline-variant/60"
              style={{ background: `repeating-linear-gradient(transparent 0 calc(${ROW}rem - 1px), var(--md-outline-variant) calc(${ROW}rem - 1px) ${ROW}rem)` }}
              onClick={event => onAdd(day + Math.floor(((event.clientY - event.currentTarget.getBoundingClientRect().top) / event.currentTarget.clientHeight) * 24) * HOUR)}
            >
              {eventsOn(events, day).filter(event => !event.allDay).map((event, index, list) => {
                const from = Math.max(0, (event.start - day) / HOUR);
                const to = Math.min(24, (event.end - day) / HOUR);
                // Events that begin while another one runs step to the right of it.
                const depth = list.slice(0, index).filter(other => other.end > event.start).length;
                return (
                  <button
                    key={event.id}
                    type="button"
                    onClick={click => {
                      click.stopPropagation();
                      onOpen(event.id);
                    }}
                    className="absolute right-0.5 overflow-hidden rounded-lg px-1.5 py-0.5 text-left text-label-sm"
                    style={{ top: `${from * ROW}rem`, height: `${Math.max(1.25, (to - from) * ROW) - 0.125}rem`, left: `${2 + depth * 22}%`, background: `color-mix(in srgb, ${colorOf(event)} 26%, var(--md-surface))`, boxShadow: `inset 3px 0 ${colorOf(event)}` }}
                  >
                    <span className="line-clamp-2 pl-1">{event.title}</span>
                  </button>
                );
              })}
              {sameDay(day, now) && <span className="pointer-events-none absolute inset-x-0 z-10 h-px bg-[#e2524b] before:absolute before:-top-1 before:-left-1 before:size-2 before:rounded-full before:bg-[#e2524b]" style={{ top: `${((now - day) / HOUR) * ROW}rem` }} />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function YearGrid({ cursor, today, onPick }: { cursor: number; today: number; onPick: (month: number) => void }) {
  const lang = useLang();
  const year = new Date(cursor).getFullYear();
  return (
    <div className="grid grid-cols-3 gap-x-4 gap-y-5 px-5 pb-6">
      {Array.from({ length: 12 }, (_, month) => new Date(year, month, 1).getTime()).map((start, month) => {
        const first = weekStart(start, lang);
        return (
          <button key={start} type="button" onClick={() => onPick(start)} className="text-left">
            <span className={`block pb-1 text-body font-bold ${new Date(today).getMonth() === month && new Date(today).getFullYear() === year ? "text-[#12a58c]" : ""}`}>{formatDate(start, { month: "short" }, lang)}</span>
            <span className="grid grid-cols-7 text-center text-[0.5rem] leading-[0.8125rem]">
              {Array.from({ length: 42 }, (_, index) => addDays(first, index)).map(day => <span key={day} className={`${new Date(day).getMonth() === month ? dayTone(day) : "invisible"} ${sameDay(day, today) ? "rounded-full bg-on-surface text-surface!" : ""}`}>{new Date(day).getDate()}</span>)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

type View = "year" | "month" | "week" | "day";
const VIEWS: { id: View; icon: string }[] = [{ id: "year", icon: "calendar_view_month" }, { id: "month", icon: "calendar_month" }, { id: "week", icon: "calendar_view_week" }, { id: "day", icon: "calendar_view_day" }];

function Calendar({ intent, route, os }: AppProps) {
  const t = useT(S);
  const lang = useLang();
  const today = useNow();
  const events = useCalendar(state => state.events);
  // Asks on first use, so the first event reminder is not held back by the permission dialog.
  usePermission(os.app, "notifications");
  const [view, setView] = useState<View>("month");
  const [cursor, setCursor] = useState(startOfDay(Date.now()));
  const [card, setCard] = useState(false);
  const [panel, setPanel] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  /** What a new event starts with. */
  const [seed, setSeed] = useState<{ start?: number; title?: string }>({});
  const open = (id: string) => os.push(`event/${id}`);
  const add = (start?: number, title?: string) => {
    setSeed({ start, title });
    open(crypto.randomUUID());
  };
  // Reminder notifications open the event they belong to.
  useEffect(() => {
    if (intent.extras?.id) os.push(`event/${intent.extras.id}`);
  }, [intent, os]);

  const move = (direction: number) => {
    const date = new Date(cursor);
    if (view === "year") date.setFullYear(date.getFullYear() + direction);
    else if (view === "month") date.setMonth(date.getMonth() + direction, 1);
    else date.setDate(date.getDate() + direction * (view === "week" ? 7 : 1));
    setCursor(date.getTime());
  };
  const swipe = useDrag({ axis: "x", onEnd: ({ dx, vx }) => (Math.abs(dx) > 70 || Math.abs(vx) > 0.5) && move(dx < 0 ? 1 : -1) });

  if (route.startsWith("event/")) {
    const id = route.slice(6);
    const start = seed.start ?? cursor + 9 * HOUR;
    const event = events.find(item => item.id === id) ?? { id, title: seed.title ?? "", start, end: start + HOUR, allDay: false, reminder: 10, location: "" };
    return <EventEditor key={id} event={event} os={os} />;
  }

  const week = Array.from({ length: 7 }, (_, index) => addDays(weekStart(view === "month" ? today : cursor, lang), index));
  const sameYear = new Date(cursor).getFullYear() === new Date(today).getFullYear();
  const title = view === "year" ? formatDate(cursor, { year: "numeric" }, lang) : view === "day" ? formatDate(cursor, { day: "numeric", month: "long", weekday: "short" }, lang) : formatDate(cursor, sameYear ? { month: "long" } : { month: "short", year: "numeric" }, lang).toLocaleUpperCase(lang);
  const needle = (query ?? "").trim().toLocaleLowerCase(lang);
  const found = needle ? events.filter(event => `${event.title} ${event.location}`.toLocaleLowerCase(lang).includes(needle)).sort((a, b) => b.start - a.start) : [];

  return (
    <Scaffold>
      <div className="flex h-full flex-col">
        <header className="flex h-14 shrink-0 items-center px-2.5">
          <IconButton icon="menu" label={t("menu")} size={44} onClick={() => setPanel(true)} />
          <h1 className="flex-1 pl-11 text-center text-title-lg font-bold tracking-wide">{title}</h1>
          <IconButton icon={query === null ? "search" : "close"} label={t(query === null ? "search" : "close")} size={44} onClick={() => setQuery(query === null ? "" : null)} />
          <button type="button" aria-label={t("today")} onClick={() => setCursor(startOfDay(Date.now()))} className="ripple grid size-11 place-items-center rounded-full"><span className="grid size-5.5 place-items-center rounded-md border-2 border-current text-[0.6875rem] leading-none font-bold">{new Date(today).getDate()}</span></button>
        </header>
        {query !== null ? (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="px-3 pb-3"><SearchField value={query} onChange={setQuery} placeholder={t("searchEvents")} autoFocus /></div>
            <div>{found.map(event => <ListItem key={event.id} leading={<span className="h-9 w-1 rounded-full" style={{ background: colorOf(event) }} />} headline={event.title} supporting={formatDate(event.start, { weekday: "short", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }, lang)} onClick={() => open(event.id)} />)}</div>
            {needle && !found.length && <EmptyState icon="event" title={t("noEvents")} />}
          </div>
        ) : (
          <div {...swipe} className="flex min-h-0 flex-1 touch-pan-y flex-col">
            {(view === "month" || view === "week") && (
              <div className={`grid shrink-0 grid-cols-7 pb-1.5 text-center text-label-sm ${view === "month" ? "px-1.5" : "pr-2 pl-12"}`}>
                {week.map(day => (
                  <button key={day} type="button" tabIndex={view === "week" ? 0 : -1} onClick={() => {
                    if (view !== "week") return;
                    setCursor(day);
                    setView("day");
                  }} className={dayTone(day)}>
                    {formatDate(day, { weekday: "narrow" }, lang)}
                    {view === "week" && <span className={`mx-auto mt-0.5 grid size-7 place-items-center rounded-full text-body font-semibold ${sameDay(day, today) ? "bg-on-surface text-surface" : ""}`}>{new Date(day).getDate()}</span>}
                  </button>
                ))}
              </div>
            )}
            {view === "year" && <div className="min-h-0 flex-1 overflow-y-auto"><YearGrid cursor={cursor} today={today} onPick={month => {
              setCursor(month);
              setView("month");
            }} /></div>}
            {view === "month" && <MonthGrid cursor={cursor} today={today} events={events} onPick={day => {
              setCursor(day);
              setCard(true);
            }} />}
            {view === "week" && <TimeGrid days={week} now={today} events={events} onOpen={open} onAdd={add} />}
            {view === "day" && <TimeGrid days={[startOfDay(cursor)]} now={today} events={events} onOpen={open} onAdd={add} />}
          </div>
        )}
      </div>
      {view !== "month" && query === null && <div className="absolute right-5 bottom-10 z-10"><button type="button" aria-label={t("newEvent")} onClick={() => add()} className="ripple pop grid size-14 place-items-center rounded-full bg-[#12a58c] text-white shadow-lg shadow-black/15"><Icon name="add" size={28} /></button></div>}
      {card && <DayCard day={cursor} events={events} onOpen={open} onAdd={quick => {
        if (!quick?.trim()) return add();
        const start = cursor + 9 * HOUR;
        saveEvent(os, { id: crypto.randomUUID(), title: quick.trim(), start, end: start + HOUR, allDay: true, reminder: -1, location: "" });
      }} onMove={days => setCursor(addDays(cursor, days))} onClose={() => setCard(false)} />}
      <SidePanel open={panel} onClose={() => setPanel(false)}>
        {VIEWS.map(({ id, icon }) => <PanelItem key={id} icon={icon} label={t(id)} selected={view === id} onClick={() => {
          setView(id);
          setPanel(false);
        }} />)}
        <div className="mx-4 my-3 h-px bg-outline-variant" />
        <PanelItem icon="notifications_active" label={t("reminders")} onClick={() => {
          setPanel(false);
          void os.startActivity({ app: "reminder", action: "MAIN" });
        }} />
      </SidePanel>
    </Scaffold>
  );
}

/** Now Brief: today's events, or tomorrow's once today is over. */
function CalendarBrief() {
  const t = useT(S);
  const lang = useLang();
  const now = useNow();
  const events = useCalendar(state => state.events);
  const left = eventsOn(events, now).filter(event => event.allDay || event.end > now);
  const day = left.length ? now : addDays(now, 1);
  const list = left.length ? left : eventsOn(events, day);
  if (!list.length) return null;
  return (
    <>
      <span className="flex items-center gap-2 text-label font-semibold text-on-surface-variant"><Icon name="calendar_month" filled size={18} className="text-[#12a58c]" />{formatDate(day, { weekday: "long", day: "numeric", month: "long" }, lang)}</span>
      {list.slice(0, 4).map(event => (
        <span key={event.id} className="mt-2.5 flex gap-3"><span className="w-1 shrink-0 rounded-full" style={{ background: colorOf(event) }} /><span className="min-w-0"><span className="block truncate text-body-lg font-semibold">{event.title}</span><span className="block truncate text-body text-on-surface-variant">{event.allDay ? t("allDay") : `${formatTime(event.start, lang)} – ${formatTime(event.end, lang)}`}{event.location && ` • ${event.location}`}</span></span></span>
      ))}
    </>
  );
}

export default {
  id: "calendar",
  name: S.name,
  icon: "calendar_month",
  tint: { hue: 245 },
  liveIcon: "calendar",
  description: S.description,
  permissions: ["notifications"],
  channels: { reminders: { name: S.channel, importance: "high" } },
  Component: Calendar,
  Brief: CalendarBrief,
  receivers: {
    REMIND(intent, os) {
      const event = useCalendar.getState().events.find(item => item.id === intent.extras?.id);
      if (!event) return;
      const time = event.allDay ? pick(S.allDay) : pick(S.startsAt, { time: formatTime(event.start) });
      os.notify({ id: event.id, channel: "reminders", icon: "event", title: event.title, text: [time, event.location].filter(Boolean).join(" · "), intent: { app: "calendar", action: "VIEW", extras: { id: event.id } } });
    },
  },
} satisfies AppDef;
