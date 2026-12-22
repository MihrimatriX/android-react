import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { formatDate, formatTime, getApp, pick, useBackHandler, useLang, useNow, useT, type Permission } from "../kernel";
import { useNotifications } from "../kernel/notifications";
import { dispatch, useOs } from "../kernel/os";
import { APPROXIMATE } from "../kernel/permissions";
import { usePower } from "../kernel/power";
import { answer, useSystem } from "../kernel/system";
import { Avatar, Icon, Sheet, useDrag } from "../ui";
import { AppIcon } from "./AppIcon";
import { NotificationCard } from "./NotificationCard";
import { S } from "./strings";
import { useUi } from "./store";

/** Pops important notifications over apps; calls and alarms stay until handled. */
export function HeadsUp() {
  const { list, headsUp } = useNotifications(useShallow(state => ({ list: state.list, headsUp: state.headsUp })));
  const shade = useUi(state => state.shade);
  const locked = usePower(state => state.locked);
  const drag = useDrag({ axis: "y", onEnd: ({ dy }) => dy < -30 && useNotifications.setState({ headsUp: null }) });
  // The call screen itself replaces the banner once it is open.
  const inCall = useOs(state => state.tasks.find(task => task.id === state.foreground)?.activities.at(-1)?.intent.action === "IN_CALL");
  const takeover = list.find(item => item.fullScreen && !(item.fullScreen === "call" && inCall));
  const current = takeover ?? list.find(item => item.id === headsUp);
  if (!current || shade || locked) return null;
  return (
    <div {...drag} className="enter-down absolute inset-x-2 z-[65] rounded-[2.125rem] shadow-2xl" style={{ top: "calc(var(--inset-top) + 0.25rem)" }}>
      <NotificationCard key={current.id} notification={current} unfolded />
    </div>
  );
}

/** Incoming call / ringing alarm over the lock screen. */
export function FullScreenAlert() {
  const lang = useLang();
  const now = useNow();
  const alert = useNotifications(state => state.list.find(item => item.fullScreen));
  const locked = usePower(state => state.locked);
  if (!alert || !locked) return null;
  const actions = alert.actions ?? [];
  // The last action settles it: it answers the call, or switches the alarm off.
  const main = actions.at(-1);
  const other = actions.length > 1 ? actions[0] : undefined;
  if (alert.fullScreen === "alarm") {
    return (
      <div className="enter absolute inset-0 z-[80] flex flex-col items-center bg-black/55 px-8 pt-28 pb-16 text-white backdrop-blur-2xl">
        <Icon name="alarm" size={30} />
        <p className="mt-3 text-[5rem] leading-none font-light tracking-tight tabular-nums">{formatTime(now, lang)}</p>
        <p className="mt-3 text-title text-white/85">{formatDate(now, { weekday: "long", day: "numeric", month: "long" }, lang)}</p>
        <p className="mt-14 text-center text-headline font-medium">{alert.title}</p>
        {main && (
          <button type="button" aria-label={main.label} onClick={() => dispatch(main.intent)} className="ripple relative mt-auto grid size-22 place-items-center rounded-full bg-white/25 active:scale-105">
            <span className="absolute inset-0 animate-ping rounded-full bg-white/15 [animation-duration:2s]" />
            <Icon name="close" size={36} />
          </button>
        )}
        {main && <p className="mt-3 text-body text-white/80">{main.label}</p>}
        {other && <button type="button" onClick={() => dispatch(other.intent)} className="ripple mt-10 h-12 rounded-full bg-white/20 px-9 text-title-lg font-medium">{other.label}</button>}
      </div>
    );
  }
  const big = (action: typeof main, tone: string) =>
    action && (
      <button type="button" aria-label={action.label} onClick={() => dispatch(action.intent)} className={`ripple grid size-18 place-items-center rounded-full ${tone}`}>
        <Icon name={action.icon ?? "close"} filled size={34} />
      </button>
    );
  return (
    <div className="enter absolute inset-0 z-[80] flex flex-col items-center bg-[linear-gradient(165deg,#2b4a86,#1b4a5c_45%,#12352f_75%,#0b1a1c)] px-8 pt-24 pb-24 text-white">
      <p className="text-title text-white/80">{alert.text}</p>
      <p className="mt-2 text-center text-[2.25rem] leading-tight font-semibold">{alert.title}</p>
      <span className="mt-14 rounded-full ring-8 ring-white/10"><Avatar name={alert.title} size={132} /></span>
      <div className="mt-auto flex w-full justify-between px-4">
        {big(main, "bg-[#1fa84f]")}
        {big(other, "bg-[#e8383d]")}
      </div>
    </div>
  );
}

export function Toasts() {
  const toasts = useSystem(state => state.toasts);
  return (
    <div aria-live="polite" className="pointer-events-none absolute inset-x-0 z-[85] flex flex-col items-center gap-2 px-8" style={{ bottom: "calc(var(--inset-bottom) + 4rem)" }}>
      {toasts.map(item => (
        <p key={item.id} className="enter-up rounded-full bg-inverse-surface px-4 py-3 text-center text-body text-inverse-on-surface shadow-lg">
          {item.text}
        </p>
      ))}
    </div>
  );
}

const PERMISSION_ICONS: Record<Permission, string> = {
  camera: "photo_camera",
  microphone: "mic",
  location: "location_on",
  storage: "folder",
  notifications: "notifications",
};
const PERMISSION_TEXT: Record<Permission, keyof typeof S> = {
  camera: "camera",
  microphone: "microphone",
  location: "location",
  storage: "storage",
  notifications: "notificationsPermission",
};

/** The two accuracies of the location dialog: a pin on a street map and a wide circle. */
function AccuracyCard({ precise, selected, onSelect }: { precise: boolean; selected: boolean; onSelect: () => void }) {
  const t = useT(S);
  return (
    <button type="button" role="radio" aria-checked={selected} onClick={onSelect} className="flex flex-1 flex-col items-center gap-2 text-body font-medium">
      <span className={`relative grid h-28 w-full place-items-center overflow-hidden rounded-3xl border-2 bg-[#e6ecdf] ${selected ? "border-primary" : "border-transparent"}`}>
        <svg viewBox="0 0 140 112" className="absolute inset-0 size-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
          <path d="M-5 30 60 50 150 22M40-5 58 60 44 120M92-5 86 120M-5 88 150 78" stroke="#fff" strokeWidth={precise ? 9 : 4} fill="none" />
          <path d="M100 92q25-14 45-6v30h-60z" fill="#a9d3f0" />
          {!precise && <circle cx={70} cy={56} r={38} fill="#387aff" fillOpacity={0.22} stroke="#387aff" strokeWidth={2} />}
        </svg>
        {precise && <Icon name="location_on" filled size={40} className="relative text-[#387aff]" />}
      </span>
      <span className={selected ? "text-primary" : ""}>{t(precise ? "precise" : "approximate")}</span>
    </button>
  );
}

function PermissionDialog({ id, app: appId, permission, once }: { id: number; app: string; permission: Permission; once: boolean }) {
  const t = useT(S);
  const lang = useLang();
  const [precise, setPrecise] = useState(true);
  const app = getApp(appId);
  const suffix = permission === "location" && !precise ? APPROXIMATE : "";
  const choices: [string, keyof typeof S][] = once ? [["granted", "whileUsing"], ["once", "onlyThisTime"], ["denied", "deny"]] : [["granted", "allow"], ["denied", "deny"]];
  return (
    <div className="enter absolute inset-0 z-[70] flex items-end bg-black/45 px-3 pb-8">
      <div role="alertdialog" className="enter-up w-full rounded-4xl bg-surface-container p-6 pb-3 text-center text-on-surface">
        <Icon name={PERMISSION_ICONS[permission]} filled className="text-primary" size={30} />
        <p className="mt-3 mb-5 text-title-lg font-semibold">{t("permissionTitle", { app: app ? pick(app.name, undefined, lang) : appId, what: t(PERMISSION_TEXT[permission]) })}</p>
        {permission === "location" && (
          <div role="radiogroup" className="mb-4 flex gap-4">
            <AccuracyCard precise selected={precise} onSelect={() => setPrecise(true)} />
            <AccuracyCard precise={false} selected={!precise} onSelect={() => setPrecise(false)} />
          </div>
        )}
        <div className="flex flex-col divide-y divide-outline-variant">
          {choices.map(([value, label]) => (
            <button key={value} type="button" onClick={() => answer(id, value === "denied" ? value : value + suffix)} className="ripple h-13 w-full text-body-lg font-semibold">
              {t(label)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Kernel-requested dialogs: runtime permissions and the app chooser / share sheet. */
export function SystemDialogs() {
  const t = useT(S);
  const pending = useSystem(state => state.dialogs[0]);
  useBackHandler(() => pending && answer(pending.id, pending.dialog.kind === "permission" ? "denied" : null), !!pending);
  if (!pending) return null;
  const { dialog, id } = pending;
  if (dialog.kind === "permission") return <PermissionDialog key={id} id={id} app={dialog.app} permission={dialog.permission} once={dialog.once} />;
  return (
    <div className="absolute inset-0 z-[70]">
      <Sheet open onClose={() => answer(id, null)} title={t(dialog.share ? "shareVia" : "openWith")}>
        {dialog.share?.text && <p className="mx-6 mb-3 line-clamp-3 rounded-2xl bg-surface-high p-3 text-body text-on-surface-variant">{dialog.share.text}</p>}
        <div className="grid grid-cols-4 gap-y-5 px-3 pb-6">
          {dialog.apps.flatMap(appId => getApp(appId) ?? []).map(app => (
            <AppIcon key={app.id} app={app} size={52} onClick={() => answer(id, app.id)} />
          ))}
        </div>
      </Sheet>
    </div>
  );
}
