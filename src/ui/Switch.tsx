import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { Icon } from "./Button";

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={event => {
        event.stopPropagation();
        onChange(!checked);
      }}
      className={`anim relative h-6.5 w-11.5 shrink-0 rounded-full ${checked ? "bg-primary" : "bg-outline"}`}
    >
      <span className={`anim absolute top-[0.1875rem] size-5 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.25)] ${checked ? "left-[1.4375rem]" : "left-[0.1875rem]"}`} />
    </button>
  );
}

interface SliderProps {
  value: number;
  onChange: (value: number) => void;
  onCommit?: () => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  vertical?: boolean;
  /** One UI panel slider: a thick white pill with an icon at its start, for the dark glass of system panels. */
  icon?: string;
  /** Colour of the icon once the fill is behind it. */
  iconColor?: string;
}

export function Slider({ value, onChange, onCommit, min = 0, max = 1, step, label, vertical, icon, iconColor = "#3a3a3e" }: SliderProps) {
  const ref = useRef<HTMLDivElement>(null);
  const ratio = Math.min(1, Math.max(0, (value - min) / (max - min || 1)));
  const emit = (next: number) => {
    const clamped = Math.min(max, Math.max(min, next));
    onChange(step ? Math.round(clamped / step) * step : clamped);
  };
  const fromPointer = (event: PointerEvent) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const position = vertical ? (box.bottom - event.clientY) / box.height : (event.clientX - box.left) / box.width;
    emit(min + position * (max - min));
  };
  const onKey = (event: KeyboardEvent) => {
    const delta = step ?? (max - min) / 20;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") emit(value + delta);
    if (event.key === "ArrowLeft" || event.key === "ArrowDown") emit(value - delta);
  };
  const fill = vertical ? { height: `${ratio * 100}%` } : { width: `${ratio * 100}%` };
  const thick = !!icon;
  let size = thick ? "h-full min-h-10" : "h-10";
  if (vertical) size = thick ? "w-full min-w-12" : "w-10";
  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(value * 100) / 100}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      onKeyDown={onKey}
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId);
        fromPointer(event);
      }}
      // Only a press that began here: a pull of the quick panel also passes over its sliders.
      onPointerMove={event => event.currentTarget.hasPointerCapture(event.pointerId) && fromPointer(event)}
      onPointerUp={() => onCommit?.()}
      className={`relative shrink-0 cursor-pointer touch-none ${vertical ? "h-full" : "w-full"} ${thick ? "overflow-hidden rounded-[2rem] bg-white/20" : ""} ${size}`}
    >
      {thick ? (
        <>
          <div className={`absolute bottom-0 left-0 bg-white ${vertical ? "w-full" : "h-full"}`} style={fill} />
          {/* The icon turns dark once the white fill has reached it. */}
          <span className={`absolute grid ${vertical ? "bottom-3.5 left-1/2 -translate-x-1/2" : "top-1/2 left-3.5 -translate-y-1/2"}`} style={{ color: ratio > 0.14 ? iconColor : "#fff" }}><Icon name={icon} filled size={22} /></span>
        </>
      ) : (
        <>
          <div className={`absolute rounded-full bg-outline-variant ${vertical ? "inset-x-[1.125rem] inset-y-0" : "inset-x-0 inset-y-[1.125rem]"}`} />
          <div className={`absolute rounded-full bg-primary ${vertical ? "bottom-0 left-[1.125rem] w-1" : "top-[1.125rem] left-0 h-1"}`} style={fill} />
          <div
            className="absolute size-5 rounded-full bg-primary shadow"
            style={vertical ? { left: "0.625rem", bottom: `calc(${ratio * 100}% - 0.625rem)` } : { top: "0.625rem", left: `calc(${ratio * 100}% - 0.625rem)` }}
          />
        </>
      )}
    </div>
  );
}

export function Radio({ checked, onChange, label }: { checked: boolean; onChange: () => void; label?: string }) {
  return (
    <button type="button" role="radio" aria-checked={checked} aria-label={label} onClick={onChange} className="ripple grid size-10 shrink-0 place-items-center rounded-full">
      <span className={`grid size-5 place-items-center rounded-full border-2 ${checked ? "border-primary" : "border-on-surface-variant"}`}>
        {checked && <span className="size-2.5 rounded-full bg-primary" />}
      </span>
    </button>
  );
}

export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={event => {
        event.stopPropagation();
        onChange(!checked);
      }}
      className="ripple grid size-10 shrink-0 place-items-center rounded-full"
    >
      <span className={`grid size-5.5 place-items-center rounded-full border-2 ${checked ? "border-primary bg-primary text-on-primary" : "border-on-surface-variant"}`}>
        {checked && <Icon name="check" size={16} />}
      </span>
    </button>
  );
}
