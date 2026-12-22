import { useState, type ReactNode } from "react";
import { useBackHandler } from "../kernel";
import { Icon } from "./Button";
import { useDrag } from "./gesture";

/*
 * Overlays use `fixed`: every app window (and the screen) sets CSS containment, which makes it the
 * containing block, so they cover their own window rather than the browser viewport.
 */

export function Dialog({ open, onClose, icon, title, children, actions }: {
  open: boolean;
  onClose: () => void;
  icon?: string;
  title?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  useBackHandler(onClose, open);
  if (!open) return null;
  return (
    <div className="enter fixed inset-0 z-50 flex items-end bg-black/45 px-3" style={{ paddingBottom: "calc(var(--inset-bottom) + 0.75rem)" }} onClick={onClose}>
      <div role="dialog" aria-modal onClick={event => event.stopPropagation()} className="enter-up w-full rounded-4xl bg-surface-container px-6 pt-6 pb-3 text-on-surface shadow-xl">
        {title && <h2 className="mb-3 flex items-center gap-2 text-title-lg font-semibold">{icon && <Icon name={icon} className="text-primary" />}{title}</h2>}
        <div className="text-body-lg">{children}</div>
        {/* One UI spreads the dialog buttons evenly along the bottom edge, in reach of the thumb. */}
        {actions && <div className="mt-4 flex gap-2 *:h-11 *:flex-1 *:text-title">{actions}</div>}
      </div>
    </div>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode }) {
  useBackHandler(onClose, open);
  const [offset, setOffset] = useState(0);
  const drag = useDrag({
    axis: "y",
    onMove: ({ dy }) => setOffset(Math.max(0, dy)),
    onEnd: ({ dy, vy }) => {
      setOffset(0);
      if (dy > 120 || vy > 0.6) onClose();
    },
  });
  if (!open) return null;
  return (
    <div className="enter fixed inset-0 z-50 flex flex-col justify-end bg-black/45 px-2" style={{ paddingBottom: "calc(var(--inset-bottom) + 0.5rem)" }} onClick={onClose}>
      <div
        role="dialog"
        aria-modal
        onClick={event => event.stopPropagation()}
        className="enter-up max-h-[88%] overflow-y-auto rounded-4xl bg-surface-low pb-2 text-on-surface"
        style={{ transform: `translateY(${offset}px)` }}
      >
        <div {...drag} className="flex touch-none justify-center py-4">
          <span className="h-1 w-8 rounded-full bg-outline" />
        </div>
        {title && <h2 className="px-6 pb-3 text-title-lg font-semibold">{title}</h2>}
        {children}
      </div>
    </div>
  );
}

/** The panel behind a hamburger button: slides in from the left over most of the window. */
export function SidePanel({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  useBackHandler(onClose, open);
  if (!open) return null;
  return (
    <div className="enter fixed inset-0 z-50 bg-black/45" onClick={onClose}>
      <div role="dialog" aria-modal onClick={event => event.stopPropagation()} className="enter-side h-full w-[82%] overflow-y-auto rounded-r-[2rem] bg-surface-container px-3 pb-8 text-on-surface" style={{ paddingTop: "calc(var(--inset-top) + 1.25rem)" }}>
        {children}
      </div>
    </div>
  );
}

export function PanelItem({ icon, tone = "", label, count, selected, onClick }: { icon: string; tone?: string; label: string; count?: number; selected?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-current={selected || undefined} onClick={onClick} className={`ripple flex h-13 w-full items-center gap-4 rounded-3xl px-4 text-left text-body-lg ${selected ? "bg-surface-high font-bold" : "font-medium"}`}>
      <Icon name={icon} filled={selected} className={tone} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && <span className="text-body font-normal text-on-surface-variant">{count}</span>}
    </button>
  );
}

export interface MenuItem {
  label: string;
  icon?: string;
  onClick: () => void;
}

/** Overflow menu anchored under the app bar's trailing edge. */
export function Menu({ open, onClose, items }: { open: boolean; onClose: () => void; items: MenuItem[] }) {
  useBackHandler(onClose, open);
  if (!open) return null;
  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div
        role="menu"
        className="pop fixed right-3 z-50 min-w-52 origin-top-right overflow-hidden rounded-card bg-surface-container py-2 text-on-surface shadow-2xl"
        style={{ top: "calc(var(--inset-top) + 0.5rem)" }}
      >
        {items.map(item => (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              item.onClick();
            }}
            className="ripple flex h-12 w-full items-center gap-3 px-5 text-left text-body-lg"
          >
            {item.icon && <Icon name={item.icon} className="text-on-surface-variant" />}
            {item.label}
          </button>
        ))}
      </div>
    </>
  );
}
