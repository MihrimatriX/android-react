import { useState } from "react";
import { appStore, COMMON, formatDate, pick, useLang, useNow, usePermission, useT, type AppDef, type AppProps, type Os } from "../kernel";
import { Checkbox, Chip, EmptyState, Icon, ListItem, Scaffold, Sheet, Subheader } from "../ui";

const S = {
  ...COMMON,
  name: ["Anımsatıcı", "Reminder"],
  description: ["Zamanı gelince haber veren yapılacaklar", "To-dos that alert you at the right time"],
  write: ["Anımsatıcı yazın", "Write a reminder"],
  what: ["Neyi anımsatayım?", "What should I remind you of?"],
  planned: ["Planlandı", "Scheduled"],
  place: ["Yer", "Place"],
  others: ["Diğer", "Other"],
  custom: ["Özel", "Custom"],
  count: ["{n} anımsatıcı", "{n} reminders"],
  tryThese: ["Şunları deneyin", "Try these"],
  idea1: ["Akşam ilaç al", "Take medicine in the evening"],
  idea2: ["Çiçekleri sula", "Water the plants"],
  idea3: ["Faturayı öde", "Pay the bill"],
  title: ["Anımsatıcı", "Reminder"],
  note: ["Not", "Note"],
  when: ["Zaman", "Time"],
  noAlert: ["Uyarı yok", "No alert"],
  inHour: ["1 saat sonra", "In 1 hour"],
  tonight: ["Bu akşam", "This evening"],
  tomorrow: ["Yarın sabah", "Tomorrow morning"],
  repeat: ["Tekrar", "Repeat"],
  never: ["Asla", "Never"],
  daily: ["Her gün", "Every day"],
  weekly: ["Her hafta", "Every week"],
  important: ["Önemli", "Important"],

  today: ["Bugün", "Today"],
  upcoming: ["Yaklaşan", "Upcoming"],
  completed: ["Tamamlandı", "Completed"],
  complete: ["Tamamla", "Complete"],
  snooze: ["10 dk ertele", "Snooze 10 min"],
  empty: ["Anımsatıcı yok", "No reminders"],
  channel: ["Anımsatıcılar", "Reminders"],
} as const;

type Repeat = "never" | "daily" | "weekly";
interface Reminder {
  id: string;
  title: string;
  note: string;
  /** 0 = no alert. */
  at: number;
  repeat: Repeat;
  important: boolean;
  done: boolean;
  /** Where it matters ("Market"); only shown, the phone does not watch the place. */
  place?: string;
}

const useReminders = appStore("reminder", { items: [] as Reminder[] });
const toInput = (time: number) => new Date(time - new Date(time).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const startOfDay = (time: number, offset = 0) => {
  const date = new Date(time);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset).getTime();
};
const atHour = (hour: number, offset = 0) => {
  const date = new Date(startOfDay(Date.now(), offset));
  return date.setHours(hour);
};

function save(os: Os, item: Reminder): void {
  useReminders.setState(({ items }) => ({ items: [...items.filter(other => other.id !== item.id), item] }));
  if (item.at > Date.now() && !item.done) os.setAlarm(item.id, item.at, { action: "REMIND", extras: { id: item.id } });
  else os.cancelAlarm(item.id);
}

/** A repeating reminder moves on to its next future time instead of being finished. */
function complete(os: Os, item: Reminder): void {
  os.cancel(item.id);
  os.cancelAlarm(`${item.id}-snooze`);
  if (item.repeat === "never" || !item.at) return save(os, { ...item, done: true });
  const next = new Date(item.at);
  // Date arithmetic, not milliseconds, keeps the wall-clock time across daylight saving changes.
  do next.setDate(next.getDate() + (item.repeat === "daily" ? 1 : 7));
  while (next.getTime() <= Date.now());
  save(os, { ...item, at: next.getTime() });
}

type Category = "today" | "planned" | "important" | "place" | "noAlert" | "completed";
const CATEGORIES: { id: Category; icon: string; color: string }[] = [
  { id: "today", icon: "today", color: "#e8504f" },
  { id: "planned", icon: "schedule", color: "#3f7ff0" },
  { id: "important", icon: "star", color: "#f0ab1f" },
  { id: "place", icon: "location_on", color: "#1fa890" },
  { id: "noAlert", icon: "notifications_off", color: "#7d62e8" },
  { id: "completed", icon: "check_circle", color: "#868c96" },
];

function ofCategory(items: Reminder[], id: Category, now: number): Reminder[] {
  const open = items.filter(item => !item.done).sort((a, b) => (a.at || Infinity) - (b.at || Infinity));
  if (id === "completed") return items.filter(item => item.done).reverse();
  if (id === "today") return open.filter(item => item.at && item.at < startOfDay(now, 1));
  if (id === "planned") return open.filter(item => item.at);
  if (id === "important") return open.filter(item => item.important);
  if (id === "place") return open.filter(item => item.place);
  return open.filter(item => !item.at && !item.place);
}

/** Bottom sheet with the text, its options and quick times, as One UI adds a reminder. */
function Editor({ item, os, onClose }: { item: Reminder; os: Os; onClose: () => void }) {
  const t = useT(S);
  const lang = useLang();
  const [draft, setDraft] = useState(item);
  const [more, setMore] = useState(!!item.at || !!item.note);
  const exists = useReminders(state => state.items.some(other => other.id === item.id));

  const set = (patch: Partial<Reminder>) => setDraft({ ...draft, ...patch });
  // Fixed when the editor opens, so a chosen preset stays selected while the minutes pass.
  const [opened] = useState(() => ({ minute: Math.floor(Date.now() / 60000) * 60000, evening: atHour(19), morning: atHour(9, 1) }));
  const presets: Array<[string, number]> = [[t("inHour"), opened.minute + 3600000], ...(opened.evening > opened.minute ? [[t("tonight"), opened.evening] as [string, number]] : []), [t("tomorrow"), opened.morning]];
  const remove = () => {
    useReminders.setState(({ items }) => ({ items: items.filter(other => other.id !== item.id) }));
    os.cancelAlarm(item.id);
    os.cancelAlarm(`${item.id}-snooze`);
    os.cancel(item.id);
    onClose();
  };
  const submit = () => {
    if (!draft.title.trim()) return;
    save(os, { ...draft, title: draft.title.trim(), done: false });
    onClose();
  };
  const round = (icon: string, label: string, on: boolean, tone: string, onClick: () => void) => <button type="button" aria-label={label} aria-pressed={on} onClick={onClick} className="ripple grid size-10 place-items-center rounded-full"><Icon name={icon} filled={on} className={on ? tone : "text-on-surface-variant"} /></button>;
  return (
    <Sheet open onClose={onClose}>
      <div className="px-6">
        <input value={draft.title} placeholder={t("what")} aria-label={t("title")} autoFocus onChange={event => set({ title: event.target.value })} onKeyDown={event => event.key === "Enter" && submit()} className="h-11 w-full bg-transparent text-title-lg font-medium outline-none placeholder:text-on-surface-variant" />
        {draft.at > 0 && <p className="pb-1 text-note font-medium text-[#3f7ff0]">{formatDate(draft.at, { weekday: "short", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }, lang)}{draft.repeat !== "never" && ` • ${t(draft.repeat)}`}</p>}
        {more && <input value={draft.note} placeholder={t("note")} aria-label={t("note")} onChange={event => set({ note: event.target.value })} className="h-10 w-full bg-transparent text-body-lg outline-none placeholder:text-on-surface-variant" />}
        {draft.place !== undefined && <input value={draft.place} placeholder={t("place")} aria-label={t("place")} onChange={event => set({ place: event.target.value })} className="h-10 w-full bg-transparent text-body-lg outline-none placeholder:text-on-surface-variant" />}
      </div>
      <div className="flex gap-2 overflow-x-auto px-5 pt-2 pb-3">
        {presets.map(([label, at]) => <Chip key={label} label={label} selected={draft.at === at} onClick={() => set({ at: draft.at === at ? 0 : at })} />)}
        <label className="ripple relative flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-surface-high px-3.5 text-label">
          <Icon name="calendar_month" size={18} />{t("custom")}
          <input type="datetime-local" aria-label={t("when")} value={draft.at ? toInput(draft.at) : ""} onClick={event => event.currentTarget.showPicker()} onChange={event => set({ at: new Date(event.target.value).getTime() || 0 })} className="absolute inset-0 opacity-0" />
        </label>
      </div>
      {draft.at > 0 && <div className="flex items-center gap-2 px-5 pb-3"><Icon name="repeat" size={20} className="mr-1 text-on-surface-variant" />{(["never", "daily", "weekly"] as const).map(repeat => <Chip key={repeat} label={t(repeat)} selected={draft.repeat === repeat} onClick={() => set({ repeat })} />)}</div>}
      <div className="flex items-center gap-1 border-t border-outline-variant/70 px-4 py-2">
        {round("star", t("important"), draft.important, "text-[#f0ab1f]", () => set({ important: !draft.important }))}
        {round("location_on", t("place"), draft.place !== undefined, "text-[#1fa890]", () => set({ place: draft.place === undefined ? "" : undefined }))}
        {round("notes", t("note"), more, "text-[#3f7ff0]", () => setMore(!more))}
        {exists && round("delete", t("delete"), false, "", remove)}
        <button type="button" disabled={!draft.title.trim()} onClick={submit} className="ripple ml-auto h-10 rounded-full px-5 text-title-lg font-bold text-[#3f7ff0] disabled:opacity-35">{t("save")}</button>
      </div>
    </Sheet>
  );
}

function Rows({ list, os, onOpen }: { list: Reminder[]; os: Os; onOpen: (id: string) => void }) {
  const t = useT(S);
  const lang = useLang();
  const details = (item: Reminder) =>
    [item.at ? formatDate(item.at, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }, lang) : "", item.repeat === "never" ? "" : t(item.repeat), item.place, item.note].filter(Boolean).join(" • ");
  return (
    <div>
      {list.map(item => (
        <ListItem
          key={item.id}
          leading={<span onClick={event => event.stopPropagation()}><Checkbox checked={item.done} label={item.title} onChange={done => (done ? complete(os, item) : save(os, { ...item, done: false }))} /></span>}
          headline={<span className={item.done ? "line-through opacity-60" : ""}>{item.title}</span>}
          supporting={details(item)}
          trailing={item.important && <Icon name="star" filled size={20} className="text-[#f0ab1f]" />}
          onClick={() => onOpen(item.id)}
        />
      ))}
    </div>
  );
}

function ReminderApp({ intent, route, os }: AppProps) {
  const t = useT(S);
  const now = useNow();
  const items = useReminders(state => state.items);
  const [editing, setEditing] = useState<Reminder | null>(null);
  // Asks on first use: waiting until an alert is due would hide it behind the permission dialog.
  usePermission(os.app, "notifications");
  const blank = (title = ""): Reminder => ({ id: crypto.randomUUID(), title, note: "", at: 0, repeat: "never", important: route === "important", done: false });
  const openItem = (id: string) => setEditing(items.find(item => item.id === id) ?? null);
  // Tapping a reminder's notification opens it; text shared from another app becomes a new one.
  const [seen, setSeen] = useState<unknown>(null);
  if (seen !== intent) {
    setSeen(intent);
    if (intent.action === "SEND" && intent.extras?.text) setEditing(blank(String(intent.extras.text)));
    else if (intent.extras?.id) openItem(String(intent.extras.id));
  }

  const category = CATEGORIES.find(item => item.id === route);
  const adder = (
    <div className="flex items-center gap-2.5 px-4 pt-2 pb-2">
      <button type="button" onClick={() => setEditing(blank())} className="ripple flex h-13 flex-1 items-center gap-3 rounded-full bg-surface-container px-5 text-left text-body-lg text-on-surface-variant shadow-sm shadow-black/5"><Icon name="add" />{t("write")}</button>
      <button type="button" aria-label="Bixby" onClick={() => void os.startActivity({ app: "bixby", action: "MAIN" })} className="ripple grid size-13 place-items-center rounded-full bg-surface-container shadow-sm shadow-black/5"><Icon name="mic" /></button>
    </div>
  );
  const editor = editing && <Editor key={editing.id} item={editing} os={os} onClose={() => setEditing(null)} />;
  if (category) {
    const list = ofCategory(items, category.id, now);
    return (
      <Scaffold title={t(category.id)} onBack={os.back} large subtitle={t("count", { n: list.length })} bottom={adder}>
        {list.length ? <Rows list={list} os={os} onOpen={openItem} /> : <EmptyState icon="notifications" title={t("empty")} />}
        {editor}
      </Scaffold>
    );
  }
  const open = ofCategory(items, "planned", now);
  const rest = items.filter(item => !item.done && !item.at);
  const ideas = [t("idea1"), t("idea2"), t("idea3")];
  return (
    <Scaffold title={t("name")} large bottom={adder}>
      <div className="grid grid-cols-2 gap-2.5 px-3">
        {CATEGORIES.map(({ id, icon, color }) => (
          <button key={id} type="button" onClick={() => os.push(id)} className="ripple flex h-22 flex-col justify-between rounded-card bg-surface-container px-4.5 py-3.5 text-left active:scale-98">
            <span className="flex w-full items-center justify-between"><span className="flex" style={{ color }}><Icon name={icon} filled size={24} /></span><span className="text-title-lg font-semibold">{ofCategory(items, id, now).length}</span></span>
            <span className="text-body-lg font-medium">{t(id)}</span>
          </button>
        ))}
      </div>
      {open.length > 0 && <><Subheader>{t("upcoming")}</Subheader><Rows list={open} os={os} onOpen={openItem} /></>}
      {rest.length > 0 && <><Subheader>{t("others")}</Subheader><Rows list={rest} os={os} onOpen={openItem} /></>}
      {!open.length && !rest.length && (
        <>
          <Subheader>{t("tryThese")}</Subheader>
          <div>{ideas.map(idea => <ListItem key={idea} icon="lightbulb" tone="text-[#f0ab1f]" headline={idea} onClick={() => setEditing(blank(idea))} />)}</div>
        </>
      )}
      <div className="h-5" />
      {editor}
    </Scaffold>
  );
}

/** Now Brief: what is still open today. */
function ReminderBrief() {
  const t = useT(S);
  const lang = useLang();
  const tomorrow = startOfDay(useNow(), 1);
  const due = useReminders(state => state.items).filter(item => !item.done && item.at < tomorrow).sort((a, b) => (a.at || Infinity) - (b.at || Infinity));
  if (!due.length) return null;
  return (
    <>
      <span className="flex items-center gap-2 text-label font-semibold text-on-surface-variant"><Icon name="notifications_active" filled size={18} className="text-[#387aff]" />{t("name")}</span>
      {due.slice(0, 3).map(item => (
        <span key={item.id} className="mt-2 flex justify-between gap-3 text-body-lg"><span className="truncate font-semibold">{item.title}</span>{item.at > 0 && <span className="shrink-0 text-on-surface-variant tabular-nums">{formatDate(item.at, { hour: "2-digit", minute: "2-digit" }, lang)}</span>}</span>
      ))}
    </>
  );
}

const find = (id: unknown) => useReminders.getState().items.find(item => item.id === id);

export default {
  id: "reminder",
  name: S.name,
  icon: "notifications_active",
  tint: { hue: 255 },
  description: S.description,
  permissions: ["notifications"],
  handles: [{ action: "SEND", type: "text/*" }],
  channels: { reminders: { name: S.channel, importance: "high" } },
  Component: ReminderApp,
  Brief: ReminderBrief,
  receivers: {
    ADD: (intent, os) => save(os, { id: crypto.randomUUID(), title: String(intent.extras?.title ?? ""), note: "", at: Number(intent.extras?.at ?? 0), repeat: "never", important: false, done: false }),
    REMIND(intent, os) {
      const item = find(intent.extras?.id);
      if (!item || item.done) return;
      os.notify({
        id: item.id, channel: "reminders", icon: "notifications_active", title: item.title, text: item.note,
        intent: { app: "reminder", action: "VIEW", extras: { id: item.id } },
        actions: [
          { label: pick(S.complete), intent: { app: "reminder", action: "COMPLETE", extras: { id: item.id } } },
          { label: pick(S.snooze), intent: { app: "reminder", action: "SNOOZE", extras: { id: item.id } } },
        ],
      });
    },
    COMPLETE(intent, os) {
      const item = find(intent.extras?.id);
      if (item) complete(os, item);
    },
    SNOOZE(intent, os) {
      const id = String(intent.extras?.id);
      os.cancel(id);
      os.setAlarm(`${id}-snooze`, Date.now() + 10 * 60000, { action: "REMIND", extras: { id } });
    },
  },
} satisfies AppDef;
