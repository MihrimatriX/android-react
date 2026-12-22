import { feedback, MODES, pick, useDarkMode, useLang, useModes, useOnline, useSettings, useT, type SystemSettings } from "../kernel";
import { linkToWindows } from "./link";
import { launch, startActivity } from "../kernel/os";
import { useLongPress } from "../ui";
import { takeScreenshot } from "./screenshot";
import { toggleScreenRecorder, useScreenRecorder } from "./screenRecorder";
import { S } from "./strings";
import { setShade, useUi } from "./store";
import { RINGER } from "./VolumePanel";

type Key = keyof typeof S;

/** One quick panel button: a setting it switches, or something it runs. */
interface Tile {
  icon: (settings: SystemSettings) => string;
  label: Key;
  active?: (settings: SystemSettings, dark: boolean) => boolean;
  toggle?: (settings: SystemSettings, dark: boolean) => Partial<SystemSettings>;
  run?: () => void;
  /** Long press opens the matching Settings page, as on One UI; without a toggle a tap does too. */
  page?: string;
}

const openApp = (app: string) => () => {
  setShade(0);
  void launch(app);
};

/** Smart View on a computer: the page, and with it the phone, fills the big screen. */
function smartView(): void {
  setShade(0);
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.().catch(() => undefined);
}

export const TILES: Record<string, Tile> = {
  wifi: { icon: () => "wifi", label: "tileWifi", active: s => s.wifi && !s.airplane, toggle: s => ({ wifi: !s.wifi }), page: "connections" },
  bluetooth: { icon: () => "bluetooth", label: "tileBluetooth", active: s => s.bluetooth, toggle: s => ({ bluetooth: !s.bluetooth }), page: "connections" },
  ringer: {
    icon: s => ({ sound: "volume_up", vibrate: "vibration", silent: "volume_off" })[s.ringer],
    label: "ringerSound",
    active: s => s.ringer !== "silent",
    toggle: s => ({ ringer: RINGER[(RINGER.indexOf(s.ringer) + 1) % RINGER.length] }),
    page: "sound",
  },
  dark: { icon: () => "dark_mode", label: "tileDark", active: (_, dark) => dark, toggle: (_, dark) => ({ theme: dark ? "light" : "dark" }), page: "display" },
  rotate: { icon: s => (s.autoRotate ? "screen_rotation" : "stay_current_portrait"), label: "tileRotate", active: s => s.autoRotate, toggle: s => ({ autoRotate: !s.autoRotate }), page: "display" },
  quickShare: { icon: () => "contactless", label: "tileQuickShare", active: s => s.quickShare, toggle: s => ({ quickShare: !s.quickShare }), page: "devices" },
  windowsLink: { icon: () => "phonelink", label: "tileWindows", active: s => s.windowsLink, run: () => void linkToWindows(), page: "devices" },
  smartview: { icon: () => "autoplay", label: "tileSmartView", active: () => !!document.fullscreenElement, run: smartView, page: "devices" },
  nearby: { icon: () => "radar", label: "tileNearby", page: "devices" },
  flashlight: { icon: () => "flashlight_on", label: "tileFlashlight", active: s => s.flashlight, toggle: s => ({ flashlight: !s.flashlight }) },
  airplane: { icon: () => "flight", label: "tileAirplane", active: s => s.airplane, toggle: s => ({ airplane: !s.airplane }), page: "connections" },
  mobileData: { icon: () => "swap_vert", label: "tileMobileData", active: s => s.mobileData && !s.airplane, toggle: s => ({ mobileData: !s.mobileData }), page: "connections" },
  saver: { icon: () => "battery_saver", label: "tileSaver", active: s => s.batterySaver, toggle: s => ({ batterySaver: !s.batterySaver }), page: "battery" },
  dnd: { icon: () => "do_not_disturb_on", label: "tileDnd", active: s => s.dnd, toggle: s => ({ dnd: !s.dnd }), page: "notifications" },
  location: { icon: () => "location_on", label: "tileLocation", active: s => s.location, toggle: s => ({ location: !s.location }), page: "location" },
  hotspot: { icon: () => "wifi_tethering", label: "tileHotspot", active: s => s.hotspot, toggle: s => ({ hotspot: !s.hotspot }), page: "connections" },
  aod: { icon: () => "schedule", label: "tileAod", active: s => s.aod, toggle: s => ({ aod: !s.aod }), page: "lockscreen" },
  nfc: { icon: () => "nfc", label: "tileNfc", active: s => s.nfc, toggle: s => ({ nfc: !s.nfc }), page: "connections" },
  edge: { icon: () => "right_panel_open", label: "tileEdge", active: s => s.edgePanel, toggle: s => ({ edgePanel: !s.edgePanel }), page: "display" },
  eyeComfort: { icon: () => "visibility", label: "tileEyeComfort", active: s => s.eyeComfort, toggle: s => ({ eyeComfort: !s.eyeComfort }), page: "display" },
  modes: { icon: () => "clock_loader_20", label: "tileModes", active: () => !!useModes.getState().active, page: "modes" },
  oneHanded: {
    icon: () => "mobile_hand",
    label: "tileOneHanded",
    active: () => useUi.getState().oneHanded,
    run: () => {
      setShade(0);
      useUi.setState(({ oneHanded }) => ({ oneHanded: !oneHanded }));
    },
    page: "advanced",
  },
  screenshot: {
    icon: () => "screenshot",
    label: "screenshot",
    run: () => {
      setShade(0);
      // The panel must be gone before the picture is taken.
      setTimeout(() => void takeScreenshot(), 450);
    },
  },
  recorder: {
    icon: () => "screen_record",
    label: "tileRecorder",
    active: () => useScreenRecorder.getState().recording,
    run: () => {
      setShade(0);
      void toggleScreenRecorder();
    },
  },
  smartthings: { icon: () => "hub", label: "tileSmartThings", run: openApp("smartthings") },
  bixby: { icon: () => "graphic_eq", label: "tileBixby", run: openApp("bixby") },
  brief: { icon: () => "wb_twilight", label: "tileBrief", run: openApp("brief") },
  calculator: { icon: () => "calculate", label: "tileCalculator", run: openApp("calculator") },
};

export function openSettings(page?: string): void {
  setShade(0);
  void startActivity({ app: "settings", action: "MAIN", extras: { page } });
}

/** Everything a button needs to draw and run the tile `id`; null for ids this version no longer has. */
export function useTile(id: string) {
  const t = useT(S);
  const lang = useLang();
  const settings = useSettings();
  const dark = useDarkMode();
  const online = useOnline();
  const mode = useModes(state => MODES.find(item => item.id === state.active));
  useScreenRecorder(state => id === "recorder" && state.recording);
  useUi(state => id === "oneHanded" && state.oneHanded);
  const tile = TILES[id];
  const press = useLongPress(() => tile?.page && openSettings(tile.page));
  if (!tile) return null;
  const active = tile.active?.(settings, dark) ?? false;
  const toggle = () => {
    feedback("click");
    if (tile.toggle) useSettings.setState(tile.toggle(settings, dark));
    else if (tile.run) tile.run();
    else openSettings(tile.page);
  };
  let label = t(tile.label);
  let status: string | undefined;
  if (id === "ringer") label = t(({ sound: "ringerSound", vibrate: "ringerVibrate", silent: "ringerSilent" } as const)[settings.ringer]);
  if (id === "wifi" && active) status = t(online ? "wifiName" : "noInternet");
  if (id === "smartview") status = t("mirrorScreen");
  if (id === "smartthings") status = t("deviceControl");
  if (id === "modes" && mode) status = pick(mode.name, undefined, lang);
  return { icon: tile.icon(settings), active, label, status, toggle, press };
}
