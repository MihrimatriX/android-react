import { Component, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { useShallow } from "zustand/react/shallow";
import { getApp, pick, useInstalledApps, useLang, useSettings, useT, type Activity, type AppDef, type Task } from "../kernel";
import { makeOs } from "../kernel/context";
import { ActivityContext, coversHome, focusTask, goHome, isVisible, killTask, launch, maximizePopup, movePopup, openPopup, resizeSplit, startActivity, startSplit, swapSplit, switchTo, useOs, type Popup, type Rect } from "../kernel/os";
import { usePower } from "../kernel/power";
import { useAppPaused } from "../kernel/usage";
import { AppGlyph, Button, Icon } from "../ui";
import { AppIcon } from "./AppIcon";
import { S } from "./strings";
import { popupRect, screenRect, toScreen, useUi } from "./store";

const CARD_SCALE = 0.63;
/** Cards sit a little above the middle, so the suggested apps fit underneath. */
const CARD_LIFT = -5.4;
/** Follows --back / --back-x, which the back gesture sets while the finger is down. */
const BACK_PREVIEW = "translateX(calc(var(--back, 0) * var(--back-x, 1) * 1.25rem)) scale(calc(1 - var(--back, 0) * 0.1))";
/** Home gesture: the window rides up with the finger and shrinks towards recents-card size. */
const homeLift = (dy: number) => `translateY(${Math.round(dy * 0.6)}px) scale(${Math.max(CARD_SCALE, 1 + dy / 900)})`;
/** Horizontal distance between recents cards, as a fraction of the screen width. */
const CARD_STEP = CARD_SCALE + 0.05;
const DECELERATE = "cubic-bezier(0.05, 0.7, 0.1, 1)";
const ACCELERATE = "cubic-bezier(0.3, 0, 0.8, 0.15)";

class CrashBoundary extends Component<{ app: string; onClose: () => void; children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false };
  static getDerivedStateFromError() {
    return { crashed: true };
  }
  render() {
    return this.state.crashed ? <CrashNotice app={this.props.app} onClose={this.props.onClose} /> : this.props.children;
  }
}

function CrashNotice({ app, onClose }: { app: string; onClose: () => void }) {
  const t = useT(S);
  const name = pick(getApp(app)?.name ?? ["?", "?"]);
  return (
    <div className="grid h-full place-items-center bg-black/40 p-8">
      <div role="alertdialog" className="pop rounded-4xl bg-surface-high p-6 text-on-surface">
        <p className="mb-6 text-title-lg">{t("stopped", { app: name })}</p>
        <Button variant="text" icon="close" onClick={onClose}>{t("closeApp")}</Button>
      </div>
    </div>
  );
}

function ActivityView({ activity, top, task }: { activity: Activity; top: boolean; task: number }) {
  const app = getApp(activity.app);
  const os = useMemo(() => makeOs(activity.app, activity.id), [activity.app, activity.id]);
  const ref = useRef<HTMLDivElement>(null);
  // React reuses the scrolling element between an app's pages. A new page starts at its top, and going back returns to where the list was.
  const depth = activity.routes.length;
  const scrolls = useRef<number[]>([]);
  const shown = useRef(depth);
  useLayoutEffect(() => {
    const main = ref.current?.querySelector("main");
    if (main && depth !== shown.current) main.scrollTop = depth > shown.current ? 0 : (scrolls.current[depth] ?? 0);
    shown.current = depth;
  }, [depth]);
  if (!app) return null;
  const { Component: Screen } = app;
  return (
    <ActivityContext.Provider value={activity.id}>
      <div
        ref={ref}
        inert={!top}
        onScrollCapture={event => {
          if (event.target instanceof HTMLElement && event.target.tagName === "MAIN") scrolls.current[shown.current] = event.target.scrollTop;
        }}
        className={`enter absolute inset-0 bg-surface [contain:layout_style] ${top ? "" : "invisible"}`}
      >
        <CrashBoundary app={activity.app} onClose={() => killTask(task)}>
          <Screen intent={activity.intent} route={activity.routes.at(-1) ?? "main"} os={os} />
        </CrashBoundary>
      </div>
    </ActivityContext.Provider>
  );
}

const fromRect = (rect: Rect, element: HTMLElement) =>
  `translate(${rect.x - element.offsetLeft}px, ${rect.y - element.offsetTop}px) scale(${rect.width / element.offsetWidth}, ${rect.height / element.offsetHeight})`;

/** Digital Wellbeing: covers an app whose timer for today has run out. */
function PausedNotice({ app, onClose }: { app: AppDef; onClose: () => void }) {
  const t = useT(S);
  return (
    <div role="alertdialog" className="enter absolute inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-surface p-8 text-center text-on-surface">
      <span className="grayscale"><AppGlyph app={app} size={72} /></span>
      <p className="text-headline-sm font-semibold">{t("appTimerDone")}</p>
      <p className="text-body-lg text-on-surface-variant">{t("appTimerText", { app: pick(app.name) })}</p>
      <Button className="mt-4" onClick={onClose}>{t("closeApp")}</Button>
    </div>
  );
}

/** The app icon above a recents card, with its options behind it. */
function CardHead({ task, app }: { task: Task; app: AppDef }) {
  const lang = useLang();
  const [menu, setMenu] = useState(false);
  return (
    <>
      <button type="button" aria-haspopup="menu" aria-expanded={menu} aria-label={pick(app.name, undefined, lang)} onClick={() => setMenu(!menu)} className="absolute -top-11 left-1/2 -translate-x-1/2"><AppGlyph app={app} size={88} /></button>
      {menu && <CardMenu task={task} app={app} />}
    </>
  );
}

function CardMenu({ task, app }: { task: Task; app: AppDef }) {
  const t = useT(S);
  const items = [
    { icon: "splitscreen", label: t("splitScreen"), run: () => startSplit(task.id) },
    { icon: "picture_in_picture", label: t("popupView"), run: () => openPopup(task.id, popupRect(), null) },
    { icon: "info", label: t("appInfo"), run: () => void startActivity({ app: "settings", action: "APP_DETAILS", extras: { app: app.id } }) },
    { icon: "close", label: t("closeApp"), run: () => killTask(task.id) },
  ];
  return (
    <div role="menu" className="pop absolute top-14 left-1/2 z-10 w-80 -translate-x-1/2 overflow-hidden rounded-4xl bg-surface-container/95 py-3 text-title-lg text-on-surface shadow-2xl backdrop-blur-xl">
      {items.map(item => (
        <button key={item.icon} type="button" role="menuitem" onClick={item.run} className="ripple flex h-16 w-full items-center gap-4 px-6 text-left"><Icon name={item.icon} size={28} />{item.label}</button>
      ))}
    </div>
  );
}

/** Title bar of a pop-up window: drag it to move the window, with full screen, minimise and close at the end. */
function PopupBar({ popup, onLive }: { popup: Popup; onLive: (live: boolean) => void }) {
  const t = useT(S);
  const start = useRef<{ x: number; y: number } | null>(null);
  const onDown = (event: PointerEvent) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = toScreen(event.clientX, event.clientY);
    start.current = { x: point.x - popup.x, y: point.y - popup.y };
    onLive(true);
  };
  const onMove = (event: PointerEvent) => {
    if (!start.current) return;
    const { x, y, width, height } = toScreen(event.clientX, event.clientY);
    // Part of the bar always stays reachable.
    movePopup(popup.id, { x: Math.min(width - 72, Math.max(72 - popup.width, x - start.current.x)), y: Math.min(height - 72, Math.max(32, y - start.current.y)) });
  };
  const onUp = () => {
    start.current = null;
    onLive(false);
  };
  const minimize = () => {
    useOs.setState(({ popups }) => ({ popups: popups.filter(item => item.id !== popup.id) }));
    goHome();
  };
  const key = (icon: string, label: string, run: () => void) => <button type="button" aria-label={label} onPointerDown={event => event.stopPropagation()} onClick={run} className="ripple grid size-8 place-items-center rounded-full"><Icon name={icon} size={18} /></button>;
  return (
    <div onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} className="relative flex h-9 shrink-0 cursor-grab touch-none items-center justify-end bg-surface-high px-2 text-on-surface">
      <span className="absolute top-1/2 left-1/2 h-1 w-10 -translate-1/2 rounded-full bg-on-surface/40" />
      {key("remove", t("minimizeTo"), minimize)}
      {key("open_in_full", t("maximize"), () => maximizePopup(popup.id))}
      {key("close", t("close"), () => killTask(popup.id))}
    </div>
  );
}

function PopupGrip({ popup, onLive }: { popup: Popup; onLive: (live: boolean) => void }) {
  const active = useRef(false);
  const onMove = (event: PointerEvent) => {
    if (!active.current) return;
    const { x, y, width, height } = toScreen(event.clientX, event.clientY);
    movePopup(popup.id, { width: Math.min(width - Math.max(0, popup.x), Math.max(220, x - popup.x)), height: Math.min(height - popup.y, Math.max(240, y - popup.y)) });
  };
  const stop = () => {
    active.current = false;
    onLive(false);
  };
  return (
    <span
      aria-hidden
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId);
        active.current = true;
        onLive(true);
      }}
      onPointerMove={onMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      className="absolute right-0 bottom-0 z-[61] size-7 cursor-nwse-resize touch-none"
    >
      <span className="absolute right-1.5 bottom-1.5 size-3.5 rounded-br-xl border-r-[3px] border-b-[3px] border-on-surface/35" />
    </span>
  );
}

type Place = "hidden" | "full" | "top" | "bottom" | "popup";

function placeOf(state: ReturnType<typeof useOs.getState>, task: number): Place {
  if (state.popups.some(item => item.id === task)) return "popup";
  if (!isVisible(state, task)) return "hidden";
  if (state.split?.top === task) return "top";
  return state.split?.bottom === task ? "bottom" : "full";
}

/** Box and window insets of a task: only a window touching the status or navigation bar makes room for it. */
function frameOf(place: Place, ratio: number, popup?: Popup): CSSProperties {
  if (place === "popup" && popup) return { left: popup.x, top: popup.y, width: popup.width, height: popup.height, "--inset-top": "0px", "--inset-bottom": "0px" } as CSSProperties;
  if (place === "top") return { left: 0, top: 0, width: "100%", height: `calc(${ratio * 100}% - 0.25rem)`, "--inset-bottom": "0px" } as CSSProperties;
  if (place === "bottom") return { left: 0, top: `calc(${ratio * 100}% + 0.25rem)`, width: "100%", height: `calc(${(1 - ratio) * 100}% - 0.25rem)`, "--inset-top": "0px" } as CSSProperties;
  return { left: 0, top: 0, width: "100%", height: "100%" };
}

function TaskWindow({ task, index, dividing }: { task: Task; index: number; dividing: boolean }) {
  const { home, recents, place, popup, ratio, focused } = useOs(useShallow(state => ({
    home: !coversHome(state), recents: state.recents, place: placeOf(state, task.id), popup: state.popups.find(item => item.id === task.id), ratio: state.split?.ratio ?? 0.5, focused: state.foreground === task.id,
  })));
  const scroll = useUi(state => state.recentsScroll);
  const animScale = useSettings(state => state.animScale);
  const ref = useRef<HTMLDivElement>(null);
  const wasFront = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const [drag, setDrag] = useState<{ y: number; live: boolean }>({ y: 0, live: false });
  const [live, setLive] = useState(false);
  const front = place !== "hidden";
  const homeDrag = useUi(state => state.homeDrag);
  const lifting = front && place !== "popup" && !recents && homeDrag !== null;
  // Remembered past the release, so the go-home shrink starts where the finger left the window.
  const lastLift = useRef(0);
  if (lifting) lastLift.current = homeDrag;
  else if (front) lastLift.current = 0;

  // Open from the tapped icon and shrink away when going home, like Pixel's launcher transitions.
  useLayoutEffect(() => {
    const element = ref.current;

    if (!element || recents) return void (wasFront.current = front);
    if (front && !wasFront.current) {
      const origin = useOs.getState().launchFrom;
      const start = origin
        ? { transform: fromRect(origin, element), transformOrigin: "0 0", borderRadius: "40%", opacity: 0.5 }
        : { transform: "scale(0.94)", transformOrigin: "50% 50%", opacity: 0 };
      element.animate([start, { transform: "none", transformOrigin: start.transformOrigin, borderRadius: "0", opacity: 1 }], { duration: 420 * animScale, easing: DECELERATE });
    } else if (!front && wasFront.current && home) {
      setLeaving(true);
      const from = lastLift.current ? homeLift(lastLift.current) : "none";
      lastLift.current = 0;
      element.animate([{ transform: from, opacity: 1 }, { transform: "translateY(12%) scale(0.45)", opacity: 0, borderRadius: "56px" }], { duration: 280 * animScale, easing: ACCELERATE });
      // A timer, not onfinish: animations stall in background tabs and the window would stay visible.
      setTimeout(() => setLeaving(false), 280 * animScale);
    }
    wasFront.current = front;
  }, [front, recents, home, animScale]);

  const pointer = useRef<{ x: number; y: number; scroll: number; mode?: "x" | "y" } | null>(null);
  const width = () => ref.current?.offsetWidth ?? 360;
  const onPointerDown = (event: PointerEvent) => {
    pointer.current = { x: event.clientX, y: event.clientY, scroll: useUi.getState().recentsScroll };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent) => {
    const start = pointer.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    start.mode ??= Math.hypot(dx, dy) > 8 ? (Math.abs(dx) > Math.abs(dy) ? "x" : "y") : undefined;
    if (start.mode === "x") useUi.setState({ recentsScroll: start.scroll + dx / (width() * CARD_STEP) });
    if (start.mode === "y") setDrag({ y: Math.min(0, dy), live: true });
  };
  const onPointerUp = (event: PointerEvent) => {
    const start = pointer.current;
    pointer.current = null;
    if (!start) return;
    if (!start.mode) return switchTo(task.id);
    if (start.mode === "x") return useUi.setState(({ recentsScroll }) => ({ recentsScroll: Math.round(recentsScroll) }));
    const dismissed = event.clientY - start.y < -(ref.current?.offsetHeight ?? 800) * 0.2;
    setDrag({ y: dismissed ? -(ref.current?.offsetHeight ?? 800) : 0, live: false });
    if (dismissed) setTimeout(() => killTask(task.id), 200 * animScale);
  };

  const root = task.activities[0];
  const app = getApp(root.app);
  const paused = useAppPaused(root.app);
  // Under the lock screen only a call or the quick-launched camera may be used.
  const covered = usePower(state => state.locked) && !task.activities.at(-1)?.intent.showWhenLocked;
  const floating = place === "popup" && !recents;
  const side = Math.max(-1, Math.min(1, scroll - index));
  const card = `perspective(90rem) translateX(${(scroll - index) * CARD_STEP * 100}%) translateY(calc(${CARD_LIFT}% + ${drag.y}px)) rotateY(${side * 7}deg) scale(${CARD_SCALE})`;
  let transform = recents ? card : focused && !floating ? BACK_PREVIEW : "none";
  if (lifting) transform = homeLift(homeDrag);
  // Everything the overview shows is a full-size card, whatever window the task lives in.
  const frame = frameOf(recents ? "full" : place, ratio, popup);
  const layer = floating ? 10 + useOs.getState().popups.findIndex(item => item.id === task.id) : front ? 2 : 1;
  let shape = "";
  if (recents || lifting) shape = "rounded-[1.875rem] shadow-2xl";
  else if (floating) shape = `rounded-[1.75rem] shadow-2xl ring-1 ${focused ? "ring-on-surface/25" : "ring-on-surface/10"}`;
  else if (place === "top" || place === "bottom") shape = "rounded-3xl";
  return (
    <div
      ref={ref}
      onPointerDownCapture={() => !recents && focusTask(task.id)}
      className={`pointer-events-auto absolute [contain:layout_style] ${drag.live || lifting || live || dividing ? "" : "anim"} ${front || recents || leaving ? "" : "invisible"}`}
      style={{ ...frame, transform, zIndex: layer }}
    >
      <div inert={!front || recents || covered} className={`absolute inset-0 flex flex-col overflow-hidden ${live || dividing ? "" : "anim"} ${shape}`} style={shape ? undefined : { borderRadius: "calc(var(--back, 0) * 2.5rem)" }}>
        {floating && popup && <PopupBar popup={popup} onLive={setLive} />}
        <div className="relative min-h-0 flex-1">
          {task.activities.map((activity, position) => (
            <ActivityView key={activity.id} activity={activity} task={task.id} top={position === task.activities.length - 1} />
          ))}
          {paused && app && <PausedNotice app={app} onClose={() => killTask(task.id)} />}
        </div>
        {floating && popup && <PopupGrip popup={popup} onLive={setLive} />}
      </div>
      {recents && (
        <>
          <div className="absolute inset-0 touch-none" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} />
          {app && <CardHead task={task} app={app} />}
        </>
      )}
    </div>
  );
}

/** The bar between split-screen apps: drag to share the space differently, tap to swap the apps. */
function SplitDivider({ ratio, onLive }: { ratio: number; onLive: (live: boolean) => void }) {
  const t = useT(S);
  const start = useRef<{ y: number; moved: boolean } | null>(null);
  const position = (event: PointerEvent) => {
    const { y, height } = toScreen(event.clientX, event.clientY);
    return y / height;
  };
  return (
    <button
      type="button"
      aria-label={`${t("resizeSplit")}, ${t("swapApps")}`}
      title={t("swapApps")}
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = { y: event.clientY, moved: false };
      }}
      onPointerMove={event => {
        if (!start.current || (!start.current.moved && Math.abs(event.clientY - start.current.y) < 6)) return;
        start.current.moved = true;
        onLive(true);
        resizeSplit(position(event));
      }}
      onPointerUp={event => {
        if (start.current?.moved) resizeSplit(position(event), true);
        else if (start.current) swapSplit();
        start.current = null;
        onLive(false);
      }}
      onPointerCancel={() => {
        start.current = null;
        onLive(false);
      }}
      className="pointer-events-auto absolute inset-x-0 z-[5] grid h-6 -translate-y-1/2 cursor-row-resize touch-none place-items-center"
      style={{ top: `${ratio * 100}%` }}
    >
      <span className="h-1 w-14 rounded-full bg-white" />
    </button>
  );
}

/** Lower half of a new split screen: tap the app that should fill it. */
function SplitPicker({ top }: { top: string }) {
  const t = useT(S);
  const lang = useLang();
  const apps = useInstalledApps().filter(app => app.id !== top).sort((a, b) => pick(a.name, undefined, lang).localeCompare(pick(b.name, undefined, lang), lang));
  return (
    <div className="enter-up pointer-events-auto absolute inset-x-0 bottom-0 z-[3] flex h-[calc(50%-0.25rem)] flex-col rounded-t-3xl bg-black/70 pt-4 text-white backdrop-blur-2xl" style={{ paddingBottom: "var(--inset-bottom)" }}>
      <p className="pb-3 text-center text-title font-semibold">{t("pickSecond")}</p>
      <div className="grid min-h-0 flex-1 grid-cols-4 content-start gap-y-4 overflow-y-auto px-2 pb-4">
        {apps.map(app => <AppIcon key={app.id} app={app} onWallpaper size={48} onClick={event => void launch(app.id, screenRect(event.currentTarget))} />)}
      </div>
    </div>
  );
}

export function Tasks() {
  const tasks = useOs(state => state.tasks);
  const split = useOs(state => (state.recents || !coversHome(state) ? null : state.split));
  const [dividing, setDividing] = useState(false);
  // Recents order: most recently used first, so index 0 sits in the centre.
  const order = useMemo(() => tasks.toSorted((a, b) => b.lastActive - a.lastActive).map(task => task.id), [tasks]);
  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      {split && <div className="absolute inset-0 bg-black" />}
      {tasks.map(task => (
        <TaskWindow key={task.id} task={task} index={order.indexOf(task.id)} dividing={dividing} />
      ))}
      {split && (split.bottom === null ? <SplitPicker top={tasks.find(task => task.id === split.top)?.activities[0].app ?? ""} /> : <SplitDivider ratio={split.ratio} onLive={setDividing} />)}
    </div>
  );
}
