import { useEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { appStore, basename, COMMON, dirname, fileUrl, formatDate, formatSize, takenPath, uniquePath, useLang, useLightStatusBar, useMedia, usePermission, useT, type AppDef, type AppProps, type FileEntry, type Os } from "../kernel";
import { BottomNav, Button, Dialog, EmptyState, Icon, IconButton, Menu, PermissionState, Scaffold, Sheet, Slider } from "../ui";

const S = {
  ...COMMON,
  name: ["Galeri", "Gallery"],
  description: ["Fotoğraflarınız ve videolarınız", "Your photos and videos"],
  photos: ["Resimler", "Pictures"],
  stories: ["Hikayeler", "Stories"],
  menu: ["Menü", "Menu"],
  camera: ["Kamera", "Camera"],
  screenshots: ["Ekran görüntüleri", "Screenshots"],
  videos: ["Videolar", "Videos"],
  favorites: ["Favoriler", "Favourites"],
  favorite: ["Favorilere ekle", "Add to favourites"],
  recent: ["Son", "Recent"],
  details: ["Ayrıntılar", "Details"],
  date: ["Tarih", "Date"],
  size: ["Boyut", "Size"],
  location: ["Konum", "Path"],
  albums: ["Albümler", "Albums"],
  noPhotos: ["Henüz fotoğraf yok", "No photos yet"],
  noPhotosHint: ["Kamerayla çektikleriniz ve ekran görüntüleri burada görünür", "Photos you take and screenshots appear here"],
  needStorage: ["Fotoğrafları göstermek için izin gerekiyor", "Permission is needed to show your photos"],
  setWallpaper: ["Duvar kağıdı yap", "Set as wallpaper"],
  wallpaperSet: ["Duvar kağıdı ayarlandı", "Wallpaper set"],
  rotate: ["Döndür", "Rotate"],
  original: ["Orijinal", "Original"],
  flip: ["Çevir", "Flip"],
  revert: ["Eski hâline al", "Revert"],
  transform: ["Dönüştür", "Transform"],
  filters: ["Filtreler", "Filters"],
  tone: ["Ton", "Tone"],
  brightness: ["Parlaklık", "Brightness"],
  contrast: ["Kontrast", "Contrast"],
  saturate: ["Doygunluk", "Saturation"],
  none: ["Yok", "None"], mono: ["S/B", "Mono"], sepia: ["Sepya", "Sepia"], vivid: ["Canlı", "Vivid"], warm: ["Sıcak", "Warm"], cool: ["Soğuk", "Cool"],

  pick: ["Fotoğraf seçin", "Choose a photo"],
  items: ["{n} öğe", "{n} items"],

} as const;

const FILTERS = { none: "", mono: "grayscale(1)", sepia: "sepia(0.9)", vivid: "saturate(1.6) contrast(1.1)", warm: "sepia(0.25) saturate(1.3) hue-rotate(-12deg)", cool: "saturate(1.1) hue-rotate(18deg) brightness(1.05)" };
type Filter = keyof typeof FILTERS;
const ASPECTS: Array<[string, number | null]> = [["original", null], ["1:1", 1], ["4:3", 4 / 3], ["3:4", 3 / 4], ["16:9", 16 / 9], ["9:16", 9 / 16]];
const useGallery = appStore("gallery", { favorites: [] as string[] });
const toggleFavorite = (path: string) => useGallery.setState(({ favorites }) => ({ favorites: favorites.includes(path) ? favorites.filter(item => item !== path) : [...favorites, path] }));
const isVideo = (entry: FileEntry) => entry.mime.startsWith("video/");

function Picture({ entry, className = "" }: { entry: FileEntry; className?: string }) {
  if (isVideo(entry)) return <video src={fileUrl(entry.path)} muted preload="metadata" className={`size-full object-cover ${className}`} />;
  return <img src={fileUrl(entry.path)} alt="" loading="lazy" draggable={false} className={`size-full object-cover ${className}`} />;
}

function Thumb({ entry, favorite, onOpen }: { entry: FileEntry; favorite: boolean; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} aria-label={basename(entry.path)} className="relative aspect-square overflow-hidden bg-surface-high active:opacity-80">
      <Picture entry={entry} />
      {isVideo(entry) && <Icon name="play_arrow" filled size={20} className="absolute bottom-1 left-1 text-white drop-shadow" />}
      {favorite && <Icon name="favorite" filled size={16} className="absolute right-1.5 bottom-1.5 text-white drop-shadow" />}
    </button>
  );
}

function Viewer({ entry, list, os }: { entry: FileEntry; list: FileEntry[]; os: Os }) {
  const t = useT(S);
  const lang = useLang();
  const favorites = useGallery(state => state.favorites);
  const [view, setView] = useState({ scale: 1, x: 0, y: 0, swipe: 0 });
  /** A tap hides everything but the picture. */
  const [bare, setBare] = useState(false);
  const [open, setOpen] = useState<"delete" | "menu" | "info" | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef({ distance: 0, scale: 1, x: 0, y: 0, pointerX: 0, pointerY: 0 });
  const strip = useRef<HTMLDivElement>(null);
  const index = list.findIndex(item => item.path === entry.path);
  const image = entry.mime.startsWith("image/");
  useEffect(() => {
    setView({ scale: 1, x: 0, y: 0, swipe: 0 });
    strip.current?.querySelector("[aria-current]")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [entry.path]);

  const go = (delta: number) => list[index + delta] && os.replace(`view/${list[index + delta].path}`);
  const spread = () => {
    const [first, second] = [...pointers.current.values()];
    return second ? Math.hypot(first.x - second.x, first.y - second.y) : 0;
  };
  const begin = (event: PointerEvent) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    start.current = { distance: spread(), scale: view.scale, x: view.x, y: view.y, pointerX: event.clientX, pointerY: event.clientY };
  };
  // Two fingers pinch, one finger pans when zoomed and pages between items when not.
  const move = (event: PointerEvent) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const origin = start.current;
    if (pointers.current.size === 2 && origin.distance) return setView({ ...view, scale: Math.min(5, Math.max(1, (origin.scale * spread()) / origin.distance)) });
    const dx = event.clientX - origin.pointerX;
    const dy = event.clientY - origin.pointerY;
    setView(view.scale > 1 ? { ...view, x: origin.x + dx, y: origin.y + dy } : { ...view, swipe: dx });
  };
  const end = (event: PointerEvent) => {
    pointers.current.delete(event.pointerId);
    const moved = Math.hypot(event.clientX - start.current.pointerX, event.clientY - start.current.pointerY);
    if (moved < 6 && image) setBare(!bare);
    if (view.scale === 1 && Math.abs(view.swipe) > 60) go(view.swipe < 0 ? 1 : -1);
    if (view.scale <= 1) setView({ scale: 1, x: 0, y: 0, swipe: 0 });
  };
  const remove = async () => {
    await os.fs.remove(entry.path);
    setOpen(null);
    if (list[index + 1] || list[index - 1]) go(list[index + 1] ? 1 : -1);
    else os.back();
  };
  const setWallpaper = () => {
    os.settings.set({ wallpaper: entry.path });
    os.toast(t("wallpaperSet"));
  };
  const transform = `translate(${view.x + view.swipe}px, ${view.y}px) scale(${view.scale})`;
  const liked = favorites.includes(entry.path);
  const bars = `anim absolute inset-x-0 z-10 bg-white/92 dark:bg-black/85 ${bare ? "pointer-events-none opacity-0" : ""}`;
  const info: Array<[string, string]> = [[t("date"), formatDate(entry.mtime, { dateStyle: "long", timeStyle: "short" }, lang)], [t("size"), formatSize(entry.size)], [t("location"), entry.path]];
  return (
    <div className={`anim relative h-full overflow-hidden ${bare ? "bg-black" : "bg-white dark:bg-black"} text-on-surface`}>
      <div className="absolute inset-0 touch-none" onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onDoubleClick={() => setView({ scale: view.scale > 1 ? 1 : 2.5, x: 0, y: 0, swipe: 0 })}>
        {image ? (
          <img src={fileUrl(entry.path)} alt={basename(entry.path)} draggable={false} className={`size-full object-contain ${pointers.current.size ? "" : "anim"}`} style={{ transform }} />
        ) : (
          <video src={fileUrl(entry.path)} controls autoPlay className="size-full object-contain pt-24 pb-44" />
        )}
      </div>
      <header className={`${bars} top-0`} style={{ paddingTop: "var(--inset-top)" }}>
        <div className="flex h-14 items-center px-2.5">
          <IconButton icon="arrow_back_ios_new" label={t("back")} size={44} onClick={os.back} />
          <span className="min-w-0 flex-1 px-1">
            <span className="block truncate text-body font-semibold">{formatDate(entry.mtime, { day: "numeric", month: "long", year: "numeric" }, lang)}</span>
            <span className="block text-label-sm text-on-surface-variant">{formatDate(entry.mtime, { hour: "2-digit", minute: "2-digit" }, lang)}</span>
          </span>
          <IconButton icon="more_vert" label={t("more")} onClick={() => setOpen("menu")} />
        </div>
      </header>
      <footer className={`${bars} bottom-0`} style={{ paddingBottom: "var(--inset-bottom)" }}>
        <div ref={strip} className="flex h-13 items-center gap-[3px] overflow-x-auto px-[45%] pt-1.5">
          {list.map(item => (
            <button key={item.path} type="button" aria-label={basename(item.path)} aria-current={item.path === entry.path || undefined} onClick={() => os.replace(`view/${item.path}`)} className={`anim h-11 shrink-0 overflow-hidden ${item.path === entry.path ? "mx-1.5 w-11 rounded-lg" : "w-7 rounded-sm opacity-80"}`}><Picture entry={item} /></button>
          ))}
        </div>
        <div className="flex justify-around px-3 pt-1.5 pb-1">
          <IconButton icon="favorite" label={t("favorite")} size={48} aria-pressed={liked} className={liked ? "text-[#ef4a4a] [--icon-fill:1]" : ""} onClick={() => toggleFavorite(entry.path)} />
          <IconButton icon="edit" label={t("edit")} size={48} disabled={!image} onClick={() => os.push(`edit/${entry.path}`)} />
          <IconButton icon="info" label={t("details")} size={48} onClick={() => setOpen("info")} />
          <IconButton icon="share" label={t("share")} size={48} onClick={() => os.share({ type: entry.mime, data: entry.path })} />
          <IconButton icon="delete" label={t("delete")} size={48} onClick={() => setOpen("delete")} />
        </div>
      </footer>
      <Menu open={open === "menu"} onClose={() => setOpen(null)} items={[...(image ? [{ label: t("setWallpaper"), icon: "wallpaper", onClick: setWallpaper }] : []), { label: t("details"), icon: "info", onClick: () => setTimeout(() => setOpen("info")) }]} />
      <Sheet open={open === "info"} onClose={() => setOpen(null)} title={basename(entry.path)}>
        {info.map(([label, value]) => <p key={label} className="px-6 py-2.5"><span className="block text-note text-on-surface-variant">{label}</span><span className="block text-body-lg break-all">{value}</span></p>)}
      </Sheet>
      <Dialog open={open === "delete"} onClose={() => setOpen(null)} title={t("deleteConfirm")} actions={<><Button variant="text" onClick={() => setOpen(null)}>{t("cancel")}</Button><Button variant="text" className="text-error" onClick={() => void remove()}>{t("delete")}</Button></>}>
        {basename(entry.path)}
      </Dialog>
    </div>
  );
}

const TONES = ["brightness", "contrast", "saturate"] as const;
type Tool = "transform" | "filters" | "tone";
const TOOLS: { id: Tool; icon: string }[] = [{ id: "transform", icon: "crop_rotate" }, { id: "filters", icon: "filter_vintage" }, { id: "tone", icon: "wb_sunny" }];

function Editor({ path, os }: { path: string; os: Os }) {
  const t = useT(S);
  const [rotation, setRotation] = useState(0);
  const [mirrored, setMirrored] = useState(false);
  const [aspect, setAspect] = useState<number | null>(null);
  const [filter, setFilter] = useState<Filter>("none");
  const [tone, setTone] = useState({ brightness: 0, contrast: 0, saturate: 0 });
  const [tool, setTool] = useState<Tool>("transform");
  const [busy, setBusy] = useState(false);
  const css = `${FILTERS[filter]} ${TONES.map(name => `${name}(${1 + tone[name] / 100})`).join(" ")}`;
  const touched = rotation || mirrored || aspect || filter !== "none" || TONES.some(name => tone[name]);
  const reset = () => {
    setRotation(0);
    setMirrored(false);
    setAspect(null);
    setFilter("none");
    setTone({ brightness: 0, contrast: 0, saturate: 0 });
  };
  // Rotating around the centre and drawing centred crops the edges for the chosen aspect ratio.
  const save = async () => {
    setBusy(true);
    const image = new Image();
    image.src = fileUrl(path);
    await image.decode();
    const sideways = rotation % 180 !== 0;
    const width = sideways ? image.naturalHeight : image.naturalWidth;
    const height = sideways ? image.naturalWidth : image.naturalHeight;
    const canvas = document.createElement("canvas");
    canvas.width = aspect && width / height > aspect ? height * aspect : width;
    canvas.height = aspect && width / height <= aspect ? width / aspect : height;
    const context = canvas.getContext("2d");
    if (!context) return setBusy(false);
    context.filter = css;
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate((rotation * Math.PI) / 180);
    if (mirrored) context.scale(-1, 1);
    context.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.92));
    const target = uniquePath(`${dirname(path)}/${basename(path).replace(/\.[^.]+$/, "")}_edit.jpg`, takenPath);
    if (blob) await os.fs.write(target, blob);
    os.replace(`view/${target}`);
  };
  return (
    <Scaffold
      dark
      title=""
      onBack={os.back}
      actions={
        <>
          <button type="button" disabled={!touched} onClick={reset} className="ripple h-10 rounded-full px-4 text-title disabled:opacity-35">{t("revert")}</button>
          <button type="button" disabled={busy || !touched} onClick={() => void save()} className="ripple h-10 rounded-full px-4 text-title font-bold text-[#ffd75e] disabled:opacity-35">{t("save")}</button>
        </>
      }
    >
      <div className="flex h-full flex-col">
        <div className="grid min-h-0 flex-1 place-items-center overflow-hidden px-5 py-3">
          <div className="anim max-h-full max-w-full overflow-hidden" style={{ aspectRatio: aspect ?? undefined, rotate: `${rotation}deg`, scale: mirrored ? "-1 1" : undefined }}>
            <img src={fileUrl(path)} alt="" className="size-full max-h-[52vh] object-cover" style={{ filter: css }} />
          </div>
        </div>
        <div className="flex h-31 shrink-0 flex-col justify-center">
          {tool === "transform" && (
            <>
              <div className="flex justify-center gap-6 pb-3">
                <IconButton icon="rotate_90_degrees_ccw" label={t("rotate")} onClick={() => setRotation((rotation + 270) % 360)} />
                <IconButton icon="flip" label={t("flip")} onClick={() => setMirrored(!mirrored)} />
              </div>
              <div className="flex justify-center gap-5 text-label">{ASPECTS.map(([label, ratio]) => <button key={label} type="button" aria-pressed={aspect === ratio} onClick={() => setAspect(ratio)} className={aspect === ratio ? "font-bold text-[#ffd75e]" : "text-white/75"}>{label === "original" ? t("original") : label}</button>)}</div>
            </>
          )}
          {tool === "filters" && (
            <div className="flex gap-2.5 overflow-x-auto px-5">
              {(Object.keys(FILTERS) as Filter[]).map(name => (
                <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)} className="shrink-0 text-center text-label-sm">
                  <img src={fileUrl(path)} alt="" className={`size-16 rounded-2xl object-cover ${filter === name ? "ring-2 ring-[#ffd75e]" : ""}`} style={{ filter: FILTERS[name] || undefined }} />
                  <span className={`mt-1.5 block ${filter === name ? "font-bold text-[#ffd75e]" : "text-white/75"}`}>{t(name)}</span>
                </button>
              ))}
            </div>
          )}
          {tool === "tone" && TONES.map(name => (
            <label key={name} className="flex items-center gap-3 px-6 text-label [--md-outline-variant:#ffffff38] [--md-primary:#ffd75e]"><span className="w-20 shrink-0">{t(name)}</span><Slider label={t(name)} min={-60} max={60} step={1} value={tone[name]} onChange={value => setTone({ ...tone, [name]: value })} /><span className="w-8 text-right tabular-nums">{tone[name]}</span></label>
          ))}
        </div>
        <div className="flex justify-center gap-9 py-3">
          {TOOLS.map(({ id, icon }) => <IconButton key={id} icon={icon} label={t(id)} size={48} aria-pressed={tool === id} className={tool === id ? "bg-white/18 text-[#ffd75e]" : ""} onClick={() => setTool(id)} />)}
        </div>
      </div>
    </Scaffold>
  );
}

const SLIDE = 3200;

/** A story: the pictures of one month, moving on by themselves. */
function Story({ title, list, os }: { title: string; list: FileEntry[]; os: Os }) {
  const [index, setIndex] = useState(0);
  const entry = list[index];
  useLightStatusBar(true);
  useEffect(() => {
    const timer = setTimeout(() => (index < list.length - 1 ? setIndex(index + 1) : os.back()), SLIDE);
    return () => clearTimeout(timer);
  }, [index, list.length, os]);
  const step = (event: MouseEvent<HTMLElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const next = index + ((event.clientX - left) / width < 0.35 ? -1 : 1);
    if (next >= list.length) os.back();
    else setIndex(Math.max(0, next));
  };
  return (
    <div className="relative h-full overflow-hidden bg-black text-white" onClick={step}>
      <div key={entry.path} className="story-pan absolute inset-0"><Picture entry={entry} /></div>
      <div className="absolute inset-0 bg-[linear-gradient(#0008,transparent_22%,transparent_70%,#000a)]" />
      <div className="absolute inset-x-4 flex gap-1" style={{ top: "calc(var(--inset-top) + 0.5rem)" }}>
        {list.map((item, at) => <span key={item.path} className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/35"><span className={`block h-full bg-white ${at === index ? "story-bar" : ""}`} style={{ width: at < index ? "100%" : at > index ? 0 : undefined, animationDuration: `${SLIDE}ms` }} /></span>)}
      </div>
      <p className="absolute inset-x-7 bottom-20 text-[2rem] leading-tight font-bold">{title}</p>
    </div>
  );
}

type Tab = "photos" | "albums" | "stories" | "menu";

function Gallery({ intent, route, os }: AppProps) {
  const t = useT(S);
  const lang = useLang();
  const storage = usePermission(os.app, "storage");
  const media = useMedia(["image/", "video/"]);
  const favorites = useGallery(state => state.favorites);
  const [tab, setTab] = useState<Exclude<Tab, "menu">>("photos");
  const [menu, setMenu] = useState(false);
  const picking = intent.action === "PICK" || intent.action === "GET_CONTENT";
  useEffect(() => {
    if (intent.action === "VIEW" && intent.data) os.replace(`view/${intent.data}`);
  }, [intent, os]);
  /** The phone's own folders have a translated name, like on a Galaxy. */
  const albumName = (dir: string) => (basename(dir) === "Camera" ? t("camera") : basename(dir) === "Screenshots" ? t("screenshots") : basename(dir));
  const albums = useMemo(() => [...Map.groupBy(media, entry => dirname(entry.path))], [media]);
  const months = useMemo(() => [...Map.groupBy(media.filter(entry => entry.mime.startsWith("image/")), entry => formatDate(entry.mtime, { month: "long", year: "numeric" }, lang))], [media, lang]);

  if (!storage.granted) return <Scaffold title={t("name")}><PermissionState icon="photo_library" text={t("needStorage")} onGrant={() => void storage.request()} /></Scaffold>;
  if (route.startsWith("edit/")) return <Editor path={route.slice(5)} os={os} />;
  const viewing = route.startsWith("view/") ? media.find(entry => entry.path === route.slice(5)) : undefined;
  if (viewing) return <Viewer entry={viewing} list={media} os={os} />;
  const story = route.startsWith("story/") ? months.find(([name]) => name === route.slice(6)) : undefined;
  if (story) return <Story title={story[0]} list={story[1].slice(0, 12)} os={os} />;

  const open = (entry: FileEntry) => (picking ? os.finish({ path: entry.path, type: entry.mime }) : os.push(`view/${entry.path}`));
  const dayLabel = (time: number) => {
    const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / 86400000);
    if (days === 0) return t("today");
    return days === 1 ? t("yesterday") : formatDate(time, { day: "numeric", month: "long", weekday: "short" }, lang);
  };
  const cells = (list: FileEntry[]) => <div className="grid grid-cols-4 gap-0.5">{list.map(entry => <Thumb key={entry.path} entry={entry} favorite={favorites.includes(entry.path)} onOpen={() => open(entry)} />)}</div>;
  const grid = (list: FileEntry[]) =>
    [...Map.groupBy(list, entry => dayLabel(entry.mtime))].map(([day, entries]) => (
      <section key={day}>
        <h2 className="px-5 pt-5 pb-2.5 text-title font-semibold">{day}</h2>
        {cells(entries)}
      </section>
    ));
  const empty = <EmptyState icon="photo_library" title={t("noPhotos")} text={t("noPhotosHint")} />;

  if (route.startsWith("album/")) {
    const dir = route.slice(6);
    const scopes: Record<string, [string, FileEntry[]]> = { favorites: [t("favorites"), media.filter(entry => favorites.includes(entry.path))], videos: [t("videos"), media.filter(isVideo)], recent: [t("recent"), media.slice(0, 60)] };
    const [name, list] = scopes[dir] ?? [albumName(dir), media.filter(entry => dirname(entry.path) === dir)];
    return <Scaffold title={name} onBack={os.back} large subtitle={t("items", { n: list.length })}>{list.length ? cells(list) : empty}</Scaffold>;
  }
  const shortcuts = [["videos", "play_circle"], ["favorites", "favorite"], ["recent", "schedule"]] as const;
  const change = (next: Tab) => (next === "menu" ? setMenu(true) : setTab(next));
  return (
    <Scaffold
      title={picking ? t("pick") : t(tab)}
      large={!picking}
      subtitle={tab === "photos" && media.length > 0 ? t("items", { n: media.length }) : undefined}
      onBack={picking ? os.back : undefined}
      actions={!picking && <IconButton icon="photo_camera" label={t("camera")} onClick={() => void os.startActivity({ app: "camera", action: "MAIN" })} />}
      nav={!picking && <BottomNav<Tab> items={[{ value: "photos", icon: "photo", label: t("photos") }, { value: "albums", icon: "photo_album", label: t("albums") }, { value: "stories", icon: "auto_stories", label: t("stories") }, { value: "menu", icon: "menu", label: t("menu") }]} value={tab} onChange={change} />}
    >
      {media.length === 0 && empty}
      {(tab === "photos" || picking) && grid(media)}
      {tab === "albums" && !picking && (
        <div className="grid grid-cols-3 gap-x-3 gap-y-5 px-5 pb-6">
          {albums.map(([dir, entries]) => (
            <button key={dir} type="button" onClick={() => os.push(`album/${dir}`)} className="min-w-0 text-left active:scale-97">
              <span className="block aspect-square overflow-hidden rounded-[1.375rem] bg-surface-high"><Picture entry={entries[0]} /></span>
              <span className="mt-2 block truncate text-body font-semibold">{albumName(dir)}</span>
              <span className="block text-label-sm text-on-surface-variant">{entries.length}</span>
            </button>
          ))}
        </div>
      )}
      {tab === "stories" && !picking && (
        <div className="flex flex-col gap-3 px-3 pb-6">
          {months.map(([name, entries]) => (
            <button key={name} type="button" onClick={() => os.push(`story/${name}`)} className="relative block h-56 overflow-hidden rounded-card text-left active:scale-98">
              <Picture entry={entries[0]} />
              <span className="absolute inset-0 bg-[linear-gradient(transparent_45%,#000b)]" />
              <span className="absolute inset-x-5 bottom-4 text-white"><span className="block text-title-lg font-bold">{name}</span><span className="block text-body text-white/80">{t("items", { n: entries.length })}</span></span>
            </button>
          ))}
        </div>
      )}
      <Sheet open={menu} onClose={() => setMenu(false)}>
        <div className="grid grid-cols-4 gap-y-3 px-4 pb-4">
          {shortcuts.map(([id, icon]) => (
            <button key={id} type="button" onClick={() => {
              setMenu(false);
              os.push(`album/${id}`);
            }} className="flex flex-col items-center gap-1.5 py-2 text-label-sm"><Icon name={icon} size={28} />{t(id)}</button>
          ))}
        </div>
      </Sheet>
    </Scaffold>
  );
}

export default {
  id: "gallery",
  name: S.name,
  icon: "photo_library",
  tint: { hue: 0 },
  description: S.description,
  permissions: ["storage"],
  granted: ["storage"],
  handles: [{ action: "VIEW", type: "image/*" }, { action: "VIEW", type: "video/*" }, { action: "PICK", type: "image/*" }, { action: "GET_CONTENT", type: "image/*" }],
  Component: Gallery,
} satisfies AppDef;
