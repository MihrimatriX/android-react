import type { ReactNode } from "react";
import { Icon } from "./Button";
import { useLongPress } from "./gesture";

interface ListItemProps {
  icon?: string;
  /** Colour class of the icon. */
  tone?: string;
  leading?: ReactNode;
  headline: ReactNode;
  supporting?: ReactNode;
  trailing?: ReactNode;
  selected?: boolean;
  onClick?: () => void;
  onLongPress?: () => void;
}

export function ListItem({ icon, tone = "text-on-surface-variant", leading, headline, supporting, trailing, selected, onClick, onLongPress }: ListItemProps) {
  const longPress = useLongPress(() => onLongPress?.());
  const interactive = !!(onClick || onLongPress);
  return (
    <div
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-selected={selected}
      onClick={interactive ? onClick : undefined}
      onKeyDown={event => interactive && event.key === "Enter" && onClick?.()}
      {...(onLongPress ? longPress : {})}
      className={`card-row flex min-h-15 items-center gap-4 px-5 py-3.5 ${interactive ? "ripple" : ""} ${selected ? "selected" : ""} ${leading ? "with-picture" : icon ? "with-icon" : ""}`}
    >
      {icon && <Icon name={icon} className={tone} />}
      {leading}
      <div className="min-w-0 flex-1">
        <div className="line-clamp-2 text-row font-medium">{headline}</div>
        {supporting && <div className="line-clamp-2 text-note text-on-surface-variant">{supporting}</div>}
      </div>
      {trailing && <div className="flex shrink-0 items-center gap-2 text-label-sm text-on-surface-variant">{trailing}</div>}
    </div>
  );
}

export function Subheader({ children }: { children: ReactNode }) {
  return <div className="px-8 pt-5 pb-2 text-note font-semibold text-on-surface-variant">{children}</div>;
}

/** One UI gives every contact without a photo one of these colours. */
const AVATAR_TONES = ["#6f86f2", "#3fae98", "#ee9a44", "#e0749a", "#57a5e2", "#9a80e6", "#7fae4e"];

export function Avatar({ name, src, size = 40, icon }: { name?: string; src?: string; size?: number; icon?: string }) {
  const letters = name?.trim() ?? "";
  const tone = AVATAR_TONES[[...letters].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % AVATAR_TONES.length];
  const style = { width: `${size / 16}rem`, height: `${size / 16}rem`, fontSize: `${size / 36}rem` };
  if (src) return <img src={src} alt="" style={style} className="shrink-0 rounded-full object-cover" />;
  return (
    <span style={{ ...style, background: tone }} className="grid shrink-0 place-items-center rounded-full font-medium text-white">
      {letters ? letters[0].toLocaleUpperCase() : <Icon name={icon ?? "person"} size={size * 0.55} />}
    </span>
  );
}
