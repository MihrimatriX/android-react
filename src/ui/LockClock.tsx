import { formatDate, useLang } from "../kernel";

/** Clock faces for the lock screen and Always On Display, chosen in Settings. `glass` lets the wallpaper shine through the minutes. */
const FACES = [
  { className: "font-bold tracking-[-0.045em]", stacked: false, glass: false },
  { className: "font-extrabold tracking-tighter", stacked: true, glass: true },
  { className: "font-light tracking-tight", stacked: false, glass: false },
  { className: "font-[Georgia,'Times_New_Roman',serif]", stacked: false, glass: false },
  { className: "font-black tracking-tighter", stacked: false, glass: true },
] as const;

export const CLOCK_STYLES = FACES.length;

/** `scale` is the font size in rem of a one-line face; the stacked face grows from it. */
export function LockClock({ face, now, scale = 5.5, date = true }: { face: number; now: number; scale?: number; date?: boolean }) {
  const lang = useLang();
  const { className, stacked, glass } = FACES[face] ?? FACES[0];
  const time = new Date(now);
  const hours = String(lang === "en" ? time.getHours() % 12 || 12 : time.getHours()).padStart(2, "0");
  const minutes = String(time.getMinutes()).padStart(2, "0");
  return (
    <div className="flex flex-col items-center text-center">
      {date && <p className="text-title font-medium">{formatDate(now, { weekday: "long", day: "numeric", month: "long" }, lang)}</p>}
      <div className={`anim leading-[1.05] tabular-nums ${className}`} style={{ fontSize: `${stacked ? scale * 1.35 : scale}rem`, lineHeight: stacked ? 0.9 : undefined, marginTop: stacked ? "0.75rem" : undefined }}>
        {stacked ? <><div>{hours}</div><div className={glass ? "opacity-60" : ""}>{minutes}</div></> : <>{hours}:<span className={glass ? "opacity-60" : ""}>{minutes}</span></>}
      </div>
    </div>
  );
}
