import { useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { haptic } from "../kernel";

/** The numbers are repeated so the wheel seems endless; it starts on the middle copy. */
const COPIES = 7;
const two = (value: number) => String(value).padStart(2, "0");

interface WheelProps {
  label: string;
  /** The wheel offers 0 … count − 1. */
  count: number;
  value: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
}

/** One UI number wheel: flick, drag or tap a neighbour; arrow keys work too. */
export function Wheel({ label, count, value, onChange, format = two }: WheelProps) {
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef(-1);
  const drag = useRef<{ y: number; top: number; moved: boolean } | null>(null);
  const row = () => (box.current?.clientHeight ?? 3) / 3;

  // Only a value set from outside moves the wheel; while it spins, the wheel itself is the source.
  useLayoutEffect(() => {
    if (!box.current || shown.current === value) return;
    shown.current = value;
    box.current.scrollTop = (Math.floor(COPIES / 2) * count + value) * row();
  }, [value, count]);

  const onScroll = () => {
    const next = Math.round((box.current?.scrollTop ?? 0) / row()) % count;
    if (next === shown.current) return;
    shown.current = next;
    haptic("light");
    onChange(next);
  };
  const step = (rows: number) => box.current?.scrollTo({ top: (Math.round(box.current.scrollTop / row()) + rows) * row(), behavior: "smooth" });
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    step(event.key === "ArrowUp" ? -1 : 1);
  };
  // Touch scrolls natively; a mouse has nothing to flick with, so it drags the wheel.
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = { y: event.clientY, top: event.currentTarget.scrollTop, moved: false };
    if (event.pointerType === "mouse") event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (!start || event.pointerType !== "mouse" || (!start.moved && Math.abs(event.clientY - start.y) < 4)) return;
    start.moved = true;
    event.currentTarget.style.scrollSnapType = "none";
    event.currentTarget.scrollTop = start.top - (event.clientY - start.y);
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.style.scrollSnapType = "";
    if (drag.current?.moved) step(0);
  };
  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    if (drag.current?.moved) return;
    const { top, height } = event.currentTarget.getBoundingClientRect();
    step(Math.floor(((event.clientY - top) / height) * 3) - 1);
  };
  return (
    <div
      ref={box}
      role="spinbutton"
      tabIndex={0}
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={count - 1}
      aria-valuetext={format(value)}
      onScroll={onScroll}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onClick={onClick}
      className="h-48 w-20 cursor-grab snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-3xl text-center text-[2.75rem] tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-primary"
      style={{ maskImage: "linear-gradient(transparent, #000 32%, #000 68%, transparent)" }}
    >
      <div className="h-16" />
      {Array.from({ length: COPIES * count }, (_, index) => (
        <div key={index} aria-hidden className={`grid h-16 snap-center place-items-center ${index % count === value ? "font-semibold" : "font-light text-on-surface-variant opacity-60"}`}>{format(index % count)}</div>
      ))}
      <div className="h-16" />
    </div>
  );
}
