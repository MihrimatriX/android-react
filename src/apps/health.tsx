import { useState, type ReactNode } from "react";
import { appStore, COMMON, formatDate, formatDuration, locale, useLang, useNow, useT, type AppDef, type AppProps } from "../kernel";
import { Button, Chip, Dialog, Icon, IconButton, ListItem, ProgressRing, Scaffold, Slider, Subheader, TextField } from "../ui";

const S = {
  ...COMMON,
  name: ["Samsung Health", "Samsung Health"],
  description: ["Adım, egzersiz, su, uyku ve kilo takibi", "Track steps, exercise, water, sleep and weight"],
  activity: ["Günlük etkinlik", "Daily activity"],
  min: ["dk", "min"],
  steps: ["Adımlar", "Steps"],
  ofGoal: ["/ {n} adım", "/ {n} steps"],
  stepsHint: ["Yürüyüş ve koşular süreye göre tahmini adım ekler. Adımlarınızı elle de girebilirsiniz.", "Walks and runs add estimated steps from their duration. You can also enter steps yourself."],
  addSteps: ["Adım ekle", "Add steps"],
  goal: ["Günlük adım hedefi", "Daily step goal"],
  exercise: ["Egzersiz", "Exercise"],
  walking: ["Yürüyüş", "Walking"],
  running: ["Koşu", "Running"],
  cycling: ["Bisiklet", "Cycling"],
  finish: ["Bitir", "Finish"],
  history: ["Geçmiş", "History"],
  summary: ["{m} dk · {k} kcal (tahmini)", "{m} min · {k} kcal (estimated)"],
  minutes: ["{n} dk", "{n} min"],
  water: ["Su", "Water"],
  glasses: ["{n} bardak · {ml} ml", "{n} glasses · {ml} ml"],
  less: ["Azalt", "Remove"],
  sleep: ["Uyku", "Sleep"],
  hours: ["{n} sa", "{n} h"],
  weight: ["Kilo", "Weight"],
  kg: ["{n} kg", "{n} kg"],
  enterWeight: ["Kilonuzu girin (kg)", "Enter your weight (kg)"],
} as const;

type Kind = "walking" | "running" | "cycling";
interface Day {
  steps: number;
  water: number;
  sleep: number;
}
interface Workout {
  id: string;
  kind: Kind;
  start: number;
  ms: number;
  kcal: number;
}

/** `met` is the usual energy cost per kg and hour; `cadence` the typical steps per minute. */
const KINDS: Record<Kind, { icon: string; met: number; cadence: number }> = {
  walking: { icon: "directions_walk", met: 3.5, cadence: 105 },
  running: { icon: "directions_run", met: 9, cadence: 160 },
  cycling: { icon: "directions_bike", met: 7, cadence: 0 },
};
const EMPTY: Day = { steps: 0, water: 0, sleep: 0 };
const GLASS_ML = 250;
const DEFAULT_WEIGHT = 70;

const useHealth = appStore("health", {
  days: {} as Record<string, Day>,
  goal: 6000,
  weight: 0,
  workouts: [] as Workout[],
  active: null as { kind: Kind; start: number } | null,
});

/** Local calendar day as a key; `sv` formats dates as YYYY-MM-DD. */
const keyOf = (time: number) => new Date(time).toLocaleDateString("sv");
const updateToday = (patch: (day: Day) => Partial<Day>) =>
  useHealth.setState(({ days }) => {
    const key = keyOf(Date.now());
    const day = days[key] ?? EMPTY;
    return { days: { ...days, [key]: { ...day, ...patch(day) } } };
  });

function finishWorkout(): void {
  const { active, weight, workouts } = useHealth.getState();
  if (!active) return;
  const ms = Date.now() - active.start;
  const { met, cadence } = KINDS[active.kind];
  const kcal = Math.round((met * (weight || DEFAULT_WEIGHT) * ms) / 3600000);
  useHealth.setState({ active: null, workouts: [{ id: crypto.randomUUID(), ...active, ms, kcal }, ...workouts] });
  updateToday(day => ({ steps: day.steps + Math.round((cadence * ms) / 60000) }));
}

const HEART = "M50 88C18 66 6 48 6 31 6 17 17 8 29 8c9 0 16 5 21 13C55 13 62 8 71 8c12 0 23 9 23 23 0 17-12 35-44 57z";

/** Samsung Health's heart: one outline each for steps, active time and burnt calories, filling up with the day. */
function Hearts({ parts }: { parts: number[] }) {
  return (
    <svg viewBox="0 0 100 96" className="w-36 shrink-0" aria-hidden>
      {["#24b47e", "#3f8cf5", "#e6549a"].map((color, index) => {
        const scale = 1 - index * 0.27;
        return (
          <g key={color} transform={`translate(${50 - 50 * scale} ${46 - 46 * scale}) scale(${scale})`} fill="none" strokeWidth={9 / scale} strokeLinecap="round" strokeLinejoin="round">
            <path d={HEART} stroke={color} opacity={0.2} />
            {parts[index] > 0 && <path d={HEART} pathLength={100} stroke={color} strokeDasharray={`${Math.min(1, parts[index]) * 100} 100`} />}
          </g>
        );
      })}
    </svg>
  );
}

const ACTIVE_GOAL = 90;
const CALORIE_GOAL = 500;

/** `tone` is a text colour class for the icon. */
function Card({ icon, tone, title, trailing, children }: { icon: string; tone: string; title: string; trailing?: ReactNode; children?: ReactNode }) {
  return (
    <section className="mx-3 mb-3.5 rounded-card bg-surface-container p-5">
      <div className="flex items-center gap-3">
        <Icon name={icon} filled className={tone} />
        <h2 className="flex-1 text-title font-semibold">{title}</h2>
        {trailing}
      </div>
      {children}
    </section>
  );
}

/** The last seven days as goal markers: a filled dot is a day the step goal was reached. */
function Week({ days, goal }: { days: Record<string, Day>; goal: number }) {
  const lang = useLang();
  const now = new Date(useNow());
  return (
    <div className="mt-5 grid grid-cols-7 text-center text-label-sm text-on-surface-variant">
      {Array.from({ length: 7 }, (_, index) => {
        const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + index);
        const done = (days[keyOf(date.getTime())]?.steps ?? 0) >= goal;
        return (
          <span key={index} className={`flex flex-col items-center gap-1.5 ${index === 6 ? "font-bold text-on-surface" : ""}`}>
            <span className={`grid size-7 place-items-center rounded-full ${done ? "bg-[#22b07d] text-white" : "bg-surface-high"}`}>{done && <Icon name="check" size={16} />}</span>
            {formatDate(date, { weekday: "short" }, lang)}
          </span>
        );
      })}
    </div>
  );
}

function StepsPage({ os }: Pick<AppProps, "os">) {
  const t = useT(S);
  const lang = useLang();
  const { days, goal } = useHealth();
  const [extra, setExtra] = useState("");
  const steps = days[keyOf(useNow())]?.steps ?? 0;
  const add = () => {
    const amount = Math.round(Number(extra));
    if (amount > 0) updateToday(day => ({ steps: Math.min(200000, day.steps + amount) }));
    setExtra("");
  };
  return (
    <Scaffold title={t("steps")} onBack={os.back} large>
      <div className="flex flex-col items-center pb-6">
        <ProgressRing value={steps / goal}>
          <span className="text-center">
            <span className="block text-display font-semibold tabular-nums">{steps.toLocaleString(locale(lang))}</span>
            <span className="text-body text-on-surface-variant">{t("ofGoal", { n: goal.toLocaleString(locale(lang)) })}</span>
          </span>
        </ProgressRing>
      </div>
      <div className="mx-3 mb-3.5 rounded-card bg-surface-container px-5 pt-1 pb-5"><Week days={days} goal={goal} /></div>
      <div className="mx-3 mb-3.5 rounded-card bg-surface-container p-5">
        <p className="flex justify-between pb-2 text-body-lg font-medium"><span>{t("goal")}</span><span className="tabular-nums">{goal.toLocaleString(locale(lang))}</span></p>
        <Slider label={t("goal")} min={1000} max={20000} step={500} value={goal} onChange={value => useHealth.setState({ goal: value })} />
      </div>
      <div className="mx-3 mb-3.5 flex flex-col gap-4 rounded-card bg-surface-container p-5">
        <TextField label={t("addSteps")} type="number" value={extra} onChange={setExtra} />
        <Button variant="tonal" disabled={!(Number(extra) > 0)} onClick={add}>{t("add")}</Button>
        <p className="text-body text-on-surface-variant">{t("stepsHint")}</p>
      </div>
    </Scaffold>
  );
}

function ActiveWorkout({ kind, start }: { kind: Kind; start: number }) {
  const t = useT(S);
  const now = useNow("second");
  return (
    <div className="mt-4 flex items-center gap-4 rounded-2xl bg-primary-container px-4 py-3 text-on-primary-container">
      <Icon name={KINDS[kind].icon} size={28} />
      <span className="flex-1"><span className="block text-body">{t(kind)}</span><span className="text-headline-sm font-semibold tabular-nums">{formatDuration(Math.max(0, now - start))}</span></span>
      <Button onClick={finishWorkout}>{t("finish")}</Button>
    </div>
  );
}

function Health({ route, os }: AppProps) {
  const t = useT(S);
  const lang = useLang();
  const { days, goal, weight, workouts, active } = useHealth();
  const today = keyOf(useNow());
  const [draftWeight, setDraftWeight] = useState<string | null>(null);
  const day = days[today] ?? EMPTY;
  const number = (value: number) => value.toLocaleString(locale(lang));
  if (route === "steps") return <StepsPage os={os} />;
  if (route === "workouts") {
    return (
      <Scaffold title={t("history")} onBack={os.back} large>
        {workouts.map(workout => (
          <ListItem key={workout.id} icon={KINDS[workout.kind].icon} headline={t(workout.kind)} supporting={t("summary", { m: Math.round(workout.ms / 60000), k: number(workout.kcal) })} trailing={formatDate(workout.start, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }, lang)} />
        ))}
      </Scaffold>
    );
  }
  const minutesToday = Math.round(workouts.filter(workout => keyOf(workout.start) === today).reduce((sum, workout) => sum + workout.ms, 0) / 60000);
  // Walking burns roughly half a kilocalorie per kilogram and kilometre, about 1300 steps.
  const kcalToday = Math.round(workouts.filter(workout => keyOf(workout.start) === today).reduce((sum, workout) => sum + workout.kcal, 0) + (day.steps / 1300) * (weight || DEFAULT_WEIGHT) * 0.5);
  const parsedWeight = Number(draftWeight?.replace(",", "."));
  const validWeight = parsedWeight >= 20 && parsedWeight <= 400;
  const saveWeight = () => {
    useHealth.setState({ weight: Math.round(parsedWeight * 10) / 10 });
    setDraftWeight(null);
  };
  return (
    <Scaffold title={t("name")} large>
      <button type="button" onClick={() => os.push("steps")} className="ripple mx-3 mb-3.5 block w-[calc(100%-1.5rem)] rounded-card bg-surface-container p-5 text-left">
        <span className="block text-title font-semibold">{t("activity")}</span>
        <span className="mt-4 flex items-center gap-7">
          <Hearts parts={[day.steps / goal, minutesToday / ACTIVE_GOAL, kcalToday / CALORIE_GOAL]} />
          <span className="flex flex-col gap-3">
            {([["footprint", "#24b47e", number(day.steps), goal], ["schedule", "#3f8cf5", String(minutesToday), ACTIVE_GOAL], ["local_fire_department", "#e6549a", number(kcalToday), CALORIE_GOAL]] as const).map(([icon, color, value, target]) => (
              <span key={icon} className="flex items-center gap-2"><span className="flex" style={{ color }}><Icon name={icon} filled size={20} /></span><span className="text-title-lg font-bold tabular-nums">{value}</span><span className="text-note text-on-surface-variant">/{number(target)} {icon === "footprint" ? "" : icon === "schedule" ? t("min") : "kcal"}</span></span>
            ))}
          </span>
        </span>
      </button>

      <button type="button" onClick={() => os.push("steps")} className="ripple mx-3 mb-3.5 block w-[calc(100%-1.5rem)] rounded-card bg-surface-container p-5 text-left">
        <span className="flex items-center gap-3 text-title font-semibold"><Icon name="footprint" filled className="text-[#22b07d]" />{t("steps")}</span>
        <span className="mt-3 flex items-baseline gap-2"><span className="text-headline-lg font-semibold tabular-nums">{number(day.steps)}</span><span className="text-body text-on-surface-variant">{t("ofGoal", { n: number(goal) })}</span></span>
        <span className="mt-3 block h-2.5 overflow-hidden rounded-full bg-surface-high"><span className="anim block h-full rounded-full bg-[#22b07d]" style={{ width: `${Math.min(100, (day.steps / goal) * 100)}%` }} /></span>
        <Week days={days} goal={goal} />
      </button>

      <Card icon="exercise" tone="text-[#387aff]" title={t("exercise")} trailing={<span className="text-body text-on-surface-variant">{t("minutes", { n: minutesToday })}</span>}>
        {active ? <ActiveWorkout {...active} /> : (
          <div className="mt-4 flex flex-wrap gap-2">
            {(Object.keys(KINDS) as Kind[]).map(kind => <Chip key={kind} icon={KINDS[kind].icon} label={t(kind)} onClick={() => useHealth.setState({ active: { kind, start: Date.now() } })} />)}
          </div>
        )}
        {workouts.length > 0 && <Button variant="text" className="mt-2 -ml-3" onClick={() => os.push("workouts")}>{t("history")}</Button>}
      </Card>

      <Card
        icon="water_drop"
        tone="text-[#1fa2ff]"
        title={t("water")}
        trailing={
          <span className="flex gap-2">
            <IconButton icon="remove" variant="tonal" label={t("less")} disabled={!day.water} onClick={() => updateToday(({ water }) => ({ water: Math.max(0, water - 1) }))} />
            <IconButton icon="add" variant="tonal" label={t("add")} onClick={() => updateToday(({ water }) => ({ water: water + 1 }))} />
          </span>
        }
      >
        <p className="text-body-lg text-on-surface-variant">{t("glasses", { n: day.water, ml: number(day.water * GLASS_ML) })}</p>
      </Card>

      <Card icon="bedtime" tone="text-[#7a5cff]" title={t("sleep")} trailing={<span className="text-title tabular-nums">{t("hours", { n: number(day.sleep) })}</span>}>
        <div className="pt-3"><Slider label={t("sleep")} min={0} max={14} step={0.5} value={day.sleep} onChange={sleep => updateToday(() => ({ sleep }))} /></div>
      </Card>

      <Subheader>{t("weight")}</Subheader>
      <ListItem icon="monitor_weight" headline={weight ? t("kg", { n: number(weight) }) : t("enterWeight")} trailing={<Icon name="edit" size={20} />} onClick={() => setDraftWeight(weight ? String(weight) : "")} />
      <div className="h-6" />
      <Dialog open={draftWeight !== null} onClose={() => setDraftWeight(null)} title={t("weight")} actions={<><Button variant="text" onClick={() => setDraftWeight(null)}>{t("cancel")}</Button><Button variant="text" disabled={!validWeight} onClick={saveWeight}>{t("save")}</Button></>}>
        <TextField label={t("enterWeight")} type="number" value={draftWeight ?? ""} autoFocus onChange={setDraftWeight} />
      </Dialog>
    </Scaffold>
  );
}

/** Now Brief: today's steps and last night's sleep, once there is anything logged. */
function HealthBrief() {
  const t = useT(S);
  const lang = useLang();
  const { days, goal } = useHealth();
  const day = days[keyOf(useNow())];
  if (!day || (!day.steps && !day.sleep && !day.water)) return null;
  return (
    <span className="flex items-center gap-4">
      <Icon name="directions_walk" filled size={32} className="text-[#22b07d]" />
      <span className="min-w-0 flex-1">
        <span className="block text-title font-semibold tabular-nums">{day.steps.toLocaleString(locale(lang))} <span className="text-body font-normal text-on-surface-variant">{t("ofGoal", { n: goal.toLocaleString(locale(lang)) })}</span></span>
        <span className="mt-2 block h-2 overflow-hidden rounded-full bg-surface-high"><span className="block h-full rounded-full bg-[#22b07d]" style={{ width: `${Math.min(100, (day.steps / goal) * 100)}%` }} /></span>
        {day.sleep > 0 && <span className="mt-1.5 block text-body text-on-surface-variant">{t("sleep")}: {t("hours", { n: day.sleep })}</span>}
      </span>
    </span>
  );
}

export default {
  id: "health",
  name: S.name,
  icon: "ecg_heart",
  tint: { hue: 165 },
  description: S.description,
  Component: Health,
  Brief: HealthBrief,
} satisfies AppDef;
