import type { HTMLAttributes } from "react";
import { pick, useLang, useSettings, type AppDef } from "../kernel";
import { useNotifications } from "../kernel/notifications";
import { AppGlyph } from "../ui";

/** App icon with its label; home screen labels can be switched off in Settings. */
export function AppIcon({ app, size = 64, label = true, onWallpaper, className = "", ...rest }: HTMLAttributes<HTMLButtonElement> & {
  app: AppDef;
  size?: number;
  label?: boolean;
  onWallpaper?: boolean;
}) {
  const lang = useLang();
  const name = pick(app.name, undefined, lang);
  const homeLabels = useSettings(state => state.homeLabels);
  const waiting = useNotifications(state => state.list.filter(item => item.app === app.id && !item.ongoing && !item.media && !item.fullScreen && item.importance !== "min").length);
  return (
    <button type="button" aria-label={name} className={`group flex w-full min-w-0 flex-col items-center gap-1 ${className}`} {...rest}>
      {/* The icon squeezes under the finger instead of drawing a ripple. */}
      <span data-glyph className="anim-fast relative transition-transform duration-150 group-active:scale-[0.88]">
        <AppGlyph app={app} size={size} />
        {waiting > 0 && <span className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#f4622d] px-1 text-[0.6875rem] font-bold text-white tabular-nums">{Math.min(waiting, 99)}</span>}
      </span>
      {label && (homeLabels || !onWallpaper) && (
        <span className={`w-full truncate px-0.5 text-center text-body-sm ${onWallpaper ? "text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.45)]" : "text-on-surface"}`}>
          {name}
        </span>
      )}
    </button>
  );
}
