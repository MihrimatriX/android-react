import { useEffect, useRef, useState, type FormEvent } from "react";
import { appStore, COMMON, formatSize, pick, takenPath, uniquePath, useOnline, useT, type AppDef, type AppProps } from "../kernel";
import { Button, EmptyState, ErrorState, Icon, IconButton, ListItem, OfflineState, Scaffold, Sheet, Spinner } from "../ui";

const S = {
  ...COMMON,
  name: ["İnternet", "Internet"],
  description: ["Sekmeler, yer imleri ve geçmişle web'de gezinin", "Browse the web with tabs, bookmarks and history"],
  address: ["Arayın veya web adresi yazın", "Search or type web address"],
  newTab: ["Yeni sekme", "New tab"],
  tabs: ["Sekmeler", "Tabs"],
  bookmarks: ["Yer imleri", "Bookmarks"],
  history: ["Geçmiş", "History"],
  clearHistory: ["Geçmişi temizle", "Clear history"],
  bookmark: ["Yer imi ekle", "Bookmark"],
  forward: ["İleri", "Forward"],
  reload: ["Yenile", "Reload"],
  noBookmarks: ["Yer imi yok", "No bookmarks"],
  quickAccess: ["Hızlı erişim", "Quick access"],
  home: ["Başlangıç sayfası", "Home page"],
  menu: ["Menü", "Menu"],
  downloads: ["İndirilenler", "Downloads"],
  secretOn: ["Gizli modu aç", "Turn on Secret mode"],
  secretOff: ["Gizli modu kapat", "Turn off Secret mode"],
  secret: ["Gizli mod", "Secret mode"],
  secretHint: ["Gezdiğiniz sayfalar geçmişe kaydedilmez.", "Pages you visit are not saved to your history."],
  tabCount: ["{n} sekme", "{n} tabs"],
  go: ["Git", "Go"],
  noHistory: ["Geçmiş boş", "History is empty"],
  blocked: ["Bu sayfa açılamıyor", "This page can't be opened"],
  blockedHint: ["Adres geçersiz veya yerel ağa ait. Başka bir adres deneyin.", "The address is invalid or points to a local network. Try another address."],
  unreachable: ["Siteye ulaşılamıyor", "This site can't be reached"],
  unreachableHint: ["{host} yanıt vermedi veya bağlantıyı reddetti.", "{host} didn't respond or refused the connection."],
  httpError: ["Sayfa hata döndürdü ({status})", "The page returned an error ({status})"],
  file: ["Dosya", "File"],
  download: ["İndir", "Download"],
  downloaded: ["İndirme tamamlandı", "Download complete"],
  channel: ["İndirmeler", "Downloads"],
} as const;

interface Tab {
  id: string;
  history: string[];
  index: number;
  title: string;
}

const blankTab = (): Tab => ({ id: crypto.randomUUID(), history: [], index: -1, title: "" });
const useBrowser = appStore("browser", {
  tabs: [blankTab()],
  active: 0,
  bookmarks: [] as { url: string; title: string }[],
  visited: [] as { url: string; title: string; time: number }[],
  secret: false,
});

const TILE_COLORS = ["#3f7ff0", "#e8504f", "#12a58c", "#ee8a2f", "#7d62e8", "#d6569c"];
/** A site's tile: its first letter on a colour of its own. */
function SiteTile({ title, size = 52 }: { title: string; size?: number }) {
  const color = TILE_COLORS[[...title].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % TILE_COLORS.length];
  return <span className="squircle grid shrink-0 place-items-center font-bold text-white" style={{ background: color, width: `${size / 16}rem`, height: `${size / 16}rem`, fontSize: `${size / 36}rem` }}>{title.trim()[0]?.toLocaleUpperCase() ?? "?"}</span>;
}

/** Start page shortcuts: sites that also work without a login or heavy scripts. */
const QUICK = [
  { url: "https://tr.wikipedia.org/", title: "Vikipedi" },
  { url: "https://en.wikipedia.org/", title: "Wikipedia" },
  { url: "https://developer.mozilla.org/", title: "MDN" },
  { url: "https://news.ycombinator.com/", title: "Hacker News" },
];

/** Text with a dot and no spaces is treated as an address; anything else is a search. */
export function toUrl(input: string): string {
  const text = input.trim();
  if (/^https?:\/\//i.test(text)) return text;
  if (/^[^\s]+\.[^\s]{2,}$/.test(text)) return `https://${text}`;
  return `https://html.duckduckgo.com/html/?q=${encodeURIComponent(text)}`;
}

type Page = { kind: "html"; html: string } | { kind: "file"; url: string; type: string; size: number; blob: Blob } | { kind: "error"; status: number };

function Browser({ intent, route, os }: AppProps) {
  const t = useT(S);
  const online = useOnline();
  const { tabs, active, bookmarks, visited, secret } = useBrowser();
  const tab = tabs[active] ?? tabs[0];
  const url = tab.history[tab.index] ?? "";
  const [page, setPage] = useState<Page | null>(null);
  const [loading, setLoading] = useState(false);
  /** What is being typed; null shows the page's own address. */
  const [address, setAddress] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);

  const updateTab = (patch: Partial<Tab>) => useBrowser.setState(state => ({ tabs: state.tabs.map((item, index) => (index === state.active ? { ...item, ...patch } : item)) }));
  // Reads the store fresh so it is safe from message handlers and right after opening a tab.
  const navigate = (target: string) => {
    const next = target.startsWith("/") ? `file://${target}` : toUrl(target);
    useBrowser.setState(state => ({
      tabs: state.tabs.map((item, index) => (index === state.active ? { ...item, history: [...item.history.slice(0, item.index + 1), next], index: item.index + 1, title: next } : item)),
    }));
  };
  const openTab = (target?: string) => {
    useBrowser.setState(state => ({ tabs: [...state.tabs, blankTab()], active: state.tabs.length }));
    if (target) navigate(target);
    os.replace("main");
  };
  const openFromList = (target: string) => {
    os.back();
    navigate(target);
  };
  const selectTab = (index: number) => {
    useBrowser.setState({ active: index });
    os.back();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (address?.trim()) navigate(address);
    setAddress(null);
    (document.activeElement as HTMLElement | null)?.blur();
  };

  useEffect(() => {
    if (intent.action === "VIEW" && intent.data) openTab(intent.data);
  }, [intent]);

  // Every page goes through the server proxy: it strips frame-blocking headers and adds the link bridge.
  useEffect(() => {
    if (!url || (!online && !url.startsWith("file://"))) return setPage(null);
    let cancelled = false;
    setLoading(true);
    // Local files (opened from Files) are read from the device instead of the network.
    const request = url.startsWith("file://")
      ? os.fs.read(url.slice(7)).then(blob => new Response(blob, { headers: { "content-type": blob.type } }))
      : os.fetch(`/api/proxy?url=${encodeURIComponent(url)}`);
    request
      .then(async response => {
        if (cancelled) return;
        const type = response.headers.get("content-type") ?? "";
        const upstream = Number(response.headers.get("x-upstream-status") ?? response.status);
        if (!response.ok) return setPage({ kind: "error", status: response.status });
        if (upstream >= 400 && !type.includes("text/html")) return setPage({ kind: "error", status: upstream });
        if (type.includes("text/html")) return setPage({ kind: "html", html: await response.text() });
        const blob = await response.blob();
        setPage({ kind: "file", url, type, size: blob.size, blob });
      })
      .catch(() => !cancelled && setPage({ kind: "error", status: 0 }))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [url, online, attempt]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { webdroid?: number; type?: string; url?: string; title?: string };
      if (event.source !== frame.current?.contentWindow || !data?.webdroid) return;
      if (data.type === "nav" && data.url) navigate(data.url);
      if (data.type === "title" && data.title) {
        updateTab({ title: data.title });
        if (secret) return;
        useBrowser.setState(state => ({ visited: [{ url, title: data.title ?? url, time: Date.now() }, ...state.visited.filter(entry => entry.url !== url)].slice(0, 200) }));
      }
    };
    addEventListener("message", onMessage);
    return () => removeEventListener("message", onMessage);
  });

  const download = async () => {
    if (page?.kind !== "file") return;
    const name = decodeURIComponent(new URL(page.url).pathname.split("/").pop() || "download");
    const path = uniquePath(`/Download/${name}`, takenPath);
    await os.fs.write(path, page.blob, page.type.split(";")[0]);
    os.notify({ channel: "downloads", icon: "download_done", title: pick(S.downloaded), text: name, intent: { action: "VIEW", type: page.type.split(";")[0], data: path } });
  };
  const host = url ? new URL(url).host : "";
  const bookmarked = bookmarks.some(entry => entry.url === url);
  const toggleBookmark = () => useBrowser.setState({ bookmarks: bookmarked ? bookmarks.filter(entry => entry.url !== url) : [...bookmarks, { url, title: tab.title || url }] });
  const go = (delta: number) => updateTab({ index: tab.index + delta });
  const list = (items: { url: string; title: string }[], empty: string, icon: string) =>
    items.length ? items.map(item => <ListItem key={item.url} icon={icon} headline={item.title} supporting={item.url} onClick={() => openFromList(item.url)} />) : <EmptyState icon={icon} title={empty} />;

  if (route === "tabs") {
    return (
      <Scaffold
        title={t("tabCount", { n: tabs.length })}
        onBack={os.back}
        bottom={
          <div className="flex gap-2 px-4 py-2 *:h-12 *:flex-1 *:text-title">
            <Button variant="text" onClick={() => {
              useBrowser.setState({ secret: !secret });
              openTab();
            }}>{t(secret ? "secretOff" : "secretOn")}</Button>
            <Button variant="text" onClick={() => openTab()}>{t("newTab")}</Button>
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-3 px-3 pb-3">
          {tabs.map((item, index) => {
            const name = item.title || t("home");
            return (
              <div key={item.id} className={`relative h-52 overflow-hidden rounded-[1.375rem] bg-surface-container ${index === active ? "ring-2 ring-primary" : ""}`}>
                <button type="button" className="flex size-full flex-col text-left" onClick={() => selectTab(index)}>
                  <span className="flex h-11 w-full items-center gap-2 pr-10 pl-3"><SiteTile title={name} size={20} /><span className="truncate text-label">{name}</span></span>
                  <span className="grid w-full flex-1 place-items-center bg-surface-high"><SiteTile title={name} size={56} /></span>
                </button>
                <IconButton icon="close" label={t("close")} className="absolute top-0.5 right-0.5" onClick={() => useBrowser.setState(state => ({ tabs: state.tabs.length > 1 ? state.tabs.filter(entry => entry.id !== item.id) : [blankTab()], active: 0 }))} />
              </div>
            );
          })}
        </div>
      </Scaffold>
    );
  }
  if (route === "bookmarks") return <Scaffold title={t("bookmarks")} onBack={os.back} large>{list(bookmarks, t("noBookmarks"), "star")}</Scaffold>;
  if (route === "history") {
    return <Scaffold title={t("history")} onBack={os.back} large actions={<IconButton icon="delete_sweep" label={t("clearHistory")} onClick={() => useBrowser.setState({ visited: [] })} />}>{list(visited, t("noHistory"), "history")}</Scaffold>;
  }

  const errorText = (status: number) => {
    if (status === 400 || status === 403) return `${t("blocked")}. ${t("blockedHint")}`;
    if (status === 0 || status === 502) return `${t("unreachable")}. ${t("unreachableHint", { host })}`;
    return t("httpError", { status });
  };
  const content = () => {
    if (!online) return <OfflineState onRetry={() => setAttempt(attempt + 1)} />;
    if (!url) {
      return (
        <div className="px-4 pt-7">
          {secret && <div className="mb-6 rounded-card bg-surface-container p-5 text-center"><Icon name="domino_mask" size={32} /><p className="mt-1 text-title font-semibold">{t("secret")}</p><p className="text-body text-on-surface-variant">{t("secretHint")}</p></div>}
          <h2 className="px-2 pb-4 text-title font-bold">{t("quickAccess")}</h2>
          <div className="grid grid-cols-5 gap-y-5">
            {[...QUICK, ...bookmarks.filter(item => !QUICK.some(site => site.url === item.url))].slice(0, 20).map(item => (
              <button key={item.url} type="button" onClick={() => navigate(item.url)} className="flex min-w-0 flex-col items-center gap-1.5 px-0.5 transition-transform active:scale-95">
                <SiteTile title={item.title} />
                <span className="w-full truncate text-center text-label-sm">{item.title}</span>
              </button>
            ))}
          </div>
        </div>
      );
    }
    if (loading || !page) return <div className="grid h-full place-items-center"><Spinner /></div>;
    if (page.kind === "error") return <ErrorState text={errorText(page.status)} onRetry={() => setAttempt(attempt + 1)} />;
    if (page.kind === "file") {
      return <EmptyState icon="description" title={decodeURIComponent(url.split("/").pop() || t("file"))} text={`${page.type.split(";")[0]} · ${formatSize(page.size)}`} action={<Button icon="download" onClick={() => void download()}>{t("download")}</Button>} />;
    }
    return <iframe ref={frame} title={tab.title || host} sandbox="allow-scripts allow-forms allow-popups" srcDoc={page.html} className="size-full border-0 bg-white" />;
  };

  const editing = address !== null;
  const tools: Array<[string, string, () => void, boolean?]> = [
    ["download", t("downloads"), () => void os.startActivity({ app: "files", action: "MAIN", extras: { dir: "/Download" } })],
    ["history", t("history"), () => os.push("history")],
    ["star", t("bookmarks"), () => os.push("bookmarks")],
    ["add_circle", t("newTab"), () => openTab()],
    ["domino_mask", t(secret ? "secretOff" : "secretOn"), () => {
      useBrowser.setState({ secret: !secret });
      openTab();
    }],
    ["share", t("share"), () => os.share({ type: "text/plain", text: url }), !url],
    ["refresh", t("reload"), () => setAttempt(attempt + 1), !url],
  ];
  return (
    <Scaffold
      dark={secret}
      className={secret ? "bg-[#17181c] text-white [--md-surface-container:#26272d] [--md-surface-high:#2f3037] [--md-on-surface-variant:#b9bac2]" : ""}
      bottom={
        <div className="flex items-center justify-between px-5 py-1.5">
          <IconButton icon="arrow_back_ios_new" label={t("back")} disabled={tab.index < 0} onClick={() => go(-1)} />
          <IconButton icon="arrow_forward_ios" label={t("forward")} disabled={tab.index >= tab.history.length - 1} onClick={() => go(1)} />
          <IconButton icon="home" label={t("home")} disabled={!url} onClick={() => updateTab({ index: -1, title: "" })} />
          <IconButton icon="bookmarks" label={t("bookmarks")} onClick={() => os.push("bookmarks")} />
          <button type="button" aria-label={t("tabs")} onClick={() => os.push("tabs")} className="ripple grid size-10 place-items-center rounded-full">
            <span className="grid size-5.5 place-items-center rounded-md border-2 border-current text-[0.6875rem] leading-none font-bold">{tabs.length}</span>
          </button>
          <IconButton icon="menu" label={t("menu")} onClick={() => setMenu(true)} />
        </div>
      }
    >
      <div className="flex h-full flex-col">
        <form className="px-3 py-2" onSubmit={submit}>
          <div className="flex h-11 items-center gap-2 rounded-full bg-surface-high pr-1 pl-4">
            <Icon name={url && !editing ? (url.startsWith("https") ? "lock" : "info") : "search"} size={20} className="text-on-surface-variant" />
            <input value={address ?? (url ? host || url : "")} onFocus={event => {
              setAddress(url);
              const input = event.currentTarget;
              setTimeout(() => input.select());
            }} onBlur={() => setAddress(null)} onChange={event => setAddress(event.target.value)} aria-label={t("address")} placeholder={t("address")} enterKeyHint="go" autoCapitalize="none" spellCheck={false} className={`h-full min-w-0 flex-1 bg-transparent text-body-lg outline-none placeholder:text-on-surface-variant ${editing || !url ? "" : "text-center"}`} />
            {url && !editing && <IconButton icon="star" size={36} label={t("bookmark")} aria-pressed={bookmarked} className={bookmarked ? "text-[#f0ab1f] [--icon-fill:1]" : ""} onClick={toggleBookmark} />}
            {url && !editing && <IconButton icon="refresh" size={36} label={t("reload")} onClick={() => setAttempt(attempt + 1)} />}
          </div>
        </form>
        <div className="relative min-h-0 flex-1">{content()}</div>
      </div>
      <Sheet open={menu} onClose={() => setMenu(false)}>
        <div className="grid grid-cols-4 gap-y-2 px-3 pb-4">
          {tools.map(([icon, label, run, disabled]) => (
            <button key={label} type="button" disabled={disabled} onClick={() => {
              setMenu(false);
              run();
            }} className="ripple flex flex-col items-center gap-1.5 rounded-2xl px-1 py-3 text-center text-label-sm disabled:opacity-35"><Icon name={icon} size={26} />{label}</button>
          ))}
        </div>
      </Sheet>
    </Scaffold>
  );
}

export default {
  id: "browser",
  name: S.name,
  icon: "public",
  tint: { hue: 268 },
  description: S.description,
  channels: { downloads: { name: S.channel, importance: "default" } },
  permissions: ["notifications"],
  handles: [{ action: "VIEW", scheme: "https" }, { action: "VIEW", scheme: "http" }, { action: "VIEW", type: "text/html" }],
  Component: Browser,
} satisfies AppDef;
