import { useState, type MouseEvent } from "react";
import { formatTime, getApp, pick, useLang, useSettings, useT, type Notification, type NotificationAction } from "../kernel";
import { cancel } from "../kernel/notifications";
import { dispatch } from "../kernel/os";
import { usePower } from "../kernel/power";
import { AppGlyph, Icon, IconButton, useDrag } from "../ui";
import { S } from "./strings";
import { setShade } from "./store";

/** Tapping a notification opens its intent and, unless it is ongoing, dismisses it (autoCancel). */
export function openNotification(notification: Notification): void {
  if (!notification.ongoing && !notification.media && !notification.fullScreen) cancel(notification.id);
  setShade(0);
  if (notification.intent) dispatch(notification.intent);
}

function runAction(action: NotificationAction, reply?: string): void {
  dispatch({ ...action.intent, extras: { ...action.intent.extras, reply } });
}

/** One UI 8 notification: one translucent pill per message, whose chevron unfolds the whole text and the actions. */
export function NotificationCard({ notification, onOpen = openNotification, more = 0, onExpand, unfolded }: {
  notification: Notification;
  onOpen?: (notification: Notification) => void;
  /** How many further notifications of the same app this card stands for. */
  more?: number;
  onExpand?: () => void;
  unfolded?: boolean;
}) {
  const t = useT(S);
  const lang = useLang();
  // Inline actions that type text need an unlock only behind a secure (PIN/pattern) lock.
  const locked = usePower(state => state.locked);
  const secure = useSettings(state => state.lock.kind === "pin" || state.lock.kind === "pattern");
  const secureLocked = locked && secure;
  const [offset, setOffset] = useState(0);
  const [replying, setReplying] = useState<NotificationAction | null>(null);
  const [text, setText] = useState("");
  const app = getApp(notification.app);
  const sticky = !!notification.ongoing || !!notification.fullScreen;
  // Calls, timers and players are only useful with their buttons in sight.
  const [open, setOpen] = useState(unfolded || sticky || !!notification.media);
  const drag = useDrag({
    axis: "x",
    onMove: ({ dx }) => !sticky && setOffset(dx),
    onEnd: ({ dx, vx }) => {
      // TODO(human): sticky (ongoing / fullScreen) notifications must never be dismissed by a swipe or fling.
      const dismissed = Math.abs(dx) > 120 || Math.abs(vx) > 0.7;
      setOffset(dismissed ? Math.sign(dx) * 480 : 0);
      if (dismissed) setTimeout(() => cancel(notification.id), 160);
    },
  });
  const stop = (handler: () => void) => (event: MouseEvent) => {
    event.stopPropagation();
    handler();
  };
  const send = () => {
    if (replying && text.trim()) runAction(replying, text.trim());
    setReplying(null);
    setText("");
  };
  const actions = notification.actions ?? [];

  return (
    <article
      {...drag}
      aria-label={notification.title}
      onClick={() => onOpen(notification)}
      className={`touch-pan-y cursor-pointer rounded-[2.125rem] bg-surface-container/72 px-3.5 py-3 text-on-surface ring-1 ring-white/15 backdrop-blur-2xl ring-inset dark:bg-[#3a3a48]/72 ${offset ? "" : "anim"}`}
      style={{ transform: `translateX(${offset}px)`, opacity: 1 - Math.min(1, Math.abs(offset) / 400) }}
    >
      <div className="flex min-h-13 items-center gap-3.5">
        {app ? (
          <AppGlyph app={app} size={44} />
        ) : (
          <span className="squircle grid size-11 shrink-0 place-items-center bg-[#2f6bf0] text-white">
            <Icon name={notification.icon ?? "notifications"} filled size={24} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          {open && <p className="truncate text-body-sm text-on-surface/65">{app ? pick(app.name, undefined, lang) : t("system")}</p>}
          <p className="flex items-baseline gap-2">
            <span className="truncate text-title-sm font-semibold">{notification.title}</span>
            <span className="shrink-0 text-[0.6875rem] text-on-surface/60 tabular-nums">{formatTime(notification.time, lang)}</span>
          </p>
          {notification.text && <p className={`text-body text-on-surface/85 ${open ? "line-clamp-6" : "truncate"}`}>{open ? notification.text : notification.text.split("\n").at(-1)}</p>}
          {notification.progress !== undefined && (
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-on-surface/15">
              <div className="anim h-full bg-primary" style={{ width: `${notification.progress * 100}%` }} />
            </div>
          )}
        </div>
        {notification.image && !open && <img src={notification.image} alt="" className="size-10 shrink-0 rounded-lg object-cover" />}
        <button
          type="button"
          aria-label={t(open ? "showLess" : "showAll")}
          aria-expanded={open}
          onClick={stop(onExpand ?? (() => setOpen(!open)))}
          className={`flex h-9 shrink-0 items-center justify-center rounded-full text-on-surface/75 ${more ? "gap-0.5 bg-on-surface/10 pr-1.5 pl-2.5 text-label-sm" : "w-7"} ${open ? "self-start" : ""}`}
        >
          {more > 0 && more + 1}
          <Icon name={open ? "expand_less" : "expand_more"} size={20} />
        </button>
      </div>
      {open && notification.image && <img src={notification.image} alt="" className="mt-2 max-h-44 w-full rounded-2xl object-cover" />}
      {open && notification.media && (
        <div className="mt-1 flex justify-center gap-6">
          {actions.map(action => <IconButton key={action.label} icon={action.icon ?? "play_arrow"} label={action.label} size={48} className="*:[--icon-fill:1]" onClick={stop(() => runAction(action))} />)}
        </div>
      )}
      {open && !notification.media && replying && (
        <div className="mt-3 flex items-center gap-2" onClick={event => event.stopPropagation()}>
          <input
            autoFocus
            value={text}
            aria-label={t("reply")}
            placeholder={t("reply")}
            onChange={event => setText(event.target.value)}
            onKeyDown={event => event.key === "Enter" && send()}
            className="h-10 min-w-0 flex-1 rounded-full bg-on-surface/8 px-4 text-body outline-none"
          />
          <IconButton icon="send" label={t("send")} variant="filled" onClick={send} />
        </div>
      )}
      {open && actions.some(action => action.tone) && (
        <div className="mt-3 flex gap-2.5 pb-1">
          {actions.map(action => (
            <button key={action.label} type="button" onClick={stop(() => runAction(action))} className={`ripple flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-label font-semibold text-white ${action.tone === "accept" ? "bg-[#1fa84f]" : "bg-[#e8383d]"}`}>
              <Icon name={action.icon ?? "call"} filled size={22} />
              {action.label}
            </button>
          ))}
        </div>
      )}
      {open && !notification.media && !replying && actions.length > 0 && !actions.some(action => action.tone) && (
        <div className="mt-1 flex flex-wrap gap-1 pl-12">
          {actions.map(action => (
            <button
              key={action.label}
              type="button"
              disabled={secureLocked && !!action.reply}
              onClick={stop(() => (action.reply ? setReplying(action) : runAction(action)))}
              className="ripple h-9 rounded-full px-3 text-label font-semibold disabled:opacity-40"
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </article>
  );
}
