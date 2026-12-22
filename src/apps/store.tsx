import { useState, type MouseEvent } from "react";
import { create } from "zustand";
import { allApps, COMMON, getApp, markInstalled, pick, uninstallApp, useInstalled, useLang, useOnline, useT, type AppDef, type AppProps, type Os, type Permission } from "../kernel";
import { AppGlyph, BottomNav, Button, Dialog, Icon, IconButton, ListItem, OfflineState, Scaffold, SearchField, Subheader } from "../ui";

const S = {
  ...COMMON,
  name: ["Galaxy Store", "Galaxy Store"],
  description: ["Uygulamaları keşfedin, yükleyin ve kaldırın", "Discover, install and remove apps"],
  discover: ["Uygulamalar", "Apps"],
  featured: ["Öne çıkan", "Featured"],
  allThere: ["Tüm uygulamalar yüklü", "Every app is installed"],
  installed: ["Yüklü", "Installed"],
  available: ["Yüklenebilir", "Available"],
  install: ["Yükle", "Install"],
  uninstall: ["Kaldır", "Uninstall"],
  downloading: ["İndiriliyor: {app}", "Downloading: {app}"],
  installedNote: ["{app} yüklendi", "{app} installed"],
  uninstallConfirm: ["{app} kaldırılsın mı? Verileri de silinir.", "Uninstall {app}? Its data will be deleted too."],
  systemApp: ["Sistem uygulaması", "System app"],
  permissions: ["İzinler", "Permissions"],
  noPermissions: ["Özel izin gerektirmez", "Needs no special permissions"],
  searchApps: ["Uygulama ara", "Search apps"],
  channel: ["Yüklemeler", "Installs"],
  camera: ["Kamera", "Camera"], microphone: ["Mikrofon", "Microphone"], location: ["Konum", "Location"], storage: ["Fotoğraflar ve medya", "Photos and media"], notifications: ["Bildirimler", "Notifications"],
} as const;

/** Simulated download progress per app id; the install itself is just making the shipped app visible. */
const useDownloads = create(() => ({ progress: {} as Record<string, number> }));
const DOWNLOAD_MS = 1600;

function install(os: Os, app: AppDef): void {
  const started = Date.now();
  const name = pick(app.name);
  const tick = setInterval(() => {
    const progress = Math.min(1, (Date.now() - started) / DOWNLOAD_MS);
    useDownloads.setState(({ progress: all }) => ({ progress: { ...all, [app.id]: progress } }));
    os.notify({ id: `install-${app.id}`, channel: "installs", ongoing: progress < 1, icon: "download", title: pick(S.downloading, { app: name }), progress });
    if (progress < 1) return;
    clearInterval(tick);
    markInstalled(app.id, true);
    useDownloads.setState(({ progress: all }) => ({ progress: Object.fromEntries(Object.entries(all).filter(([id]) => id !== app.id)) }));
    os.cancel(`install-${app.id}`);
    os.notify({ channel: "installs", icon: app.icon, title: pick(S.installedNote, { app: name }), intent: { action: "MAIN", app: app.id } });
  }, 120);
}

function Action({ app, os, onUninstall }: { app: AppDef; os: Os; onUninstall: (app: AppDef) => void }) {
  const t = useT(S);
  const installed = useInstalled(state => state.installed.includes(app.id));
  const progress = useDownloads(state => state.progress[app.id]);
  const online = useOnline();
  if (progress !== undefined) {
    return (
      <span className="h-1.5 w-20 overflow-hidden rounded-full bg-secondary-container">
        <span className="anim block h-full bg-primary" style={{ width: `${progress * 100}%` }} />
      </span>
    );
  }
  // Buttons sit inside a clickable row, so they must not also open the detail page.
  const only = (run: () => void) => (event: MouseEvent) => {
    event.stopPropagation();
    run();
  };
  const open = only(() => void os.startActivity({ action: "MAIN", app: app.id }));
  const small = (label: string, tone: string, run: (event: MouseEvent) => void, disabled = false) => <button type="button" disabled={disabled} onClick={run} className={`ripple h-8 min-w-16 rounded-full px-4 text-label font-semibold disabled:opacity-40 ${tone}`}>{label}</button>;
  if (!installed) return small(t("install"), "bg-[#3f7ff0] text-white", only(() => install(os, app)), !online);
  if (app.system) return small(t("open"), "bg-surface-high text-on-surface", open);
  return (
    <span className="flex gap-1.5">
      {small(t("uninstall"), "text-on-surface-variant", only(() => onUninstall(app)))}
      {small(t("open"), "bg-surface-high text-on-surface", open)}
    </span>
  );
}

function Store({ route, os }: AppProps) {
  const t = useT(S);
  const lang = useLang();
  const online = useOnline();
  const installedIds = useInstalled(state => state.installed);
  const [tab, setTab] = useState<"discover" | "installed">("discover");
  const [query, setQuery] = useState<string | null>(null);
  const [removing, setRemoving] = useState<AppDef | null>(null);
  const name = (app: AppDef) => pick(app.name, undefined, lang);
  const apps = allApps()
    .filter(app => name(app).toLocaleLowerCase(lang).includes((query ?? "").toLocaleLowerCase(lang)))
    .sort((a, b) => name(a).localeCompare(name(b), lang));
  const icon = (app: AppDef, size: number) => <AppGlyph app={app} size={size} />;
  const row = (app: AppDef) => (
    <ListItem key={app.id} leading={icon(app, 48)} headline={name(app)} supporting={pick(app.description, undefined, lang)} trailing={<Action app={app} os={os} onUninstall={setRemoving} />} onClick={() => os.push(`app/${app.id}`)} />
  );
  const confirm = (
    <Dialog
      open={!!removing}
      onClose={() => setRemoving(null)}
      icon="delete"
      title={removing && name(removing)}
      actions={<><Button variant="text" onClick={() => setRemoving(null)}>{t("cancel")}</Button><Button variant="text" onClick={() => removing && void uninstallApp(removing.id).finally(() => setRemoving(null))}>{t("uninstall")}</Button></>}
    >
      {removing && t("uninstallConfirm", { app: name(removing) })}
    </Dialog>
  );

  const detail = route.startsWith("app/") ? getApp(route.slice(4)) : undefined;
  if (detail) {
    return (
      <Scaffold title="" onBack={os.back}>
        <div className="flex items-center gap-5 px-7 pt-2 pb-6">
          {icon(detail, 84)}
          <div className="min-w-0 flex-1">
            <h1 className="text-headline-sm font-bold">{name(detail)}</h1>
            {detail.system && <p className="pt-0.5 text-body text-on-surface-variant">{t("systemApp")}</p>}
            <div className="pt-3"><Action app={detail} os={os} onUninstall={setRemoving} /></div>
          </div>
        </div>
        <p className="mx-3 rounded-card bg-surface-container px-5 py-4.5 text-body-lg">{pick(detail.description, undefined, lang)}</p>
        <Subheader>{t("permissions")}</Subheader>
        <div>{detail.permissions?.length ? detail.permissions.map((permission: Permission) => <ListItem key={permission} icon="shield" headline={t(permission)} />) : <ListItem icon="verified_user" headline={t("noPermissions")} />}</div>
        {confirm}
      </Scaffold>
    );
  }

  const installedApps = apps.filter(app => installedIds.includes(app.id));
  const available = apps.filter(app => !installedIds.includes(app.id));
  const [hero] = available;
  const searching = query !== null;
  return (
    <Scaffold title={t("name")} large nav={<BottomNav items={[{ value: "discover", icon: "storefront", label: t("discover") }, { value: "installed", icon: "apps", label: t("installed") }]} value={tab} onChange={setTab} />} actions={<IconButton icon={searching ? "close" : "search"} label={t(searching ? "close" : "searchApps")} onClick={() => setQuery(searching ? null : "")} />}>
      {searching && <div className="px-3 pb-3"><SearchField value={query} onChange={setQuery} placeholder={t("searchApps")} autoFocus /></div>}
      {!online && tab === "discover" && <OfflineState />}
      {tab === "discover" && online && !searching && (
        <button type="button" disabled={!hero} onClick={() => os.push(`app/${hero.id}`)} className="relative mx-3 mb-1 flex h-44 w-[calc(100%-1.5rem)] items-end overflow-hidden rounded-card bg-[linear-gradient(130deg,#ff6f91,#b44cf0_55%,#4a6cf7)] p-5 text-left text-white">
          {hero ? <><span className="min-w-0 flex-1 pr-4"><span className="block text-label text-white/80">{t("featured")}</span><span className="block text-headline-sm font-bold">{name(hero)}</span><span className="line-clamp-2 text-body text-white/85">{pick(hero.description, undefined, lang)}</span></span>{icon(hero, 84)}</> : <span className="flex items-center gap-3 text-title-lg font-bold"><Icon name="check_circle" filled size={30} />{t("allThere")}</span>}
        </button>
      )}
      {tab === "discover" && available.length > 0 && <Subheader>{t("available")}</Subheader>}
      {tab === "discover" && <div>{available.map(row)}</div>}
      {(tab === "installed" || searching) && installedApps.length > 0 && <Subheader>{t("installed")}</Subheader>}
      {(tab === "installed" || searching) && <div>{installedApps.map(row)}</div>}
      <div className="h-4" />
      {confirm}
    </Scaffold>
  );
}

export default {
  id: "store",
  name: S.name,
  icon: "storefront",
  tint: { hue: 350 },
  description: S.description,
  system: true,
  permissions: ["notifications"],
  channels: { installs: { name: S.channel, importance: "low" } },
  Component: Store,
} satisfies AppDef;
