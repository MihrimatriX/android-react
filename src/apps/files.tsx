import { useEffect, useMemo, useState, type ReactNode } from "react";
import { appStore, basename, COMMON, DIR, dirname, fileUrl, formatDate, formatSize, join, takenPath, uniquePath, useDir, useFileIndex, useLang, usePermission, useT, type AppDef, type AppProps, type FileEntry, type Os } from "../kernel";
import { Button, Checkbox, Chip, Dialog, EmptyState, Icon, IconButton, ListItem, Menu, PermissionState, Scaffold, SearchField, Subheader, TextField } from "../ui";

const S = {
  ...COMMON,
  name: ["Dosyalarım", "My Files"],
  description: ["Dosyalarınıza göz atın, düzenleyin ve paylaşın", "Browse, organise and share your files"],
  storage: ["Dahili depolama", "Internal storage"],
  recent: ["Son dosyalar", "Recent files"],
  added: ["{n} yeni dosya eklendi", "{n} new files added"],
  storages: ["Depolama", "Storage"],
  all: ["Tümü", "All"],
  images: ["Görüntüler", "Images"],
  videos: ["Videolar", "Videos"],
  audio: ["Ses dosyaları", "Audio files"],
  documents: ["Belgeler", "Documents"],
  downloads: ["İndirilenler", "Downloads"],
  other: ["Diğer dosyalar", "Other files"],
  utilities: ["Yardımcı programlar", "Utilities"],
  analyse: ["Depolama analizi", "Analyse storage"],
  used: ["{size} kullanılıyor", "{size} used"],
  largest: ["En büyük dosyalar", "Largest files"],
  empty: ["Bu klasör boş", "This folder is empty"],
  noFiles: ["Dosya yok", "No files"],
  noMatches: ["Sonuç bulunamadı", "No results found"],
  searchFiles: ["Dosyalarda ara", "Search files"],
  upload: ["Bilgisayardan yükle", "Upload from computer"],
  download: ["Bilgisayara indir", "Download to computer"],
  newFolder: ["Yeni klasör", "New folder"],
  copy: ["Kopyala", "Copy"],
  move: ["Taşı", "Move"],
  pasteHere: ["Buraya yapıştır", "Paste here"],
  selected: ["{n} seçildi", "{n} selected"],
  sort: ["Sırala: {by}", "Sort by: {by}"],
  byName: ["Ad", "Name"],
  byDate: ["Tarih", "Date"],
  bySize: ["Boyut", "Size"],
  needStorage: ["Dosyaları göstermek için depolama izni gerekiyor", "Storage permission is needed to show files"],
  pick: ["Dosya seçin", "Choose a file"],
  failed: ["İşlem başarısız oldu", "The operation failed"],
} as const;

type Kind = "images" | "videos" | "audio" | "documents" | "other";
/** One UI's categories, with the colour each kind also has in the storage bar. */
const KINDS: Array<{ id: Kind; icon: string; color: string; test: (mime: string) => boolean }> = [
  { id: "images", icon: "image", color: "#ec5f9b", test: mime => mime.startsWith("image/") },
  { id: "videos", icon: "movie", color: "#7a55e6", test: mime => mime.startsWith("video/") },
  { id: "audio", icon: "music_note", color: "#de8226", test: mime => mime.startsWith("audio/") },
  { id: "documents", icon: "description", color: "#3f86f4", test: mime => mime.startsWith("text/") || mime === "application/pdf" || mime === "application/json" },
  { id: "other", icon: "draft", color: "#8b919c", test: () => true },
];
const kindOf = (mime: string) => KINDS.find(kind => kind.test(mime)) ?? KINDS[KINDS.length - 1];

type SortKey = "byName" | "byDate" | "bySize";
const SORTS: Record<SortKey, (a: FileEntry, b: FileEntry) => number> = {
  byName: (a, b) => basename(a.path).localeCompare(basename(b.path)),
  byDate: (a, b) => b.mtime - a.mtime,
  bySize: (a, b) => b.size - a.size,
};
const useFilesStore = appStore("files", { sort: "byName" as SortKey });

type Clipboard = { mode: "copy" | "move"; paths: string[] } | null;

const useFiles = () => {
  const entries = useFileIndex(state => state.entries);
  return useMemo(() => entries.filter(entry => entry.mime !== DIR), [entries]);
};
const openFile = (os: Os, entry: FileEntry) => void os.startActivity({ action: "VIEW", type: entry.mime, data: entry.path });

/** Folder shape, picture preview or the coloured sign of the file's kind. */
function Preview({ entry, size = 44 }: { entry: FileEntry; size?: number }) {
  const style = { width: `${size / 16}rem`, height: `${size / 16}rem` };
  if (entry.mime === DIR) return <span style={style} className="grid shrink-0 place-items-center"><Icon name="folder" filled size={size * 0.9} className="text-[#f5b83d]" /></span>;
  if (entry.mime.startsWith("image/")) return <img src={fileUrl(entry.path)} alt="" loading="lazy" style={style} className="shrink-0 rounded-xl bg-surface-high object-cover" />;
  const { icon, color } = kindOf(entry.mime);
  return <span style={{ ...style, background: color }} className="grid shrink-0 place-items-center rounded-xl text-white"><Icon name={entry.mime === "application/pdf" ? "picture_as_pdf" : icon} filled size={size * 0.55} /></span>;
}

/** Share of every kind in the used space. */
function StorageBar({ files }: { files: FileEntry[] }) {
  const total = files.reduce((sum, file) => sum + file.size, 0) || 1;
  return (
    <span className="flex h-3.5 w-full gap-0.5 overflow-hidden rounded-full bg-surface-high">
      {KINDS.map(kind => {
        const size = files.filter(file => kindOf(file.mime) === kind).reduce((sum, file) => sum + file.size, 0);
        return size > 0 && <span key={kind.id} style={{ background: kind.color, width: `${(size / total) * 100}%` }} />;
      })}
    </span>
  );
}

/** Space of the phone's drive, for the "used / total" pill. */
const CAPACITY = "256 GB";

function Home({ os }: { os: Os }) {
  const t = useT(S);
  const files = useFiles();
  const recent = files.toSorted((a, b) => b.mtime - a.mtime).slice(0, 8);
  const total = files.reduce((sum, file) => sum + file.size, 0);
  const categories = [
    ...KINDS.slice(0, 4).map(kind => ({ ...kind, label: t(kind.id), route: `kind/${kind.id}` })),
    { id: "downloads", icon: "download", color: "#149f7b", label: t("downloads"), route: "/Download" },
    { id: "other", icon: "draft", color: "#8b919c", label: t("other"), route: "kind/other" },
  ];
  return (
    <Scaffold title={t("name")} large actions={<IconButton icon="search" label={t("searchFiles")} onClick={() => os.push("search")} />}>
      <div className="grid grid-cols-2 gap-2.5 px-3">
        {categories.map(category => (
          <button key={category.id} type="button" onClick={() => os.push(category.route)} className="ripple flex h-15 min-w-0 items-center gap-3 rounded-[1.375rem] bg-surface-container px-4.5 text-left active:scale-98">
            <span className="flex" style={{ color: category.color }}><Icon name={category.icon} size={24} /></span>
            <span className="truncate text-body-lg font-medium">{category.label}</span>
          </button>
        ))}
      </div>
      {recent.length > 0 && (
        <section className="mx-3 mt-5 rounded-card bg-surface-container py-4.5">
          <button type="button" onClick={() => os.push("recent")} className="flex w-full items-center justify-between px-5 pb-3.5 text-left">
            <span className="text-body-lg font-semibold">{t("added", { n: recent.length })}</span>
            <Icon name="chevron_right" size={22} className="text-on-surface-variant" />
          </button>
          <div className="flex gap-2 overflow-x-auto px-5">
            {recent.map(entry => <button key={entry.path} type="button" aria-label={basename(entry.path)} onClick={() => openFile(os, entry)} className="shrink-0 active:scale-95"><Preview entry={entry} size={72} /></button>)}
          </div>
        </section>
      )}
      <Subheader>{t("storages")}</Subheader>
      <div>
        <ListItem leading={<Icon name="smartphone" size={26} className="text-[#3f86f4]" />} headline={t("storage")} onClick={() => os.push("/")} trailing={<span className="rounded-full bg-[#3f7df6] px-3 py-1 text-label-sm font-semibold text-white">{formatSize(total)} / {CAPACITY}</span>} />
      </div>
      <Subheader>{t("utilities")}</Subheader>
      <div><ListItem icon="donut_large" headline={t("analyse")} onClick={() => os.push("storage")} /></div>
    </Scaffold>
  );
}

function StoragePage({ os }: { os: Os }) {
  const t = useT(S);
  const files = useFiles();
  const total = files.reduce((sum, file) => sum + file.size, 0);
  const largest = files.toSorted(SORTS.bySize).slice(0, 10);
  return (
    <Scaffold title={t("analyse")} onBack={os.back} large>
      <div className="mx-3 mb-3.5 rounded-card bg-surface-container p-5">
        <p className="pb-4 text-headline font-semibold">{t("used", { size: formatSize(total) })}</p>
        <StorageBar files={files} />
      </div>
      <div>
        {KINDS.map(kind => {
          const list = files.filter(file => kindOf(file.mime) === kind);
          return <ListItem key={kind.id} leading={<span className="size-3 rounded-full" style={{ background: kind.color }} />} headline={t(kind.id)} trailing={<span className="text-body">{formatSize(list.reduce((sum, file) => sum + file.size, 0))}</span>} onClick={() => os.push(`kind/${kind.id}`)} />;
        })}
      </div>
      {largest.length > 0 && <Subheader>{t("largest")}</Subheader>}
      <div>{largest.map(entry => <ListItem key={entry.path} leading={<Preview entry={entry} />} headline={basename(entry.path)} supporting={dirname(entry.path)} trailing={<span className="text-body">{formatSize(entry.size)}</span>} onClick={() => openFile(os, entry)} />)}</div>
      <div className="h-6" />
    </Scaffold>
  );
}

type RecentKind = "all" | Kind;

/** Files by the day they were added, with One UI's filter chips. */
function RecentPage({ os }: { os: Os }) {
  const t = useT(S);
  const lang = useLang();
  const files = useFiles();
  const [filter, setFilter] = useState<RecentKind>("all");
  const shown = files.filter(file => filter === "all" || kindOf(file.mime).id === filter).toSorted(SORTS.byDate).slice(0, 80);
  const days = Map.groupBy(shown, file => new Date(file.mtime).toDateString());
  return (
    <Scaffold title={t("recent")} onBack={os.back} actions={<IconButton icon="search" label={t("search")} onClick={() => os.push("search")} />}>
      <div className="flex gap-2 overflow-x-auto px-4 pb-2">
        {(["all", ...KINDS.map(kind => kind.id)] as RecentKind[]).map(id => <Chip key={id} label={t(id)} selected={filter === id} onClick={() => setFilter(id)} />)}
      </div>
      {!shown.length && <EmptyState icon="draft" title={t("noFiles")} />}
      {[...days].map(([day, list]) => (
        <section key={day}>
          <Subheader>{formatDate(list[0].mtime, { day: "numeric", month: "long", year: "numeric" }, lang)}</Subheader>
          <div>{list.map(entry => <ListItem key={entry.path} leading={<Preview entry={entry} />} headline={basename(entry.path)} supporting={formatSize(entry.size)} onClick={() => openFile(os, entry)} />)}</div>
        </section>
      ))}
      <div className="h-8" />
    </Scaffold>
  );
}

function SearchPage({ os }: { os: Os }) {
  const t = useT(S);
  const lang = useLang();
  const entries = useFileIndex(state => state.entries);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLocaleLowerCase(lang);
  const matches = needle ? entries.filter(entry => basename(entry.path).toLocaleLowerCase(lang).includes(needle)).slice(0, 60) : [];
  return (
    <Scaffold title={t("search")} onBack={os.back}>
      <div className="px-3 pt-1 pb-4"><SearchField value={query} onChange={setQuery} placeholder={t("searchFiles")} autoFocus /></div>
      {needle && !matches.length && <EmptyState icon="search" title={t("noMatches")} />}
      <div>{matches.map(entry => <ListItem key={entry.path} leading={<Preview entry={entry} />} headline={basename(entry.path)} supporting={dirname(entry.path)} onClick={() => (entry.mime === DIR ? os.push(entry.path) : openFile(os, entry))} />)}</div>
    </Scaffold>
  );
}

/** A folder, or every file of one kind when `kind` is set. */
function Browse({ dir, kind, picking, os }: { dir: string; kind?: Kind; picking: boolean; os: Os }) {
  const t = useT(S);
  const lang = useLang();
  const sort = useFilesStore(state => state.sort);
  const files = useFiles();
  const children = useDir(dir);
  const [selected, setSelected] = useState<string[]>([]);
  const [clipboard, setClipboard] = useState<Clipboard>(null);
  const [dialog, setDialog] = useState<{ kind: "rename" | "folder" | "delete"; value: string } | null>(null);
  const [menu, setMenu] = useState(false);
  const [upload, setUpload] = useState<HTMLInputElement | null>(null);
  const entries = (kind ? files.filter(file => kindOf(file.mime).id === kind) : children).toSorted((a, b) => Number(b.mime === DIR) - Number(a.mime === DIR) || SORTS[sort](a, b));

  const run = async (work: () => Promise<unknown>) => {
    try {
      await work();
    } catch {
      os.toast(t("failed"));
    }
  };
  const open = (entry: FileEntry) => {
    if (selected.length) return setSelected(current => (current.includes(entry.path) ? current.filter(path => path !== entry.path) : [...current, entry.path]));
    if (entry.mime === DIR) return os.push(entry.path);
    if (picking) return os.finish({ path: entry.path, type: entry.mime });
    openFile(os, entry);
  };
  const paste = () =>
    run(async () => {
      for (const path of clipboard?.paths ?? []) {
        const target = uniquePath(join(dir, basename(path)), takenPath);
        await (clipboard?.mode === "move" ? os.fs.move(path, target) : os.fs.copy(path, target));
      }
      setClipboard(null);
    });
  const confirm = () =>
    run(async () => {
      if (!dialog) return;
      if (dialog.kind === "delete") for (const path of selected) await os.fs.remove(path);
      if (dialog.kind === "folder" && dialog.value.trim()) await os.fs.mkdir(uniquePath(join(dir, dialog.value.trim()), takenPath));
      if (dialog.kind === "rename" && dialog.value.trim()) await os.fs.move(selected[0], uniquePath(join(dirname(selected[0]), dialog.value.trim()), takenPath));
      setDialog(null);
      setSelected([]);
    });
  const onUpload = (input: HTMLInputElement) =>
    run(async () => {
      for (const file of Array.from(input.files ?? [])) await os.fs.write(uniquePath(join(dir, file.name), takenPath), file, file.type || undefined);
      input.value = "";
    });
  const clip = (mode: "copy" | "move") => {
    setClipboard({ mode, paths: selected });
    setSelected([]);
  };
  const downloadSelected = () => {
    const link = Object.assign(document.createElement("a"), { href: fileUrl(selected[0]), download: basename(selected[0]) });
    link.click();
    setSelected([]);
  };

  const single = selected.length === 1 ? entries.find(entry => entry.path === selected[0]) : undefined;
  const nextSort = { byName: "byDate", byDate: "bySize", bySize: "byName" } as const;
  const menuItems = selected.length
    ? [
        ...(single ? [{ label: t("rename"), icon: "edit", onClick: () => setDialog({ kind: "rename", value: basename(selected[0]) }) }] : []),
        ...(single && single.mime !== DIR
          ? [
              { label: t("share"), icon: "share", onClick: () => os.share({ type: single.mime, data: single.path }) },
              { label: t("download"), icon: "download", onClick: downloadSelected },
            ]
          : []),
      ]
    : [
        ...(kind ? [] : [{ label: t("newFolder"), icon: "create_new_folder", onClick: () => setDialog({ kind: "folder", value: "" }) }, { label: t("upload"), icon: "upload", onClick: () => upload?.click() }]),
        { label: t("sort", { by: t(sort) }), icon: "sort", onClick: () => useFilesStore.setState({ sort: nextSort[sort] }) },
      ];
  let title = dir === "/" ? t("storage") : basename(dir);
  if (kind) title = t(kind);
  if (picking && dir === "/") title = t("pick");
  if (selected.length) title = t("selected", { n: selected.length });
  let docked: ReactNode;
  if (clipboard) {
    docked = (
      <div className="flex justify-end gap-2 p-3">
        <Button variant="text" onClick={() => setClipboard(null)}>{t("cancel")}</Button>
        <Button icon="content_paste" onClick={() => void paste()}>{t("pasteHere")}</Button>
      </div>
    );
  }
  return (
    <Scaffold
      title={title}
      onBack={selected.length ? () => setSelected([]) : os.back}
      actions={
        <>
          {selected.length > 0 && !kind && <IconButton icon="content_copy" label={t("copy")} onClick={() => clip("copy")} />}
          {selected.length > 0 && !kind && <IconButton icon="drive_file_move" label={t("move")} onClick={() => clip("move")} />}
          {selected.length > 0 && <IconButton icon="delete" label={t("delete")} onClick={() => setDialog({ kind: "delete", value: "" })} />}
          {!selected.length && !picking && <IconButton icon="search" label={t("search")} onClick={() => os.push("search")} />}
          {menuItems.length > 0 && <IconButton icon="more_vert" label={t("more")} onClick={() => setMenu(true)} />}
        </>
      }
      bottom={docked}
    >
      {!kind && dir !== "/" && <p className="flex items-center gap-1 truncate px-6 pt-1 pb-3 text-label text-on-surface-variant"><Icon name="smartphone" size={16} />{dir.split("/").join(" › ").slice(1)}</p>}
      {entries.length === 0 && <EmptyState icon="folder_open" title={t(kind ? "noFiles" : "empty")} action={!kind && !picking && <Button variant="tonal" icon="upload" onClick={() => upload?.click()}>{t("upload")}</Button>} />}
      <div>
        {entries.map(entry => (
          <ListItem
            key={entry.path}
            selected={selected.includes(entry.path)}
            leading={<>{selected.length > 0 && <Checkbox checked={selected.includes(entry.path)} onChange={() => open(entry)} />}<Preview entry={entry} /></>}
            headline={basename(entry.path)}
            supporting={entry.mime === DIR ? undefined : `${formatDate(entry.mtime, { day: "numeric", month: "short", year: "numeric" }, lang)} · ${formatSize(entry.size)}`}
            onClick={() => open(entry)}
            onLongPress={() => !picking && setSelected(current => [...new Set([...current, entry.path])])}
          />
        ))}
      </div>
      <div className="h-8" />
      <Menu open={menu} onClose={() => setMenu(false)} items={menuItems} />
      <input ref={setUpload} type="file" multiple hidden onChange={event => void onUpload(event.target)} />
      <Dialog
        open={!!dialog}
        onClose={() => setDialog(null)}
        title={dialog && { delete: t("deleteConfirm"), folder: t("newFolder"), rename: t("rename") }[dialog.kind]}
        actions={
          <>
            <Button variant="text" onClick={() => setDialog(null)}>{t("cancel")}</Button>
            <Button variant="text" onClick={() => void confirm()}>{t(dialog?.kind === "delete" ? "delete" : "ok")}</Button>
          </>
        }
      >
        {dialog?.kind === "delete" ? selected.map(basename).join(", ") : <TextField label={t("byName")} value={dialog?.value ?? ""} autoFocus onChange={value => dialog && setDialog({ ...dialog, value })} onEnter={() => void confirm()} />}
      </Dialog>
    </Scaffold>
  );
}

function Files({ intent, route, os }: AppProps) {
  const t = useT(S);
  const storage = usePermission(os.app, "storage");
  const picking = intent.action === "GET_CONTENT";
  // Other apps can open Files at a folder (e.g. Music → /Music).
  useEffect(() => {
    if (typeof intent.extras?.dir === "string") os.push(intent.extras.dir);
  }, [intent, os]);

  if (!storage.granted) return <Scaffold title={t("name")}><PermissionState icon="folder" text={t("needStorage")} onGrant={() => void storage.request()} /></Scaffold>;
  if (route === "search") return <SearchPage os={os} />;
  if (route === "recent") return <RecentPage os={os} />;
  if (route === "storage") return <StoragePage os={os} />;
  if (route.startsWith("kind/")) return <Browse key={route} dir="/" kind={route.slice(5) as Kind} picking={picking} os={os} />;
  if (route === "main" && !picking) return <Home os={os} />;
  // One Browse for all folders: what was cut or copied has to survive opening another folder.
  return <Browse dir={route === "main" ? "/" : route} picking={picking} os={os} />;
}

export default {
  id: "files",
  name: S.name,
  icon: "folder",
  tint: { hue: 75 },
  description: S.description,
  permissions: ["storage"],
  granted: ["storage"],
  handles: [{ action: "GET_CONTENT", type: "*/*" }],
  Component: Files,
} satisfies AppDef;
