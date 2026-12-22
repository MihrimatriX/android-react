import { useState, type PointerEvent } from "react";
import { getApp, haptic, pick, useBackHandler, useInstalledApps, useLang, useSettings, useT, type AppDef } from "../kernel";
import { launch, launchPopup } from "../kernel/os";
import { usePower } from "../kernel/power";
import { AppGlyph, Checkbox, Icon, IconButton, ListItem, Sheet, useDrag, useLongPress } from "../ui";
import { S } from "./strings";
import { popupRect, screenRect, useUi } from "./store";

/** One UI Edge panel: a handle on the right edge that pulls out a strip of favourite apps over any screen. */
export function EdgePanel() {
  const enabled = useSettings(state => state.edgePanel);
  const locked = usePower(state => state.locked);
  const open = useUi(state => state.edge);
  const setOpen = (edge: boolean) => useUi.setState({ edge });
  const drag = useDrag({ axis: "x", onEnd: ({ dx }) => dx < -20 && setOpen(true) });
  const t = useT(S);
  // The handle is only a few pixels wide: without capture a quick pull leaves it before the drag is recognised.
  const onPointerDown = (event: PointerEvent) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.onPointerDown(event);
  };
  if (!enabled || locked) return null;
  return (
    <>
      <button type="button" aria-label={t("tileEdge")} {...drag} onPointerDown={onPointerDown} onClick={() => setOpen(true)} className="absolute top-[22%] right-0 z-[47] flex h-24 w-4 touch-none justify-end py-1">
        <span className="h-full w-1 rounded-l-full bg-white/60 shadow-[0_0_2px_rgb(0_0_0/0.5)]" />
      </button>
      {open && <Strip onClose={() => setOpen(false)} />}
    </>
  );
}

/** Tap opens the app full screen, a long press opens it in a pop-up window. */
function EdgeApp({ app, onClose }: { app: AppDef; onClose: () => void }) {
  const t = useT(S);
  const lang = useLang();
  const name = pick(app.name, undefined, lang);
  const popup = useLongPress(() => {
    haptic("medium");
    onClose();
    launchPopup(app.id, popupRect());
  });
  return (
    <button
      type="button"
      aria-label={name}
      title={t("popupHint")}
      {...popup}
      onClick={event => {
        onClose();
        void launch(app.id, screenRect(event.currentTarget));
      }}
      className="flex w-16 shrink-0 flex-col items-center gap-1 transition-transform active:scale-90"
    >
      <AppGlyph app={app} size={44} />
      <span className="w-full truncate text-center text-[0.625rem] leading-3">{name}</span>
    </button>
  );
}

function Strip({ onClose }: { onClose: () => void }) {
  const t = useT(S);
  const lang = useLang();
  const installed = useInstalledApps();
  const chosen = useSettings(state => state.edgeApps);
  const [editing, setEditing] = useState(false);
  useBackHandler(onClose);
  const drag = useDrag({ axis: "x", onEnd: ({ dx }) => dx > 30 && onClose() });
  const apps = chosen.filter(id => installed.some(app => app.id === id)).flatMap(id => getApp(id) ?? []);
  const toggle = (id: string, on: boolean) => useSettings.setState({ edgeApps: on ? [...chosen, id] : chosen.filter(item => item !== id) });
  return (
    <div className="absolute inset-0 z-[48]" onClick={onClose}>
      <div
        {...drag}
        onClick={event => event.stopPropagation()}
        className="absolute top-[14%] right-2 flex max-h-[72%] w-20 animate-[edge-in_260ms_var(--ease-decelerate)] flex-col items-center gap-3 rounded-4xl bg-surface-container/80 pt-4 pb-2 text-on-surface shadow-2xl backdrop-blur-2xl"
      >
        <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
          {apps.map(app => <EdgeApp key={app.id} app={app} onClose={onClose} />)}
        </div>
        <IconButton icon="edit" label={t("edit")} onClick={() => setEditing(true)} />
      </div>
      <div onClick={event => event.stopPropagation()}>
        <Sheet open={editing} onClose={() => setEditing(false)} title={<span className="flex items-center gap-2"><Icon name="right_panel_open" />{t("edgeApps")}</span>}>
          {installed.map(app => (
            <ListItem key={app.id} leading={<AppGlyph app={app} size={36} />} headline={pick(app.name, undefined, lang)} trailing={<Checkbox checked={chosen.includes(app.id)} label={pick(app.name, undefined, lang)} onChange={on => toggle(app.id, on)} />} onClick={() => toggle(app.id, !chosen.includes(app.id))} />
          ))}
        </Sheet>
      </div>
    </div>
  );
}
