import { useState } from "react";
import { pick, useInstalledApps, useLang, useNow, useSettings, useT, WALLPAPERS, wallpaperCss, type AppDef, type AppProps, type Os, type SystemSettings, type Text } from "../kernel";
import { AppGlyph, BottomNav, Button, CLOCK_STYLES, LockClock, Scaffold, Sheet } from "../ui";

const S = {
  name: ["Galaxy Themes", "Galaxy Themes"],
  description: ["Hazır temalar, duvar kağıtları, simge ve saat stilleri", "Ready-made themes, wallpapers, icon and clock styles"],
  themes: ["Temalar", "Themes"], wallpapers: ["Duvar kağıtları", "Wallpapers"], icons: ["Simgeler", "Icons"], clocks: ["Saatler", "Clocks"],
  apply: ["Uygula", "Apply"], applied: ["Uygulandı", "Applied"], inUse: ["Kullanılıyor", "In use"], gallery: ["Galeriden seç", "Choose from Gallery"],
  original: ["Özgün renkler", "Original colours"], palette: ["Palet renkleri", "Palette colours"], originalHint: ["Uygulamalar kendi renklerini kullanır", "Apps keep their own colours"], paletteHint: ["Simgeler duvar kağıdından alınan tek bir paleti izler", "Icons follow one palette taken from the wallpaper"],
} as const;

type Look = Pick<SystemSettings, "wallpaper" | "clockStyle" | "wallpaperColors" | "themedIcons">;
/** A theme is a set of ordinary settings, so every part can still be changed on its own afterwards. */
const THEMES: { id: string; name: Text; look: Look; dark?: boolean }[] = [
  { id: "s22", name: ["Galaxy S22", "Galaxy S22"], look: { wallpaper: "galaxy", clockStyle: 0, wallpaperColors: false, themedIcons: false } },
  { id: "sky", name: ["Gökyüzü", "Sky"], look: { wallpaper: "s22violet", clockStyle: 4, wallpaperColors: true, themedIcons: false } },
  { id: "sunset", name: ["Gün batımı", "Sunset"], look: { wallpaper: "s22pink", clockStyle: 1, wallpaperColors: true, themedIcons: true } },
  { id: "titanium", name: ["Titanyum", "Titanium"], look: { wallpaper: "titanium", clockStyle: 2, wallpaperColors: true, themedIcons: true } },
  { id: "midnight", name: ["Gece yarısı", "Midnight"], look: { wallpaper: "s22black", clockStyle: 0, wallpaperColors: false, themedIcons: false }, dark: true },
  { id: "forest", name: ["Orman", "Forest"], look: { wallpaper: "forest", clockStyle: 3, wallpaperColors: true, themedIcons: true } },
];

function Phone({ look, now, className = "" }: { look: Look; now: number; className?: string }) {
  return (
    <span className={`flex aspect-[9/17] flex-col items-center overflow-hidden rounded-3xl pt-[18%] text-white ring-1 ring-on-surface/10 ${className}`} style={{ background: wallpaperCss(look.wallpaper) }}>
      <LockClock face={look.clockStyle} now={now} scale={2} date={false} />
    </span>
  );
}

function ThemesTab({ os }: { os: Os }) {
  const t = useT(S);
  const now = useNow();
  const lang = useLang();
  const settings = useSettings();
  const [opened, setOpened] = useState<string | null>(null);
  const theme = THEMES.find(item => item.id === opened);
  const inUse = (look: Look) => (Object.keys(look) as (keyof Look)[]).every(key => settings[key] === look[key]);
  const apply = () => {
    if (!theme) return;
    os.settings.set({ ...theme.look, ...(theme.dark ? { theme: "dark" as const } : {}) });
    os.toast(t("applied"));
    setOpened(null);
  };
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-5 px-5 pb-6">
      {THEMES.map(item => (
        <button key={item.id} type="button" onClick={() => setOpened(item.id)} className="flex flex-col gap-2 text-left">
          <Phone look={item.look} now={now} />
          <span className="px-1"><span className="block text-title-sm font-semibold">{pick(item.name, undefined, lang)}</span></span>
        </button>
      ))}
      <Sheet open={!!theme} onClose={() => setOpened(null)}>
        {theme && (
          <div className="flex flex-col items-center gap-5 px-6 pb-4">
            <Phone look={theme.look} now={now} className="w-48" />
            <Button className="h-12 w-full" disabled={inUse(theme.look)} onClick={apply}>{t(inUse(theme.look) ? "inUse" : "apply")}</Button>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function WallpapersTab({ os }: { os: Os }) {
  const t = useT(S);
  const wallpaper = useSettings(state => state.wallpaper);
  const choose = (id: string) => {
    os.settings.set({ wallpaper: id });
    os.toast(t("applied"));
  };
  const fromGallery = () => void os.startActivity({ action: "GET_CONTENT", type: "image/*" }).then(result => result?.path && choose(String(result.path)));
  return (
    <div className="grid grid-cols-3 gap-3 px-5 pb-6">
      {Object.keys(WALLPAPERS).map((id, index) => <button key={id} type="button" aria-label={`${t("wallpapers")} ${index + 1}`} aria-pressed={wallpaper === id} onClick={() => choose(id)} className={`aspect-[9/16] rounded-3xl ${wallpaper === id ? "ring-3 ring-primary ring-offset-3 ring-offset-surface" : ""}`} style={{ background: wallpaperCss(id) }} />)}
      <Button variant="tonal" icon="photo_library" className="col-span-3 h-12" onClick={fromGallery}>{t("gallery")}</Button>
    </div>
  );
}

function IconsTab() {
  const t = useT(S);
  const apps = useInstalledApps().slice(0, 8);
  const themed = useSettings(state => state.themedIcons);
  return (
    <div className="flex flex-col gap-3.5 px-3 pb-6">
      {([false, true] as const).map(value => (
        <button key={String(value)} type="button" aria-pressed={themed === value} onClick={() => useSettings.setState({ themedIcons: value })} className={`rounded-card bg-surface-container p-5 text-left ${themed === value ? "ring-2 ring-primary" : ""}`}>
          <span className="block text-title font-semibold">{t(value ? "palette" : "original")}</span>
          <span className="block pb-4 text-body text-on-surface-variant">{t(value ? "paletteHint" : "originalHint")}</span>
          <span className="grid grid-cols-4 justify-items-center gap-y-3">{apps.map(app => <AppGlyph key={app.id} app={app} size={48} themed={value} />)}</span>
        </button>
      ))}
    </div>
  );
}

function ClocksTab() {
  const t = useT(S);
  const now = useNow();
  const { clockStyle, wallpaper } = useSettings();
  return (
    <div className="grid grid-cols-2 gap-4 px-5 pb-6">
      {Array.from({ length: CLOCK_STYLES }, (_, face) => (
        <button key={face} type="button" aria-label={`${t("clocks")} ${face + 1}`} aria-pressed={clockStyle === face} onClick={() => useSettings.setState({ clockStyle: face })} className={`grid aspect-square place-items-center overflow-hidden rounded-3xl text-white ${clockStyle === face ? "ring-3 ring-primary ring-offset-3 ring-offset-surface" : ""}`} style={{ background: wallpaperCss(wallpaper) }}>
          <LockClock face={face} now={now} scale={2.5} date={false} />
        </button>
      ))}
    </div>
  );
}

function Themes({ os }: AppProps) {
  const t = useT(S);
  const [tab, setTab] = useState<"themes" | "wallpapers" | "icons" | "clocks">("themes");
  const tabs = ([["themes", "format_paint"], ["wallpapers", "wallpaper"], ["icons", "apps"], ["clocks", "schedule"]] as const).map(([value, icon]) => ({ value, icon, label: t(value) }));
  return (
    <Scaffold title={t(tab)} large nav={<BottomNav items={tabs} value={tab} onChange={setTab} />}>
      {tab === "themes" && <ThemesTab os={os} />}
      {tab === "wallpapers" && <WallpapersTab os={os} />}
      {tab === "icons" && <IconsTab />}
      {tab === "clocks" && <ClocksTab />}
    </Scaffold>
  );
}

export default {
  id: "themes",
  name: S.name,
  icon: "format_paint",
  tint: { hue: 330 },
  description: S.description,
  Component: Themes,
} satisfies AppDef;
