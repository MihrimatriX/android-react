import { useEffect, useMemo, type ReactNode } from "react";
import { getApp, useBackHandler, useInstalledApps, useT } from "../kernel";
import { makeOs } from "../kernel/context";
import { launch } from "../kernel/os";
import { AppGlyph, Icon } from "../ui";
import { AppIcon } from "./AppIcon";
import type { MenuTarget } from "./Drawer";
import { renameFolder, useHome, type HomeItem } from "./home";
import { S } from "./strings";
import { screenRect, toScreen, useUi } from "./store";

export function FolderIcon({ apps }: { apps: string[] }) {
  return (
    <span className="squircle grid size-16 grid-cols-3 content-start justify-items-center gap-y-[0.1875rem] bg-[#d6d6e4]/70 px-2 pt-2 backdrop-blur-xl">
      {apps.slice(0, 9).flatMap(id => getApp(id) ?? []).map(app => (
        <AppGlyph key={app.id} app={app} size={14} />
      ))}
    </span>
  );
}

/** Folder tile with its name; the app drawer has one too. */
export function FolderTile({ name, apps }: { name: string; apps: string[] }) {
  const t = useT(S);
  return (
    <span className="flex w-full flex-col items-center gap-1">
      <span data-glyph><FolderIcon apps={apps} /></span>
      <span className="w-full truncate px-0.5 text-center text-body-sm text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.45)]">{name || t("folder")}</span>
    </span>
  );
}

/** An open folder; `fixed` ones (in the drawer) keep their name and their apps. */
export function FolderView({ item, onClose, onMenu, fixed }: { item: HomeItem; onClose: () => void; onMenu: (target: MenuTarget) => void; fixed?: boolean }) {
  const t = useT(S);
  useBackHandler(onClose, true, "home");
  useEffect(() => {
    useUi.setState({ folder: true });
    return () => useUi.setState({ folder: false });
  }, []);
  const folder = item.folder;
  if (!folder) return null;
  return (
    <div className="enter absolute inset-0 z-40 flex flex-col items-center bg-black/35 px-6 pt-28 backdrop-blur-2xl" style={{ paddingBottom: "var(--inset-bottom)" }} onClick={onClose}>
      <div className="pop w-full" onClick={event => event.stopPropagation()}>
        <input
          value={folder.name}
          readOnly={fixed}
          aria-label={t("folder")}
          placeholder={t("unnamedFolder")}
          onChange={event => useHome.setState(renameFolder(useHome.getState(), item.id, event.target.value))}
          className="mb-6 w-full bg-transparent text-center text-headline-sm font-semibold text-white outline-none placeholder:text-white/60"
        />
        <div className="grid max-h-[28rem] grid-cols-4 gap-y-6 overflow-y-auto rounded-4xl bg-white/20 px-2 py-6">
          {folder.apps.flatMap(id => getApp(id) ?? []).map(app => (
            <AppIcon
              key={app.id}
              app={app}
              onWallpaper
              onClick={event => {
                onClose();
                void launch(app.id, screenRect(event.currentTarget));
              }}
              onContextMenu={event => {
                event.preventDefault();
                onMenu({ app: app.id, inFolder: !fixed, ...toScreen(event.clientX, event.clientY) });
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function PillWidget({ app, background, children }: { app: string; background: string; children: ReactNode }) {
  return (
    <button type="button" className="pop relative flex h-19 w-full items-center gap-2 overflow-hidden rounded-full text-left text-[0.9375rem] font-bold transition-transform active:scale-95" style={{ background }} onClick={event => void launch(app, screenRect(event.currentTarget))}>
      {children}
    </button>
  );
}

/** A new Galaxy's first page: the weather, Now brief and Samsung Health, in rows 3 and 4. */
export function Widgets() {
  const t = useT(S);
  const installed = useInstalledApps();
  const weather = installed.find(app => app.id === "weather");
  const os = useMemo(() => makeOs("weather"), []);
  const has = (id: string) => installed.some(app => app.id === id);
  return (
    <div className="col-span-4 row-span-2 row-start-3 grid grid-cols-2 items-center gap-x-6 px-3">
      <span className="row-span-2 h-[12.625rem] self-center">
        {weather?.Widget && (
          <button type="button" className="pop size-full text-left transition-transform active:scale-95" onClick={event => void launch("weather", screenRect(event.currentTarget))}>
            <weather.Widget os={os} />
          </button>
        )}
      </span>
      {has("brief") && (
        <PillWidget app="brief" background="linear-gradient(100deg, #dff3e4, #f6f3e6 45%, #f7e3c8)">
          <span className="ml-2 grid size-14 shrink-0 place-items-center rounded-full" style={{ background: "linear-gradient(#efd27a, #8fd0a0 55%, #3fc4d2)" }}>
            <svg viewBox="0 0 40 40" className="size-9" fill="#fff" aria-hidden><path d="M20 8a13 13 0 0 1 13 13H7A13 13 0 0 1 20 8z" /><rect x="10" y="24.5" width="20" height="2.6" rx="1.3" opacity=".85" /><rect x="14" y="30" width="12" height="2.6" rx="1.3" opacity=".6" /></svg>
          </span>
          <span className="text-black">Now brief</span>
        </PillWidget>
      )}
      {has("health") && (
        <PillWidget app="health" background="linear-gradient(75deg, #3f8fe6, #3fb8a8 45%, #8fdc4f)">
          <svg viewBox="0 0 80 76" className="absolute right-0 h-full" fill="none" stroke="#fff" strokeWidth="9" aria-hidden><path d="M88 14C60 8 30 22 22 44c-4 12-3 22 1 36" opacity=".45" /><path d="M88 30C68 26 46 34 39 50c-3 9-3 18 0 30" opacity=".6" /><path d="M88 46C76 43 62 47 57 58c-2 7-2 14 0 22" opacity=".45" /></svg>
          <span className="relative pl-5 text-[1.0625rem] text-white">{t("start")}</span>
        </PillWidget>
      )}
    </div>
  );
}

/** Google's search bar: the field opens the finder, the buttons Bixby and the camera. */
export function SearchBar() {
  const t = useT(S);
  return (
    <div className="col-span-4 row-start-5 flex items-center px-3">
      <div className="flex h-13 w-full items-center rounded-full bg-[#f3f4f8]/90 pr-2 text-[#1d1d1f] shadow-[0_1px_4px_rgb(0_0_0/0.12)] backdrop-blur-md">
        <button type="button" aria-label={t("search")} onClick={() => useUi.setState({ drawer: true, finderFocus: true })} className="flex h-full min-w-0 flex-1 items-center gap-3 pl-3">
          <GoogleMark />
        </button>
        <button type="button" aria-label="Bixby" className="grid size-12 place-items-center text-[#3f7ef0]" onClick={event => void launch("bixby", screenRect(event.currentTarget))}><Icon name="mic" filled size={26} /></button>
        <button type="button" aria-label={t("camera_app")} className="grid size-12 place-items-center text-[#3f7ef0]" onClick={event => void launch("camera", screenRect(event.currentTarget))}><Icon name="center_focus_weak" size={26} /></button>
      </div>
    </div>
  );
}

const GoogleMark = () => (
  <svg viewBox="14 14 72 72" className="size-7" fill="none" strokeWidth="13" aria-hidden>
    <path d="M72.3 29.2A30.5 30.5 0 0 0 23.6 34.7" stroke="#ea4335" />
    <path d="M23.6 34.7a30.5 30.5 0 0 0 0 30.6" stroke="#fbbc04" />
    <path d="M23.6 65.3a30.5 30.5 0 0 0 47 6.9" stroke="#34a853" />
    <path d="M70.6 72.2A30.5 30.5 0 0 0 80.5 50H50" stroke="#4285f4" />
  </svg>
);
