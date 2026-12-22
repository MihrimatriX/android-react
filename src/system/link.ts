import { useNotifications } from "../kernel/notifications";
import { pick } from "../kernel/i18n";
import { getSettings, setSettings, useSettings } from "../kernel/settings";
import { toast } from "../kernel/system";
import { S } from "./strings";

/** Link to Windows: asks the browser once, then new notifications also pop up on the computer. */
export async function linkToWindows(): Promise<void> {
  if (getSettings().windowsLink) return setSettings({ windowsLink: false });
  const allowed = "Notification" in globalThis && (await Notification.requestPermission()) === "granted";
  if (allowed) setSettings({ windowsLink: true });
  else toast(pick(S.windowsDenied));
}

/** Shows the phone's new notifications on the computer while its page is out of sight. */
export function mirrorNotifications(): () => void {
  return useNotifications.subscribe((state, before) => {
    if (!getSettings().windowsLink || document.hasFocus() || !("Notification" in globalThis) || Notification.permission !== "granted") return;
    for (const item of state.list) {
      if (item.importance === "min" || before.list.some(other => other.id === item.id)) continue;
      new Notification(item.title, { body: item.text, tag: item.id }).onclick = () => focus();
    }
  });
}

/** Auto rotate on a real phone: off keeps the page upright where the browser allows it (full screen). */
export function followRotation(): () => void {
  const orientation = globalThis.screen?.orientation as (ScreenOrientation & { lock?: (value: string) => Promise<void> }) | undefined;
  const apply = () => {
    if (getSettings().autoRotate) orientation?.unlock?.();
    else void orientation?.lock?.("portrait").catch(() => undefined);
  };
  document.addEventListener("fullscreenchange", apply);
  const stop = useSettings.subscribe((state, before) => state.autoRotate !== before.autoRotate && apply());
  return () => {
    document.removeEventListener("fullscreenchange", apply);
    stop();
  };
}
