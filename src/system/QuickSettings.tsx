import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useSettings, useT } from "../kernel";
import { useNotifications } from "../kernel/notifications";
import { dispatch, startActivity } from "../kernel/os";
import { Icon, IconButton, Slider, useDrag } from "../ui";
import { S } from "./strings";
import { setShade, useUi } from "./store";
import { openSettings, TILES, useTile } from "./tiles";
import { setVolume } from "./VolumePanel";

/** Glass of the panel's cards, and the round buttons on it: white with a dark symbol when on, darker glass when off. */
const GLASS = "bg-[#24243a]/30 ring-1 ring-inset ring-white/6";
const tone = (active: boolean) => (active ? "bg-[#fbfbfb] text-[#3a3a3e]" : "bg-black/28 text-white/65");

/** Moves `id` next to the item under the finger: after it when moving towards the end, before it otherwise. */
function reorder(list: string[], id: string, target: string): string[] {
  const from = list.indexOf(id);
  const to = list.indexOf(target);
  if (from < 0 || to < 0 || from === to) return list;
  const rest = list.filter(item => item !== id);
  rest.splice(to, 0, id);
  return rest;
}

/** Pointer drag that reorders the elements marked with `data-tile` as the finger passes over them. */
function useReorder(move: (id: string, target: string) => void) {
  const [dragging, setDragging] = useState<string | null>(null);
  const latest = useRef(move);
  useEffect(() => {
    latest.current = move;
  });
  useEffect(() => {
    if (!dragging) return;
    let last: string | undefined;
    const onMove = (event: globalThis.PointerEvent) => {
      const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-tile]")?.dataset.tile;
      if (target === last) return;
      last = target;
      if (target && target !== dragging) latest.current(dragging, target);
    };
    const onUp = () => setDragging(null);
    addEventListener("pointermove", onMove);
    addEventListener("pointerup", onUp);
    addEventListener("pointercancel", onUp);
    return () => {
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", onUp);
      removeEventListener("pointercancel", onUp);
    };
  }, [dragging]);
  const start = (id: string) => (event: PointerEvent) => {
    (event.target as Element).releasePointerCapture?.(event.pointerId);
    setDragging(id);
  };
  return { dragging, start };
}

function RoundButton({ id, size = 52, inert }: { id: string; size?: number; inert?: boolean }) {
  const tile = useTile(id);
  if (!tile) return null;
  return (
    <button
      type="button"
      title={tile.label}
      aria-label={tile.label}
      aria-pressed={tile.active}
      tabIndex={inert ? -1 : 0}
      onClick={inert ? undefined : tile.toggle}
      {...(inert ? {} : tile.press)}
      style={{ width: `${size / 16}rem`, height: `${size / 16}rem` }}
      className={`ripple anim grid shrink-0 place-items-center rounded-full active:scale-90 ${tone(tile.active)}`}
    >
      <Icon name={tile.icon} filled size={size * 0.48} />
    </button>
  );
}

/** Wide button with a name. `plain` ones open something instead of switching it, so their icon has no circle. */
function Pill({ id, plain }: { id: string; plain?: boolean }) {
  const tile = useTile(id);
  if (!tile) return null;
  return (
    <div className={`flex h-18 min-w-0 items-center gap-1.5 rounded-full pr-4 pl-3 ${GLASS}`}>
      {plain ? <span className="grid h-13 w-11 shrink-0 place-items-center"><Icon name={tile.icon} filled size={26} /></span> : <RoundButton id={id} />}
      <button type="button" onClick={tile.toggle} {...tile.press} className="min-w-0 flex-1 text-left">
        <span className="line-clamp-2 text-label leading-[1.05rem] font-semibold text-white/85">{tile.label}</span>
        {tile.status && <span className="block truncate text-[0.6875rem] leading-4 text-white/70">{tile.status}</span>}
      </button>
    </div>
  );
}

const Pair = ({ children }: { children: ReactNode }) => <div className="grid shrink-0 grid-cols-2 gap-2.5">{children}</div>;

/** Two rows of round buttons; pulling (or tapping) the handle brings the others. */
function ButtonCard() {
  const t = useT(S);
  const tiles = useSettings(state => state.quickButtons).filter(id => TILES[id]);
  const [open, setOpen] = useState(false);
  const handle = useDrag({ axis: "y", onEnd: ({ dy }) => Math.abs(dy) > 12 && setOpen(dy > 0) });
  const shown = open ? tiles : tiles.slice(0, 8);
  return (
    <div className={`relative shrink-0 overflow-hidden rounded-[2.25rem] px-2 pt-5.5 pb-5 ${GLASS}`}>
      <div className="grid grid-cols-4 justify-items-center gap-y-3">
        {shown.map(id => open ? <Labelled key={id} id={id} /> : <RoundButton key={id} id={id} />)}
      </div>
      {tiles.length > 8 && (
        <button type="button" aria-label={t(open ? "showLess" : "showAll")} aria-expanded={open} {...handle} onClick={() => setOpen(!open)} className="absolute inset-x-0 bottom-0 grid h-5 touch-none place-items-center">
          <span className="h-[3px] w-8 rounded-full bg-white/35" />
        </button>
      )}
    </div>
  );
}

function Labelled({ id }: { id: string }) {
  const t = useT(S);
  return (
    <div className="flex w-full flex-col items-center gap-1">
      <RoundButton id={id} />
      <span className="line-clamp-2 h-7 w-full px-0.5 text-center text-[0.6875rem] leading-3.5 text-white/85">{t(TILES[id].label)}</span>
    </div>
  );
}

export function BrightnessRow() {
  const t = useT(S);
  const brightness = useSettings(state => state.brightness);
  return (
    <div className="flex h-11.5 items-center gap-2.5">
      <div className="h-full min-w-0 flex-1"><Slider label={t("brightness")} icon="sunny" iconColor="#d9743a" value={brightness} min={0.1} onChange={value => useSettings.setState({ brightness: value })} /></div>
      <RoundButton id="dark" size={46} />
    </div>
  );
}

function SliderCard() {
  const t = useT(S);
  const media = useSettings(state => state.volumes.media);
  return (
    <div className={`flex shrink-0 flex-col gap-4.5 rounded-[2.25rem] px-6 py-5.5 ${GLASS}`}>
      <BrightnessRow />
      <div className="flex h-11.5 items-center gap-2.5">
        <div className="h-full min-w-0 flex-1"><Slider label={t("media")} icon={media ? "music_note" : "music_off"} value={media} onChange={value => setVolume("media", value, false)} /></div>
        <RoundButton id="ringer" size={46} />
      </div>
    </div>
  );
}

/** Playback of whichever app holds the media session; without one it offers the last song. */
function MediaCard() {
  const t = useT(S);
  const media = useNotifications(state => state.list.find(item => item.media));
  const output = (
    <button
      type="button"
      onClick={() => {
        setShade(0);
        useUi.setState({ volumeAt: Date.now() });
      }}
      className="ripple h-9.5 shrink-0 rounded-full bg-black/25 px-4 text-label font-medium"
    >
      {t("mediaOutput")}
    </button>
  );
  if (!media) {
    return (
      <div className={`flex h-18 shrink-0 items-center gap-2 rounded-full pr-6 pl-7 ${GLASS}`}>
        <button type="button" onClick={() => void startActivity({ app: "music", action: "PLAY" }).then(() => setShade(0))} className="flex min-w-0 flex-1 items-center gap-1 text-left text-label font-semibold">
          <Icon name="play_arrow" filled size={24} />
          <span className="truncate">{t("playLast")}</span>
        </button>
        {output}
      </div>
    );
  }
  return (
    <div className={`shrink-0 rounded-[2.25rem] px-6 pt-5 pb-3 ${GLASS}`}>
      <div className="flex items-center gap-3">
        <span className="squircle grid size-11 shrink-0 place-items-center bg-white/20"><Icon name="music_note" filled size={24} /></span>
        <button
          type="button"
          onClick={() => {
            setShade(0);
            if (media.intent) dispatch(media.intent);
          }}
          className="min-w-0 flex-1 text-left leading-tight"
        >
          <span className="block truncate text-label font-semibold">{media.title}</span>
          <span className="block truncate text-body-sm text-white/75">{media.text}</span>
        </button>
        {output}
      </div>
      <div className="mt-2 flex justify-center gap-7">
        {media.actions?.map(action => <IconButton key={action.label} icon={action.icon ?? "play_arrow"} label={action.label} size={48} className="*:[--icon-fill:1]" onClick={() => dispatch(action.intent)} />)}
      </div>
    </div>
  );
}

/** Editor of the button card: drag to reorder, tap to move a button in or out. */
function ButtonEditor() {
  const t = useT(S);
  const tiles = useSettings(state => state.quickButtons).filter(id => TILES[id]);
  const setTiles = (next: string[]) => useSettings.setState({ quickButtons: next });
  const { dragging, start } = useReorder((id, target) => setTiles(reorder(tiles, id, target)));
  const spare = Object.keys(TILES).filter(id => !tiles.includes(id) && !FIXED.has(id));
  const cell = (id: string, used: boolean) => (
    <div key={id} data-tile={used ? id : undefined} onPointerDown={used ? start(id) : undefined} onClick={used ? undefined : () => setTiles([...tiles, id])} className={`anim relative flex touch-none flex-col items-center gap-1 ${dragging === id ? "scale-110 opacity-60" : ""}`}>
      <RoundButton id={id} inert />
      <span className="line-clamp-2 w-full px-0.5 text-center text-[0.6875rem] leading-3.5">{t(TILES[id].label)}</span>
      {used && tiles.length > 1 && (
        <button type="button" aria-label={t("remove")} onPointerDown={event => event.stopPropagation()} onClick={() => setTiles(tiles.filter(item => item !== id))} className="absolute -top-1 left-2 grid size-5 place-items-center rounded-full bg-white text-[#e5342f] shadow"><Icon name="remove" size={16} /></button>
      )}
    </div>
  );
  return (
    <div className="flex flex-col gap-3 pb-6">
      <p className="px-4 pb-1 text-center text-body text-white/85">{t("holdToOrder")}</p>
      <div className={`grid grid-cols-4 gap-y-4 rounded-[2.25rem] px-2 py-5 ${GLASS}`}>{tiles.map(id => cell(id, true))}</div>
      <p className="pt-1 text-center text-label-sm text-white/75">{t("tapToAdd")}</p>
      <div className="grid grid-cols-4 gap-y-4 px-2">{spare.map(id => cell(id, false))}</div>
    </div>
  );
}

/** Buttons with a place of their own on the panel. */
const FIXED = new Set(["wifi", "bluetooth", "dark", "ringer", "smartview", "modes", "nearby", "smartthings"]);

/** One UI 8 quick panel. */
export function QuickPanel({ editing }: { editing: boolean }) {
  if (editing) return <ButtonEditor />;
  return (
    <div className="flex flex-col gap-2.5 pb-3">
      <Pair><Pill id="wifi" /><Pill id="bluetooth" /></Pair>
      <ButtonCard />
      <SliderCard />
      <MediaCard />
      <Pair><Pill id="smartview" /><Pill id="modes" /></Pair>
      <Pair><Pill id="nearby" plain /><Pill id="smartthings" plain /></Pair>
    </div>
  );
}

/** Six quick buttons and the brightness above the notifications when both panels open together. */
export function CompactTiles() {
  const tiles = useSettings(state => state.quickButtons);
  return (
    <div className={`flex flex-col gap-4 rounded-[2.25rem] px-5 py-4.5 ${GLASS}`}>
      <div className="flex justify-between">
        {["wifi", "ringer", "bluetooth", ...tiles].filter(id => TILES[id]).slice(0, 6).map(id => <RoundButton key={id} id={id} size={46} />)}
      </div>
      <BrightnessRow />
    </div>
  );
}

/** Header buttons of the panel: edit, power menu and Settings, or "Done" while editing. */
export function PanelHeader({ editing, onEdit }: { editing: boolean; onEdit: (editing: boolean) => void }) {
  const t = useT(S);
  if (editing) {
    const pill = "ripple flex h-9 items-center gap-1.5 rounded-full bg-black/35 px-4 text-label font-semibold";
    return (
      <div className="flex w-full justify-between">
        <button type="button" className={pill} onClick={() => openSettings("notifications")}><Icon name="settings" filled size={18} />{t("panelSettings")}</button>
        <button type="button" className={pill} onClick={() => onEdit(false)}>{t("done")}</button>
      </div>
    );
  }
  const button = "*:[--icon-fill:1]";
  return (
    <div className="ml-auto flex gap-1">
      <IconButton icon="edit" label={t("edit")} size={44} className={button} onClick={() => onEdit(true)} />
      <IconButton
        icon="power_settings_new"
        label={t("power")}
        size={44}
        onClick={() => {
          setShade(0);
          useUi.setState({ powerMenu: true });
        }}
      />
      <IconButton icon="settings" label={t("settings")} size={44} className={button} onClick={() => openSettings()} />
    </div>
  );
}
