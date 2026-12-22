import { every, useBattery } from "./device";
import { getSettings, setSettings } from "./settings";
import { persisted } from "./storage";
import type { SystemSettings, Text } from "./types";

type Patch = Partial<SystemSettings>;

export interface Mode {
  id: string;
  icon: string;
  hue: number;
  name: Text;
  hint: Text;
  patch: Patch;
}

export interface Routine extends Mode {
  when: (now: Date, battery: { level: number; charging: boolean }) => boolean;
}

/** One UI "Modes": the user switches one on; its settings apply until it is switched off again. */
export const MODES: Mode[] = [
  { id: "sleep", icon: "bedtime", hue: 285, name: ["Uyku", "Sleep"], hint: ["Sessiz, koyu tema, göz konforu", "Mute, dark theme, eye comfort"], patch: { dnd: true, ringer: "silent", theme: "dark", eyeComfort: true, brightness: 0.4 } },
  { id: "work", icon: "work", hue: 230, name: ["İş", "Work"], hint: ["Yalnızca titreşim", "Vibrate only"], patch: { ringer: "vibrate", dnd: false } },
  { id: "driving", icon: "directions_car", hue: 155, name: ["Sürüş", "Driving"], hint: ["Konum açık, zil sesi yüksek", "Location on, loud ringer"], patch: { location: true, bluetooth: true, ringer: "sound" } },
  { id: "exercise", icon: "directions_run", hue: 45, name: ["Egzersiz", "Exercise"], hint: ["Tam parlaklık, Bluetooth açık", "Full brightness, Bluetooth on"], patch: { brightness: 1, bluetooth: true, dnd: true } },
  { id: "relax", icon: "self_improvement", hue: 340, name: ["Dinlenme", "Relax"], hint: ["Rahatsız Etmeyin ve göz konforu", "Do Not Disturb and eye comfort"], patch: { dnd: true, eyeComfort: true } },
];

const isNight = (now: Date) => now.getHours() >= 23 || now.getHours() < 7;

/** One UI "Routines": while the condition holds the settings apply; afterwards the old values return. */
export const ROUTINES: Routine[] = [
  { id: "night", icon: "dark_mode", hue: 270, name: ["Gece rutini", "Night routine"], hint: ["23.00–07.00 arası: göz konforu ve Rahatsız Etmeyin", "11 PM–7 AM: eye comfort and Do Not Disturb"], when: isNight, patch: { eyeComfort: true, dnd: true } },
  { id: "lowBattery", icon: "battery_alert", hue: 25, name: ["Pil azaldığında", "When battery is low"], hint: ["Pil %20'nin altında: güç tasarrufu", "Battery below 20%: power saving"], when: (_, battery) => !battery.charging && battery.level < 0.2, patch: { batterySaver: true } },
  { id: "charging", icon: "bolt", hue: 150, name: ["Şarj olurken", "While charging"], hint: ["Always On Display açılır", "Turns on Always On Display"], when: (_, battery) => battery.charging, patch: { aod: true } },
];

export const useModes = persisted("system/modes", {
  active: null as string | null,
  /** Values to put back when the active mode ends. */
  restore: null as Patch | null,
  routines: [] as string[],
  /** Routines whose condition currently holds, with the values to put back afterwards. */
  running: {} as Record<string, Patch>,
});

function apply(patch: Patch): Patch {
  const settings = getSettings();
  const previous = Object.fromEntries(Object.keys(patch).map(key => [key, settings[key as keyof SystemSettings]])) as Patch;
  setSettings(patch);
  return previous;
}

export function setMode(id: string | null): void {
  const { restore } = useModes.getState();
  if (restore) setSettings(restore);
  const mode = MODES.find(item => item.id === id);
  useModes.setState({ active: mode?.id ?? null, restore: mode ? apply(mode.patch) : null });
}

function checkRoutines(): void {
  const { routines, running } = useModes.getState();
  const now = new Date();
  for (const routine of ROUTINES) {
    const holds = routines.includes(routine.id) && routine.when(now, useBattery.getState());
    const previous = running[routine.id];
    if (holds === !!previous) continue;
    const rest = Object.fromEntries(Object.entries(useModes.getState().running).filter(([id]) => id !== routine.id));
    if (previous) setSettings(previous);
    useModes.setState({ running: holds ? { ...rest, [routine.id]: apply(routine.patch) } : rest });
  }
}

export function setRoutine(id: string, on: boolean): void {
  useModes.setState(({ routines }) => ({ routines: on ? [...new Set([...routines, id])] : routines.filter(item => item !== id) }));
  checkRoutines();
}

every(5000, checkRoutines);
