import { useState, type CSSProperties, type ReactNode } from "react";
import { getApp, pick, useBattery, useLang, useNow, useSettings, useT, type Notification } from "../kernel";
import { useNotifications } from "../kernel/notifications";
import { dispatch } from "../kernel/os";
import { AppGlyph, Icon, IconButton } from "../ui";
import { S } from "./strings";

/** Bars that dance while music plays and rest when it is paused. */
export function Equalizer({ playing, bars = 4, className = "h-5" }: { playing: boolean; bars?: number; className?: string }) {
  return (
    <span aria-hidden className={`flex items-center gap-[3px] ${className}`}>
      {Array.from({ length: bars }, (_, index) => (
        <span
          key={index}
          className="h-full w-[3px] origin-center rounded-full bg-current"
          style={playing ? { animation: `equalize ${700 + ((index * 137) % 500)}ms ease-in-out ${(index * 211) % 600}ms infinite` } : { transform: `scaleY(${0.25 + ((index * 7) % 5) / 10})` }}
        />
      ))}
    </span>
  );
}

/** Letters drift one after the other, like the playing title on the real lock screen. */
function WavyText({ text, playing }: { text: string; playing: boolean }) {
  if (!playing) return <span className="block truncate">{text}</span>;
  return (
    <span aria-label={text} className="block truncate">
      {[...text].map((letter, index) => (
        <span key={index} aria-hidden className="inline-block whitespace-pre" style={{ animation: `wave 1.6s ease-in-out ${index * 70}ms infinite` } as CSSProperties}>{letter}</span>
      ))}
    </span>
  );
}

const cover = (title: string) => {
  const hue = [...title].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 360, 7);
  return `linear-gradient(135deg, oklch(0.78 0.14 ${hue}), oklch(0.5 0.17 ${(hue + 70) % 360}))`;
};

/** The lock screen's media player: opens from the Now bar. */
function MediaPlayer({ media, onClose }: { media: Notification; onClose: () => void }) {
  const t = useT(S);
  const playing = !!media.media?.playing;
  return (
    <section aria-label={media.title} className="enter-up w-full rounded-4xl bg-[#17181d]/85 p-5 backdrop-blur-2xl">
      <div className="flex items-center gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl" style={{ background: cover(media.title) }}><Icon name="music_note" filled size={28} /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-title font-semibold">{media.title}</p>
          <p className="truncate text-body text-white/65">{media.text}</p>
        </div>
        <IconButton icon="keyboard_arrow_down" label={t("close")} onClick={onClose} />
      </div>
      <Equalizer playing={playing} bars={44} className="my-4 h-9 justify-between text-white/75" />
      <div className="flex items-center justify-between">
        <span className="flex h-9 items-center gap-1.5 rounded-full bg-white/12 px-3 text-label"><Icon name="smartphone" size={16} />{t("thisPhone")}</span>
        <div className="flex gap-1">
          {(media.actions ?? []).map(action => <IconButton key={action.label} icon={action.icon ?? "play_arrow"} label={action.label} size={48} onClick={() => dispatch(action.intent)} />)}
        </div>
      </div>
    </section>
  );
}

function greeting(hour: number): "goodNight" | "goodMorning" | "goodDay" | "goodEvening" {
  if (hour < 5 || hour >= 22) return "goodNight";
  if (hour < 12) return "goodMorning";
  return hour < 18 ? "goodDay" : "goodEvening";
}

/** One UI's Now bar: a pill at the bottom for what is going on right now; with nothing going on it greets you and leads to Now Brief. */
export function NowBar({ hidden, onOpen, onBrief, onExpand }: { hidden: string[]; onOpen: (notification: Notification) => void; onBrief: () => void; onExpand: () => void }) {
  const t = useT(S);
  const lang = useLang();
  const now = useNow();
  const { charging, level } = useBattery();
  const { nowBrief, userName } = useSettings();
  const media = useNotifications(state => state.list.find(item => item.media));
  const ongoing = useNotifications(state => state.list.find(item => !item.media && item.ongoing && !item.fullScreen && !hidden.includes(item.id)));
  const pill = "flex h-15 w-full min-w-0 items-center gap-3 rounded-full bg-[#17181d]/85 pr-3 pl-2.5 text-left ring-1 ring-white/10 backdrop-blur-2xl ring-inset";
  const lines = (title: ReactNode, text?: string) => (
    <span className="min-w-0 flex-1 leading-tight">
      <span className="block truncate text-body font-semibold">{title}</span>
      {text && <span className="block truncate text-body-sm text-white/65">{text}</span>}
    </span>
  );
  if (media) {
    const playing = !!media.media?.playing;
    const toggle = media.actions?.find(action => action.intent.action === "TOGGLE");
    return (
      <div className={pill}>
        <button type="button" onClick={onExpand} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span className="grid size-10 shrink-0 place-items-center rounded-full" style={{ background: cover(media.title) }}><Icon name="music_note" filled size={20} /></span>
          {lines(<WavyText text={media.title} playing={playing} />, media.text)}
          <Equalizer playing={playing} />
        </button>
        {toggle && <IconButton icon={toggle.icon ?? "pause"} label={toggle.label} onClick={() => dispatch(toggle.intent)} />}
      </div>
    );
  }
  if (ongoing) {
    const app = getApp(ongoing.app);
    return (
      <button type="button" onClick={() => onOpen(ongoing)} className={pill}>
        {app ? <AppGlyph app={app} size={38} /> : <Icon name={ongoing.icon ?? "notifications"} filled />}
        {lines(ongoing.title, ongoing.text)}
      </button>
    );
  }
  if (charging) {
    return (
      <div className={pill}>
        <span className="relative ml-1 grid size-9 shrink-0 place-items-center">
          <span className="absolute inset-0 rounded-full bg-green-400" style={{ animation: "charge 1.8s ease-out infinite" }} />
          <Icon name="bolt" filled size={24} className="relative text-green-200" />
        </span>
        {lines(t("chargingLevel", { level: Math.round(level * 100) }))}
      </div>
    );
  }
  if (!nowBrief) return <span className="w-full" />;
  const brief = getApp("brief");
  return (
    <button type="button" onClick={onBrief} className={pill}>
      {brief && <AppGlyph app={brief} size={38} />}
      {lines(`${pick(S[greeting(new Date(now).getHours())], undefined, lang)}${userName ? `, ${userName}` : ""}`, t("briefHint"))}
    </button>
  );
}

/** Now bar plus the player it opens into. */
export function NowArea({ hidden, onOpen, onBrief, shortcuts }: { hidden: string[]; onOpen: (notification: Notification) => void; onBrief: () => void; shortcuts: [ReactNode, ReactNode] }) {
  const [expanded, setExpanded] = useState(false);
  const media = useNotifications(state => state.list.find(item => item.media));
  return (
    <div className="flex flex-col gap-4 px-5 pb-7">
      {expanded && media ? <MediaPlayer media={media} onClose={() => setExpanded(false)} /> : <div className="px-6"><NowBar hidden={hidden} onOpen={onOpen} onBrief={onBrief} onExpand={() => setExpanded(true)} /></div>}
      <div className="flex justify-between">{shortcuts[0]}{shortcuts[1]}</div>
    </div>
  );
}
