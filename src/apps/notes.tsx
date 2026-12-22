import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { appStore, COMMON, formatDate, pick, useLang, useT, type AppDef, type AppProps, type Text } from "../kernel";
import { Button, Checkbox, Dialog, EmptyState, Icon, IconButton, Menu, PanelItem, Scaffold, SearchField, SidePanel } from "../ui";

const S = {
  ...COMMON,
  name: ["Samsung Notes", "Samsung Notes"],
  description: ["Yazın, çizin, liste yapın", "Write, draw and make lists"],
  all: ["Tüm notlar", "All notes"],
  favorites: ["Favoriler", "Favourites"],
  trash: ["Çöp kutusu", "Bin"],
  count: ["{n} not", "{n} notes"],
  menu: ["Menü", "Menu"],
  newNote: ["Yeni not", "New note"],
  title: ["Başlık", "Title"],
  note: ["Not", "Note"],
  item: ["Liste öğesi", "List item"],
  addItem: ["Öğe ekle", "Add item"],
  pin: ["Favorilere ekle", "Add to favourites"],
  unpin: ["Favorilerden kaldır", "Remove from favourites"],
  color: ["Sayfa rengi", "Page colour"],
  noNotes: ["Not yok", "No notes"],
  searchNotes: ["Notlarda ara", "Search your notes"],
  toList: ["Yapılacaklar listesi", "Checklist"],
  toText: ["Metne dönüştür", "Convert to text"],
  text: ["Klavye", "Keyboard"],
  pen: ["Kalem", "Pen"],
  marker: ["Vurgulayıcı", "Highlighter"],
  eraser: ["Silgi", "Eraser"],
  undo: ["Geri al", "Undo"],
  redo: ["Yinele", "Redo"],
  restore: ["Geri yükle", "Restore"],
  emptyTrash: ["Çöp kutusunu boşalt", "Empty bin"],
  drawing: ["El yazısı notu", "Handwritten note"],
  welcomeTitle: ["Galaxy S22'ye hoş geldiniz", "Welcome to your Galaxy S22"],
} as const;

interface Stroke {
  /** x1, y1, x2, y2 … on a page 360 units wide. */
  points: number[];
  color: string;
  marker?: boolean;
}

interface Note {
  id: string;
  title: string;
  body: string;
  items?: { id: string; text: string; done: boolean }[];
  strokes?: Stroke[];
  color: number;
  pinned: boolean;
  updated: number;
  /** Set while the note lies in the bin. */
  trashed?: number;
}

/** Paper colours of Samsung Notes. */
const COLORS = ["bg-white dark:bg-[#1c1c1f]", "bg-[#fdf6df] dark:bg-[#322d1e]", "bg-[#e6f2fb] dark:bg-[#1c2b38]", "bg-[#e7f5ea] dark:bg-[#1d2f23]", "bg-[#fcebee] dark:bg-[#36222a]"];
const INKS = ["#1f1f24", "#e5493f", "#3476f0", "#1f9d57", "#f0a21c", "#8a5be8"];
const PAGE = 360;

const useNotes = appStore("notes", { notes: [] as Note[], welcomed: false });

const WELCOME: Text[] = [
  ["Hızlı panel için sağ üstten, bildirimler için sol üstten aşağı kaydırın", "Swipe down from the top right for the quick panel, from the top left for notifications"],
  ["Sağ kenardaki tutamacı çekerek favori uygulamalarınızı açın", "Pull the handle on the right edge for your favourite apps"],
  ["Güç menüsü için yan tuşu basılı tutun", "Hold the side key for the power menu"],
  ["Tüm uygulamalar için ana ekranda yukarı kaydırın", "Swipe up on the home screen for all apps"],
  ["Son uygulamalar için alttaki çubuğu yukarı kaydırıp bekleyin", "Swipe up from the bottom bar and hold for recent apps"],
  ["Geri gitmek için ekranın kenarından içeri kaydırın", "Swipe in from either edge to go back"],
  ["Simgeyi basılı tutup sürükleyin; başka simgeye bırakınca klasör olur", "Long-press and drag icons; drop one on another to make a folder"],
  ["\"Yeni cihaz aç\" ile ikinci bir telefonu arayın veya mesaj atın", "Use \"Open a new device\" to call or message a second phone"],
];

const update = (id: string, patch: Partial<Note>) =>
  useNotes.setState(({ notes }) => ({ notes: notes.map(note => (note.id === id ? { ...note, ...patch, updated: Date.now() } : note)) }));
const drop = (test: (note: Note) => boolean) => useNotes.setState(({ notes }) => ({ notes: notes.filter(note => !test(note)) }));

function create(patch: Partial<Note> = {}): string {
  const note: Note = { id: crypto.randomUUID(), title: "", body: "", color: 0, pinned: false, updated: Date.now(), ...patch };
  useNotes.setState(({ notes }) => ({ notes: [note, ...notes] }));
  return note.id;
}

const newItem = (text = "") => ({ id: crypto.randomUUID(), text, done: false });
const isEmpty = (note: Note) => !note.title.trim() && !note.body.trim() && !note.strokes?.length && !note.items?.some(entry => entry.text.trim());

/** A smooth line through the points: every point bends the curve, the middles between them lie on it. */
function path(points: number[]): string {
  let line = `M${points[0]} ${points[1]}`;
  for (let index = 2; index < points.length - 2; index += 2) line += `Q${points[index]} ${points[index + 1]} ${(points[index] + points[index + 2]) / 2} ${(points[index + 1] + points[index + 3]) / 2}`;
  return `${line}L${points.at(-2)} ${points.at(-1)}`;
}

function Ink({ strokes }: { strokes: Stroke[] }) {
  return strokes.map((stroke, index) => (
    // The default ink is the paper's opposite, so it stays readable in dark mode.
    <path key={index} d={path(stroke.points)} fill="none" stroke={stroke.color === INKS[0] ? "currentColor" : stroke.color} strokeWidth={stroke.marker ? 14 : 2.2} strokeLinecap="round" strokeLinejoin="round" opacity={stroke.marker ? 0.32 : 1} />
  ));
}

type Tool = "text" | "pen" | "marker" | "eraser";
const TOOLS: { id: Tool; icon: string }[] = [{ id: "text", icon: "keyboard" }, { id: "pen", icon: "stylus_note" }, { id: "marker", icon: "ink_highlighter" }, { id: "eraser", icon: "ink_eraser" }];

function Editor({ note, os }: { note: Note; os: AppProps["os"] }) {
  const t = useT(S);
  const [menu, setMenu] = useState(false);
  const [tool, setTool] = useState<Tool>("text");
  const [ink, setInk] = useState(INKS[0]);
  const [live, setLive] = useState<Stroke | null>(null);
  const [undone, setUndone] = useState<Stroke[]>([]);
  const sheet = useRef<SVGSVGElement>(null);
  const items = note.items;
  const strokes = note.strokes ?? [];
  const setItems = (next: NonNullable<Note["items"]>) => update(note.id, { items: next });
  // Leaving an untouched note behind would litter the list, so empty notes are dropped on exit.
  useEffect(() => () => drop(item => item.id === note.id && isEmpty(item)), [note.id]);
  const remove = () => {
    update(note.id, { trashed: Date.now() });
    os.back();
  };
  const text = [note.title, note.body, ...(items ?? []).map(item => `${item.done ? "☑" : "☐"} ${item.text}`)].filter(Boolean).join("\n");

  const at = (event: PointerEvent): [number, number] => {
    const box = sheet.current?.getBoundingClientRect();
    if (!box) return [0, 0];
    const unit = PAGE / box.width;
    return [Math.round((event.clientX - box.left) * unit * 10) / 10, Math.round((event.clientY - box.top) * unit * 10) / 10];
  };
  const erase = ([x, y]: [number, number]) => {
    const left = strokes.filter(({ points }) => !points.some((value, index) => index % 2 === 0 && Math.hypot(value - x, points[index + 1] - y) < 11));
    if (left.length !== strokes.length) update(note.id, { strokes: left });
  };
  const onDown = (event: PointerEvent) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    if (tool === "eraser") return erase(at(event));
    const point = at(event);
    setLive({ points: [...point, ...point], color: tool === "marker" && ink === INKS[0] ? "#f7d038" : ink, marker: tool === "marker" });
  };
  const onMove = (event: PointerEvent) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    if (tool === "eraser") return erase(at(event));
    setLive(current => current && { ...current, points: [...current.points, ...at(event)] });
  };
  const onUp = () => {
    if (!live) return;
    update(note.id, { strokes: [...strokes, live] });
    setLive(null);
    setUndone([]);
  };
  const undo = () => {
    const last = strokes.at(-1);
    if (!last) return;
    update(note.id, { strokes: strokes.slice(0, -1) });
    setUndone([...undone, last]);
  };
  const redo = () => {
    const next = undone.at(-1);
    if (!next) return;
    update(note.id, { strokes: [...strokes, next] });
    setUndone(undone.slice(0, -1));
  };
  return (
    <Scaffold
      title=""
      onBack={os.back}
      className={`${COLORS[note.color] ?? COLORS[0]} text-on-surface`}
      actions={
        <>
          <IconButton icon="undo" label={t("undo")} disabled={!strokes.length} onClick={undo} />
          <IconButton icon="redo" label={t("redo")} disabled={!undone.length} onClick={redo} />
          <IconButton icon="star" label={t(note.pinned ? "unpin" : "pin")} aria-pressed={note.pinned} className={note.pinned ? "text-[#f0ab1f] [--icon-fill:1]" : ""} onClick={() => update(note.id, { pinned: !note.pinned })} />
          <IconButton icon="more_vert" label={t("more")} onClick={() => setMenu(true)} />
          <Menu
            open={menu}
            onClose={() => setMenu(false)}
            items={[
              { label: t("share"), icon: "share", onClick: () => os.share({ type: "text/plain", text }) },
              { label: t("color"), icon: "palette", onClick: () => update(note.id, { color: (note.color + 1) % COLORS.length }) },
              { label: t("delete"), icon: "delete", onClick: remove },
            ]}
          />
        </>
      }
      bottom={
        <div className="flex flex-col items-center gap-2 pb-2">
          {(tool === "pen" || tool === "marker") && (
            <div className="enter-up flex gap-3 rounded-full bg-surface-container px-4 py-2 shadow-md shadow-black/10">
              {INKS.map(color => <button key={color} type="button" aria-label={color} aria-pressed={ink === color} onClick={() => setInk(color)} className={`size-6.5 rounded-full border border-black/10 ${ink === color ? "ring-2 ring-on-surface ring-offset-2 ring-offset-surface-container" : ""}`} style={{ background: color }} />)}
            </div>
          )}
          <div className="flex items-center gap-1 rounded-full bg-surface-container px-2 py-1 shadow-md shadow-black/10">
            {TOOLS.map(({ id, icon }) => <IconButton key={id} icon={icon} label={t(id)} size={44} aria-pressed={tool === id} className={tool === id ? "bg-surface-highest text-[#f2683c]" : ""} onClick={() => setTool(id)} />)}
            <span className="mx-1 h-6 w-px bg-outline-variant" />
            <IconButton icon={items ? "notes" : "checklist"} label={t(items ? "toText" : "toList")} size={44} onClick={() => (items ? update(note.id, { items: undefined, body: items.map(item => item.text).join("\n") }) : update(note.id, { items: note.body ? note.body.split("\n").filter(Boolean).map(line => newItem(line)) : [newItem()], body: "" }))} />
          </div>
        </div>
      }
    >
      <div className="relative flex min-h-[46rem] flex-col gap-2 px-7 pb-6">
        <input value={note.title} aria-label={t("title")} placeholder={t("title")} onChange={event => update(note.id, { title: event.target.value })} className="h-12 bg-transparent text-[1.625rem] font-bold outline-none placeholder:opacity-35" />
        {items ? (
          <>
            {items.map(item => (
              <div key={item.id} className="-ml-2 flex items-center gap-1">
                <Checkbox checked={item.done} label={item.text} onChange={done => setItems(items.map(entry => (entry.id === item.id ? { ...entry, done } : entry)))} />
                <input
                  value={item.text}
                  aria-label={t("item")}
                  onChange={event => setItems(items.map(entry => (entry.id === item.id ? { ...entry, text: event.target.value } : entry)))}
                  onKeyDown={event => event.key === "Enter" && setItems([...items, newItem()])}
                  className={`min-w-0 flex-1 bg-transparent text-body-lg outline-none ${item.done ? "line-through opacity-50" : ""}`}
                />
                <IconButton icon="close" label={t("delete")} className="opacity-45" onClick={() => setItems(items.filter(entry => entry.id !== item.id))} />
              </div>
            ))}
            <button type="button" onClick={() => setItems([...items, newItem()])} className="ripple -ml-2 flex h-10 items-center gap-3 rounded-full px-2 text-body-lg opacity-60">
              <Icon name="add" />
              {t("addItem")}
            </button>
          </>
        ) : (
          <textarea value={note.body} aria-label={t("note")} onChange={event => update(note.id, { body: event.target.value })} className="flex-1 resize-none bg-transparent text-[1.0625rem] leading-7 outline-none" />
        )}
        <svg ref={sheet} aria-hidden className={`absolute inset-0 size-full ${tool === "text" ? "pointer-events-none" : "cursor-crosshair touch-none"}`} viewBox={`0 0 ${PAGE} ${PAGE * 1.9}`} preserveAspectRatio="xMinYMin meet" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <Ink strokes={live ? [...strokes, live] : strokes} />
        </svg>
      </div>
    </Scaffold>
  );
}

/** A small picture of the page over its name, as the notes list shows it. */
function NotePage({ note, onOpen }: { note: Note; onOpen: () => void }) {
  const t = useT(S);
  const lang = useLang();
  const today = new Date().toDateString() === new Date(note.updated).toDateString();
  return (
    <button type="button" onClick={onOpen} className="flex min-w-0 flex-col items-center active:scale-97">
      <span className={`relative block aspect-[3/4] w-full overflow-hidden rounded-2xl border border-black/8 p-2.5 text-left text-[0.4375rem] leading-[0.6875rem] dark:border-white/10 ${COLORS[note.color] ?? COLORS[0]}`}>
        {note.title && <span className="mb-1 block truncate text-[0.5625rem] font-bold">{note.title}</span>}
        <span className="block whitespace-pre-line">{note.body.slice(0, 400)}</span>
        {note.items?.slice(0, 9).map(item => <span key={item.id} className={`block truncate ${item.done ? "line-through opacity-50" : ""}`}>{`${item.done ? "☑" : "☐"} ${item.text}`}</span>)}
        {note.strokes && <svg className="absolute inset-0 size-full" viewBox={`0 0 ${PAGE} ${PAGE / 0.75}`} preserveAspectRatio="xMinYMin slice"><Ink strokes={note.strokes} /></svg>}
      </span>
      <span className="mt-2 flex max-w-full items-center gap-1 text-body font-semibold">{note.pinned && <Icon name="star" filled size={14} className="text-[#f0ab1f]" />}<span className="truncate">{note.title || note.body.split("\n")[0] || note.items?.[0]?.text || t(note.strokes ? "drawing" : "untitled")}</span></span>
      <span className="text-label-sm font-normal text-on-surface-variant">{formatDate(note.updated, today ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short" }, lang)}</span>
    </button>
  );
}

type Shelf = "all" | "favorites" | "trash";

function Notes({ intent, route, os }: AppProps) {
  const t = useT(S);
  const notes = useNotes(state => state.notes);
  const [query, setQuery] = useState<string | null>(null);
  const [panel, setPanel] = useState(false);
  const [menu, setMenu] = useState(false);
  const [shelf, setShelf] = useState<Shelf>("all");
  /** A note in the bin whose fate is being asked. */
  const [chosen, setChosen] = useState<Note | null>(null);
  const open = (id: string) => os.push(`note/${id}`);

  // "Share → Notes" from another app lands here as a SEND intent.
  useEffect(() => {
    if (intent.action === "SEND" && (intent.extras?.text || intent.data)) os.replace(`note/${create({ body: String(intent.extras?.text ?? intent.data) })}`);
  }, [intent, os]);

  const shelves = useMemo<Record<Shelf, Note[]>>(() => {
    const kept = notes.filter(note => !note.trashed).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated);
    return { all: kept, favorites: kept.filter(note => note.pinned), trash: notes.filter(note => note.trashed) };
  }, [notes]);
  const current = notes.find(note => `note/${note.id}` === route);
  if (current) return <Editor key={current.id} note={current} os={os} />;

  const needle = (query ?? "").toLocaleLowerCase();
  const shown = shelves[shelf].filter(note => [note.title, note.body, ...(note.items ?? []).map(item => item.text)].join(" ").toLocaleLowerCase().includes(needle));
  const go = (next: Shelf) => {
    setShelf(next);
    setPanel(false);
  };
  return (
    <Scaffold
      title={t(shelf)}
      large
      subtitle={t("count", { n: shelves[shelf].length })}
      leading={<IconButton icon="menu" label={t("menu")} size={44} onClick={() => setPanel(true)} />}
      actions={
        <>
          <IconButton icon={query === null ? "search" : "close"} label={t(query === null ? "search" : "close")} onClick={() => setQuery(query === null ? "" : null)} />
          {shelf === "trash" && shelves.trash.length > 0 && <IconButton icon="more_vert" label={t("more")} onClick={() => setMenu(true)} />}
        </>
      }
      fab={shelf !== "trash" && <button type="button" aria-label={t("newNote")} onClick={() => open(create())} className="ripple pop grid size-15 place-items-center rounded-full bg-surface-container text-[#f2683c] shadow-lg shadow-black/15 active:scale-95"><Icon name="edit_square" size={28} /></button>}
    >
      {query !== null && <div className="px-3 pb-4"><SearchField value={query} onChange={setQuery} placeholder={t("searchNotes")} autoFocus /></div>}
      {shown.length === 0 && <EmptyState icon="description" title={t("noNotes")} />}
      <div className="grid grid-cols-3 gap-x-3.5 gap-y-5 px-5 pb-24">
        {shown.map(note => <NotePage key={note.id} note={note} onOpen={() => (note.trashed ? setChosen(note) : open(note.id))} />)}
      </div>
      <Menu open={menu} onClose={() => setMenu(false)} items={[
        { label: t("restore"), icon: "restore_from_trash", onClick: () => shelves.trash.forEach(note => update(note.id, { trashed: undefined })) },
        { label: t("emptyTrash"), icon: "delete_forever", onClick: () => drop(note => !!note.trashed) },
      ]} />
      <Dialog
        open={!!chosen}
        onClose={() => setChosen(null)}
        title={chosen?.title || t("untitled")}
        actions={
          <>
            <Button variant="text" className="text-error" onClick={() => {
              drop(note => note.id === chosen?.id);
              setChosen(null);
            }}>{t("delete")}</Button>
            <Button variant="text" onClick={() => {
              if (chosen) update(chosen.id, { trashed: undefined });
              setChosen(null);
            }}>{t("restore")}</Button>
          </>
        }
      >
        <span className="line-clamp-4 whitespace-pre-line">{chosen?.body}</span>
      </Dialog>
      <SidePanel open={panel} onClose={() => setPanel(false)}>
        <PanelItem icon="description" label={t("all")} count={shelves.all.length} selected={shelf === "all"} onClick={() => go("all")} />
        <PanelItem icon="star" label={t("favorites")} count={shelves.favorites.length} selected={shelf === "favorites"} onClick={() => go("favorites")} />
        <PanelItem icon="delete" label={t("trash")} count={shelves.trash.length} selected={shelf === "trash"} onClick={() => go("trash")} />
      </SidePanel>
    </Scaffold>
  );
}

export default {
  id: "notes",
  name: S.name,
  icon: "sticky_note_2",
  tint: { hue: 30 },
  description: S.description,
  handles: [{ action: "SEND", type: "text/*" }],
  Component: Notes,
  receivers: {
    // A first-boot tips checklist, like the welcome note phones ship with.
    BOOT_COMPLETED() {
      if (useNotes.getState().welcomed) return;
      useNotes.setState({ welcomed: true });
      create({ title: pick(S.welcomeTitle), color: 1, items: WELCOME.map(tip => newItem(pick(tip))) });
    },
  },
} satisfies AppDef;
