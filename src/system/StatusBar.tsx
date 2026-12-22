import { useShallow } from "zustand/react/shallow";
import { formatDuration, formatTime, getApp, isLightWallpaper, useAlarms, useBattery, useCall, useLang, useNow, useOnline, useSettings, useT } from "../kernel";
import { useNotifications } from "../kernel/notifications";
import { coversHome, dispatch, foregroundTask, useOs } from "../kernel/os";
import { usePower } from "../kernel/power";
import { inCall } from "../kernel/telecom";
import { Icon, useDrag } from "../ui";
import { S } from "./strings";
import { aimShade, pullShade, releaseShade, useUi } from "./store";

/** White icons over wallpaper and dark content; dark ones over a pale wallpaper; theme colour inside apps. */
export function useLightBars(): boolean {
  const shade = useUi(state => state.shade || state.drawer);
  const folder = useUi(state => state.folder);
  const overWallpaper = useSettings(state => !isLightWallpaper(state.wallpaper));
  const locked = usePower(state => state.locked);
  const setup = usePower(state => state.phase === "setup");
  const alerting = useNotifications(state => state.list.some(item => item.fullScreen));
  const { recents, lightBars } = useOs(useShallow(state => ({ recents: state.recents, lightBars: state.lightBars, tasks: state.tasks, foreground: state.foreground })));
  if (shade) return true;
  if (setup) return false;
  const top = foregroundTask()?.activities.at(-1);
  if (top?.intent.showWhenLocked && !recents) return lightBars.includes(top.id);
  if (recents) return true;
  if (locked && alerting) return true;
  if (locked || !top) return overWallpaper || (folder && !locked);
  return lightBars.includes(top.id);
}

/** One UI's battery pill: the level fills the pill and the number sits inside it. */
function BatteryPill({ ink: onFill, saver }: { ink: string; saver: boolean }) {
  const { level, charging } = useBattery();
  const percent = Math.round(level * 100);
  let fill = "bg-current";
  if (percent <= 15 && !charging) fill = "bg-[#e5342f]";
  else if (saver) fill = "bg-[#e08a1e]";
  const ink = fill === "bg-current" ? onFill : "text-white";
  return (
    <span aria-label={`${percent}%`} className="relative ml-0.5 flex h-4 min-w-7.5 items-center justify-center overflow-hidden rounded-full px-1.5">
      <span className="absolute inset-0 bg-current opacity-40" />
      <span className={`absolute inset-y-0 left-0 ${fill}`} style={{ width: `${percent}%` }} />
      <span className={`relative flex items-center text-[0.6875rem] leading-none font-bold tabular-nums ${ink}`}>
        {charging && <Icon name="bolt" filled size={11} />}
        {percent}
      </span>
    </span>
  );
}

/** The green chip that stands for a call in progress; a tap brings the call screen back. */
function CallChip() {
  const { status, startedAt } = useCall();
  const now = useNow("second");
  const open = useOs(state => state.tasks.find(task => task.id === state.foreground)?.activities.at(-1)?.intent.action === "IN_CALL");
  if (status !== "active" || open) return null;
  return (
    <button type="button" onPointerDown={event => event.stopPropagation()} onClick={() => dispatch(inCall)} className="flex h-5 items-center gap-1 rounded-full bg-[#1fa84f] px-2 text-[0.75rem] text-white tabular-nums">
      <Icon name="call" filled size={13} />
      {formatDuration(Math.max(0, now - startedAt))}
    </button>
  );
}

export function StatusBar() {
  const t = useT(S);
  const lang = useLang();
  const now = useNow();
  const online = useOnline();
  const shade = useUi(state => state.shade > 0);
  const light = useLightBars();
  // Over a pale wallpaper the text is dark whatever the theme.
  const inApp = useOs(coversHome);
  const locked = usePower(state => state.locked);
  const phase = usePower(state => state.phase);
  const wallpaperInk = phase !== "setup" && (!inApp || locked);
  const settings = useSettings(useShallow(({ wifi, airplane, dnd, ringer, bluetooth, batterySaver, mobileData, hotspot, nfc }) => ({ wifi, airplane, dnd, ringer, bluetooth, batterySaver, mobileData, hotspot, nfc })));
  const alarmSet = useAlarms(state => state.alarms.some(alarm => alarm.clock));
  const sensing = useOs(state => state.sensing.length > 0);
  const locating = useOs(state => state.locating > 0);
  const apps = useNotifications(useShallow(state => [...new Set(state.list.filter(item => item.importance !== "min").map(item => item.app))]));
  const ready = phase === "ready";
  const drag = useDrag({
    axis: "y",
    onMove: ({ dy }) => ready && pullShade(dy),
    onEnd: ({ dy, vy }) => ready && releaseShade(dy, vy),
  });

  return (
    <div
      {...drag}
      // Capture at once: a quick pull leaves the 36px bar before the drag slop is crossed.
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId);
        aimShade(event.clientX);
        drag.onPointerDown(event);
      }}
      className={`anim absolute inset-x-0 top-0 z-[92] flex h-(--inset-top) touch-none items-center gap-2 px-6.5 text-[0.875rem] leading-5 font-semibold ${shade ? "translate-y-6.5" : ""}`}
      style={{ color: light ? "#fff" : wallpaperInk ? "#2b2b2d" : "var(--md-on-surface)" }}
    >
      {/* The open panel shows the time itself, so the carrier takes its place here. */}
      {shade ? <span className="min-w-0 flex-1 truncate font-medium">{t("carrier")}</span> : (
        <>
          {/* The bar leaves AM and PM to the clock app, as on a Galaxy. */}
          <span className="tabular-nums">{formatTime(now, lang).replace(/\s?[AP]M$/, "")}</span>
          <CallChip />
          <span className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
            {apps.slice(0, 3).map(app => (
              <Icon key={app} name={getApp(app)?.icon ?? "notifications"} filled size={15} />
            ))}
            {apps.length > 3 && <span className="size-1 rounded-full bg-current" />}
          </span>
        </>
      )}
      <span className="flex items-center gap-1">
        {alarmSet && <Icon name="alarm" size={16} />}
        {settings.dnd && <Icon name="do_not_disturb_on" size={16} />}
        {settings.ringer === "vibrate" && <Icon name="vibration" size={16} />}
        {settings.ringer === "silent" && <Icon name="volume_off" size={16} />}
        {settings.nfc && <Icon name="nfc" size={16} />}
        {settings.bluetooth && <Icon name="bluetooth" size={16} />}
        {settings.hotspot && <Icon name="wifi_tethering" size={16} />}
        {settings.airplane ? (
          <Icon name="flight" size={16} />
        ) : (
          <>
            {settings.wifi && <Icon name={online ? "network_wifi" : "signal_wifi_statusbar_not_connected"} filled size={16} />}
            {!settings.wifi && settings.mobileData && <span className="text-[0.625rem] font-bold">5G</span>}
            <Icon name="signal_cellular_alt" filled size={16} />
          </>
        )}
        <BatteryPill ink={light ? "text-[#4a4d5c]" : wallpaperInk ? "text-white" : "text-surface"} saver={settings.batterySaver} />
        {sensing && <span aria-hidden className="ml-1 size-2 rounded-full bg-green-500" />}
        {locating && <span aria-hidden className="ml-1 size-2 rounded-full bg-[#3b82f6]" />}
      </span>
    </div>
  );
}
