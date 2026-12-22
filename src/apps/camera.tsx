import { useEffect, useRef, useState } from "react";
import { COMMON, fileStamp, fileUrl, formatDuration, useForeground, useMedia, useT, type AppDef, type AppProps } from "../kernel";
import { Icon, PermissionState, Scaffold, Spinner, useFrame } from "../ui";

const S = {
  ...COMMON,
  name: ["Kamera", "Camera"],
  description: ["Fotoğraf ve video çekin", "Take photos and videos"],
  portrait: ["PORTRE", "PORTRAIT"],
  photo: ["FOTOĞRAF", "PHOTO"],
  video: ["VİDEO", "VIDEO"],
  moreModes: ["DİĞER", "MORE"],
  night: ["GECE", "NIGHT"],
  food: ["YEMEK", "FOOD"],
  mono: ["SİYAH BEYAZ", "MONO"],
  flashOn: ["Flaş açık", "Flash on"],
  flashOff: ["Flaş kapalı", "Flash off"],
  ratio: ["En boy oranı", "Aspect ratio"],
  grid: ["Kılavuz çizgileri", "Grid lines"],
  shutter: ["Deklanşör", "Shutter"],
  flip: ["Kamerayı çevir", "Switch camera"],
  timer: ["Zamanlayıcı: {n}", "Timer: {n}"],
  off: ["kapalı", "off"],
  lastCapture: ["Son çekim", "Last capture"],
  needCamera: ["Fotoğraf çekmek için kamera izni gerekiyor", "Camera permission is needed to take photos"],
  noCamera: ["Kamera açılamadı", "Couldn't open the camera"],

} as const;

const TIMERS = [0, 2, 5, 10];
const RATIOS = [{ id: "3:4", value: 3 / 4 }, { id: "9:16", value: 9 / 16 }, { id: "1:1", value: 1 }] as const;
const ZOOMS = [1, 3, 10];
type Mode = "portrait" | "photo" | "video" | "night" | "food" | "mono";
const MAIN: Mode[] = ["portrait", "photo", "video"];
const MORE: { id: Mode; icon: string }[] = [{ id: "night", icon: "bedtime" }, { id: "food", icon: "restaurant" }, { id: "mono", icon: "filter_b_and_w" }];
/** What a mode does to the picture, in the preview and in the saved photo alike. */
const LOOKS: Partial<Record<Mode, string>> = { night: "brightness(1.45) contrast(0.94) saturate(1.1)", food: "saturate(1.4) contrast(1.06) brightness(1.05)", mono: "grayscale(1) contrast(1.08)" };
/** Modes that keep the middle sharp and blur the rest. */
const SOFT: Mode[] = ["portrait", "food"];
const FOCUS = "radial-gradient(ellipse 46% 52% at 50% 48%, transparent 62%, #000 100%)";

function Camera({ os }: AppProps) {
  const t = useT(S);
  const foreground = useForeground();
  const video = useRef<HTMLVideoElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "denied" | "failed">("loading");
  const [mode, setMode] = useState<Mode>("photo");
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [delay, setDelay] = useState(0);
  const [countdown, setCountdown] = useState(0);
  const [recordingSince, setRecordingSince] = useState(0);
  const [flash, setFlash] = useState(0);
  const [retry, setRetry] = useState(0);
  const [ratio, setRatio] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [grid, setGrid] = useState(false);
  const [light, setLight] = useState(false);
  const [more, setMore] = useState(false);
  const latest = useMedia(["image/", "video/"], "/DCIM/Camera")[0];
  const filming = mode === "video";

  // The camera is held only while the app is on screen, like Android releasing it in the background.
  useEffect(() => {
    if (!foreground) return;
    let active: MediaStream | undefined;
    let cancelled = false;
    setStatus("loading");
    os.media({ video: { facingMode: facing, width: { ideal: 1920 } }, audio: filming })
      .then(media => {
        if (cancelled) return media.getTracks().forEach(track => track.stop());
        active = media;
        setStream(media);
        setStatus("ready");
      })
      .catch((error: Error) => setStatus(error.name === "NotAllowedError" ? "denied" : "failed"));
    os.keepAwake(true);
    return () => {
      cancelled = true;
      recorder.current?.stop();
      active?.getTracks().forEach(track => track.stop());
      setStream(null);
      os.keepAwake(false);
    };
  }, [foreground, facing, filming, retry, os]);

  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
  }, [stream]);
  // The lamp exists only on real phones; elsewhere the screen itself lights up for the shot.
  useEffect(() => {
    const track = stream?.getVideoTracks()[0];
    if (track && "torch" in (track.getCapabilities?.() ?? {})) void track.applyConstraints({ advanced: [{ torch: light } as MediaTrackConstraintSet] });
  }, [light, stream]);

  const save = async (blob: Blob, extension: string) => {
    await os.fs.write(`/DCIM/Camera/${fileStamp()}.${extension}`, blob);
  };

  const takePhoto = () => {
    const source = video.current;
    if (!source?.videoWidth) return;
    // The saved picture is exactly what the preview shows: its ratio, its zoom, its look.
    const aspect = RATIOS[ratio].value;
    const height = Math.min(source.videoHeight, source.videoWidth / aspect) / zoom;
    const width = height * aspect;
    const scale = Math.max(1, 1440 / height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d");
    if (!context) return;
    // The front camera preview is mirrored; the saved photo is mirrored the same way.
    if (facing === "user") context.setTransform(-1, 0, 0, 1, canvas.width, 0);
    const draw = (target: CanvasRenderingContext2D, filter: string) => {
      target.filter = filter;
      target.drawImage(source, (source.videoWidth - width) / 2, (source.videoHeight - height) / 2, width, height, 0, 0, canvas.width, canvas.height);
    };
    draw(context, LOOKS[mode] ?? "none");
    if (SOFT.includes(mode)) {
      const layer = document.createElement("canvas");
      Object.assign(layer, { width: canvas.width, height: canvas.height });
      const soft = layer.getContext("2d");
      if (soft) {
        draw(soft, `${LOOKS[mode] ?? ""} blur(${Math.round(canvas.width / 70)}px)`);
        soft.filter = "none";
        soft.globalCompositeOperation = "destination-in";
        soft.setTransform(canvas.width * 0.46, 0, 0, canvas.height * 0.52, canvas.width / 2, canvas.height * 0.48);
        const mask = soft.createRadialGradient(0, 0, 0.62, 0, 0, 1);
        mask.addColorStop(0, "transparent");
        mask.addColorStop(1, "#000");
        soft.fillStyle = mask;
        soft.fillRect(-3, -3, 6, 6);
        context.filter = "none";
        context.resetTransform();
        context.drawImage(layer, 0, 0);
      }
    }
    os.sound("shutter");
    os.vibrate(20);
    setFlash(Date.now());
    setTimeout(() => setFlash(0), 300);
    canvas.toBlob(blob => blob && void save(blob, "jpg"), "image/jpeg", 0.92);
  };

  const toggleRecording = () => {
    if (recorder.current) return recorder.current.stop();
    if (!stream) return;
    const chunks: Blob[] = [];
    const media = new MediaRecorder(stream);
    media.ondataavailable = event => chunks.push(event.data);
    media.onstop = () => {
      recorder.current = null;
      setRecordingSince(0);
      os.sound("stop");
      void save(new Blob(chunks, { type: "video/webm" }), "webm");
    };
    media.start(500);
    recorder.current = media;
    setRecordingSince(Date.now());
    os.sound("start");
  };

  const shoot = () => {
    if (filming && recorder.current) return toggleRecording();
    const action = filming ? toggleRecording : takePhoto;
    if (!delay) return action();
    let left = delay;
    setCountdown(left);
    const tick = setInterval(() => {
      left--;
      os.sound("tick");
      setCountdown(left);
      if (left > 0) return;
      clearInterval(tick);
      action();
    }, 1000);
  };

  useFrame(recordingSince > 0);

  if (status === "denied") return <Scaffold dark><PermissionState icon="photo_camera" text={t("needCamera")} onGrant={() => setRetry(retry + 1)} /></Scaffold>;
  const busy = recordingSince > 0;
  const pickMode = (next: Mode) => {
    setMode(next);
    setMore(false);
    if (next === "video") setZoom(1);
  };
  const shape = filming ? RATIOS[1] : RATIOS[ratio];
  const tall = shape.value < 0.6;
  const control = "ripple grid h-10 min-w-10 place-items-center rounded-full text-label font-semibold";
  const extra = MORE.find(item => item.id === mode);
  return (
    <Scaffold dark>
      <div className="relative h-full">
        <div className="absolute inset-x-0 overflow-hidden bg-neutral-900" style={{ top: tall ? 0 : shape.value === 1 ? "8.5rem" : "3rem", aspectRatio: shape.value }}>
          <div className="absolute inset-0" style={{ scale: `${facing === "user" ? -zoom : zoom} ${zoom}` }}>
            <video ref={video} autoPlay playsInline muted className="size-full object-cover" style={{ filter: LOOKS[mode] }} />
          </div>
          {SOFT.includes(mode) && status === "ready" && <div className="absolute inset-0 backdrop-blur-md" style={{ maskImage: FOCUS }} />}
          {grid && <div aria-hidden className="absolute inset-0 bg-[linear-gradient(to_right,transparent_33.2%,#fff8_33.2%_33.5%,transparent_33.5%_66.5%,#fff8_66.5%_66.8%,transparent_66.8%),linear-gradient(transparent_33.2%,#fff8_33.2%_33.45%,transparent_33.45%_66.5%,#fff8_66.5%_66.75%,transparent_66.75%)]" />}
          {status === "loading" && <div className="absolute inset-0 grid place-items-center"><Spinner /></div>}
          {status === "failed" && <p className="absolute inset-0 grid place-items-center text-body text-white/80">{t("noCamera")}</p>}
          {countdown > 0 && <span className="pop absolute inset-0 grid place-items-center text-[6rem] font-light">{countdown}</span>}
          {flash > 0 && <div key={flash} className={`pointer-events-none absolute inset-0 ${light ? "bg-white" : "bg-black"}`} style={{ animation: "flash 300ms ease-out forwards" }} />}
        </div>

        <div className="absolute inset-x-0 top-0 z-10 flex h-12 items-center justify-between px-6">
          {busy ? <span className="mx-auto flex items-center gap-1.5 rounded-full bg-[#e5392f] px-3.5 py-1 text-label font-semibold tabular-nums">{formatDuration(Date.now() - recordingSince)}</span> : (
            <>
              <button type="button" aria-label={t(light ? "flashOn" : "flashOff")} aria-pressed={light} onClick={() => setLight(!light)} className={`${control} ${light ? "text-[#ffd84a]" : ""}`}><Icon name={light ? "flash_on" : "flash_off"} filled size={22} /></button>
              <button type="button" aria-label={t("timer", { n: delay || t("off") })} onClick={() => setDelay(TIMERS[(TIMERS.indexOf(delay) + 1) % TIMERS.length])} className={`${control} ${delay ? "text-[#ffd84a]" : ""}`}>{delay ? `${delay} sn` : <Icon name="timer" size={22} />}</button>
              <button type="button" aria-label={t("ratio")} disabled={filming} onClick={() => setRatio((ratio + 1) % RATIOS.length)} className={`${control} disabled:opacity-40`}>{shape.id}</button>
              <button type="button" aria-label={t("grid")} aria-pressed={grid} onClick={() => setGrid(!grid)} className={`${control} ${grid ? "text-[#ffd84a]" : ""}`}><Icon name="grid_3x3" size={22} /></button>
            </>
          )}
        </div>

        <div className="absolute inset-x-0 bottom-0 z-10">
          {!filming && (
            <div className={`flex justify-center ${tall ? "mb-5" : "mb-9"}`}>
              <div className="flex gap-1 rounded-full bg-black/35 p-1">
                {ZOOMS.map(value => <button key={value} type="button" aria-pressed={zoom === value} onClick={() => setZoom(value)} className={`anim grid place-items-center rounded-full text-label-sm font-semibold ${zoom === value ? "size-9 bg-white/90 text-black" : "size-9 text-white"}`}>{zoom === value ? `${value}x` : value}</button>)}
              </div>
            </div>
          )}
          <div className={`px-3 pb-2 ${tall ? "bg-black/30" : ""}`}>
            <div className="flex items-center justify-around py-3">
              <button type="button" aria-label={t("lastCapture")} disabled={!latest} onClick={() => latest && void os.startActivity({ action: "VIEW", type: latest.mime, data: latest.path })} className="size-12 overflow-hidden rounded-full bg-neutral-800">
                {latest?.mime.startsWith("image/") && <img src={fileUrl(latest.path)} alt="" className="size-full object-cover" />}
                {latest?.mime.startsWith("video/") && <video src={fileUrl(latest.path)} muted className="size-full object-cover" />}
              </button>
              <button type="button" aria-label={t("shutter")} disabled={status !== "ready"} onClick={shoot} className="grid size-19 place-items-center rounded-full bg-white active:scale-94 disabled:opacity-40">
                {filming && <span className={`anim block bg-[#e5392f] ${busy ? "size-7 rounded-lg" : "size-7 rounded-full"}`} />}
              </button>
              <button type="button" aria-label={t("flip")} disabled={busy} onClick={() => setFacing(facing === "user" ? "environment" : "user")} className="ripple grid size-12 place-items-center rounded-full bg-white/14 disabled:opacity-40"><Icon name="cached" size={26} /></button>
            </div>
            <div className={`flex h-11 items-center justify-center gap-1 text-label font-semibold ${busy ? "invisible" : ""}`}>
              {MAIN.map(option => <button key={option} type="button" aria-pressed={mode === option} onClick={() => pickMode(option)} className={`anim rounded-full px-3.5 py-1.5 tracking-wide ${mode === option ? "bg-white/16 text-[#ffd84a]" : "text-white/85"}`}>{t(option)}</button>)}
              <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className={`anim rounded-full px-3.5 py-1.5 tracking-wide ${extra ? "bg-white/16 text-[#ffd84a]" : "text-white/85"}`}>{t(extra ? extra.id : "moreModes")}</button>
            </div>
          </div>
        </div>
        {more && (
          <div className="enter absolute inset-0 z-20 flex flex-col justify-end bg-black/70 pb-24 backdrop-blur-xl" onClick={() => setMore(false)}>
            <div className="grid grid-cols-3 gap-y-6 px-6 pb-8">
              {MORE.map(item => <button key={item.id} type="button" onClick={() => pickMode(item.id)} className="flex flex-col items-center gap-2 text-label"><Icon name={item.icon} size={30} />{t(item.id)}</button>)}
            </div>
          </div>
        )}
      </div>
    </Scaffold>
  );
}

export default {
  id: "camera",
  name: S.name,
  icon: "photo_camera",
  tint: { hue: 18 },
  description: S.description,
  permissions: ["camera", "microphone"],
  granted: ["camera", "microphone"],
  Component: Camera,
} satisfies AppDef;
