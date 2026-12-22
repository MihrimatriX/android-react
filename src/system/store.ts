import { create } from "zustand";
import { getSettings } from "../kernel/settings";

/** System UI state shared between the status bar, launcher, gestures and overlays. */
export const useUi = create(() => ({
  /** 0 closed, 1 notifications, 2 quick panel. */
  shade: 0 as 0 | 1 | 2,
  /** The panel a pull in progress is bringing down. */
  shadeSide: 1 as 1 | 2,
  powerMenu: false,
  /** One-handed mode: the whole screen shrinks into a bottom corner. */
  oneHanded: false,
  /** Finger distance in px while the closed shade is being pulled down; null when no pull is in progress. */
  shadeDrag: null as number | null,
  /** Finger lift in px (≤ 0) while the home gesture is in progress; null otherwise. */
  homeDrag: null as number | null,
  drawer: false,
  /** A folder covers the home screen. */
  folder: false,
  /** The drawer was opened from the search bar, so its field takes the focus. */
  finderFocus: false,
  /** The edge panel is pulled out. */
  edge: false,
  /** Counts home presses made on the home screen: the launcher then closes folders and returns to its first page. */
  homeSignal: 0,
  /** Time the volume panel was last poked; 0 hides it. */
  volumeAt: 0,
  keyboardHeight: 0,
  recentsScroll: 0,
  /** Home page index, for the wallpaper's parallax. */
  homePage: 0,
  /** Screenshot flash trigger. */
  flashAt: 0,
}));

export const setShade = (shade: 0 | 1 | 2) => useUi.setState(shade ? { shade, shadeSide: shade } : { shade });

/** One UI: with separate panels, a pull that starts on the right brings the quick panel, elsewhere notifications. */
export function aimShade(clientX: number): void {
  const { x, width } = toScreen(clientX, 0);
  useUi.setState({ shadeSide: getSettings().panels === "separate" && x > width * 0.6 ? 2 : 1 });
}

export const pullShade = (dy: number) => useUi.setState({ shadeDrag: Math.max(0, Math.round(dy)) });

/** A long pull or a downward fling opens the panel; opened together, a very long pull expands the quick panel. */
export function releaseShade(dy: number, velocity: number) {
  const open = dy > 64 || velocity > 0.4;
  const together = getSettings().panels === "together";
  useUi.setState(state => ({ shadeDrag: null, shade: open ? (together && dy > 280 ? 2 : state.shadeSide) : 0 }));
}

/** The screen's box and its scale: one-handed mode shrinks the screen, layout pixels inside it stay the same. */
function screenBox(screen = document.querySelector<HTMLElement>(".screen")) {
  const box = screen?.getBoundingClientRect() ?? { left: 0, top: 0, width: 412, height: 892 };
  const scale = screen?.offsetWidth ? box.width / screen.offsetWidth : 1;
  return { left: box.left, top: box.top, width: box.width / scale, height: box.height / scale, scale };
}

/** Position of an element relative to the phone screen, for launch animations. */
export function screenRect(element: Element) {
  const box = element.getBoundingClientRect();
  const { left, top, scale } = screenBox(element.closest<HTMLElement>(".screen"));
  return { x: (box.left - left) / scale, y: (box.top - top) / scale, width: box.width / scale, height: box.height / scale };
}

/** Converts viewport coordinates to phone-screen coordinates. */
export function toScreen(clientX: number, clientY: number) {
  const { left, top, width, height, scale } = screenBox();
  return { x: (clientX - left) / scale, y: (clientY - top) / scale, width, height };
}

/** Where a new pop-up window opens: centred, a little above the middle. */
export function popupRect() {
  const { width, height } = screenBox();
  return { x: Math.round(width * 0.1), y: Math.round(height * 0.16), width: Math.round(width * 0.8), height: Math.round(height * 0.62) };
}
