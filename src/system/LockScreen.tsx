import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { useShallow } from "zustand/react/shallow";
import { feedback, hashSecret, isLightWallpaper, useNow, useSettings, useT, wallpaperCss, type Notification } from "../kernel";
import { groupNotifications, useNotifications } from "../kernel/notifications";
import { foregroundTask, launch, useOs } from "../kernel/os";
import { screenOff, unlock, usePower } from "../kernel/power";
import { Icon, IconButton, LockClock, PatternPad, PinPad, useDrag } from "../ui";
import { NotificationCard, openNotification } from "./NotificationCard";
import { NowArea } from "./NowBar";
import { S } from "./strings";

/**
 * How long input stays blocked after the n-th consecutive wrong PIN/pattern (0 = no wait).
 * Today: 30 s after every fifth miss, which never gets stricter for a determined guesser.
 */
function lockoutDelay(failures: number): number {
  // TODO(human): design an escalating policy here.
  return failures % 5 === 0 ? 30000 : 0;
}


export function LockScreen() {
  const t = useT(S);
  const now = useNow("second");
  const locked = usePower(state => state.locked);
  const overLock = useOs(state => !state.recents && !!foregroundTask()?.activities.at(-1)?.intent.showWhenLocked && state.foreground !== null);
  const { lock, lockNotifications, wallpaper, clockStyle, doubleTapSleep } = useSettings(useShallow(state => ({ lock: state.lock, lockNotifications: state.lockNotifications, wallpaper: state.wallpaper, clockStyle: state.clockStyle, doubleTapSleep: state.doubleTapSleep })));
  const lastTap = useRef(0);
  const notifications = useNotifications(state => state.list);
  const [stage, setStage] = useState<"glance" | "auth">("glance");
  /** Finger distance from where the swipe began; One UI unlocks with a swipe in any direction. */
  const [swipe, setSwipe] = useState(0);
  const [pin, setPin] = useState("");
  const [failures, setFailures] = useState(0);
  const [blockedUntil, setBlockedUntil] = useState(0);
  const [error, setError] = useState(false);
  const [pending, setPending] = useState<(() => void) | null>(null);

  useEffect(() => {
    if (!locked) return;
    setStage("glance");
    setPin("");
    setPending(null);
  }, [locked]);

  const done = () => {
    unlock();
    setFailures(0);
    pending?.();
  };
  const proceed = () => (lock.kind === "pin" || lock.kind === "pattern" ? setStage("auth") : done());
  const drag = useDrag({
    onMove: ({ dx, dy }) => setSwipe(Math.hypot(dx, dy)),
    onEnd: ({ dx, dy, vx, vy }) => {
      setSwipe(0);
      if (Math.hypot(dx, dy) > 120 || Math.hypot(vx, vy) > 0.8) proceed();
    },
  });

  const blocked = blockedUntil > now;
  const verify = async (secret: string) => {
    if (blocked) return;
    if ((await hashSecret(secret)) === lock.hash) return done();
    feedback("error", "heavy");
    setError(true);
    setPin("");
    setTimeout(() => setError(false), 900);
    const next = failures + 1;
    setFailures(next);
    const delay = lockoutDelay(next);
    if (delay > 0) setBlockedUntil(Date.now() + delay);
  };
  const after = (action: () => void) => {
    setPending(() => action);
    proceed();
  };
  const openAfterUnlock = (notification: Notification) => after(() => openNotification(notification));
  const onTap = (event: MouseEvent) => {
    if (!doubleTapSleep || (event.target as Element).closest("button, article, section")) return;
    if (Date.now() - lastTap.current < 320) screenOff();
    lastTap.current = Date.now();
  };

  const prompt = () => {
    if (blocked) return t("tryAgainIn", { seconds: Math.ceil((blockedUntil - now) / 1000) });
    if (error) return t("wrong");
    return t(lock.kind === "pin" ? "enterPin" : "drawPattern");
  };

  if (!locked || overLock) return null;
  const pale = isLightWallpaper(wallpaper);
  // The media session lives in the Now bar, so it does not also take a card.
  const groups = lockNotifications ? groupNotifications(notifications).filter(group => !group.items[0].media).slice(0, 4) : [];
  const shortcut = (icon: string, label: string, app: string) => (
    <IconButton
      icon={icon}
      label={label}
      size={52}
      className="bg-[#17181d]/60 backdrop-blur-xl"
      onClick={() => after(() => void launch(app))}
    />
  );
  return (
    <div className="enter absolute inset-0 z-40 flex flex-col text-white" style={{ paddingTop: "var(--inset-top)", background: `${pale && stage === "glance" ? "" : "linear-gradient(rgb(0 0 0 / 0.12), rgb(0 0 0 / 0.22)), "}${wallpaperCss(wallpaper)}` }}>
      {stage === "glance" ? (
        <div {...drag} onClick={onTap} className="flex flex-1 touch-none flex-col" style={{ transform: `scale(${1 + Math.min(swipe, 300) / 2500})`, opacity: 1 - Math.min(swipe, 300) / 380 }}>
          <div className={`flex flex-col items-center gap-3 pt-12 ${pale ? "text-[#2b2723]" : "[text-shadow:0_1px_8px_rgb(0_0_0/0.18)]"}`}>
            <Icon name={lock.kind === "swipe" ? "lock_open" : "lock"} filled size={20} />
            <LockClock face={clockStyle} now={now} scale={groups.length > 2 ? 4.25 : 5.75} />
          </div>
          <div className="mt-6 flex flex-1 flex-col gap-2 overflow-hidden px-3">
            {groups.map((group, index) => (
              <div key={group.key} className="rise" style={{ "--i": index } as CSSProperties}>
                <NotificationCard notification={group.items[0]} onOpen={openAfterUnlock} />
              </div>
            ))}
          </div>
          <p className={`animate-[nudge_2.4s_ease-in-out_infinite] pb-4 text-center text-body font-medium ${pale ? "text-[#2b2723]/85" : "text-white/85"}`}>{t("swipeToUnlock")}</p>
          <NowArea
            hidden={groups.flatMap(group => group.items.map(item => item.id))}
            onOpen={openAfterUnlock}
            onBrief={() => after(() => void launch("brief"))}
            shortcuts={[shortcut("call", t("phoneShortcut"), "phone"), shortcut("photo_camera", t("cameraShortcut"), "camera")]}
          />
        </div>
      ) : (
        <div className="enter flex flex-1 flex-col items-center justify-end gap-8 bg-black/25 pb-16 backdrop-blur-2xl">
          <p className={`text-title-lg ${error ? "text-red-300" : ""}`}>
            {prompt()}
          </p>
          <div className={blocked ? "pointer-events-none opacity-30" : ""}>
            {lock.kind === "pin" ? (
              <PinPad value={pin} onChange={setPin} onSubmit={() => void verify(pin)} labels={{ delete: t("deleteKey"), enter: t("enter") }} />
            ) : (
              <PatternPad error={error} onComplete={pattern => void verify(pattern)} />
            )}
          </div>
          <button type="button" className="ripple rounded-full px-4 py-2 text-label" onClick={() => setStage("glance")}>
            {t("back")}
          </button>
        </div>
      )}
    </div>
  );
}
