import { useState } from "react";
import { dayKey, formatDate, getApp, pick, setAppLimit, usageOf, useLang, useNow, useT, useUsage, type Os } from "../../kernel";
import { AppGlyph, Button, Dialog, IconButton, ListItem, Radio, Scaffold, Subheader } from "../../ui";
import { Gap, S, spent } from "./common";

const DAY = 86400000;
const LIMITS = [0, 15, 30, 60, 120, 180];
const total = (apps: Record<string, number>) => Object.values(apps).reduce((sum, seconds) => sum + seconds, 0);

/** Screen time of the last seven days; tapping a bar shows that day below. */
function WeekChart({ days, selected, onSelect }: { days: { key: string; time: number; seconds: number }[]; selected: string; onSelect: (key: string) => void }) {
  const t = useT(S);
  const lang = useLang();
  const top = Math.max(...days.map(day => day.seconds), 60);
  return (
    <div className="grid h-40 grid-cols-7 gap-1 pt-2">
      {days.map(day => {
        const active = day.key === selected;
        return (
          <button
            key={day.key}
            type="button"
            aria-pressed={active}
            aria-label={`${formatDate(day.time, { weekday: "long", day: "numeric", month: "long" }, lang)}: ${spent(t, day.seconds)}`}
            title={spent(t, day.seconds)}
            onClick={() => onSelect(day.key)}
            className="flex flex-col items-center gap-2 rounded-2xl pt-1 hover:bg-on-surface/5"
          >
            <span className="flex w-full flex-1 items-end justify-center border-b border-outline-variant">
              <span className={`anim w-5 rounded-t ${active ? "bg-primary" : "bg-primary/35"}`} style={{ height: `${(day.seconds / top) * 100}%`, minHeight: day.seconds ? "3px" : 0 }} />
            </span>
            <span className={`text-body-sm ${active ? "font-bold text-on-surface" : "text-on-surface-variant"}`}>{formatDate(day.time, { weekday: "short" }, lang)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Apps by time in front, longest first. `limits` turns on the timer buttons. */
export function AppUsage({ apps, onTimer, limits, limit = 20 }: { apps: Record<string, number>; onTimer?: (app: string) => void; limits?: Record<string, number>; limit?: number }) {
  const t = useT(S);
  const lang = useLang();
  const list = Object.entries(apps).sort(([, a], [, b]) => b - a).slice(0, limit);
  const all = total(apps) || 1;
  if (!list.length) return <p className="card-row px-6 py-5 text-body text-on-surface-variant">{t("noUsage")}</p>;
  return list.map(([id, seconds]) => {
    const app = getApp(id);
    if (!app) return null;
    const name = pick(app.name, undefined, lang);
    return (
      <ListItem
        key={id}
        leading={<AppGlyph app={app} size={38} />}
        headline={name}
        supporting={
          <span className="block">
            {spent(t, seconds)}{limits?.[id] ? ` • ${t("timerLeft", { time: spent(t, limits[id] * 60) })}` : ""}
            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-surface-high"><span className="block h-full rounded-full bg-primary" style={{ width: `${(seconds / all) * 100}%` }} /></span>
          </span>
        }
        trailing={onTimer && <IconButton icon="hourglass_empty" label={`${t("timer")}: ${name}`} selected={!!limits?.[id]} onClick={() => onTimer(id)} />}
      />
    );
  });
}

export function WellbeingPage({ os }: { os: Os }) {
  const t = useT(S);
  const lang = useLang();
  const now = useNow();
  const { days, limits } = useUsage();
  const week = Array.from({ length: 7 }, (_, index) => {
    const time = now - (6 - index) * DAY;
    return { key: dayKey(time), time, seconds: total(usageOf(days, dayKey(time)).apps) };
  });
  const [chosen, setChosen] = useState<string | null>(null);
  const [timed, setTimed] = useState<string | null>(null);
  const day = week.find(item => item.key === chosen) ?? week[6];
  const usage = usageOf(days, day.key);
  const app = timed ? getApp(timed) : undefined;
  return (
    <Scaffold title={t("wellbeing")} onBack={os.back} large>
      <div className="mx-3 rounded-card bg-surface-container p-5">
        <p className="text-body text-on-surface-variant">{day === week[6] ? t("today") : formatDate(day.time, { weekday: "long", day: "numeric", month: "long" }, lang)}</p>
        <p className="pb-3 text-headline-lg font-semibold tabular-nums">{spent(t, day.seconds)}</p>
        <WeekChart days={week} selected={day.key} onSelect={setChosen} />
      </div>
      <div className="mx-3 mt-3.5 grid grid-cols-2 gap-3.5">
        {([["unlocks", usage.unlocks], ["received", usage.notifications]] as const).map(([label, count]) => (
          <p key={label} className="rounded-card bg-surface-container p-5 text-body text-on-surface-variant"><span className="block text-headline-sm font-semibold text-on-surface tabular-nums">{count}</span>{t(label)}</p>
        ))}
      </div>
      <Subheader>{t("mostUsed")}</Subheader>
      <AppUsage apps={usage.apps} limits={limits} onTimer={setTimed} />
      <Gap />
      <Dialog open={!!app} onClose={() => setTimed(null)} title={app && t("timerFor", { app: pick(app.name, undefined, lang) })} actions={<Button variant="text" onClick={() => setTimed(null)}>{t("cancel")}</Button>}>
        <div className="-mx-3">
          {LIMITS.map(minutes => {
            const label = minutes ? spent(t, minutes * 60) : t("noTimer");
            const choose = () => {
              if (timed) setAppLimit(timed, minutes);
              setTimed(null);
            };
            return (
              <div key={minutes} role="button" tabIndex={0} onClick={choose} onKeyDown={event => event.key === "Enter" && choose()} className="ripple flex h-12 items-center gap-3 rounded-2xl px-3">
                <Radio checked={(limits[timed ?? ""] ?? 0) === minutes} label={label} onChange={choose} />{label}
              </div>
            );
          })}
        </div>
      </Dialog>
    </Scaffold>
  );
}
