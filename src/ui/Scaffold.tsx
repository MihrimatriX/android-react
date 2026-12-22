import { useRef, type ReactNode, type UIEvent } from "react";
import { COMMON, useLightStatusBar, useT } from "../kernel";
import { Icon, IconButton } from "./Button";

interface ScaffoldProps {
  title?: ReactNode;
  onBack?: () => void;
  /** Replaces the back arrow at the start of the bar (a menu button, a selection counter). */
  leading?: ReactNode;
  actions?: ReactNode;
  fab?: ReactNode;
  /** Docked below the content (composers, toolbars). */
  bottom?: ReactNode;
  /** Bottom tabs, with whatever belongs right above them (a mini player). */
  nav?: ReactNode;
  /** One UI's viewing area: a big centred title over an empty space that scrolls away, leaving a small one in the bar. */
  large?: boolean;
  /** Small line under the large title. */
  subtitle?: ReactNode;
  /** Dark, edge-to-edge content (camera, viewers) gets light status bar icons. */
  dark?: boolean;
  className?: string;
  children: ReactNode;
}

/** Scroll distance in px over which the large title hands over to the one in the bar. */
const COLLAPSE = 110;

/** Window insets, app bar, scrolling body, FAB and bottom bar in one place (Compose's Scaffold). */
export function Scaffold({ title, onBack, leading, actions, fab, bottom, nav, large, subtitle, dark, className = "", children }: ScaffoldProps) {
  useLightStatusBar(!!dark);
  const root = useRef<HTMLDivElement>(null);
  // A CSS variable instead of state: scrolling must not re-render the app.
  const onScroll = (event: UIEvent<HTMLElement>) => root.current?.style.setProperty("--collapse", String(Math.min(1, event.currentTarget.scrollTop / COLLAPSE)));
  const background = className.includes("bg-") || dark ? "" : "bg-surface text-on-surface";
  const docked = bottom || nav;
  const bar = { title, onBack, leading, actions, large };
  return (
    <div
      ref={root}
      className={`flex h-full flex-col ${dark ? "bg-black text-white" : ""} ${background} ${className}`}
      style={{ paddingTop: "var(--inset-top)" }}
    >
      {title !== undefined && !large && <AppBar {...bar} />}
      <div className="relative min-h-0 flex-1">
        <main onScroll={large ? onScroll : undefined} className="absolute inset-0 flex flex-col overflow-y-auto overscroll-contain">
          {large && (
            <>
              <div className="flex h-41 shrink-0 flex-col items-center justify-center px-8 pt-3 text-center" style={{ opacity: "calc(1 - var(--collapse, 0) * 1.5)" }}>
                <h1 className="line-clamp-2 max-w-full text-headline-lg font-bold tracking-tight text-balance">{title}</h1>
                {subtitle && <p className="mt-1 text-body text-on-surface-variant">{subtitle}</p>}
              </div>
              <div className={`sticky top-0 z-[5] shrink-0 ${background}`}><AppBar {...bar} /></div>
            </>
          )}
          {/* Content scrolls on behind the gesture handle, as in One UI. */}
          <div className="shrink-0 grow basis-0" style={{ paddingBottom: docked ? 0 : "var(--inset-bottom)" }}>{children}</div>
        </main>
        {fab && <div className="absolute right-5 bottom-5 z-10" style={{ marginBottom: docked ? 0 : "var(--inset-bottom)" }}>{fab}</div>}
      </div>
      {docked && (
        <div className="shrink-0" style={{ paddingBottom: "var(--inset-bottom)" }}>
          {bottom}
          {nav}
        </div>
      )}
    </div>
  );
}

function AppBar({ title, onBack, leading, actions, large }: Pick<ScaffoldProps, "title" | "onBack" | "leading" | "actions" | "large">) {
  const t = useT(COMMON);
  const start = leading ?? (onBack && <IconButton icon="arrow_back_ios_new" label={t("back")} onClick={onBack} size={44} />);
  const text = "min-w-0 flex-1 truncate text-title-lg font-bold";
  return (
    <header className={`flex shrink-0 items-center pr-3 ${start ? "pl-2.5" : "pl-7"} ${large ? "h-14" : "h-17"}`}>
      {start}
      {/* The large variant repeats the heading here, so only the big one is exposed as the page heading. */}
      {large ? <span aria-hidden className={text} style={{ opacity: "calc((var(--collapse, 0) - 0.6) * 2.5)" }}>{title}</span> : <h1 className={text}>{title}</h1>}
      {actions && <div className="flex shrink-0 items-center">{actions}</div>}
    </header>
  );
}

export interface NavItem<T extends string> {
  value: T;
  icon: string;
  label: string;
}

/** One UI 8 tabs: a bar across the bottom, symbol over name, the current one filled and bold. */
export function BottomNav<T extends string>({ items, value, onChange }: { items: NavItem<T>[]; value: T; onChange: (value: T) => void }) {
  return (
    <nav className="flex w-full px-2 pt-1.5">
      {items.map(item => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            aria-current={active ? "page" : undefined}
            onClick={() => onChange(item.value)}
            className={`ripple anim flex h-13.5 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-3xl ${active ? "font-bold text-on-surface" : "font-medium text-on-surface-variant"}`}
          >
            <Icon name={item.icon} filled={active} size={24} />
            <span className="max-w-full truncate px-1 text-[0.75rem] leading-4">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
