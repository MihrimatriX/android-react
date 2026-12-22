import { every } from "./device";
import { useNotifications } from "./notifications";
import { useOs } from "./os";
import { usePower } from "./power";
import { persisted } from "./storage";

/** Digital Wellbeing: seconds per app, unlocks and notifications for each local day, plus daily app timers. */
export interface UsageDay {
  apps: Record<string, number>;
  unlocks: number;
  notifications: number;
}

const KEEP_DAYS = 7;
const EMPTY: UsageDay = { apps: {}, unlocks: 0, notifications: 0 };

export const useUsage = persisted("system/usage", { days: {} as Record<string, UsageDay>, limits: {} as Record<string, number> });

export function dayKey(time: number = Date.now()): string {
  const date = new Date(time);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export const usageOf = (days: Record<string, UsageDay>, key = dayKey()): UsageDay => days[key] ?? EMPTY;

function record(change: (day: UsageDay) => UsageDay): void {
  const key = dayKey();
  useUsage.setState(({ days }) => {
    const recent = Object.entries({ ...days, [key]: change(usageOf(days, key)) }).sort(([a], [b]) => a.localeCompare(b));
    return { days: Object.fromEntries(recent.slice(-KEEP_DAYS)) };
  });
}

// Seconds collect here and reach the store every few ticks, because each store change is a write to the server.
const COMMIT_EVERY = 10;
let pending: Record<string, number> = {};
let ticks = 0;

every(1000, () => {
  const { tasks, foreground, recents } = useOs.getState();
  const { screenOn, locked, phase } = usePower.getState();
  const app = tasks.find(task => task.id === foreground)?.activities.at(-1)?.app;
  if (app && screenOn && !locked && !recents && phase === "ready") pending[app] = (pending[app] ?? 0) + 1;
  if (++ticks % COMMIT_EVERY || !Object.keys(pending).length) return;
  const seconds = pending;
  pending = {};
  record(day => ({ ...day, apps: Object.entries(seconds).reduce((apps, [id, count]) => ({ ...apps, [id]: (apps[id] ?? 0) + count }), day.apps) }));
});

/** Called once the system is up: kernel modules import each other in a cycle, so nothing subscribes at load time. */
export function trackUsage(): void {
  usePower.subscribe((state, before) => {
    if (before.locked && !state.locked && state.phase === "ready") record(day => ({ ...day, unlocks: day.unlocks + 1 }));
  });
  useNotifications.subscribe((state, before) => {
    const fresh = state.list.filter(item => !before.list.some(old => old.id === item.id)).length;
    if (fresh) record(day => ({ ...day, notifications: day.notifications + fresh }));
  });
}

/** `minutes` of 0 removes the timer. */
export function setAppLimit(app: string, minutes: number): void {
  useUsage.setState(({ limits }) => ({ limits: minutes ? { ...limits, [app]: minutes } : Object.fromEntries(Object.entries(limits).filter(([id]) => id !== app)) }));
}

/** True once today's use has reached the app's timer. */
export const useAppPaused = (app: string): boolean => useUsage(({ days, limits }) => !!limits[app] && (usageOf(days).apps[app] ?? 0) >= limits[app] * 60);
