import { formatPercent, getApp, useBattery, useNow, useSettings } from "../kernel";
import { useNotifications } from "../kernel/notifications";
import { wake } from "../kernel/power";
import { Icon, LockClock } from "../ui";

/** The screen while it is off: black, or Always On Display with a dim clock. A tap wakes the phone. */
export function ScreenOff() {
  const aod = useSettings(state => state.aod && !state.batterySaver);
  return (
    <div className="absolute inset-0 z-[160] bg-black text-white" onClick={wake}>
      {aod && <AlwaysOn />}
    </div>
  );
}

function AlwaysOn() {
  const now = useNow();
  const face = useSettings(state => state.clockStyle);
  const battery = useBattery();
  const list = useNotifications(state => state.list);
  const apps = [...new Set(list.filter(item => item.importance !== "min").map(item => item.app))].slice(0, 5);
  // Like the real one, the clock drifts by a few pixels every minute so no pixel burns in.
  const minute = new Date(now).getMinutes();
  return (
    <div className="enter absolute inset-x-0 top-[24%] flex flex-col items-center gap-5 opacity-70" style={{ translate: `${(minute % 5) * 3 - 6}px ${(minute % 7) * 3 - 9}px` }}>
      <LockClock face={face} now={now} scale={4.75} />
      <p className="flex items-center gap-1 text-label tabular-nums">
        {battery.charging && <Icon name="bolt" filled size={16} />}{formatPercent(battery.level * 100)}
      </p>
      <div className="flex gap-3">{apps.map(app => <Icon key={app} name={getApp(app)?.icon ?? "notifications"} size={20} />)}</div>
    </div>
  );
}
