import { useEffect, useState, type PointerEvent } from "react";
import { closeBackgroundApps, formatSize, restart, useBackHandler, useBattery, useFileIndex, useOpenApps, useSettings, useT, type Os } from "../../kernel";
import { Button, Icon, ListItem, ProgressRing, Scaffold, Spinner } from "../../ui";
import { Badge, Gap, isSecure, PhonePicture, S, type Key } from "./common";

export const BUILD = "BP2A.250605.031.WD901BTR";

const CATEGORIES: Array<[Key, (mime: string) => boolean, string]> = [
  ["images", mime => mime.startsWith("image/"), "#ec5f9b"], ["videos", mime => mime.startsWith("video/"), "#7a55e6"], ["audio", mime => mime.startsWith("audio/"), "#de8226"],
  ["documents", mime => mime.startsWith("text/") || mime.includes("pdf"), "#3f86f4"], ["other", () => true, "#8b919c"],
];

/** Software update: the version over a soft glow, with the check button in thumb reach. */
export function UpdatePage({ os }: { os: Os }) {
  const t = useT(S);
  const [state, setState] = useState<"idle" | "checking" | "done">("idle");
  useEffect(() => {
    if (state !== "checking") return;
    const timer = setTimeout(() => setState("done"), 1800);
    return () => clearTimeout(timer);
  }, [state]);
  const glow = "radial-gradient(55% 34% at 38% 44%, oklch(0.72 0.14 255 / 0.55), transparent 72%), radial-gradient(46% 30% at 68% 56%, oklch(0.8 0.14 55 / 0.5), transparent 72%)";
  return (
    <div className="relative h-full bg-surface">
      <div aria-hidden className={`absolute inset-0 ${state === "checking" ? "animate-pulse" : ""}`} style={{ background: glow }} />
      <div className="relative h-full">
        <Scaffold title={t("update")} onBack={os.back} className="bg-transparent text-on-surface">
          <div className="flex h-full flex-col items-center justify-center px-8 pb-24 text-center">
            <p className="text-display font-semibold tracking-tight">One UI 8.0</p>
            <p className="mt-2 text-body-lg text-on-surface-variant">{t("osNote")} • {BUILD}</p>
            <p aria-live="polite" className="mt-10 flex h-8 items-center gap-2 text-title">
              {state === "checking" && <><Spinner />{t("checking")}</>}
              {state === "done" && <><Icon name="check_circle" filled className="text-primary" />{t("upToDate")}</>}
            </p>
          </div>
          <div className="absolute inset-x-6 bottom-6"><Button className="h-13 w-full text-title" disabled={state === "checking"} onClick={() => setState("checking")}>{t(state === "done" ? "checkNow" : "checkUpdates")}</Button></div>
        </Scaffold>
      </div>
    </div>
  );
}

/** Files on the device by kind, as One UI's coloured storage bar. */
function StorageUsage() {
  const t = useT(S);
  const files = useFileIndex(state => state.entries);
  const categoryOf = (mime: string) => CATEGORIES.find(([, test]) => test(mime))?.[0] ?? "other";
  const sizes = CATEGORIES.map(([key, , color]) => ({ key, color, size: files.filter(file => categoryOf(file.mime) === key).reduce((sum, file) => sum + file.size, 0) }));
  const total = sizes.reduce((sum, item) => sum + item.size, 0);
  return (
    <>
      <div className="card-row px-5 pt-4 pb-5">
        <p className="flex justify-between text-body-lg font-medium"><span>{t("storage")}</span><span>{formatSize(total)}</span></p>
        <div className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded-full bg-surface-high">
          {sizes.filter(item => item.size > 0).map(item => <span key={item.key} style={{ background: item.color, width: `${(item.size / (total || 1)) * 100}%` }} />)}
        </div>
      </div>
      {sizes.map(item => <ListItem key={item.key} leading={<span className="size-3 rounded-full" style={{ background: item.color }} />} headline={t(item.key)} trailing={formatSize(item.size)} />)}
    </>
  );
}

export function CarePage({ os }: { os: Os }) {
  const t = useT(S);
  const openApps = useOpenApps();
  const { level } = useBattery();
  const secure = useSettings(state => isSecure(state.lock.kind));
  // Settings itself is always one of the open tasks.
  const score = Math.max(20, 100 - (openApps - 1) * 5 - (secure ? 0 : 5) - (level < 0.2 ? 10 : 0));
  return (
    <Scaffold title={t("care")} onBack={os.back} large>
      <div className="mx-3 mb-3.5 flex items-center gap-5 rounded-card bg-surface-container p-5">
        <PhonePicture className="h-32 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-title-lg font-semibold">Galaxy S22</p>
          <p className="text-body text-on-surface-variant">One UI 8.0</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="tonal" className="px-4" onClick={() => void os.startActivity({ app: "bixby", action: "MAIN" })}>{t("askBixby")}</Button>
            <Button variant="tonal" className="px-4" onClick={() => os.push("diagnostics")}>{t("diagnostics")}</Button>
          </div>
        </div>
      </div>
      <div className="mx-3 mb-3.5 flex flex-col items-center gap-3 rounded-card bg-surface-container py-6">
        <ProgressRing value={score / 100}><span className="text-display font-semibold tabular-nums">{score}</span></ProgressRing>
        <p className="text-body-lg text-on-surface-variant">{t(openApps > 1 ? "couldImprove" : "allGood")}</p>
        <Button onClick={() => os.toast(t("optimized", { n: closeBackgroundApps() }))}>{t("optimize")}</Button>
      </div>
      <ListItem leading={<Badge icon="battery_full" hue={160} />} headline={t("battery")} trailing={t("level", { n: Math.round(level * 100) })} onClick={() => os.push("battery")} />
      <ListItem leading={<Badge icon="memory" hue={265} />} headline={t("memory")} trailing={t("openApps", { n: openApps })} />
      <ListItem leading={<Badge icon="shield" hue={235} />} headline={t("security")} trailing={t(secure ? "secured" : "needsLock")} onClick={() => os.push("security")} />
      <Gap />
      <StorageUsage />
      <Gap />
      <ListItem icon="restart_alt" headline={t("restart")} onClick={restart} />
      <Gap />
    </Scaffold>
  );
}


const COLUMNS = 6;
const CELLS = COLUMNS * 12;
const COLOURS = ["#ff0000", "#00ff00", "#0000ff", "#ffffff", "#000000"];

/** Full-screen touch test: every square must be crossed by a finger. */
function TouchTest({ onDone }: { onDone: (passed: boolean) => void }) {
  const t = useT(S);
  const [painted, setPainted] = useState<ReadonlySet<number>>(new Set());
  useBackHandler(() => onDone(false));
  const paint = (event: PointerEvent) => {
    if (!event.buttons) return;
    const cell = document.elementsFromPoint(event.clientX, event.clientY).find(element => element instanceof HTMLElement && element.dataset.cell) as HTMLElement | undefined;
    if (!cell || painted.has(Number(cell.dataset.cell))) return;
    const next = new Set(painted).add(Number(cell.dataset.cell));
    setPainted(next);
    if (next.size === CELLS) onDone(true);
  };
  return (
    <div onPointerDown={paint} onPointerMove={paint} className="fixed inset-0 z-50 grid touch-none grid-cols-6 bg-white">
      {Array.from({ length: CELLS }, (_, cell) => <span key={cell} data-cell={String(cell)} className={`border border-black/10 ${painted.has(cell) ? "bg-[#34c26b]" : ""}`} />)}
      {!painted.size && <p className="pointer-events-none absolute inset-0 grid place-items-center text-title text-black">{t("testTouchHint")}</p>}
    </div>
  );
}

function ColourTest({ onDone }: { onDone: () => void }) {
  const t = useT(S);
  const [index, setIndex] = useState(0);
  useBackHandler(onDone);
  return (
    <button type="button" onClick={() => (index + 1 < COLOURS.length ? setIndex(index + 1) : onDone())} className="fixed inset-0 z-50 text-title text-white mix-blend-normal" style={{ background: COLOURS[index] }}>
      {!index && t("testDisplayHint")}
    </button>
  );
}

type TestId = "testTouch" | "testDisplay" | "testSpeaker" | "testVibration" | "testCamera" | "testMicrophone";
const TESTS: { id: TestId; icon: string; hue: number }[] = [
  { id: "testTouch", icon: "touch_app", hue: 255 }, { id: "testDisplay", icon: "palette", hue: 330 }, { id: "testSpeaker", icon: "volume_up", hue: 285 },
  { id: "testVibration", icon: "vibration", hue: 45 }, { id: "testCamera", icon: "photo_camera", hue: 150 }, { id: "testMicrophone", icon: "mic", hue: 25 },
];

export function DiagnosticsPage({ os }: { os: Os }) {
  const t = useT(S);
  const [results, setResults] = useState<Partial<Record<TestId, Key>>>({});
  const [running, setRunning] = useState<TestId | null>(null);
  const report = (id: TestId, result?: Key) => {
    setRunning(null);
    if (result) setResults(all => ({ ...all, [id]: result }));
  };
  const find = async (id: TestId, kind: MediaDeviceKind) => {
    const devices = (await navigator.mediaDevices?.enumerateDevices().catch(() => [])) ?? [];
    report(id, devices.some(device => device.kind === kind) ? "passed" : "notFound");
  };
  const run = (id: TestId) => {
    if (id === "testTouch" || id === "testDisplay") return setRunning(id);
    if (id === "testCamera") return void find(id, "videoinput");
    if (id === "testMicrophone") return void find(id, "audioinput");
    if (id === "testSpeaker") os.sound("success");
    else os.vibrate([250, 120, 250]);
    report(id, "played");
  };
  return (
    <Scaffold title={t("diagnostics")} onBack={os.back} large subtitle={t("diagnosticsHint")}>
      {TESTS.map(({ id, icon, hue }) => {
        const result = results[id];
        return <ListItem key={id} leading={<Badge icon={icon} hue={hue} />} headline={t(id)} supporting={result && t(result)} trailing={<Button variant="tonal" className="px-4" onClick={() => run(id)}>{t("runTest")}</Button>} />;
      })}
      <Gap />
      {running === "testTouch" && <TouchTest onDone={passed => report("testTouch", passed ? "passed" : undefined)} />}
      {running === "testDisplay" && <ColourTest onDone={() => report("testDisplay", "passed")} />}
    </Scaffold>
  );
}
