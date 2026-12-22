import { useRef, useState } from "react";
import { create } from "zustand";
import { appStore, basename, COMMON, dirname, fileStamp, fileUrl, formatDate, formatDuration, formatSize, join, pick, takenPath, uniquePath, useLang, useMedia, useT, type AppDef, type AppProps, type FileEntry, type Os } from "../kernel";
import { Button, Dialog, EmptyState, Icon, IconButton, ListItem, Scaffold, SearchField, Sheet, TextField, useFrame } from "../ui";

const S = {
  ...COMMON,
  name: ["Ses Kaydedici", "Voice Recorder"],
  description: ["Ses kaydedin, dinleyin ve paylaşın", "Record, play back and share audio"],
  record: ["Kaydet", "Record"],
  recording: ["Kaydediliyor", "Recording"],
  paused: ["Duraklatıldı", "Paused"],
  resume: ["Sürdür", "Resume"],
  all: ["Tüm kayıtlar", "All recordings"],
  count: ["{n} kayıt", "{n} recordings"],
  fileName: ["Kayıt", "Recording"],
  noRecordings: ["Kayıt yok", "No recordings"],
  noRecordingsHint: ["Kayda başlamak için düğmeye dokunun", "Tap the button to start recording"],
  needMic: ["Kayıt için mikrofon izni gerekiyor", "Microphone permission is needed to record"],
  channel: ["Kayıt", "Recording"],
} as const;

/** Levels kept on screen, 80 ms each. */
const BARS = 46;

/* Recording lives outside React so it keeps going while the app is in the background. */
const useRecording = create(() => ({ active: false, paused: false, /** Recorded before the last pause. */ kept: 0, startedAt: 0, levels: [] as number[] }));
/** Length of every recording made here: the files themselves do not carry it. */
const useLengths = appStore("recorder", { lengths: {} as Record<string, number> });
let recorder: MediaRecorder | undefined;

const elapsed = () => {
  const { kept, paused, startedAt, active } = useRecording.getState();
  return kept + (active && !paused ? Date.now() - startedAt : 0);
};
const stopRecording = () => {
  if (recorder && recorder.state !== "inactive") recorder.stop();
};
function togglePause(): void {
  if (!recorder || recorder.state === "inactive") return;
  if (recorder.state === "paused") {
    recorder.resume();
    useRecording.setState({ paused: false, startedAt: Date.now() });
  } else {
    useRecording.setState({ kept: elapsed(), paused: true });
    recorder.pause();
  }
}

async function startRecording(os: Os): Promise<boolean> {
  let stream: MediaStream;
  try {
    stream = await os.media({ audio: true });
  } catch {
    return false;
  }
  const audioContext = new AudioContext();
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 512;
  audioContext.createMediaStreamSource(stream).connect(analyser);
  const samples = new Uint8Array(analyser.fftSize);
  // RMS of the waveform every 80 ms gives the scrolling level bars.
  const sampler = setInterval(() => {
    if (useRecording.getState().paused) return;
    analyser.getByteTimeDomainData(samples);
    const rms = Math.sqrt(samples.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / samples.length);
    useRecording.setState(({ levels }) => ({ levels: [...levels.slice(-(BARS - 1)), Math.min(1, rms * 4)] }));
  }, 80);
  const chunks: Blob[] = [];
  const current = new MediaRecorder(stream);
  recorder = current;
  current.ondataavailable = event => chunks.push(event.data);
  current.onstop = () => {
    const length = elapsed();
    clearInterval(sampler);
    stream.getTracks().forEach(track => track.stop());
    void audioContext.close();
    os.keepAwake(false);
    os.cancel("recording");
    os.sound("stop");
    useRecording.setState({ active: false, paused: false, kept: 0, startedAt: 0, levels: [] });
    const path = uniquePath(`/Recordings/${pick(S.fileName)}_${fileStamp()}.webm`, takenPath);
    useLengths.setState(({ lengths }) => ({ lengths: { ...lengths, [path]: length } }));
    void os.fs.write(path, new Blob(chunks, { type: current.mimeType || "audio/webm" }), "audio/webm");
  };
  current.start(250);
  useRecording.setState({ active: true, paused: false, kept: 0, startedAt: Date.now(), levels: [] });
  os.sound("start");
  os.keepAwake(true);
  os.notify({
    id: "recording", ongoing: true, channel: "recording", icon: "mic", title: pick(S.recording), intent: { app: "recorder", action: "MAIN" },
    actions: [{ label: pick(S.stop), icon: "stop", intent: { app: "recorder", action: "STOP" } }],
  });
  return true;
}

/** Sound so far runs up to a red line in the middle; the rest of the lane is still empty. */
function Waveform({ levels }: { levels: number[] }) {
  const padded = [...Array.from({ length: BARS - levels.length }, () => 0), ...levels];
  return (
    <div aria-hidden className="relative h-56 w-full bg-surface-low/60">
      <div className="absolute inset-y-0 left-0 flex w-1/2 items-center justify-end gap-[2px] overflow-hidden">
        {padded.map((level, index) => <span key={index} className="w-[2.5px] shrink-0 rounded-full bg-on-surface" style={{ height: level ? `${Math.max(3, level * 92)}%` : "2px", opacity: level ? 0.85 : 0.25 }} />)}
      </div>
      <span className="absolute top-1/2 right-0 left-1/2 border-t-2 border-dotted border-outline-variant" />
      <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-[#ef4335]" />
      <span className="absolute -top-1 left-1/2 size-2 -translate-x-1/2 rounded-full bg-[#ef4335]" />
      <span className="absolute -bottom-1 left-1/2 size-2 -translate-x-1/2 rounded-full bg-[#ef4335]" />
    </div>
  );
}

/** "00:07.4", with the hours in front once there are some. */
const clock = (ms: number) => `${formatDuration(ms)}.${Math.floor((ms % 1000) / 100)}`;

function RecordingPage() {
  const t = useT(S);
  const { levels, paused } = useRecording();
  useFrame(!paused);
  return (
    <Scaffold className="bg-surface-container text-on-surface">
      <div className="flex h-full flex-col items-center pt-24">
        <Waveform levels={levels} />
        <p className="mt-14 text-[3.25rem] leading-none font-light tracking-tight tabular-nums">{clock(elapsed())}</p>
        <p className="mt-3 h-5 text-body text-on-surface-variant">{t(paused ? "paused" : "recording")}</p>
        <div className="mt-auto flex w-full items-center justify-center gap-12 pb-12">
          <button type="button" aria-label={t(paused ? "resume" : "pause")} onClick={togglePause} className="ripple grid size-16 place-items-center rounded-full bg-surface-high"><Icon name={paused ? "fiber_manual_record" : "pause"} filled size={30} className={paused ? "text-[#ef4335]" : ""} /></button>
          <button type="button" aria-label={t("stop")} onClick={stopRecording} className="ripple grid size-16 place-items-center rounded-full bg-surface-high"><span className="size-5.5 rounded-[0.3125rem] bg-on-surface" /></button>
        </div>
      </div>
    </Scaffold>
  );
}

function Recorder({ os }: AppProps) {
  const t = useT(S);
  const lang = useLang();
  const active = useRecording(state => state.active);
  const lengths = useLengths(state => state.lengths);
  const recordings = useMedia(["audio/"], "/Recordings");
  const player = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [selected, setSelected] = useState<FileEntry | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [query, setQuery] = useState<string | null>(null);
  useFrame(playing !== null);
  if (active) return <RecordingPage />;

  const record = async () => {
    if (!(await startRecording(os))) os.toast(t("needMic"));
  };
  const togglePlayback = (entry: FileEntry) => {
    const element = player.current;
    if (!element) return;
    if (playing === entry.path) {
      element.pause();
      return setPlaying(null);
    }
    element.src = fileUrl(entry.path);
    element.volume = os.settings.get().volumes.media;
    void element.play();
    setPlaying(entry.path);
  };
  const rename = async () => {
    if (!selected || !renaming?.trim()) return;
    const path = uniquePath(join(dirname(selected.path), `${renaming.trim()}.webm`), takenPath);
    await os.fs.move(selected.path, path);
    if (lengths[selected.path]) useLengths.setState({ lengths: { ...lengths, [path]: lengths[selected.path] } });
    setRenaming(null);
    setSelected(null);
  };
  const remove = async () => {
    if (selected) await os.fs.remove(selected.path);
    setSelected(null);
  };
  const shareSelected = () => {
    if (selected) os.share({ type: "audio/webm", data: selected.path });
    setSelected(null);
  };
  const nameOf = (entry: FileEntry) => basename(entry.path).replace(/\.webm$/, "");
  const shown = query ? recordings.filter(entry => nameOf(entry).toLocaleLowerCase(lang).includes(query.toLocaleLowerCase(lang))) : recordings;
  const total = (path: string) => lengths[path] || (Number.isFinite(player.current?.duration) ? (player.current?.duration ?? 0) * 1000 : 0);

  return (
    <Scaffold
      title={t("all")}
      large
      subtitle={t("count", { n: recordings.length })}
      actions={<IconButton icon={query === null ? "search" : "close"} label={t(query === null ? "search" : "close")} onClick={() => setQuery(query === null ? "" : null)} />}
      bottom={
        <div className="flex justify-center pt-2 pb-5">
          <button type="button" aria-label={t("record")} onClick={() => void record()} className="ripple grid size-16 place-items-center rounded-full bg-[#ef4335] text-white shadow-lg shadow-black/10 active:scale-95"><Icon name="mic" filled size={30} /></button>
        </div>
      }
    >
      {query !== null && <div className="px-3 pb-3"><SearchField value={query} onChange={setQuery} placeholder={t("search")} autoFocus /></div>}
      {shown.length === 0 && <EmptyState icon="mic" title={t("noRecordings")} text={t("noRecordingsHint")} />}
      {shown.map(entry => {
        const on = playing === entry.path;
        const at = on ? (player.current?.currentTime ?? 0) * 1000 : 0;
        return (
          <ListItem
            key={entry.path}
            leading={<button type="button" aria-label={t(on ? "pause" : "play")} onClick={event => {
              event.stopPropagation();
              togglePlayback(entry);
            }} className="ripple grid size-9 place-items-center rounded-full border border-outline"><Icon name={on ? "pause" : "play_arrow"} filled size={22} /></button>}
            headline={<span className={on ? "text-[#ef4335]" : ""}>{nameOf(entry)}</span>}
            supporting={on ? (
              <span className="mt-2 mb-1 block h-1 overflow-hidden rounded-full bg-surface-highest"><span className="block h-full bg-[#ef4335]" style={{ width: `${Math.min(100, (at / (total(entry.path) || 1)) * 100)}%` }} /></span>
            ) : formatDate(entry.mtime, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }, lang)}
            trailing={<span className="text-body tabular-nums">{lengths[entry.path] ? formatDuration(on ? at : lengths[entry.path]) : on ? formatDuration(at) : formatSize(entry.size)}</span>}
            onClick={() => togglePlayback(entry)}
            onLongPress={() => setSelected(entry)}
          />
        );
      })}
      <audio ref={player} onEnded={() => setPlaying(null)} hidden />
      <Sheet open={!!selected && renaming === null} onClose={() => setSelected(null)} title={selected && nameOf(selected)}>
        <ListItem icon="edit" headline={t("rename")} onClick={() => selected && setRenaming(nameOf(selected))} />
        <ListItem icon="share" headline={t("share")} onClick={shareSelected} />
        <ListItem icon="delete" headline={t("delete")} onClick={() => void remove()} />
      </Sheet>
      <Dialog open={renaming !== null} onClose={() => setRenaming(null)} title={t("rename")} actions={<><Button variant="text" onClick={() => setRenaming(null)}>{t("cancel")}</Button><Button variant="text" onClick={() => void rename()}>{t("ok")}</Button></>}>
        <TextField label={t("name")} value={renaming ?? ""} autoFocus onChange={setRenaming} onEnter={() => void rename()} />
      </Dialog>
    </Scaffold>
  );
}

export default {
  id: "recorder",
  name: S.name,
  icon: "mic",
  tint: { hue: 25 },
  description: S.description,
  permissions: ["microphone"],
  preinstalled: false,
  channels: { recording: { name: S.channel, importance: "low" } },
  Component: Recorder,
  receivers: { STOP: () => stopRecording(), TERMINATE: () => stopRecording() },
} satisfies AppDef;
