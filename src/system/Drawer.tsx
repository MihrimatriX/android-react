import { useMemo, useRef, useState, type CSSProperties } from "react";
import { getApp, pick, useBackHandler, useInstalledApps, useLang, useT, type AppDef } from "../kernel";
import { launch, startActivity, uninstallApp } from "../kernel/os";
import { Button, Dialog, Icon, useDrag, useLongPress } from "../ui";
import { AppIcon } from "./AppIcon";
import { addApp, ejectFromFolder, isPlaced, MAKER_FOLDER, removeApp, useHome } from "./home";
import { FolderTile, FolderView } from "./HomeParts";
import { S } from "./strings";
import { screenRect, toScreen, useUi } from "./store";
import { openSettings } from "./tiles";

export interface MenuTarget {
  app: string;
  x: number;
  y: number;
  inFolder?: boolean;
}

/** Long-press popup shared by the home screen, folders and the drawer. */
export function AppMenu({ target, onClose, onUninstall }: { target: MenuTarget; onClose: () => void; onUninstall: (app: string) => void }) {
  const t = useT(S);
  const layout = useHome();
  const app = getApp(target.app);
  useBackHandler(onClose, true, "home");
  if (!app) return null;
  const run = (action: () => void) => () => {
    onClose();
    action();
  };
  const items = [
    { icon: "info", label: t("appInfo"), run: () => void startActivity({ app: "settings", action: "APP_DETAILS", extras: { app: app.id } }) },
    !isPlaced(layout, app.id) && { icon: "add_to_home_screen", label: t("addToHome"), run: () => useHome.setState(addApp(layout, app.id)) },
    target.inFolder && { icon: "folder_off", label: t("removeFromFolder"), run: () => useHome.setState(ejectFromFolder(layout, app.id)) },
    !app.system && { icon: "delete", label: t("uninstall"), run: () => onUninstall(app.id) },
  ].filter(item => !!item);
  return (
    <>
      <div className="absolute inset-0 z-40" onPointerDown={onClose} />
      <div
        role="menu"
        className="pop absolute z-50 w-56 overflow-hidden rounded-card bg-surface-container/95 py-2 text-on-surface shadow-2xl backdrop-blur-xl"
        style={{ left: Math.max(8, Math.min(target.x - 112, toScreen(0, 0).width - 232)), top: Math.max(48, Math.min(target.y - 40, toScreen(0, 0).height - 260)) }}
      >
        {items.map(item => (
          <button key={item.label} role="menuitem" type="button" onClick={run(item.run)} className="ripple flex h-12 w-full items-center gap-3 px-5 text-body-lg">
            <Icon name={item.icon} size={22} />
            {item.label}
          </button>
        ))}
      </div>
    </>
  );
}

export function UninstallDialog({ app, onClose }: { app: string | null; onClose: () => void }) {
  const t = useT(S);
  const definition = app ? getApp(app) : undefined;
  return (
    <Dialog
      open={!!definition}
      onClose={onClose}
      icon="delete"
      title={definition && pick(definition.name)}
      actions={
        <>
          <Button variant="text" onClick={onClose}>{t("dismiss")}</Button>
          <Button variant="text" onClick={() => app && void uninstallApp(app).then(() => useHome.setState(removeApp(useHome.getState(), app))).finally(onClose)}>
            {t("uninstall")}
          </Button>
        </>
      }
    >
      {definition && t("uninstallConfirm", { app: pick(definition.name) })}
    </Dialog>
  );
}

const close = () => useUi.setState({ drawer: false, finderFocus: false });

/** One UI page marks: on the home screen the feed's lines come first and the first page is a little house. */
export function PageDots({ count, current, onFeed }: { count: number; current: number; onFeed?: () => void }) {
  const t = useT(S);
  return (
    <div className="flex h-11 shrink-0 items-center justify-center gap-2.5 text-white">
      {onFeed && <button type="button" aria-label={t("feed")} onClick={onFeed} className="grid size-3 place-items-center opacity-70"><svg viewBox="0 0 10 10" className="size-2.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M1.5 3h7M1.5 7h7" /></svg></button>}
      {Array.from({ length: count }, (_, index) => {
        const tone = index === current ? "" : "opacity-50";
        if (onFeed && index === 0) return <svg key={index} viewBox="0 0 10 10" className={`anim size-2.5 ${tone}`} fill="currentColor" aria-hidden><path d="M5 .6 9.6 4.7c.5.5.2 1.2-.5 1.2v2.6c0 .6-.4 1-1 1H1.9c-.6 0-1-.4-1-1V5.9c-.7 0-1-.7-.5-1.2z" /></svg>;
        return <span key={index} className={`anim size-2 rounded-full bg-current ${tone}`} />;
      })}
    </div>
  );
}

function DrawerIcon({ app, index, onOpen, onMenu }: { app: AppDef; index: number; onOpen: (app: AppDef, element: Element) => void; onMenu: (target: MenuTarget) => void }) {
  const press = useLongPress(point => onMenu({ app: app.id, ...toScreen(point.clientX, point.clientY) }));
  return <AppIcon app={app} onWallpaper {...press} className="rise" style={{ "--i": Math.min(index, 20) } as CSSProperties} onClick={event => onOpen(app, event.currentTarget.firstElementChild ?? event.currentTarget)} />;
}

const DRAWER_PAGE = 24;

/** One UI apps screen: alphabetical pages swiped sideways, with the finder at the bottom in thumb reach. */
export function Drawer({ onMenu }: { onMenu: (target: MenuTarget) => void }) {
  const t = useT(S);
  const lang = useLang();
  const apps = useInstalledApps();
  const [query, setQuery] = useState("");
  const [pull, setPull] = useState(0);
  const [swipe, setSwipe] = useState(0);
  const [page, setPage] = useState(0);
  const [folder, setFolder] = useState(false);
  const finderFocus = useUi(state => state.finderFocus);
  const width = useRef<HTMLDivElement>(null);
  useBackHandler(close, true, "home");
  const sorted = useMemo(
    () => apps.toSorted((a, b) => pick(a.name, undefined, lang).localeCompare(pick(b.name, undefined, lang), lang)),
    [apps, lang],
  );
  const matches = sorted.filter(app => pick(app.name, undefined, lang).toLocaleLowerCase(lang).includes(query.trim().toLocaleLowerCase(lang)));
  // The maker's apps sit in a folder at the start; a search looks through everything.
  const grouped = query.trim() ? [] : MAKER_FOLDER.filter(id => apps.some(app => app.id === id));
  const tiles: Array<AppDef | "folder"> = [...(grouped.length ? ["folder" as const] : []), ...matches.filter(app => !grouped.includes(app.id))];
  const pages = Array.from({ length: Math.max(1, Math.ceil(tiles.length / DRAWER_PAGE)) }, (_, index) => tiles.slice(index * DRAWER_PAGE, (index + 1) * DRAWER_PAGE));
  const current = Math.min(page, pages.length - 1);
  const drag = useDrag({
    onMove: ({ dx, dy }) => (Math.abs(dx) > Math.abs(dy) ? (setSwipe(dx), setPull(0)) : (setPull(Math.max(0, dy)), setSwipe(0))),
    onEnd: ({ dx, dy, vy }) => {
      setSwipe(0);
      setPull(0);
      if (Math.abs(dx) > Math.abs(dy)) {
        if (Math.abs(dx) > (width.current?.offsetWidth ?? 400) * 0.18) setPage(Math.min(pages.length - 1, Math.max(0, current + (dx < 0 ? 1 : -1))));
      } else if (dy > 100 || vy > 0.5) close();
    },
  });
  const webSearch = () => void startActivity({ action: "VIEW", data: `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}` }).then(close);
  const open = (app: AppDef, element: Element) => {
    void launch(app.id, screenRect(element));
    close();
  };

  return (
    <div
      className="enter-up absolute inset-0 z-30 flex flex-col bg-black/38 text-white backdrop-blur-3xl"
      style={{ paddingTop: "calc(var(--inset-top) + 3.75rem)", paddingBottom: "calc(var(--inset-bottom) + 0.25rem)", transform: `translateY(${pull}px)` }}
    >
      <div ref={width} {...drag} className="min-h-0 flex-1 touch-none overflow-hidden">
        <div className={`flex h-full ${swipe ? "" : "anim"}`} style={{ transform: `translateX(calc(${-current * 100}% + ${swipe}px))` }}>
          {pages.map((group, pageIndex) => (
            <div key={pageIndex} inert={pageIndex !== current} className="grid h-full w-full shrink-0 auto-rows-[6.8125rem] grid-cols-4 items-center px-[0.9375rem]">
              {group.map((app, index) => app === "folder"
                ? <button key={app} type="button" className="rise" onClick={() => setFolder(true)}><FolderTile name={t("tools")} apps={grouped} /></button>
                : <DrawerIcon key={app.id} app={app} index={index} onOpen={open} onMenu={onMenu} />)}
            </div>
          ))}
        </div>
      </div>
      {query.trim() && (
        <div className="flex flex-col items-center gap-3 pb-3 text-body">
          {!matches.length && t("noResults")}
          <Button className="bg-white/25 text-white" variant="tonal" icon="travel_explore" onClick={webSearch}>{t("searchWeb", { query: query.trim() })}</Button>
        </div>
      )}
      <PageDots count={pages.length} current={current} />
      <div className="mx-3 mt-1 flex h-13.5 shrink-0 items-center rounded-full bg-white/22 pr-2 pl-7">
        <input value={query} autoFocus={finderFocus} aria-label={t("searchApps")} placeholder={t("search")} onChange={event => setQuery(event.target.value)} className="min-w-0 flex-1 bg-transparent text-[1.0625rem] outline-none placeholder:text-white/85" />
        {query
          ? <button type="button" aria-label={t("dismiss")} onClick={() => setQuery("")} className="grid size-11 place-items-center"><Icon name="close" size={22} /></button>
          : <button type="button" aria-label={t("homeSettings")} title={t("homeSettings")} onClick={() => openSettings("home")} className="grid size-11 place-items-center"><Icon name="more_vert" /></button>}
      </div>
      {folder && <FolderView fixed item={{ id: "drawer", page: 0, cell: 0, folder: { name: t("tools"), apps: grouped } }} onClose={() => setFolder(false)} onMenu={onMenu} />}
    </div>
  );
}
