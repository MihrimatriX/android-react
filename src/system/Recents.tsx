import { useEffect } from "react";
import { useInstalledApps, useT, useUsage, usageOf, dayKey, useNow } from "../kernel";
import { goHome, killTask, launch, useOs } from "../kernel/os";
import { Icon } from "../ui";
import { AppIcon } from "./AppIcon";
import { useHome } from "./home";
import { S } from "./strings";
import { screenRect, useUi } from "./store";
import { openSettings } from "./tiles";

/** Suggested apps under the cards: what is used most today, then the favourites. */
function Suggestions() {
  const installed = useInstalledApps();
  const now = useNow();
  const usage = useUsage(state => usageOf(state.days, dayKey(now)).apps);
  const dock = useHome(state => state.dock);
  const ids = [...Object.entries(usage).sort(([, a], [, b]) => b - a).map(([id]) => id), ...dock, "gallery", "calendar"];
  const apps = [...new Set(ids)].flatMap(id => installed.find(app => app.id === id) ?? []).slice(0, 4);
  return (
    <div className="grid w-full grid-cols-4 px-[0.9375rem]">
      {apps.map(app => <AppIcon key={app.id} app={app} label={false} onClick={event => void launch(app.id, screenRect(event.currentTarget))} />)}
    </div>
  );
}

/** Backdrop, "Close all" and suggestions of the overview; the cards themselves are the live task windows (see Tasks). */
export function Recents() {
  const t = useT(S);
  const recents = useOs(state => state.recents);
  const tasks = useOs(state => state.tasks);
  const scroll = useUi(state => state.recentsScroll);

  useEffect(() => {
    if (recents) useUi.setState({ recentsScroll: 0 });
  }, [recents]);
  useEffect(() => {
    const last = Math.max(0, tasks.length - 1);
    if (scroll > last || scroll < 0) useUi.setState({ recentsScroll: Math.min(last, Math.max(0, scroll)) });
  }, [tasks.length, scroll]);

  if (!recents) return null;
  const closeAll = () => {
    for (const task of tasks) killTask(task.id);
    goHome();
  };
  return (
    <>
      <div className="enter absolute inset-0 z-[9] grid place-items-center bg-black/25 backdrop-blur-2xl" onClick={goHome}>
        {tasks.length === 0 && <p className="text-title text-white">{t("noRecents")}</p>}
      </div>
      {tasks.length > 0 && (
        <div className="enter absolute inset-x-0 z-20 flex items-center justify-between pr-3 pl-3.5 text-white" style={{ top: "calc(var(--inset-top) + 0.75rem)" }}>
          <button type="button" onClick={() => openSettings("care")} className="ripple h-8 rounded-full bg-white/22 px-4 text-label-sm font-semibold">{t("activeApps", { n: tasks.length })}</button>
          <button type="button" aria-label={t("settings")} onClick={() => openSettings("home")} className="ripple grid size-10 place-items-center rounded-full"><Icon name="more_vert" /></button>
        </div>
      )}
      <div className="enter absolute inset-x-0 z-20 flex flex-col items-center gap-10" style={{ bottom: "calc(var(--inset-bottom) + 0.875rem)" }}>
        {tasks.length > 0 && <button type="button" onClick={closeAll} className="ripple h-12 w-50 rounded-full bg-white/25 text-title font-semibold text-white">{t("closeAll")}</button>}
        <Suggestions />
      </div>
    </>
  );
}
