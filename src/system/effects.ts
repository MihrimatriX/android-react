import { useEffect, type RefObject } from "react";
import { feedback } from "../kernel/device";
import { pick } from "../kernel/i18n";
import { back, launch, startActivity } from "../kernel/os";
import { lockNow, power, usePower, userActivity, wake } from "../kernel/power";
import { getSettings } from "../kernel/settings";
import { toast } from "../kernel/system";
import { followRotation, mirrorNotifications } from "./link";
import { takeScreenshot } from "./screenshot";
import { S } from "./strings";
import { setShade, toScreen, useUi } from "./store";
import { stepVolume } from "./VolumePanel";

/*
 * Hardware buttons. Actions fire on release, so keys pressed together are told apart from single ones:
 * side key = screen, held = Bixby or power menu, twice = camera; with volume down = screenshot, held = quick lock; with volume up = power menu.
 */
type Button = "power" | "up" | "down";
const held = new Set<Button>();
/** Set once a press has done its job, so releasing the keys does nothing more. */
let spent = false;
/** Side key and volume down are held together: a screenshot if released soon, otherwise a quick lock. */
let capture = false;
let longPress: ReturnType<typeof setTimeout> | undefined;
let lastSidePress = 0;
const HOLD_MS = 650;
const DOUBLE_MS = 400;

function openPowerMenu(): void {
  wake();
  useUi.setState({ powerMenu: true });
}

/** Locks at once and shows the lock screen, so nobody else gets further than that. */
function quickLock(): void {
  const { kind } = getSettings().lock;
  setShade(0);
  lockNow();
  wake();
  if (kind === "pin" || kind === "pattern") toast(pick(S.quickLock));
}

function onHold(): void {
  if (spent || usePower.getState().phase !== "ready") return;
  spent = true;
  feedback("tick", "medium");
  if (capture) return quickLock();
  // Bixby would open behind a lock screen, so a locked phone gets the power menu.
  if (getSettings().sideHold === "power" || usePower.getState().locked) return openPowerMenu();
  wake();
  setShade(0);
  void launch("bixby");
}

function pressButton(button: Button): void {
  held.add(button);
  clearTimeout(longPress);
  if (!held.has("power") || spent) return;
  if (held.has("up")) {
    spent = true;
    return openPowerMenu();
  }
  capture = held.has("down");
  longPress = setTimeout(onHold, HOLD_MS);
}

function pressSideKey(): void {
  const twice = Date.now() - lastSidePress < DOUBLE_MS;
  lastSidePress = Date.now();
  const { phase, locked } = usePower.getState();
  if (!twice || phase !== "ready" || getSettings().sideDouble !== "camera") return power();
  wake();
  setShade(0);
  void startActivity({ app: "camera", action: "MAIN", showWhenLocked: locked });
}

function releaseButton(button: Button): void {
  if (!held.delete(button)) return;
  clearTimeout(longPress);
  const wasSpent = spent;
  if (capture && !spent) void takeScreenshot();
  spent = (wasSpent || capture) && held.size > 0;
  if (wasSpent || capture) return void (capture = false);
  userActivity();
  if (button === "power") pressSideKey();
  else stepVolume(button === "up" ? 1 : -1);
}

/** Pointer handlers for an on-screen hardware key, pressed and released like the real ones so the screenshot chord still works. */
export const hold = (button: Button) => ({
  onPointerDown: () => pressButton(button),
  onPointerUp: () => releaseButton(button),
  onPointerLeave: () => releaseButton(button),
});

const KEYS: Record<string, Button> = { F7: "power", F8: "down", F9: "up" };

function ripple(host: Element, event: PointerEvent): void {
  const box = host.getBoundingClientRect();
  const size = Math.hypot(box.width, box.height) * 2;
  const wave = document.createElement("span");
  wave.className = "ripple-wave";
  Object.assign(wave.style, { width: `${size}px`, height: `${size}px`, left: `${event.clientX - box.left - size / 2}px`, top: `${event.clientY - box.top - size / 2}px` });
  host.appendChild(wave);
  wave.addEventListener("animationend", () => wave.remove());
}

function showTap(screen: Element, event: PointerEvent): void {
  const { x, y } = toScreen(event.clientX, event.clientY);
  const dot = document.createElement("span");
  Object.assign(dot.style, {
    position: "absolute", zIndex: "220", width: "40px", height: "40px", borderRadius: "50%", pointerEvents: "none",
    background: "rgb(255 255 255 / 0.5)", border: "2px solid rgb(0 0 0 / 0.3)",
    left: `${x - 20}px`, top: `${y - 20}px`, animation: "tap 400ms ease-out forwards",
  });
  screen.appendChild(dot);
  dot.addEventListener("animationend", () => dot.remove());
}

/** One place for touch-wide behaviour: ripples, "show taps", click sound + haptic, and hardware keys. */
export function useSystemEffects(screen: RefObject<HTMLDivElement | null>): void {
  useEffect(mirrorNotifications, []);
  useEffect(followRotation, []);
  useEffect(() => {
    const element = screen.current;
    if (!element) return;
    const onPointerDown = (event: PointerEvent) => {
      userActivity();
      const host = (event.target as Element).closest(".ripple");
      if (host) ripple(host, event);
      if (getSettings().showTaps) showTap(element, event);
    };
    const onClick = (event: MouseEvent) => {
      const target = (event.target as Element).closest("button, [role=button], [role=switch], [role=tab], a");
      if (target && !target.closest("[data-no-feedback]")) feedback("click");
    };
    const onKeyDown = (event: KeyboardEvent) => {
      userActivity();
      if (KEYS[event.key]) {
        event.preventDefault();
        if (!event.repeat) pressButton(KEYS[event.key]);
      } else if (event.key === "Escape") back();
    };
    const onKeyUp = (event: KeyboardEvent) => KEYS[event.key] && releaseButton(KEYS[event.key]);
    element.addEventListener("pointerdown", onPointerDown, true);
    element.addEventListener("click", onClick, true);
    addEventListener("keydown", onKeyDown);
    addEventListener("keyup", onKeyUp);
    return () => {
      element.removeEventListener("pointerdown", onPointerDown, true);
      element.removeEventListener("click", onClick, true);
      removeEventListener("keydown", onKeyDown);
      removeEventListener("keyup", onKeyUp);
    };
  }, [screen]);
}
