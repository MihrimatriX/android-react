import type { ReactNode } from "react";
import { formatDate, useLang, useNow, useSettings, type AppDef } from "../kernel";
import { Icon } from "./Button";
import { CALENDAR_TILE, CLOCK_TILE, ICONS } from "./icons";

const rem = (px: number) => `${px / 16}rem`;

/** The Clock icon always shows the current time: violet hour hand, black minute hand. */
function ClockFace({ themed }: { themed: boolean }) {
  const now = new Date(useNow());
  const minutes = now.getMinutes();
  const hand = (degrees: number, length: number, width: number, color: string) => (
    <line x1="50" y1="50" x2="50" y2={50 - length} stroke={themed ? "currentColor" : color} strokeWidth={width} strokeLinecap="round" transform={`rotate(${degrees} 50 50)`} />
  );
  return (
    <svg viewBox="0 0 100 100" className="size-full">
      {themed && <circle cx="50" cy="50" r="31" fill="none" stroke="currentColor" strokeWidth="6" />}
      {hand(((now.getHours() % 12) + minutes / 60) * 30, themed ? 15 : 25, 6.5, "#8b4df2")}
      {hand(minutes * 6, themed ? 22 : 36, 7, "#0b0b0c")}
      <circle cx="50" cy="50" r="4.5" fill={themed ? "currentColor" : "#fff"} stroke={themed ? "currentColor" : "#0b0b0c"} strokeWidth="4" />
    </svg>
  );
}

/** The Calendar icon shows today: weekday on the band between the binder marks, day underneath. */
function CalendarDate({ size, themed }: { size: number; themed: boolean }) {
  const lang = useLang();
  const now = useNow();
  return (
    <span className="relative size-full text-center leading-none">
      <span className="absolute inset-x-0 top-[10%] font-semibold uppercase" style={{ fontSize: rem(size * 0.18), color: themed ? undefined : "#fff" }}>{formatDate(now, { weekday: "short" }, lang)}</span>
      <span className="absolute inset-x-0 top-[41%] font-bold tracking-tight" style={{ fontSize: rem(size * 0.45), color: themed ? undefined : "#0b0b0c" }}>{new Date(now).getDate()}</span>
    </span>
  );
}

/** An app without artwork of its own gets its symbol on a gradient made from its hue. */
const fallbackTile = ({ hue, chroma = 1 }: AppDef["tint"]) => `linear-gradient(oklch(0.78 ${0.15 * chroma} ${hue - 8}), oklch(0.56 ${0.2 * chroma} ${hue + 8}))`;

/**
 * The one place app icons are drawn (home, drawer, folders, recents, store, settings).
 * Own artwork by default (see icons.ts); the wallpaper palette when it is applied to icons.
 */
export function AppGlyph({ app, size = 56, themed: forced }: { app: AppDef; size?: number; themed?: boolean }) {
  const setting = useSettings(state => state.themedIcons);
  const themed = forced ?? setting;
  const live = app.liveIcon && { clock: CLOCK_TILE, calendar: CALENDAR_TILE }[app.liveIcon];
  const art = live ?? ICONS[app.id];
  let content: ReactNode = null;
  if (app.liveIcon === "clock") content = <ClockFace themed={themed} />;
  else if (app.liveIcon === "calendar") content = <CalendarDate size={size} themed={themed} />;
  // An even glyph size keeps it centred on whole pixels.
  else if (themed || !art) content = <Icon name={app.icon} filled size={Math.round(size * 0.29) * 2} />;
  return (
    <span
      className={`squircle grid shrink-0 place-items-center overflow-hidden ${themed ? "bg-primary-container text-on-primary-container" : "text-white"}`}
      style={{ width: rem(size), height: rem(size), background: themed ? undefined : art ? `${art} center / cover` : fallbackTile(app.tint) }}
    >
      {content}
    </span>
  );
}
