import { useEffect, useState } from "react";
import { create } from "zustand";
import { appStore, basename, COMMON, fileUrl, formatDuration, pick, useFileIndex, useLightStatusBar, useMedia, usePermission, useSettings, useT, type AppDef, type AppProps, type Os } from "../kernel";
import { Button, EmptyState, Fab, Icon, IconButton, ListItem, PermissionState, Scaffold, Sheet, Slider, TextField, useFrame } from "../ui";

const S = {
  ...COMMON,
  name: ["Samsung Müzik", "Samsung Music"],
  description: ["/Music klasöründeki şarkıları çalın", "Play the songs in your /Music folder"],
  songs: ["Parçalar", "Tracks"],
  favorites: ["Favoriler", "Favourites"],
  noFavorites: ["Favori parça yok", "No favourite tracks"],
  favorite: ["Favorilere ekle", "Add to favourites"],
  folder: ["Müzik klasörü", "Music folder"],
  playlists: ["Çalma listeleri", "Playlists"],
  noSongs: ["Müzik yok", "No music"],
  noSongsHint: ["Bilgisayarınızdan /Music klasörüne şarkı yükleyin", "Upload songs from your computer into /Music"],
  openFiles: ["Dosyalar'ı aç", "Open Files"],
  newPlaylist: ["Yeni çalma listesi", "New playlist"],
  addTo: ["Çalma listesine ekle", "Add to playlist"],
  emptyPlaylist: ["Bu listede şarkı yok", "No songs in this playlist"],
  playAll: ["Tümünü çal", "Play all"],
  previous: ["Önceki", "Previous"],
  next: ["Sonraki", "Next"],
  shuffle: ["Karıştır", "Shuffle"],
  repeat: ["Tekrarla", "Repeat"],
  nowPlaying: ["Şimdi çalıyor", "Now playing"],
  channel: ["Oynatma", "Playback"],
  tracks: ["{n} şarkı", "{n} songs"],
} as const;

/* The player lives outside React so playback continues while the app is closed. */
const audio = typeof Audio === "undefined" ? undefined : new Audio();
const usePlayer = create(() => ({ queue: [] as string[], index: -1, playing: false, shuffle: false, repeat: "off" as "off" | "all" | "one" }));
const useLibrary = appStore("music", { playlists: [] as { id: string; name: string; tracks: string[] }[], favorites: [] as string[], last: "" });
const toggleFavorite = (path: string) => useLibrary.setState(({ favorites }) => ({ favorites: favorites.includes(path) ? favorites.filter(item => item !== path) : [...favorites, path] }));
/** Songs carry no cover here, so each one gets a pair of colours of its own. */
const huesOf = (path: string) => {
  const hue = [...path].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 360, 7);
  return [hue, (hue + 48) % 360];
};
function Cover({ path, size }: { path: string; size?: number }) {
  const [from, to] = huesOf(path);
  return (
    <span className="grid aspect-square shrink-0 place-items-center text-white" style={{ background: `linear-gradient(140deg, hsl(${from} 62% 58%), hsl(${to} 58% 40%))`, width: size ? `${size / 16}rem` : "100%", borderRadius: size ? "0.75rem" : "1.75rem" }}>
      <Icon name="music_note" filled size={size ? size * 0.5 : 116} />
    </span>
  );
}
let context: Os | undefined;
const titleOf = (path: string) => basename(path).replace(/\.[^.]+$/, "");
const current = () => usePlayer.getState().queue[usePlayer.getState().index];

function publish(): void {
  const path = current();
  if (!context || !path) return;
  const { playing } = usePlayer.getState();
  const intent = (action: string) => ({ app: "music", action });
  context.notify({
    id: "music", channel: "playback", media: { playing }, ongoing: playing, icon: "music_note", title: titleOf(path), text: pick(S.name), intent: { app: "music", action: "MAIN", extras: { player: true } },
    actions: [
      { label: pick(S.previous), icon: "skip_previous", intent: intent("PREV") },
      { label: pick(playing ? S.pause : S.play), icon: playing ? "pause" : "play_arrow", intent: intent("TOGGLE") },
      { label: pick(S.next), icon: "skip_next", intent: intent("NEXT") },
    ],
  });
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: titleOf(path), artist: pick(S.name) });
    navigator.mediaSession.playbackState = playing ? "playing" : "paused";
  }
}

function play(queue: string[], index: number, os?: Os): void {
  if (!audio || !queue[index]) return;
  context = os ?? context;
  usePlayer.setState({ queue, index });
  useLibrary.setState({ last: queue[index] });
  audio.src = fileUrl(queue[index]);
  void audio.play().catch(() => undefined);
}

/** The play button of the quick panel: goes on, or starts with the last song. */
function resume(os: Os): void {
  if (current()) return toggle();
  const songs = useFileIndex.getState().entries.filter(entry => entry.mime.startsWith("audio/") && entry.path.startsWith("/Music/")).map(entry => entry.path);
  if (songs.length) play(songs, Math.max(0, songs.indexOf(useLibrary.getState().last)), os);
}

function toggle(): void {
  if (!audio?.src) return;
  if (audio.paused) void audio.play().catch(() => undefined);
  else audio.pause();
}

function seek(seconds: number): void {
  if (audio) audio.currentTime = seconds;
}

function setPlaying(playing: boolean): void {
  usePlayer.setState({ playing });
  publish();
}

function skip(delta: number): void {
  const { queue, index, shuffle, repeat } = usePlayer.getState();
  if (!queue.length) return;
  let next = shuffle ? Math.floor(Math.random() * queue.length) : index + delta;
  if (next >= queue.length || next < 0) next = repeat === "all" ? (next + queue.length) % queue.length : -1;
  if (next >= 0) play(queue, next);
  else audio?.pause();
}

function stop(): void {
  audio?.pause();
  usePlayer.setState({ queue: [], index: -1, playing: false });
  context?.cancel("music");
}

if (audio) {
  audio.volume = useSettings.getState().volumes.media;
  useSettings.subscribe(settings => {
    audio.volume = settings.volumes.media;
  });
  audio.onplay = () => setPlaying(true);
  audio.onpause = () => setPlaying(false);
  audio.onended = () => {
    if (usePlayer.getState().repeat === "one") void audio.play();
    else skip(1);
  };
  if ("mediaSession" in navigator) {
    navigator.mediaSession.setActionHandler("play", toggle);
    navigator.mediaSession.setActionHandler("pause", toggle);
    navigator.mediaSession.setActionHandler("previoustrack", () => skip(-1));
    navigator.mediaSession.setActionHandler("nexttrack", () => skip(1));
  }
}

function Player({ os }: { os: Os }) {
  const t = useT(S);
  const { playing, shuffle, repeat } = usePlayer();
  const path = current();
  useFrame(playing);
  const duration = audio && Number.isFinite(audio.duration) ? audio.duration : 0;
  const position = audio?.currentTime ?? 0;
  const nextRepeat = { off: "all", all: "one", one: "off" } as const;
  const liked = useLibrary(state => state.favorites).includes(path ?? "");
  useLightStatusBar(true);
  const [from, to] = huesOf(path ?? "");
  const big = (icon: string, label: string, size: number, onClick: () => void) => <button type="button" aria-label={label} onClick={onClick} className="ripple grid place-items-center rounded-full active:scale-95" style={{ width: `${size / 16 + 1.25}rem`, height: `${size / 16 + 1.25}rem` }}><Icon name={icon} filled size={size} /></button>;
  return (
    <div className="flex h-full flex-col text-white [--md-outline-variant:#ffffff45] [--md-primary:#ffffff]" style={{ background: `linear-gradient(170deg, hsl(${from} 38% 42%), hsl(${to} 42% 16%) 78%)`, paddingTop: "var(--inset-top)", paddingBottom: "calc(var(--inset-bottom) + 1rem)" }}>
      <header className="flex h-14 shrink-0 items-center px-3"><IconButton icon="keyboard_arrow_down" label={t("back")} size={44} onClick={os.back} /></header>
      <div className="flex min-h-0 flex-1 flex-col justify-center px-10"><Cover path={path ?? ""} /></div>
      <div className="px-8 pt-8">
        <div className="flex items-center gap-3">
          <span className="min-w-0 flex-1"><span className="block truncate text-headline-sm font-bold">{path ? titleOf(path) : "—"}</span><span className="block truncate text-body text-white/75">{t("folder")}</span></span>
          {path && <IconButton icon="favorite" label={t("favorite")} aria-pressed={liked} className={liked ? "[--icon-fill:1]" : ""} onClick={() => toggleFavorite(path)} />}
        </div>
        <div className="pt-3">
          <Slider label={t("nowPlaying")} value={position} max={duration || 1} onChange={seek} />
          <div className="flex justify-between text-label-sm text-white/75 tabular-nums">
            <span>{formatDuration(position * 1000)}</span>
            <span>{formatDuration(duration * 1000)}</span>
          </div>
        </div>
        <div className="flex items-center justify-between pt-4 pb-6">
          <IconButton icon="shuffle" label={t("shuffle")} aria-pressed={shuffle} className={shuffle ? "" : "opacity-45"} onClick={() => usePlayer.setState({ shuffle: !shuffle })} />
          {big("skip_previous", t("previous"), 38, () => skip(-1))}
          {big(playing ? "pause" : "play_arrow", t(playing ? "pause" : "play"), 58, toggle)}
          {big("skip_next", t("next"), 38, () => skip(1))}
          <IconButton icon={repeat === "one" ? "repeat_one" : "repeat"} label={t("repeat")} aria-pressed={repeat !== "off"} className={repeat === "off" ? "opacity-45" : ""} onClick={() => usePlayer.setState({ repeat: nextRepeat[repeat] })} />
        </div>
      </div>
    </div>
  );
}

function Music({ intent, route, os }: AppProps) {
  const t = useT(S);
  const storage = usePermission(os.app, "storage");
  const songs = useMedia(["audio/"], "/Music");
  const { playlists, favorites } = useLibrary();
  const player = usePlayer();
  const [tab, setTab] = useState<"favorites" | "playlists" | "songs">("songs");
  const [adding, setAdding] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const paths = songs.map(song => song.path);
  // Opening an audio file from Files plays it straight away.
  useEffect(() => {
    if (intent.action === "PLAY") resume(os);
    if (intent.action === "VIEW" && intent.data) {
      play([intent.data], 0, os);
      os.replace("player");
    }
  }, [intent, os]);

  if (route === "player" || (intent.extras?.player && route === "main" && player.index >= 0)) return <Player os={os} />;
  if (!storage.granted) return <Scaffold title={t("name")}><PermissionState icon="library_music" text={t("noSongsHint")} onGrant={() => void storage.request()} /></Scaffold>;

  const createPlaylist = () => {
    if (!newName.trim()) return;
    useLibrary.setState({ playlists: [...playlists, { id: crypto.randomUUID(), name: newName.trim(), tracks: adding ? [adding] : [] }] });
    setNewName("");
    setAdding(null);
  };
  const addTo = (id: string) => {
    useLibrary.setState({ playlists: playlists.map(list => (list.id === id && adding ? { ...list, tracks: [...new Set([...list.tracks, adding])] } : list)) });
    setAdding(null);
  };
  const removePlaylist = (id: string) => {
    useLibrary.setState({ playlists: playlists.filter(list => list.id !== id) });
    os.back();
  };
  const playlist = route.startsWith("playlist/") ? playlists.find(list => list.id === route.slice(9)) : undefined;
  const songList = (list: string[]) =>
    list.map((path, index) => (
      <ListItem
        key={path}
        leading={<Cover path={path} size={46} />}
        headline={<span className={player.queue[player.index] === path ? "text-[#6f5cf0] dark:text-[#a99bff]" : ""}>{titleOf(path)}</span>}
        supporting={t("folder")}
        trailing={<>{player.queue[player.index] === path && player.playing && <Icon name="graphic_eq" className="text-[#6f5cf0] dark:text-[#a99bff]" />}<IconButton icon="more_vert" label={t("addTo")} onClick={event => {
          event.stopPropagation();
          setAdding(path);
        }} /></>}
        onClick={() => play(list, index, os)}
        onLongPress={() => setAdding(path)}
      />
    ));
  const playing = current();
  const miniPlayer = playing && (
    <div className="flex items-center gap-1 px-3 pt-1.5 pb-1">
      <button type="button" className="flex h-15 min-w-0 flex-1 items-center gap-3 rounded-[1.375rem] bg-surface-container px-2.5 text-left shadow-sm shadow-black/5" onClick={() => os.push("player")}>
        <Cover path={playing} size={42} />
        <span className="min-w-0 flex-1"><span className="block truncate text-title-sm font-semibold">{titleOf(playing)}</span><span className="block truncate text-label-sm font-normal text-on-surface-variant">{t("folder")}</span></span>
      </button>
      <IconButton icon="skip_previous" label={t("previous")} onClick={() => skip(-1)} className="[--icon-fill:1]" />
      <IconButton icon={player.playing ? "pause" : "play_arrow"} label={t(player.playing ? "pause" : "play")} onClick={toggle} className="[--icon-fill:1]" />
      <IconButton icon="skip_next" label={t("next")} onClick={() => skip(1)} className="[--icon-fill:1]" />
    </div>
  );

  if (playlist) {
    return (
      <Scaffold title={playlist.name} onBack={os.back} bottom={miniPlayer} actions={<IconButton icon="delete" label={t("delete")} onClick={() => removePlaylist(playlist.id)} />}
        fab={playlist.tracks.length > 0 && <Fab icon="play_arrow" label={t("playAll")} extended onClick={() => play(playlist.tracks, 0, os)} />}>
        {playlist.tracks.length ? songList(playlist.tracks) : <EmptyState icon="queue_music" title={t("emptyPlaylist")} />}
      </Scaffold>
    );
  }
  return (
    <Scaffold
      title={t("name")}
      bottom={miniPlayer}
      actions={tab === "playlists" ? <IconButton icon="add" label={t("newPlaylist")} onClick={() => setAdding("")} /> : paths.length > 1 && <IconButton icon="shuffle" label={t("shuffle")} onClick={() => {
        usePlayer.setState({ shuffle: true });
        play(paths, Math.floor(Math.random() * paths.length), os);
      }} />}
    >
      <div className="sticky top-0 z-[5] flex gap-6 overflow-x-auto bg-surface px-7 pb-3">
        {(["favorites", "playlists", "songs"] as const).map(item => <button key={item} type="button" aria-pressed={tab === item} onClick={() => setTab(item)} className={`shrink-0 border-b-2 pt-1 pb-1.5 text-title ${tab === item ? "border-on-surface font-bold" : "border-transparent text-on-surface-variant"}`}>{t(item)}</button>)}
      </div>
      {tab === "favorites" && (favorites.length ? songList(favorites.filter(path => paths.includes(path))) : <EmptyState icon="favorite" title={t("noFavorites")} />)}
      {tab === "songs" && (songs.length ? songList(paths) : <EmptyState icon="library_music" title={t("noSongs")} text={t("noSongsHint")} action={<Button variant="tonal" icon="folder_open" onClick={() => void os.startActivity({ app: "files", action: "MAIN", extras: { dir: "/Music" } })}>{t("openFiles")}</Button>} />)}
      {tab === "playlists" && playlists.map(list => <ListItem key={list.id} icon="queue_music" headline={list.name} supporting={t("tracks", { n: list.tracks.length })} onClick={() => os.push(`playlist/${list.id}`)} />)}
      <Sheet open={adding !== null} onClose={() => setAdding(null)} title={t(adding ? "addTo" : "newPlaylist")}>
        {adding && playlists.map(list => <ListItem key={list.id} icon="queue_music" headline={list.name} onClick={() => addTo(list.id)} />)}
        <div className="flex items-center gap-2 p-4">
          <TextField className="flex-1" label={t("newPlaylist")} value={newName} onChange={setNewName} onEnter={createPlaylist} />
          <IconButton icon="add" label={t("add")} variant="filled" onClick={createPlaylist} />
        </div>
      </Sheet>
    </Scaffold>
  );
}

export default {
  id: "music",
  name: S.name,
  icon: "library_music",
  tint: { hue: 325 },
  description: S.description,
  permissions: ["storage"],
  channels: { playback: { name: S.channel, importance: "low" } },
  handles: [{ action: "VIEW", type: "audio/*" }],
  Component: Music,
  receivers: { PREV: () => skip(-1), NEXT: () => skip(1), TOGGLE: toggle, PLAY: (_, os) => resume(os), TERMINATE: stop },
} satisfies AppDef;
