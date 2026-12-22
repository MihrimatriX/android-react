import { createContext, useContext, useEffect, useRef } from "react";
import { create } from "zustand";
import { clearAppData, getApp, markInstalled, resolveIntent, useInstalled } from "./apps";
import { makeOs } from "./context";
import { onAlarm, useAlarms } from "./device";
import { pick } from "./i18n";
import { cancelWhere } from "./notifications";
import { forgetApp, revokeOnce } from "./permissions";
import { usePower } from "./power";
import { onPush } from "./push";
import { ask, toast } from "./system";
import { handleSignal } from "./telecom";
import type { Activity, Extras, Intent, ShareContent, Task } from "./types";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A window floating over the others (One UI pop-up view), in screen pixels. */
export interface Popup extends Rect {
  id: number;
}

export const useOs = create(() => ({
  tasks: [] as Task[],
  /** The task that has the user's attention: input, the back key and launches go there. */
  foreground: null as number | null,
  /** Split screen: two tasks share the screen; `bottom` is null while the second app is being chosen. */
  split: null as { top: number; bottom: number | null; ratio: number } | null,
  /** Pop-up windows, the frontmost last. */
  popups: [] as Popup[],
  /** The full-screen task under a focused pop-up; null when that is the home screen. */
  behind: null as number | null,
  recents: false,
  launchFrom: null as Rect | null,
  /** Apps currently holding a live camera or microphone track (privacy indicator). */
  sensing: [] as string[],
  /** Requests for the position in progress, shown as a blue dot. */
  locating: 0,
  /** Activities drawn on dark content (camera, viewers) that want light status bar icons. */
  lightBars: [] as number[],
}));

const S = { noApp: ["Bu işlemi yapabilecek uygulama yok", "No app can perform this action"] } as const;

let nextId = 1;
const results = new Map<number, (result?: Extras) => void>();
const set = useOs.setState;
const touchTask = (task: Task, activities = task.activities): Task => ({ ...task, activities, lastActive: Date.now() });
const taskOf = (activity: number) => useOs.getState().tasks.find(task => task.activities.some(item => item.id === activity));

export const foregroundTask = (): Task | undefined => {
  const { tasks, foreground } = useOs.getState();
  return tasks.find(task => task.id === foreground);
};

const isPopup = (task: number | null) => useOs.getState().popups.some(item => item.id === task);
const inSplit = (task: number) => {
  const { split } = useOs.getState();
  return !!split && (split.top === task || split.bottom === task);
};
/** The full-screen window in use, looking past a focused pop-up. */
const baseTask = () => (isPopup(useOs.getState().foreground) ? useOs.getState().behind : useOs.getState().foreground);

/** What changes on screen when `task` closes: its split partner or whatever is under the pop-up takes the focus. */
function withoutWindow(task: number) {
  const { split, popups, foreground, behind } = useOs.getState();
  const rest = popups.filter(item => item.id !== task);
  const partner = split?.top === task ? split.bottom : (split?.top ?? null);
  const base = inSplit(task) ? partner : behind === task ? null : behind;
  let next: number | null = null;
  if (inSplit(task)) next = partner;
  else if (isPopup(task)) next = rest.at(-1)?.id ?? base;
  return { split: inSplit(task) ? null : split, popups: rest, behind: base, foreground: foreground === task ? next : foreground };
}

/** Bringing a task to the front keeps split screen only when the task is part of it, or fills its empty half. */
function windowsFor(task: number) {
  const { split, popups } = useOs.getState();
  if (isPopup(task)) return { popups: [...popups.filter(item => item.id !== task), ...popups.filter(item => item.id === task)], behind: baseTask() };
  if (split?.bottom === null && split.top !== task) return { split: { ...split, bottom: task } };
  return { split: inSplit(task) ? split : null };
}

function settle(activities: Activity[], result?: Extras): void {
  for (const activity of activities) {
    results.get(activity.id)?.(result);
    results.delete(activity.id);
  }
}

/** Launcher/notification/system launches start a task; in-app launches stack onto the caller's task. */
function open(intent: Intent & { app: string }, caller?: number, from?: Rect): Promise<Extras | undefined> {
  const activity: Activity = { id: nextId++, app: intent.app, intent, routes: ["main"] };
  const { tasks } = useOs.getState();
  const host = caller === undefined ? undefined : taskOf(caller);
  const existing = tasks.find(task => task.activities[0].app === intent.app);
  if (host) {
    set({ tasks: tasks.map(task => (task === host ? touchTask(task, [...task.activities, activity]) : task)), foreground: host.id, recents: false });
  } else if (existing && intent.action === "MAIN") {
    set({ tasks: tasks.map(task => (task === existing ? touchTask(task) : task)), foreground: existing.id, recents: false, launchFrom: from ?? null, ...windowsFor(existing.id) });
    return Promise.resolve(undefined);
  } else if (existing) {
    settle(existing.activities);
    set({ tasks: tasks.map(task => (task === existing ? touchTask(task, [activity]) : task)), foreground: existing.id, recents: false, launchFrom: from ?? null, ...windowsFor(existing.id) });
  } else {
    const task: Task = { id: nextId++, activities: [activity], lastActive: Date.now() };
    set({ tasks: [...tasks, task], foreground: task.id, recents: false, launchFrom: from ?? null, ...windowsFor(task.id) });
  }
  return new Promise(resolve => results.set(activity.id, resolve));
}

export async function startActivity(intent: Intent, caller?: number, from?: Rect): Promise<Extras | undefined> {
  const candidates = resolveIntent(intent);
  if (!candidates.length) {
    toast(pick(S.noApp));
    return undefined;
  }
  // Android always shows the share sheet for SEND, and a chooser when several apps qualify.
  const sharing = intent.action === "SEND" && !intent.app;
  const share: ShareContent | undefined = sharing ? { type: intent.type ?? "*/*", data: intent.data, text: intent.extras?.text?.toString() } : undefined;
  const app = candidates.length > 1 || sharing ? await ask({ kind: "chooser", apps: candidates, share }) : candidates[0];
  return app ? open({ ...intent, app }, caller, from) : undefined;
}

export const launch = (app: string, from?: Rect) => startActivity({ action: "MAIN", app }, undefined, from);

export function share(content: ShareContent, caller?: number): Promise<Extras | undefined> {
  return startActivity({ action: "SEND", type: content.type, data: content.data, extras: { text: content.text } }, caller);
}

/** Receivers run without UI; anything else opens an activity in a new task. */
export function dispatch(intent: Intent): void {
  const receiver = intent.app ? getApp(intent.app)?.receivers?.[intent.action] : undefined;
  if (receiver && intent.app) receiver(intent, makeOs(intent.app));
  else void startActivity(intent);
}

export function sendBroadcast(intent: Intent): void {
  const targets = intent.app ? [intent.app] : useInstalled.getState().installed;
  for (const app of targets) getApp(app)?.receivers?.[intent.action]?.({ ...intent, app }, makeOs(app));
}

onAlarm(alarm => dispatch(alarm.intent));
onPush((from, intent) => {
  if (intent.app === "telecom") return handleSignal(from, intent);
  if (intent.app && useInstalled.getState().installed.includes(intent.app)) dispatch({ ...intent, extras: { ...intent.extras, from } });
});

export function finishActivity(id: number, result?: Extras): void {
  const task = taskOf(id);
  if (!task) return;
  settle(task.activities.filter(activity => activity.id === id), result);
  const activities = task.activities.filter(activity => activity.id !== id);
  const { tasks } = useOs.getState();
  if (activities.length) set({ tasks: tasks.map(item => (item === task ? touchTask(item, activities) : item)) });
  else set({ tasks: tasks.filter(item => item !== task), ...withoutWindow(task.id) });
}

export function killTask(id: number): void {
  const { tasks } = useOs.getState();
  const task = tasks.find(item => item.id === id);
  if (!task) return;
  settle(task.activities);
  const rest = tasks.filter(item => item !== task);
  for (const { app } of task.activities) if (!rest.some(item => item.activities.some(activity => activity.app === app))) revokeOnce(app);
  set({ tasks: rest, ...withoutWindow(id) });
}

/** Like killing the process: tasks close and the app gets a TERMINATE broadcast to stop background work. */
export function forceStop(app: string): void {
  sendBroadcast({ app, action: "TERMINATE" });
  for (const task of useOs.getState().tasks.filter(item => item.activities.some(activity => activity.app === app))) killTask(task.id);
  cancelWhere(notification => notification.app === app);
}

/** Device care's "Optimize now": closes every task but the one in front and returns how many were closed. */
export function closeBackgroundApps(): number {
  const { tasks, foreground } = useOs.getState();
  const background = tasks.filter(task => task.id !== foreground);
  for (const task of background) killTask(task.id);
  return background.length;
}

export const useOpenApps = (): number => useOs(state => state.tasks.length);

export async function uninstallApp(app: string): Promise<void> {
  if (getApp(app)?.system) return;
  forceStop(app);
  forgetApp(app);
  useAlarms.setState(({ alarms }) => ({ alarms: alarms.filter(alarm => alarm.app !== app) }));
  markInstalled(app, false);
  await clearAppData(app);
}

export function updateRoutes(activity: number, change: (routes: string[]) => string[]): void {
  set(({ tasks }) => ({
    tasks: tasks.map(task => ({ ...task, activities: task.activities.map(item => (item.id === activity ? { ...item, routes: change(item.routes) } : item)) })),
  }));
}

export const goHome = () => set({ foreground: null, recents: false, launchFrom: null, split: null });
export const showRecents = (open: boolean) => set({ recents: open });
export const switchTo = (id: number) => set(({ tasks }) => ({ foreground: id, recents: false, tasks: tasks.map(task => (task.id === id ? touchTask(task) : task)), ...windowsFor(id) }));

/** Touching a window gives it the focus without reordering recents. */
export function focusTask(id: number): void {
  if (useOs.getState().foreground !== id) set({ foreground: id, ...windowsFor(id) });
}

/** Puts a task in the top half; the next app opened fills the bottom half. */
export const startSplit = (id: number) => set(({ popups }) => ({ split: { top: id, bottom: null, ratio: 0.5 }, foreground: id, recents: false, popups: popups.filter(item => item.id !== id) }));

/** Dragging the divider past an edge ends split screen with the larger window. */
export function resizeSplit(ratio: number, done = false): void {
  const { split } = useOs.getState();
  if (!split) return;
  if (!done) return set({ split: { ...split, ratio: Math.min(0.85, Math.max(0.15, ratio)) } });
  if (ratio > 0.8) set({ split: null, foreground: split.top });
  else if (ratio < 0.2) set({ split: null, foreground: split.bottom ?? split.top });
  else set({ split: { ...split, ratio: ratio < 0.42 ? 1 / 3 : ratio > 0.58 ? 2 / 3 : 0.5 } });
}

export const swapSplit = () => set(({ split }) => ({ split: split?.bottom ? { ...split, top: split.bottom, bottom: split.top } : split }));

/** Turns a task into a pop-up window over whatever else is open. */
export function openPopup(id: number, rect: Rect, behind = baseTask()): void {
  set(({ popups, split }) => ({ popups: [...popups.filter(item => item.id !== id), { id, ...rect }], foreground: id, behind: behind === id ? null : behind, recents: false, split: inSplit(id) ? null : split }));
}

export const movePopup = (id: number, rect: Partial<Rect>) => set(({ popups }) => ({ popups: popups.map(item => (item.id === id ? { ...item, ...rect } : item)) }));

/** The pop-up fills the screen again. */
export const maximizePopup = (id: number) => set(({ popups }) => ({ popups: popups.filter(item => item.id !== id), foreground: id, split: null }));

export function launchPopup(app: string, rect: Rect): void {
  const behind = baseTask();
  // An explicit target never waits for a chooser, so the task exists as soon as this returns.
  void launch(app);
  const task = useOs.getState().tasks.find(item => item.activities[0].app === app);
  if (task) openPopup(task.id, rect, behind);
}

/** Whether an app window covers the home screen; pop-ups alone leave it usable. */
export const coversHome = (state: ReturnType<typeof useOs.getState>): boolean => (state.popups.some(item => item.id === state.foreground) ? state.behind : state.foreground) !== null;

/* Back dispatch: newest visible handler first, then in-app routes, then the activity stack, then home. */
type Owner = number | "system" | "home";
const backHandlers: Array<{ owner: Owner; run: () => void }> = [];
export const ActivityContext = createContext<number | null>(null);

export function useBackHandler(handler: () => void, active = true, ownerOverride?: Owner): void {
  const activity = useContext(ActivityContext);
  const owner = ownerOverride ?? activity ?? "system";
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    if (!active) return;
    const entry = { owner, run: () => latest.current() };
    backHandlers.push(entry);
    return () => {
      const index = backHandlers.indexOf(entry);
      if (index >= 0) backHandlers.splice(index, 1);
    };
  }, [active, owner]);
}

export function useLightStatusBar(on = true): void {
  const activity = useContext(ActivityContext);
  useEffect(() => {
    if (!on || activity === null) return;
    set(({ lightBars }) => ({ lightBars: [...lightBars, activity] }));
    return () => set(({ lightBars }) => ({ lightBars: lightBars.filter(id => id !== activity) }));
  }, [on, activity]);
}

/** Tasks on screen right now: the front one, both halves of split screen and every pop-up. */
export function isVisible(state: ReturnType<typeof useOs.getState>, task: number): boolean {
  const { foreground, split, popups, behind } = state;
  const popup = popups.some(item => item.id === foreground);
  return foreground === task || (popup && behind === task) || (!!split && coversHome(state) && (split.top === task || split.bottom === task)) || popups.some(item => item.id === task);
}

/** True while the user can see the calling activity: top of a visible task, no overview, screen on. */
export function useForeground(): boolean {
  const activity = useContext(ActivityContext);
  const screenOn = usePower(state => state.screenOn);
  const front = useOs(state => !state.recents && state.tasks.some(task => task.activities.at(-1)?.id === activity && isVisible(state, task.id)));
  return front && screenOn;
}

/** The back key. An app that leaves its own page passes `fromApp`: the keyboard and the panels above it do not get in the way then. */
export function back(fromApp = false): void {
  const { recents, foreground } = useOs.getState();
  const task = recents ? undefined : foregroundTask();
  const top = task?.activities.at(-1);
  let current: Owner = top?.id ?? (foreground === null ? "home" : -1);
  if (recents) current = -1;
  const handler = backHandlers.findLast(entry => (!fromApp && entry.owner === "system") || entry.owner === current);
  if (handler) return handler.run();
  if (recents) return set({ recents: false });
  if (!task || !top) return;
  if (top.routes.length > 1) return updateRoutes(top.id, routes => routes.slice(0, -1));
  if (task.activities.length > 1) return finishActivity(top.id);
  // At its root a pop-up closes, and a split-screen app leaves the screen to its partner.
  if (isPopup(task.id)) return killTask(task.id);
  if (inSplit(task.id)) return set(withoutWindow(task.id));
  goHome();
}
