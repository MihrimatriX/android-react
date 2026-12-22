import { useState } from "react";
import { appStore, COMMON, formatPercent, pick, useLang, useT, type AppDef, type AppProps, type Lang, type Text } from "../kernel";
import { Button, Chip, Dialog, Fab, Icon, IconButton, Scaffold, Sheet, Slider, Switch, TextField } from "../ui";

const S = {
  ...COMMON,
  name: ["SmartThings", "SmartThings"],
  description: ["Sanal evinizdeki ışık, priz ve cihazları yönetin", "Control the lights, plugs and appliances of a virtual home"],
  home: ["Evim", "My home"], active: ["{n} cihaz açık", "{n} devices on"], allOff: ["Tüm cihazlar kapalı", "Everything is off"],
  scenes: ["Senaryolar", "Scenes"], away: ["Evden çıkıyorum", "Leaving home"], movie: ["Film gecesi", "Movie night"], sleep: ["İyi geceler", "Good night"], morning: ["Günaydın", "Good morning"], applied: ["{scene} çalıştırıldı", "{scene} ran"],
  on: ["Açık", "On"], off: ["Kapalı", "Off"], locked: ["Kilitli", "Locked"], unlocked: ["Kilit açık", "Unlocked"], cleaning: ["Temizliyor", "Cleaning"], docked: ["İstasyonda", "Docked"], heating: ["{n}° hedef", "Set to {n}°"],
  brightness: ["Parlaklık", "Brightness"], colour: ["Işık rengi", "Light colour"], temperature: ["Hedef sıcaklık", "Target temperature"], volume: ["Ses", "Volume"],
  addDevice: ["Cihaz ekle", "Add device"], deviceName: ["Cihaz adı", "Device name"], room: ["Oda", "Room"], remove: ["Cihazı kaldır", "Remove device"],
  living: ["Salon", "Living room"], bedroom: ["Yatak odası", "Bedroom"], kitchen: ["Mutfak", "Kitchen"], hall: ["Giriş", "Hallway"], lower: ["Azalt", "Lower"], raise: ["Artır", "Raise"],
  note: ["Buradaki cihazlar sanaldır; gerçek bir eve bağlanmaz.", "These devices are virtual and not connected to a real home."],
} as const;

type Kind = "light" | "plug" | "thermostat" | "lock" | "tv" | "vacuum" | "speaker" | "blind";
type Room = "living" | "bedroom" | "kitchen" | "hall";
interface Device {
  id: string;
  kind: Kind;
  name: Text | string;
  room: Room;
  on: boolean;
  /** Brightness or volume, 0–1. */
  level: number;
  hue: number;
  degrees: number;
}

const KINDS: Record<Kind, { icon: string; name: Text; tone: string }> = {
  light: { icon: "lightbulb", name: ["Ampul", "Light"], tone: "bg-[#ffc63d]" },
  plug: { icon: "outlet", name: ["Akıllı priz", "Smart plug"], tone: "bg-[#34c26b]" },
  thermostat: { icon: "thermostat", name: ["Termostat", "Thermostat"], tone: "bg-[#ff7a45]" },
  lock: { icon: "lock", name: ["Kapı kilidi", "Door lock"], tone: "bg-[#387aff]" },
  tv: { icon: "tv", name: ["Televizyon", "TV"], tone: "bg-[#6f5cff]" },
  vacuum: { icon: "robot_2", name: ["Robot süpürge", "Robot vacuum"], tone: "bg-[#12b5b0]" },
  speaker: { icon: "speaker", name: ["Hoparlör", "Speaker"], tone: "bg-[#e0559a]" },
  blind: { icon: "blinds", name: ["Perde", "Blinds"], tone: "bg-[#8a94a8]" },
};
const ROOMS: Room[] = ["living", "bedroom", "kitchen", "hall"];
const device = (id: string, kind: Kind, room: Room, name: Text | string, patch: Partial<Device> = {}): Device => ({ id, kind, room, name, on: false, level: 0.7, hue: 80, degrees: 22, ...patch });

const useHome = appStore("smartthings", {
  devices: [
    device("ceiling", "light", "living", ["Tavan lambası", "Ceiling light"], { on: true }), device("tv", "tv", "living", ["Televizyon", "TV"], { level: 0.3 }),
    device("heat", "thermostat", "living", ["Termostat", "Thermostat"], { on: true }), device("vacuum", "vacuum", "living", ["Robot süpürge", "Robot vacuum"]),
    device("bed", "light", "bedroom", ["Başucu lambası", "Bedside lamp"], { level: 0.35, hue: 55 }), device("blind", "blind", "bedroom", ["Perde", "Blinds"], { on: true }),
    device("coffee", "plug", "kitchen", ["Kahve makinesi", "Coffee maker"]), device("door", "lock", "hall", ["Dış kapı", "Front door"], { on: true }),
  ] as Device[],
});

const change = (id: string, patch: Partial<Device>) => useHome.setState(({ devices }) => ({ devices: devices.map(item => (item.id === id ? { ...item, ...patch } : item)) }));

type Scene = "morning" | "away" | "movie" | "sleep";
/** What each scene does to a device; undefined leaves it alone. */
const SCENES: Record<Scene, { icon: string; tone: string; act: (item: Device) => Partial<Device> | undefined }> = {
  morning: { icon: "wb_sunny", tone: "from-[#ffb347] to-[#ff7f6b]", act: item => ({ light: { on: item.room === "kitchen", level: 0.9 }, plug: { on: true }, blind: { on: true }, thermostat: { on: true, degrees: 22 } } as Partial<Record<Kind, Partial<Device>>>)[item.kind] },
  away: { icon: "directions_walk", tone: "from-[#4d8dff] to-[#3f5fe0]", act: item => (item.kind === "lock" || item.kind === "vacuum" ? { on: true } : { on: false }) },
  movie: { icon: "movie", tone: "from-[#8a5cff] to-[#d0559a]", act: item => ({ light: { on: item.room === "living", level: 0.15, hue: 290 }, tv: { on: true, level: 0.5 }, blind: { on: false } } as Partial<Record<Kind, Partial<Device>>>)[item.kind] },
  sleep: { icon: "bedtime", tone: "from-[#2f3f9e] to-[#6a4bb5]", act: item => (item.kind === "lock" ? { on: true } : item.kind === "thermostat" ? { on: true, degrees: 19 } : { on: false }) },
};

const nameOf = (item: Device, lang: Lang) => (typeof item.name === "string" ? item.name : pick(item.name, undefined, lang));

function useStatus() {
  const t = useT(S);
  const lang = useLang();
  return (item: Device) => {
    if (item.kind === "lock") return t(item.on ? "locked" : "unlocked");
    if (item.kind === "vacuum") return t(item.on ? "cleaning" : "docked");
    if (item.kind === "thermostat" && item.on) return t("heating", { n: item.degrees });
    if ((item.kind === "light" || item.kind === "tv" || item.kind === "speaker") && item.on) return `${t("on")} • ${formatPercent(item.level * 100, lang)}`;
    return t(item.on ? "on" : "off");
  };
}

function DeviceCard({ item, onOpen }: { item: Device; onOpen: () => void }) {
  const lang = useLang();
  const status = useStatus();
  const { icon, tone } = KINDS[item.kind];
  const lit = item.kind === "light" && item.on;
  return (
    <div className="relative rounded-card bg-surface-container">
      <button type="button" onClick={onOpen} className="ripple flex h-32 w-full flex-col justify-end rounded-card p-4 text-left">
        <span className="block w-full truncate text-title-sm font-semibold">{nameOf(item, lang)}</span>
        <span className="block w-full truncate text-body-sm text-on-surface-variant">{status(item)}</span>
      </button>
      <button
        type="button"
        role="switch"
        aria-checked={item.on}
        aria-label={nameOf(item, lang)}
        onClick={() => change(item.id, { on: !item.on })}
        className={`anim absolute top-3.5 left-3.5 grid size-11 place-items-center rounded-full active:scale-90 ${item.on ? `text-white ${tone}` : "bg-surface-high text-on-surface-variant"}`}
        style={lit ? { background: `oklch(0.82 0.15 ${item.hue})`, boxShadow: `0 0 ${item.level * 26}px oklch(0.82 0.15 ${item.hue} / 0.7)` } : undefined}
      >
        <Icon name={item.kind === "lock" && !item.on ? "lock_open" : icon} filled={item.on} />
      </button>
    </div>
  );
}

function DeviceSheet({ item, onClose }: { item: Device; onClose: () => void }) {
  const t = useT(S);
  const lang = useLang();
  const status = useStatus();
  const remove = () => {
    onClose();
    useHome.setState(({ devices }) => ({ devices: devices.filter(other => other.id !== item.id) }));
  };
  return (
    <Sheet open onClose={onClose} title={nameOf(item, lang)}>
      <div className="flex flex-col gap-5 px-6 pb-4">
        <div className="flex items-center justify-between text-body-lg"><span>{status(item)}</span><Switch checked={item.on} label={nameOf(item, lang)} onChange={on => change(item.id, { on })} /></div>
        {(item.kind === "light" || item.kind === "tv" || item.kind === "speaker") && <div><p className="pb-2 text-label text-on-surface-variant">{t(item.kind === "light" ? "brightness" : "volume")}</p><Slider label={t("brightness")} min={0.05} value={item.level} onChange={level => change(item.id, { level, on: true })} /></div>}
        {item.kind === "light" && (
          <div>
            <p className="pb-2 text-label text-on-surface-variant">{t("colour")}</p>
            <div className="flex justify-between">{[80, 40, 15, 330, 290, 250, 200, 145].map(hue => <button key={hue} type="button" aria-label={`${t("colour")} ${hue}`} aria-pressed={item.hue === hue} onClick={() => change(item.id, { hue, on: true })} className={`size-8 rounded-full ${item.hue === hue ? "ring-2 ring-primary ring-offset-2 ring-offset-surface-low" : ""}`} style={{ background: `oklch(0.82 0.15 ${hue})` }} />)}</div>
          </div>
        )}
        {item.kind === "thermostat" && (
          <div className="flex items-center justify-between">
            <IconButton icon="remove" label={t("lower")} variant="tonal" size={52} onClick={() => change(item.id, { degrees: Math.max(10, item.degrees - 1), on: true })} />
            <p className="text-center"><span className="block text-display font-semibold tabular-nums">{item.degrees}°</span><span className="text-body-sm text-on-surface-variant">{t("temperature")}</span></p>
            <IconButton icon="add" label={t("raise")} variant="tonal" size={52} onClick={() => change(item.id, { degrees: Math.min(30, item.degrees + 1), on: true })} />
          </div>
        )}
        <Button variant="tonal" onClick={remove}>{t("remove")}</Button>
      </div>
    </Sheet>
  );
}

function AddDevice({ onClose }: { onClose: () => void }) {
  const t = useT(S);
  const lang = useLang();
  const [kind, setKind] = useState<Kind>("light");
  const [room, setRoom] = useState<Room>("living");
  const [name, setName] = useState("");
  const add = () => {
    useHome.setState(({ devices }) => ({ devices: [...devices, device(crypto.randomUUID(), kind, room, name.trim() || KINDS[kind].name)] }));
    onClose();
  };
  return (
    <Dialog open onClose={onClose} title={t("addDevice")} actions={<><Button variant="text" onClick={onClose}>{t("cancel")}</Button><Button variant="text" onClick={add}>{t("save")}</Button></>}>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-4 gap-2">
          {(Object.keys(KINDS) as Kind[]).map(id => (
            <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)} className={`ripple flex flex-col items-center gap-1 rounded-2xl py-3 text-center text-[0.6875rem] leading-tight ${kind === id ? "bg-primary-container text-on-primary-container" : "bg-surface-high"}`}><Icon name={KINDS[id].icon} filled={kind === id} />{pick(KINDS[id].name, undefined, lang)}</button>
          ))}
        </div>
        <TextField label={t("deviceName")} value={name} onChange={setName} placeholder={pick(KINDS[kind].name, undefined, lang)} />
        <div className="flex flex-wrap gap-2">{ROOMS.map(id => <Chip key={id} label={t(id)} selected={room === id} onClick={() => setRoom(id)} />)}</div>
      </div>
    </Dialog>
  );
}

function SmartThings({ os }: AppProps) {
  const t = useT(S);
  const devices = useHome(state => state.devices);
  const [opened, setOpened] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const current = devices.find(item => item.id === opened);
  const on = devices.filter(item => item.on).length;
  const run = (scene: Scene) => {
    useHome.setState({ devices: devices.map(item => ({ ...item, ...SCENES[scene].act(item) })) });
    os.toast(t("applied", { scene: t(scene) }));
  };
  return (
    <Scaffold title={t("home")} large subtitle={on ? t("active", { n: on }) : t("allOff")} fab={<Fab icon="add" label={t("addDevice")} onClick={() => setAdding(true)} />}>
      <h2 className="px-7 pb-2 text-title-sm font-semibold text-on-surface-variant">{t("scenes")}</h2>
      <div className="grid grid-cols-2 gap-2.5 px-3">
        {(Object.keys(SCENES) as Scene[]).map(scene => (
          <button key={scene} type="button" onClick={() => run(scene)} className={`ripple flex h-15 items-center gap-3 rounded-full bg-gradient-to-r px-4 text-left text-label font-semibold text-white ${SCENES[scene].tone}`}><Icon name={SCENES[scene].icon} filled />{t(scene)}</button>
        ))}
      </div>
      {ROOMS.map(room => {
        const list = devices.filter(item => item.room === room);
        return list.length > 0 && (
          <section key={room}>
            <h2 className="px-7 pt-5 pb-2 text-title-sm font-semibold text-on-surface-variant">{t(room)}</h2>
            <div className="grid grid-cols-2 gap-2.5 px-3">{list.map(item => <DeviceCard key={item.id} item={item} onOpen={() => setOpened(item.id)} />)}</div>
          </section>
        );
      })}
      <p className="px-8 pt-6 pb-24 text-center text-body-sm text-on-surface-variant">{t("note")}</p>
      {current && <DeviceSheet item={current} onClose={() => setOpened(null)} />}
      {adding && <AddDevice onClose={() => setAdding(false)} />}
    </Scaffold>
  );
}

export default {
  id: "smartthings",
  name: S.name,
  icon: "hub",
  tint: { hue: 240 },
  description: S.description,
  Component: SmartThings,
} satisfies AppDef;
