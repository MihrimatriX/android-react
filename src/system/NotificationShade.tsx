import { useEffect, useState, type CSSProperties } from "react";
import { formatDate, formatTime, useBackHandler, useLang, useNow, useSettings, useT } from "../kernel";
import { clearAll, groupNotifications, useNotifications, type NotificationGroup } from "../kernel/notifications";
import { coversHome, useOs } from "../kernel/os";
import { usePower } from "../kernel/power";
import { Icon, useDrag } from "../ui";
import { NotificationCard } from "./NotificationCard";
import { CompactTiles, PanelHeader, QuickPanel } from "./QuickSettings";
import { S } from "./strings";
import { setShade, useUi } from "./store";
import { openSettings } from "./tiles";

/** Notifications of one app: a single card, or a stack that opens into separate cards. */
function Group({ group }: { group: NotificationGroup }) {
  const t = useT(S);
  const [open, setOpen] = useState(false);
  const more = group.items.length - 1;
  if (!more) return <NotificationCard notification={group.items[0]} />;
  if (!open) return <NotificationCard notification={group.items[0]} more={more} onExpand={() => setOpen(true)} />;
  return (
    <div className="flex flex-col gap-2">
      {group.items.map(notification => <NotificationCard key={notification.id} notification={notification} />)}
      <button type="button" onClick={() => setOpen(false)} className="ripple mx-auto flex h-8 items-center gap-1 rounded-full bg-black/30 px-4 text-label-sm font-semibold"><Icon name="expand_less" size={18} />{t("showLess")}</button>
    </div>
  );
}

function Notifications() {
  const t = useT(S);
  const list = useNotifications(state => state.list);
  const groups = groupNotifications(list);
  const clearable = list.some(item => !item.ongoing && !item.media && !item.fullScreen);
  const pill = "ripple h-10 rounded-full bg-black/30 px-5 text-label font-medium";
  return (
    <>
      {groups.length === 0 ? <p className="grid flex-1 place-items-center text-title text-white/85">{t("noNotifications")}</p> : (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3">
          {groups.map((group, index) => (
            <div key={group.key} className="rise shrink-0" style={{ "--i": index } as CSSProperties}>
              <Group group={group} />
            </div>
          ))}
        </div>
      )}
      <div className="flex justify-between px-3.5 pt-3">
        <button type="button" className={pill} onClick={() => openSettings("notifications")}>{t("notificationSettings")}</button>
        {clearable && <button type="button" className={pill} onClick={clearAll}>{t("clear")}</button>}
      </div>
    </>
  );
}

/**
 * One UI's two panels on one layer: level 1 shows notifications, level 2 the quick panel.
 * "Separate" panels open by the side the pull starts on and swap with a sideways swipe;
 * "together" shows a few buttons above the notifications and expands downwards.
 */
export function Shade() {
  const lang = useLang();
  const now = useNow();
  const { shade, shadeDrag, shadeSide } = useUi();
  const separate = useSettings(state => state.panels === "separate");
  const overApp = useOs(coversHome);
  const locked = usePower(state => state.locked);
  const [editing, setEditing] = useState(false);
  const [pull, setPull] = useState(0);
  useBackHandler(() => (editing ? setEditing(false) : setShade(0)), shade > 0);
  useEffect(() => {
    if (!shade) setEditing(false);
  }, [shade]);

  const swap = useDrag({
    axis: "x",
    onEnd: ({ dx }) => separate && !editing && Math.abs(dx) > 50 && setShade(dx < 0 ? 2 : 1),
  });
  const header = useDrag({
    onMove: ({ dx, dy }) => setPull(Math.abs(dy) > Math.abs(dx) ? Math.min(0, dy) : 0),
    onEnd: ({ dx, dy }) => {
      setPull(0);
      if (Math.abs(dx) > Math.abs(dy)) {
        if (separate && Math.abs(dx) > 50) setShade(dx < 0 ? 2 : 1);
      } else if (dy > 40 && !separate) setShade(2);
      else if (dy < -40) setShade(shade === 2 && !separate ? 1 : 0);
    },
  });
  const collapse = useDrag({
    axis: "y",
    onMove: ({ dy }) => setPull(Math.min(0, dy)),
    onEnd: ({ dy }) => {
      setPull(0);
      if (dy < -40) setShade(0);
    },
  });

  // Closed, the shade waits just above the screen, so opening, closing and the finger all move the same layer.
  const level = shade || shadeSide;
  const live = shadeDrag !== null || pull !== 0;
  let offset = "0px";
  if (shadeDrag !== null) offset = `min(0px, calc(${shadeDrag}px - 100%))`;
  else if (!shade) offset = "-100%";
  else if (pull < 0) offset = `${pull}px`;
  return (
    <div
      inert={!shade}
      // White on blurred glass over the wallpaper; a bright app underneath needs a darker glass to stay readable.
      className={`absolute inset-0 z-50 flex flex-col text-white backdrop-blur-[2.75rem] backdrop-saturate-150 ${overApp && !locked ? "bg-black/55" : "bg-black/18"} ${live ? "" : "anim"}`}
      style={{ paddingTop: "calc(var(--inset-top) + 1.375rem)", transform: `translateY(${offset})` }}
    >
      <div {...header} className={`flex h-15 shrink-0 touch-none items-center pr-4 pl-7 ${editing ? "pl-4!" : ""}`}>
        {!(level === 2 && (separate || editing)) && (
          <p className="flex min-w-0 flex-1 items-baseline gap-1.5">
            <span className="text-headline-sm font-bold tabular-nums">{formatTime(now, lang)}</span>
            <span className="truncate text-title font-medium">{formatDate(now, { weekday: "short", day: "numeric", month: "long" }, lang)}</span>
          </p>
        )}
        {level === 2 && <PanelHeader editing={editing} onEdit={setEditing} />}
      </div>
      {level === 1 ? (
        <div {...swap} className="flex min-h-0 flex-1 touch-pan-y flex-col">
          {!separate && <div className="px-3 pb-2.5"><CompactTiles /></div>}
          <Notifications />
        </div>
      ) : (
        <div className="enter min-h-0 flex-1 overflow-y-auto px-5.5"><QuickPanel editing={editing} /></div>
      )}
      <div {...collapse} className="mt-auto flex h-8 shrink-0 touch-none items-end justify-center pb-1.5">
        <span className="h-[3px] w-35 rounded-full bg-white/55" />
      </div>
    </div>
  );
}
