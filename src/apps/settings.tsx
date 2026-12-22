// budget: the router for every One UI settings page; the larger pages live in ./settings/
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  allApps, clearAppData, factoryReset, forceStop, formatDate, formatNumber, formatTime, getApp, grantOf, hashSecret, lockNow, MODES, pick, ROUTINES, setGrant,
  setMode, setPrecise, setRoutine, uninstallApp, usageOf, useBattery, useGrants, useInstalledApps, useLang, useModes, useNow, usePhone, useSettings, useT, useUsage, WALLPAPERS, wallpaperCss,
  type AppDef, type AppProps, type Grant, type LockKind, type Os, type Permission,
} from "../kernel";
import { AppGlyph, Avatar, Button, Chip, CLOCK_STYLES, Dialog, EmptyState, Icon, IconButton, ListItem, LockClock, PatternPad, PinPad, SamsungMark, Scaffold, SearchField, Slider, Subheader, TextField } from "../ui";
import { BUILD, CarePage, DiagnosticsPage, UpdatePage } from "./settings/care";
import { Badge, Choice, Gap, isSecure, PhonePicture, S, set, SliderRow, Toggle, toggleIn, type Key } from "./settings/common";
import { AppUsage, WellbeingPage } from "./settings/wellbeing";

const BLUE = "#4478ee";
const VIOLET = "#6b59e8";
const PINK = "#dc5a7b";
const SLATE = "#6a689f";
const GREEN = "#74bd4b";

/** One UI 8's settings list, in its order and colours; `notes` are the grey words under a name. */
const GROUPS: Array<Array<{ id: Key; icon: string; color: string; notes: Array<readonly [string, string]> }>> = [
  [
    { id: "connections", icon: "wifi", color: BLUE, notes: [["Wi-Fi", "Wi-Fi"], ["Bluetooth", "Bluetooth"], ["Uçak modu", "Airplane mode"]] },
    { id: "devices", icon: "devices", color: BLUE, notes: [["Quick Share", "Quick Share"], ["Windows ile bağlantı", "Link to Windows"], ["SmartThings", "SmartThings"]] },
  ],
  [
    { id: "galaxyAi", icon: "auto_awesome", color: "linear-gradient(135deg, #3f6cf0, #35a7c9 60%, #7fd07a)", notes: [["Now Brief", "Now brief"], ["Bixby", "Bixby"]] },
    { id: "modes", icon: "clock_loader_20", color: VIOLET, notes: [["Modlar", "Modes"], ["Rutinler", "Routines"]] },
    { id: "sound", icon: "volume_up", color: VIOLET, notes: [["Ses modu", "Sound mode"], ["Ses düzeyi", "Volume"]] },
    { id: "notifications", icon: "notifications", color: "#d9652f", notes: [["Bildirim paneli", "Notification panel"], ["Rahatsız Etmeyin", "Do not disturb"]] },
  ],
  [
    { id: "display", icon: "sunny", color: "#a3cd45", notes: [["Parlaklık", "Brightness"], ["Göz konforu kalkanı", "Eye comfort shield"], ["Gezinme çubuğu", "Navigation bar"]] },
    { id: "battery", icon: "battery_full", color: "#67bb50", notes: [["Güç tasarrufu", "Power saving"], ["Pil kullanımı", "Battery usage"]] },
  ],
  [
    { id: "wallpaper", icon: "image", color: PINK, notes: [["Duvar kağıtları", "Wallpapers"], ["Renk paleti", "Colour palette"]] },
    { id: "themes", icon: "format_paint", color: PINK, notes: [["Temalar", "Themes"], ["Duvar kağıtları", "Wallpapers"], ["Simgeler", "Icons"]] },
    { id: "home", icon: "home", color: BLUE, notes: [["Düzen", "Layout"], ["Uygulama etiketleri", "App labels"]] },
    { id: "lockscreen", icon: "lock", color: BLUE, notes: [["Ekran kilidi türü", "Screen lock type"], ["Always On Display", "Always On Display"]] },
  ],
  [
    { id: "security", icon: "shield", color: VIOLET, notes: [["Ekran kilidi", "Screen lock"], ["İzin yöneticisi", "Permission manager"]] },
    { id: "location", icon: "location_on", color: VIOLET, notes: [["Konum istekleri", "Location requests"]] },
    { id: "safety", icon: "emergency", color: "#c8443a", notes: [["Tıbbi bilgiler", "Medical info"], ["Acil durum kişileri", "Emergency contacts"]] },
  ],
  [
    { id: "accounts", icon: "sync", color: BLUE, notes: [["Hesapları yönet", "Manage accounts"], ["Profil", "Profile"]] },
    { id: "google", icon: "travel_explore", color: BLUE, notes: [["Google hizmetleri", "Google services"]] },
  ],
  [{ id: "advanced", icon: "settings", color: "#efb64b", notes: [["Yan tuş", "Side button"], ["Çoklu pencere", "Multi window"], ["Tek elle kullanım", "One-handed mode"]] }],
  [
    { id: "wellbeing", icon: "self_improvement", color: GREEN, notes: [["Ekran süresi", "Screen time"], ["Uygulama zamanlayıcıları", "App timers"]] },
    { id: "care", icon: "health_and_safety", color: SLATE, notes: [["Depolama", "Storage"], ["Bellek", "Memory"], ["Tanılama", "Diagnostics"]] },
    { id: "apps", icon: "apps", color: BLUE, notes: [["Uygulama ayarları", "App settings"], ["İzinler", "Permissions"]] },
  ],
  [
    { id: "general", icon: "tune", color: SLATE, notes: [["Dil", "Language"], ["Tarih ve saat", "Date and time"], ["Sıfırla", "Reset"]] },
    { id: "accessibility", icon: "accessibility_new", color: GREEN, notes: [["Görünürlük", "Vision"], ["Yazı boyutu", "Font size"], ["Animasyonlar", "Animations"]] },
  ],
  [
    { id: "update", icon: "system_update_alt", color: BLUE, notes: [["Denetle ve yükle", "Check and install"]] },
    { id: "tips", icon: "lightbulb", color: "#f0b155", notes: [["Faydalı ipuçları", "Useful tips"], ["Yeni özellikler", "New features"]] },
    { id: "about", icon: "info", color: SLATE, notes: [["Durum", "Status"], ["Yasal bilgiler", "Legal information"], ["Telefon adı", "Phone name"]] },
  ],
];
/** Rows that open an app of their own instead of a settings page. */
const ELSEWHERE: Partial<Record<Key, string>> = { tips: "tips", themes: "themes" };

/** What the settings search finds besides the pages themselves: [label, page it lives on]. */
const SEARCHABLE: Array<[Key, Key]> = [
  ["wifi", "connections"], ["bluetooth", "connections"], ["nfc", "connections"], ["airplane", "connections"], ["mobileData", "connections"], ["hotspot", "connections"],
  ["smartthings", "devices"], ["quickShare", "devices"], ["windowsLink", "devices"], ["secondPhone", "devices"], ["medical", "safety"], ["autoRotate", "display"], ["software", "software"], ["brief", "galaxyAi"], ["bixby", "galaxyAi"], ["sideKey", "advanced"], ["oneHanded", "advanced"], ["doubleTap", "advanced"], ["multiWindow", "advanced"], ["finder", "home"], ["timer", "wellbeing"], ["screenTime", "wellbeing"], ["diagnostics", "care"], ["account", "account"],
  ["ringer", "sound"], ["volume", "sound"], ["haptics", "sound"], ["dnd", "notifications"], ["panels", "notifications"], ["dark", "display"], ["brightness", "display"], ["eyeComfort", "display"], ["timeout", "display"], ["edge", "display"], ["navigation", "display"],
  ["palette", "wallpaper"], ["themedIcons", "wallpaper"], ["labels", "home"], ["lockType", "lockscreen"], ["aod", "lockscreen"], ["clockStyle", "lockscreen"], ["permissionManager", "security"], ["saver", "battery"], ["storage", "care"], ["optimize", "care"], ["restart", "care"],
  ["language", "general"], ["reset", "general"], ["fontSize", "accessibility"], ["boldFont", "accessibility"], ["reduceMotion", "accessibility"], ["phoneNumber", "about"], ["oneUi", "about"],
];
const PERMISSION_LABEL: Record<Permission, Key> = { camera: "permCamera", microphone: "permMicrophone", location: "permLocation", storage: "permStorage", notifications: "permNotifications" };
const PERMISSION_ICON: Record<Permission, string> = { camera: "photo_camera", microphone: "mic", location: "location_on", storage: "photo_library", notifications: "notifications" };
const isAllowed = (app: string, permission: Permission) => ["granted", "once"].includes(grantOf(app, permission) ?? "");
let buildTaps = 0;

/** Android flow: confirm the current PIN/pattern, enter the new one twice. */
function LockSetup({ kind, os }: { kind: LockKind; os: Os }) {
  const t = useT(S);
  const lock = useSettings(state => state.lock);
  const [step, setStep] = useState<"current" | "choose" | "repeat">(isSecure(lock.kind) ? "current" : "choose");
  const [first, setFirst] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);
  const finish = async (secret?: string) => {
    set({ lock: { kind, hash: secret ? await hashSecret(secret) : undefined } });
    lockNow();
    os.back();
  };
  const submit = async (value: string) => {
    setPin("");
    setError(false);
    if (step === "current") {
      if ((await hashSecret(value)) !== lock.hash) return setError(true);
      if (isSecure(kind)) return setStep("choose");
      return finish();
    }
    if (value.length < 4) return setError(true);
    if (step === "choose") {
      setFirst(value);
      return setStep("repeat");
    }
    if (value === first) return finish(value);
    setError(true);
    setStep("choose");
  };
  useEffect(() => {
    if (!isSecure(kind) && !isSecure(lock.kind)) void finish();
  }, []);
  const usesPattern = (step === "current" ? lock.kind : kind) === "pattern";
  return (
    <Scaffold title={t(kind)} onBack={os.back}>
      <div className="flex flex-col items-center gap-8 pt-8">
        <p className={`text-title ${error ? "text-error" : ""}`}>{t(error ? "mismatch" : step)}</p>
        {usesPattern ? <PatternPad error={error} onComplete={value => void submit(value)} /> : <PinPad value={pin} onChange={setPin} onSubmit={() => void submit(pin)} labels={{ delete: t("delete"), enter: t("ok") }} />}
      </div>
    </Scaffold>
  );
}

function AppInfo({ id, os }: { id: string; os: Os }) {
  const t = useT(S);
  const app = getApp(id);
  const { mutedApps, mutedChannels } = useSettings();
  useGrants(state => state.grants[id]);
  const approximate = useGrants(state => state.approximate.includes(id));
  if (!app) return null;
  const clear = () => {
    forceStop(id);
    void clearAppData(id).then(() => os.toast(t("cleared")));
  };
  return (
    <Scaffold title="" onBack={os.back}>
      <div className="flex flex-col items-center gap-3 pt-2 pb-6">
        <AppGlyph app={app} size={72} />
        <h1 className="text-headline-sm font-semibold">{pick(app.name)}</h1>
        <div className="flex gap-2 pt-1">
          <Button variant="tonal" onClick={() => void os.startActivity({ action: "MAIN", app: id })}>{t("openApp")}</Button>
          <Button variant="tonal" onClick={() => forceStop(id)}>{t("forceStop")}</Button>
        </div>
      </div>
      <Subheader>{t("notifications")}</Subheader>
      <Toggle label={t("notifications")} value={!mutedApps.includes(id)} onChange={on => set({ mutedApps: toggleIn(mutedApps, id, !on) })} />
      {Object.entries(app.channels ?? {}).map(([channel, info]) => (
        <Toggle key={channel} label={pick(info.name)} value={!mutedChannels.includes(`${id}/${channel}`)} onChange={on => set({ mutedChannels: toggleIn(mutedChannels, `${id}/${channel}`, !on) })} />
      ))}
      {!!app.permissions?.length && <Subheader>{t("permissions")}</Subheader>}
      {app.permissions?.map(permission => <PermissionToggle key={permission} app={app} permission={permission} label={t(PERMISSION_LABEL[permission])} />)}
      {app.permissions?.includes("location") && isAllowed(id, "location") && <Toggle label={t("precise")} hint={t("preciseHint")} value={!approximate} onChange={on => setPrecise(id, on)} />}
      <Subheader>{t("storage")}</Subheader>
      <ListItem headline={t("clearData")} onClick={clear} />
      {!app.system && <ListItem headline={<span className="text-error">{t("uninstall")}</span>} onClick={() => void uninstallApp(id).then(os.back)} />}
      <Gap />
    </Scaffold>
  );
}

function PermissionToggle({ app, permission, label, leading }: { app: AppDef; permission: Permission; label: string; leading?: ReactNode }) {
  const t = useT(S);
  useGrants(state => state.grants[app.id]?.[permission]);
  const grant: Grant = grantOf(app.id, permission) ?? "denied";
  return <Toggle leading={leading} label={label} hint={t(grant)} value={grant === "granted" || grant === "once"} onChange={on => setGrant(app.id, permission, on ? "granted" : "denied")} />;
}

/** The profile behind the avatar: the name every app greets you with. */
function AccountPage({ os }: { os: Os }) {
  const t = useT(S);
  const saved = useSettings(state => state.userName);
  const number = usePhone(state => state.number);
  const [name, setName] = useState(saved);
  const save = () => {
    set({ userName: name.trim() });
    os.toast(t("nameSaved"));
  };
  return (
    <Scaffold title={t("account")} onBack={os.back}>
      <div className="flex flex-col items-center gap-2 pt-4 pb-6">
        <Avatar name={saved} size={96} />
        <p className="pt-2 text-headline-sm font-semibold">{saved || t("model")}</p>
        <p className="text-body text-on-surface-variant">{formatNumber(number)}</p>
      </div>
      <div className="mx-3 mb-3.5 rounded-card bg-surface-container p-4">
        <TextField label={t("accountName")} value={name} onChange={setName} onEnter={save} />
        <Button className="mt-3 w-full" disabled={!name.trim() || name.trim() === saved} onClick={save}>{t("save")}</Button>
      </div>
      <ListItem leading={<Badge icon="smartphone" hue={250} />} headline={t("model")} supporting={t("thisDevice")} onClick={() => os.push("about")} />
      <Gap />
    </Scaffold>
  );
}

function SearchPage({ os }: { os: Os }) {
  const t = useT(S);
  const lang = useLang();
  const [query, setQuery] = useState("");
  const fold = (text: string) => text.toLocaleLowerCase(lang);
  const pages = GROUPS.flat().map(({ id }) => [id, id] as [Key, Key]);
  const found = query.trim() ? [...pages, ...SEARCHABLE].filter(([label]) => fold(t(label)).includes(fold(query.trim()))) : [];
  return (
    <Scaffold title={t("search")} onBack={os.back}>
      <div className="px-3 pb-3"><SearchField value={query} onChange={setQuery} placeholder={t("search")} autoFocus /></div>
      {found.map(([label, page]) => <ListItem key={label} headline={t(label)} supporting={label === page ? undefined : t(page)} onClick={() => (ELSEWHERE[page] ? void os.startActivity({ app: ELSEWHERE[page], action: "MAIN" }) : os.replace(page))} />)}
      {query.trim() && !found.length && <EmptyState icon="search_off" title={t("noResults")} />}
    </Scaffold>
  );
}

function Settings({ route, intent, os }: AppProps) {
  const t = useT(S);
  const lang = useLang();
  const settings = useSettings();
  const battery = useBattery();
  const now = useNow();
  const number = usePhone(state => state.number);
  const installed = useInstalledApps();
  const modes = useModes();
  const usage = useUsage(state => usageOf(state.days));
  const [resetting, setResetting] = useState(false);
  const [medical, setMedical] = useState<string | null>(null);
  const handled = useRef<typeof intent | null>(null);
  // Deep links: app info from the launcher, a page from a quick-panel long press.
  useEffect(() => {
    if (handled.current === intent) return;
    handled.current = intent;
    if (intent.action === "APP_DETAILS" && intent.extras?.app) os.replace(`app/${intent.extras.app}`);
    else if (intent.extras?.page) os.replace(String(intent.extras.page));
  }, [intent, os]);

  const open = (app: string) => void os.startActivity({ app, action: "MAIN" });
  const linkWindows = async (on: boolean) => set({ windowsLink: on && "Notification" in window && (await Notification.requestPermission()) === "granted" });
  /** Seven taps on the build number turn on the developer options, as everywhere on Android. */
  const tapBuild = () => {
    buildTaps++;
    if (buildTaps >= 7) set({ developer: true });
    os.toast(settings.developer || buildTaps >= 7 ? t("nowDeveloper") : t("stepsAway", { n: 7 - buildTaps }));
  };
  const page = (title: Key, children: ReactNode) => <Scaffold title={t(title)} onBack={os.back} large>{children}<Gap /></Scaffold>;
  const named = (list: AppDef[]) => list.map(app => ({ app, label: pick(app.name, undefined, lang) })).sort((a, b) => a.label.localeCompare(b.label, lang));
  if (route.startsWith("app/")) return <AppInfo id={route.slice(4)} os={os} />;
  if (route.startsWith("lock/")) return <LockSetup kind={route.slice(5) as LockKind} os={os} />;
  if (route.startsWith("permission/")) {
    const permission = route.slice(11) as Permission;
    return page(PERMISSION_LABEL[permission], named(installed.filter(app => app.permissions?.includes(permission))).map(({ app, label }) => <PermissionToggle key={app.id} app={app} permission={permission} label={label} leading={<AppGlyph app={app} size={36} />} />));
  }

  switch (route) {
    case "search":
      return <SearchPage os={os} />;
    case "accounts":
    case "account":
      return <AccountPage os={os} />;
    case "google":
      return page("google", <>
        <ListItem leading={<Badge icon="search" color={BLUE} />} headline={t("googleSearch")} onClick={() => void os.startActivity({ action: "VIEW", data: "https://www.google.com/webhp?igu=1" })} />
        <ListItem leading={<Badge icon="location_on" color="#34a853" />} headline={t("maps")} onClick={() => open("maps")} />
      </>);
    case "safety":
      return page("safety", <>
        <ListItem leading={<Badge icon="medical_information" color="#c8443a" />} headline={t("medical")} supporting={settings.medical || t("medicalHint")} onClick={() => setMedical(settings.medical)} />
        <ListItem leading={<Badge icon="contact_emergency" color="#c8443a" />} headline={t("emergencyContacts")} onClick={() => open("contacts")} />
        <Gap />
        <ListItem leading={<Badge icon="sos" color="#c8443a" />} headline={t("emergencyCall")} onClick={() => void os.startActivity({ action: "DIAL", data: "tel:112" })} />
        <Dialog open={medical !== null} onClose={() => setMedical(null)} title={t("medical")} actions={<><Button variant="text" onClick={() => setMedical(null)}>{t("cancel")}</Button><Button variant="text" onClick={() => { set({ medical: medical?.trim() ?? "" }); setMedical(null); }}>{t("save")}</Button></>}>
          <TextField label={t("medicalHint")} value={medical ?? ""} autoFocus onChange={setMedical} />
        </Dialog>
      </>);
    case "software":
      return page("software", <>
        <ListItem headline={t("oneUi")} supporting="8.0" />
        <ListItem headline={t("version")} supporting="16" />
        <ListItem headline={t("baseband")} supporting="WD901BTR8GYL1" />
        <ListItem headline={t("kernel")} supporting={navigator.userAgent.match(/(Edg|OPR|Firefox|Chrome|Version)\/[\d.]+/)?.[0]} />
        <ListItem headline={t("build")} supporting={BUILD} onClick={tapBuild} />
        <ListItem headline={t("securityPatch")} supporting={formatDate(Date.parse("2026-12-01"), { day: "numeric", month: "long", year: "numeric" }, lang)} />
        <ListItem headline={t("knox")} supporting="3.12" />
      </>);
    case "wellbeing":
      return <WellbeingPage os={os} />;
    case "diagnostics":
      return <DiagnosticsPage os={os} />;
    case "devices":
      return page("devices", <>
        <Toggle leading={<Badge icon="contactless" color={BLUE} />} label={t("quickShare")} hint={t("quickShareHint")} value={settings.quickShare} onChange={quickShare => set({ quickShare })} />
        <Toggle leading={<Badge icon="phonelink" color={BLUE} />} label={t("windowsLink")} hint={t("windowsLinkHint")} value={settings.windowsLink} onChange={on => void linkWindows(on)} />
        <Gap />
        <ListItem leading={<Badge icon="hub" color="#1f92f2" />} headline={t("smartthings")} supporting={t("smartthingsHint")} onClick={() => open("smartthings")} />
        <ListItem leading={<Badge icon="add_to_home_screen" hue={150} />} headline={t("secondPhone")} supporting={t("secondPhoneHint")} onClick={() => window.open(`?device=${crypto.randomUUID().slice(0, 8)}`, "_blank", "noreferrer")} />
      </>);
    case "galaxyAi":
      return page("galaxyAi", <>
        <p className="px-7 pb-4 text-body text-on-surface-variant">{t("aiNote")}</p>
        <Toggle leading={<Badge icon="wb_twilight" hue={55} />} label={t("brief")} hint={t("briefHint")} value={settings.nowBrief} onChange={nowBrief => set({ nowBrief })} />
        <ListItem headline={t("openBrief")} onClick={() => open("brief")} />
        <Gap />
        <ListItem leading={<Badge icon="graphic_eq" hue={250} />} headline={t("bixby")} supporting={t("bixbyHint")} onClick={() => open("bixby")} />
      </>);
    case "advanced":
      return page("advanced", <>
        <Subheader>{t("sideKey")}</Subheader>
        <Toggle label={t("sideDouble")} hint={t("sideDoubleHint")} value={settings.sideDouble === "camera"} onChange={on => set({ sideDouble: on ? "camera" : "none" })} />
        <Subheader>{t("sideHold")}</Subheader>
        <Choice options={[["bixby", t("sideBixby")], ["power", t("sidePower")]]} value={settings.sideHold} onChange={sideHold => set({ sideHold })} />
        <Subheader>{t("motions")}</Subheader>
        <Toggle label={t("oneHanded")} hint={t("oneHandedHint")} value={settings.oneHanded} onChange={oneHanded => set({ oneHanded })} />
        <Toggle label={t("doubleTap")} hint={t("doubleTapHint")} value={settings.doubleTapSleep} onChange={doubleTapSleep => set({ doubleTapSleep })} />
        <Toggle label={t("edge")} hint={t("edgeHint")} value={settings.edgePanel} onChange={edgePanel => set({ edgePanel })} />
        <Gap />
        <ListItem headline={t("multiWindow")} supporting={t("multiWindowHint")} />
      </>);
    case "connections":
      return page("connections", <>
        <Toggle label={t("wifi")} hint={settings.wifi && !settings.airplane ? t("connected") : undefined} value={settings.wifi} onChange={wifi => set({ wifi })} />
        <Toggle label={t("bluetooth")} value={settings.bluetooth} onChange={bluetooth => set({ bluetooth })} />
        <Toggle label={t("nfc")} value={settings.nfc} onChange={nfc => set({ nfc })} />
        <Gap />
        <Toggle label={t("airplane")} value={settings.airplane} onChange={airplane => set({ airplane })} />
        <Gap />
        <Toggle label={t("mobileData")} hint={t("mobileDataHint")} value={settings.mobileData} onChange={mobileData => set({ mobileData })} />
        <Toggle label={t("hotspot")} value={settings.hotspot} onChange={hotspot => set({ hotspot })} />
      </>);
    case "modes":
      return page("modes", <>
        <Subheader>{t("modesSection")}</Subheader>
        {MODES.map(mode => (
          <Toggle key={mode.id} leading={<Badge icon={mode.icon} hue={mode.hue} />} label={pick(mode.name, undefined, lang)} hint={pick(mode.hint, undefined, lang)} value={modes.active === mode.id} onChange={on => setMode(on ? mode.id : null)} />
        ))}
        <Subheader>{t("routinesSection")}</Subheader>
        {ROUTINES.map(routine => (
          <Toggle key={routine.id} leading={<Badge icon={routine.icon} hue={routine.hue} />} label={pick(routine.name, undefined, lang)} hint={modes.running[routine.id] ? t("running") : pick(routine.hint, undefined, lang)} value={modes.routines.includes(routine.id)} onChange={on => setRoutine(routine.id, on)} />
        ))}
      </>);
    case "sound":
      return page("sound", <>
        <div className="mx-3 grid grid-cols-3 gap-2 rounded-card bg-surface-container p-4">
          {([["sound", "volume_up", "ringerSound"], ["vibrate", "vibration", "ringerVibrate"], ["silent", "volume_off", "ringerSilent"]] as const).map(([ringer, icon, label]) => (
            <button key={ringer} type="button" aria-pressed={settings.ringer === ringer} onClick={() => set({ ringer })} className={`ripple anim flex flex-col items-center gap-2 rounded-2xl py-4 text-label ${settings.ringer === ringer ? "bg-primary-container text-on-primary-container" : ""}`}>
              <Icon name={icon} filled={settings.ringer === ringer} size={28} />{t(label)}
            </button>
          ))}
        </div>
        <Subheader>{t("volume")}</Subheader>
        {(["ring", "media", "alarm"] as const).map(stream => (
          <SliderRow key={stream} label={t(stream)}><Slider label={t(stream)} value={settings.volumes[stream]} onChange={value => set({ volumes: { ...settings.volumes, [stream]: value } })} onCommit={() => os.sound(stream === "ring" ? "notify" : "success")} /></SliderRow>
        ))}
        <Gap />
        <Toggle label={t("touchSounds")} value={settings.touchSounds} onChange={touchSounds => set({ touchSounds })} />
        <Toggle label={t("haptics")} value={settings.haptics} onChange={haptics => set({ haptics })} />
      </>);
    case "notifications":
      return page("notifications", <>
        <Toggle label={t("dnd")} value={settings.dnd} onChange={dnd => set({ dnd })} />
        <Toggle label={t("lockScreenNotes")} value={settings.lockNotifications} onChange={lockNotifications => set({ lockNotifications })} />
        <Subheader>{t("panels")}</Subheader>
        <Choice options={[["separate", t("separate")], ["together", t("together")]]} value={settings.panels} onChange={panels => set({ panels })} />
        <Subheader>{t("appNotes")}</Subheader>
        {named(installed).map(({ app, label }) => <Toggle key={app.id} leading={<AppGlyph app={app} size={36} />} label={label} value={!settings.mutedApps.includes(app.id)} onChange={on => set({ mutedApps: toggleIn(settings.mutedApps, app.id, !on) })} />)}
      </>);
    case "display":
      return page("display", <>
        <div className="mx-3 mb-3.5 rounded-card bg-surface-container pt-5">
          <div className="grid grid-cols-2 px-6">
            {(["light", "dark"] as const).map(theme => (
              <button key={theme} type="button" aria-pressed={settings.theme === theme} onClick={() => set({ theme })} className="flex flex-col items-center gap-2 pb-4 text-body-lg">
                <span className={`flex h-28 w-16 flex-col justify-end gap-1 rounded-2xl p-2 ring-1 ring-outline-variant ${theme === "light" ? "bg-[#f1f2f5]" : "bg-black"}`}>
                  <span className={`h-6 rounded-md ${theme === "light" ? "bg-white" : "bg-[#2a2b2e]"}`} />
                  <span className={`h-9 rounded-md ${theme === "light" ? "bg-white" : "bg-[#2a2b2e]"}`} />
                </span>
                {t(theme)}
                <span className={`grid size-5 place-items-center rounded-full border-2 ${settings.theme === theme ? "border-primary" : "border-outline"}`}>{settings.theme === theme && <span className="size-2.5 rounded-full bg-primary" />}</span>
              </button>
            ))}
          </div>
        </div>
        <Toggle label={t("auto")} value={settings.theme === "auto"} onChange={on => set({ theme: on ? "auto" : "light" })} />
        <Gap />
        <SliderRow label={t("brightness")}><Slider label={t("brightness")} min={0.1} value={settings.brightness} onChange={brightness => set({ brightness })} /></SliderRow>
        <Toggle label={t("eyeComfort")} hint={t("eyeComfortHint")} value={settings.eyeComfort} onChange={eyeComfort => set({ eyeComfort })} />
        {settings.eyeComfort && <SliderRow label={t("temperature")}><Slider label={t("temperature")} value={settings.eyeComfortLevel} onChange={eyeComfortLevel => set({ eyeComfortLevel })} /></SliderRow>}
        <Toggle label={t("edge")} hint={t("edgeHint")} value={settings.edgePanel} onChange={edgePanel => set({ edgePanel })} />
        <Toggle label={t("autoRotate")} value={settings.autoRotate} onChange={autoRotate => set({ autoRotate })} />
        <Subheader>{t("navigation")}</Subheader>
        <Choice options={[["buttons", t("buttons")], ["gesture", t("gesture")]]} value={settings.navMode} onChange={navMode => set({ navMode })} />
        <Subheader>{t("timeout")}</Subheader>
        <Choice options={[15, 30, 60, 120, 300, 600].map(seconds => [seconds, seconds < 60 ? t("seconds", { n: seconds }) : t("minutes", { n: seconds / 60 })])} value={settings.screenTimeout} onChange={screenTimeout => set({ screenTimeout })} />
      </>);
    case "wallpaper": {
      const fromGallery = () => void os.startActivity({ action: "GET_CONTENT", type: "image/*" }).then(result => result?.path && os.settings.set({ wallpaper: String(result.path) }));
      return page("wallpaper", <>
        <div className="mx-3 mb-3.5 grid grid-cols-2 gap-4 rounded-card bg-surface-container p-5">
          {(["lockscreen", "home"] as const).map(screen => (
            <div key={screen} className="grid aspect-[9/17] place-items-start justify-center overflow-hidden rounded-3xl pt-8 text-white" style={{ background: wallpaperCss(settings.wallpaper) }}>
              {screen === "lockscreen" ? <LockClock face={settings.clockStyle} now={now} scale={2.25} date={false} /> : (
                <div className="grid grid-cols-4 gap-2">{installed.slice(0, 12).map(app => <AppGlyph key={app.id} app={app} size={22} />)}</div>
              )}
            </div>
          ))}
        </div>
        <div className="mx-3 mb-3.5 grid grid-cols-4 gap-3 rounded-card bg-surface-container p-5">
          {Object.keys(WALLPAPERS).map((id, index) => (
            <button key={id} type="button" aria-label={`${t("wallpaper")} ${index + 1}`} aria-pressed={settings.wallpaper === id} onClick={() => os.settings.set({ wallpaper: id })} className={`aspect-[9/14] rounded-2xl ${settings.wallpaper === id ? "ring-3 ring-primary ring-offset-2 ring-offset-surface-container" : ""}`} style={{ background: wallpaperCss(id) }} />
          ))}
          <Button variant="tonal" icon="photo_library" className="col-span-4" onClick={fromGallery}>{t("fromGallery")}</Button>
        </div>
        <Toggle label={t("palette")} hint={t("paletteHint")} value={settings.wallpaperColors} onChange={wallpaperColors => set({ wallpaperColors })} />
        <Toggle label={t("themedIcons")} value={settings.themedIcons} onChange={themedIcons => set({ themedIcons })} />
      </>);
    }
    case "home":
      return page("home", <>
        <Toggle label={t("labels")} hint={t("labelsHint")} value={settings.homeLabels} onChange={homeLabels => set({ homeLabels })} />
        <Toggle label={t("finder")} hint={t("finderHint")} value={settings.finder} onChange={finder => set({ finder })} />
        <Toggle label={t("edge")} hint={t("edgeHint")} value={settings.edgePanel} onChange={edgePanel => set({ edgePanel })} />
        <Gap />
        <ListItem headline={t("wallpaper")} onClick={() => os.push("wallpaper")} />
      </>);
    case "lockscreen":
      return page("lockscreen", <>
        <div className="mx-3 mb-3.5 rounded-card bg-surface-container p-5">
          <p className="pb-3 text-body-lg font-medium">{t("clockStyle")}</p>
          <div className="grid grid-cols-3 gap-3">
            {Array.from({ length: CLOCK_STYLES }, (_, face) => (
              <button key={face} type="button" aria-label={`${t("clockStyle")} ${face + 1}`} aria-pressed={settings.clockStyle === face} onClick={() => set({ clockStyle: face })} className={`grid aspect-[3/4] place-items-center overflow-hidden rounded-2xl text-white ${settings.clockStyle === face ? "ring-3 ring-primary ring-offset-2 ring-offset-surface-container" : ""}`} style={{ background: wallpaperCss(settings.wallpaper) }}>
                <LockClock face={face} now={now} scale={1.45} date={false} />
              </button>
            ))}
          </div>
        </div>
        <Toggle label={t("aod")} hint={t("aodHint")} value={settings.aod} onChange={aod => set({ aod })} />
        <Toggle label={t("lockScreenNotes")} value={settings.lockNotifications} onChange={lockNotifications => set({ lockNotifications })} />
        <Subheader>{t("lockType")}</Subheader>
        <Choice options={(["swipe", "pattern", "pin", "none"] as const).map(kind => [kind, t(kind)])} value={settings.lock.kind} onChange={kind => os.push(`lock/${kind}`)} />
      </>);
    case "security": {
      const permissions = Object.keys(PERMISSION_LABEL) as Permission[];
      return page("security", <>
        <ListItem leading={<Badge icon={isSecure(settings.lock.kind) ? "check" : "priority_high"} hue={isSecure(settings.lock.kind) ? 150 : 60} />} headline={t(isSecure(settings.lock.kind) ? "looksGood" : "needsLock")} supporting={t("lockType")} onClick={() => os.push("lockscreen")} />
        <Subheader>{t("permissionManager")}</Subheader>
        {permissions.map(permission => {
          const users = installed.filter(app => app.permissions?.includes(permission));
          const allowed = users.filter(app => isAllowed(app.id, permission)).length;
          return <ListItem key={permission} icon={PERMISSION_ICON[permission]} headline={t(PERMISSION_LABEL[permission])} supporting={t("allowedCount", { n: allowed, total: users.length })} onClick={() => os.push(`permission/${permission}`)} />;
        })}
      </>);
    }
    case "location":
      return page("location", <>
        <Toggle label={t("useLocation")} value={settings.location} onChange={location => set({ location })} />
        <Subheader>{t("permissions")}</Subheader>
        {named(allApps().filter(app => app.permissions?.includes("location"))).map(({ app, label }) => <ListItem key={app.id} leading={<AppGlyph app={app} size={36} />} headline={label} supporting={t(grantOf(app.id, "location") ?? "denied")} onClick={() => os.push(`app/${app.id}`)} />)}
      </>);
    case "battery": {
      const level = Math.round(battery.level * 100);
      return page("battery", <>
        <div className="mx-3 mb-3.5 rounded-card bg-surface-container p-6">
          <p className={`text-display font-semibold tabular-nums ${level <= 15 ? "text-error" : "text-[#1ea557]"}`}>{t("level", { n: level })}</p>
          <p className="text-body-lg text-on-surface-variant">{t(battery.charging ? "charging" : "onBattery")}</p>
          <div className="mt-4 h-7 overflow-hidden rounded-xl bg-surface-high"><div className={`h-full rounded-xl ${level <= 15 ? "bg-error" : "bg-[#34c26b]"}`} style={{ width: `${level}%` }} /></div>
        </div>
        <Toggle label={t("saver")} hint={t("saverHint")} value={settings.batterySaver} onChange={batterySaver => set({ batterySaver })} />
        <Subheader>{t("usageToday")} • {t("usageShare")}</Subheader>
        <AppUsage apps={usage.apps} limit={6} />
      </>);
    }
    case "care":
      return <CarePage os={os} />;
    case "apps":
      return page("apps", named(installed).map(({ app, label }) => <ListItem key={app.id} leading={<AppGlyph app={app} size={40} />} headline={label} onClick={() => os.push(`app/${app.id}`)} />));
    case "general":
      return page("general", <>
        <Subheader>{t("language")}</Subheader>
        <Choice options={[["tr", t("langTr")], ["en", t("langEn")]]} value={settings.lang} onChange={value => set({ lang: value })} />
        <Gap />
        <ListItem headline={t("dateTime")} supporting={`${formatDate(now, { dateStyle: "full" }, lang)} ${formatTime(now, lang)} · ${Intl.DateTimeFormat().resolvedOptions().timeZone}`} />
        <Gap />
        <ListItem headline={<span className="text-error">{t("reset")}</span>} onClick={() => setResetting(true)} />
        <Dialog open={resetting} onClose={() => setResetting(false)} title={t("reset")} actions={<><Button variant="text" onClick={() => setResetting(false)}>{t("cancel")}</Button><Button variant="danger" onClick={() => void factoryReset()}>{t("delete")}</Button></>}>
          {t("resetConfirm")}
        </Dialog>
      </>);
    case "accessibility":
      return page("accessibility", <>
        <div className="mx-3 mb-3.5 grid h-28 place-items-center rounded-card bg-surface-container px-6 text-center text-title">{t("sample")}</div>
        <SliderRow label={t("fontSize")}><Slider label={t("fontSize")} min={0.85} max={1.3} step={0.05} value={settings.fontScale} onChange={fontScale => set({ fontScale })} /></SliderRow>
        <Toggle label={t("boldFont")} value={settings.boldFont} onChange={boldFont => set({ boldFont })} />
        <Gap />
        <Toggle label={t("reduceMotion")} value={settings.reduceMotion} onChange={reduceMotion => set({ reduceMotion })} />
        <Toggle label={t("showTaps")} value={settings.showTaps} onChange={showTaps => set({ showTaps })} />
      </>);
    case "update":
      return <UpdatePage os={os} />;
    case "developer":
      return page("developer", <>
        <Toggle label={t("developer")} value={settings.developer} onChange={developer => set({ developer })} />
        <Subheader>{t("animScale")}</Subheader>
        <div className="flex flex-wrap gap-2 px-4">{[0, 0.5, 1, 1.5, 2, 5].map(scale => <Chip key={scale} label={`${scale}x`} selected={settings.animScale === scale} onClick={() => set({ animScale: scale })} />)}</div>
      </>);
    case "about": {
      const fact = (label: Key, value: string) => (
        <p className="flex gap-4 text-body"><span className="w-28 shrink-0 text-on-surface-variant">{t(label)}</span><span className="min-w-0 break-words tabular-nums">{value}</span></p>
      );
      return page("about", <>
        <div className="mx-3 mb-5.5 flex flex-col items-center gap-3 rounded-card bg-surface-container px-6 pt-7 pb-6">
          <PhonePicture className="h-36" />
          <p className="max-w-full truncate text-title-lg font-bold">{settings.userName ? t("ownersPhone", { name: settings.userName }) : t("model")}</p>
          <Button variant="tonal" className="h-8 px-4" onClick={() => os.push("account")}>{t("edit")}</Button>
          <div className="mt-2 flex flex-col gap-2 self-stretch">
            {fact("phoneNumber", formatNumber(number))}
            {fact("modelName", t("model"))}
            {fact("modelNumber", "SM-S901B")}
            {fact("serial", `WD${number.replace(/\D/g, "").slice(-9)}`)}
          </div>
        </div>
        <ListItem headline={t("legal")} supporting={t("disclaimer")} />
        <ListItem headline={t("software")} supporting={t("softwareHint")} onClick={() => os.push("software")} />
        <ListItem headline={t("batteryInfo")} supporting={t("capacity")} onClick={() => os.push("battery")} />
        <div className="grid place-items-center py-8"><SamsungMark className="h-4 text-on-surface-variant" /></div>
      </>);
    }
  }
  return (
    <Scaffold title={t("name")} large actions={<IconButton icon="search" label={t("search")} onClick={() => os.push("search")} />}>
      <ListItem headline={<span className="text-title-lg font-bold">{settings.userName || t("model")}</span>} supporting={t("account")} trailing={<Avatar name={settings.userName} size={52} />} onClick={() => os.push("account")} />
      {GROUPS.map(group => (
        <div key={group[0].id} className="pt-5.5">
          {group.map(({ id, icon, color, notes }) => <ListItem key={id} leading={<Badge icon={icon} color={color} />} headline={t(id)} supporting={notes.map(note => note[lang === "en" ? 1 : 0]).join("  •  ")} onClick={() => (ELSEWHERE[id] ? open(ELSEWHERE[id]) : os.push(id))} />)}
        </div>
      ))}
      <Gap />
      {settings.developer && <ListItem leading={<Badge icon="code" color={SLATE} />} headline={t("developer")} onClick={() => os.push("developer")} />}
      {settings.developer && <Gap />}
    </Scaffold>
  );
}

export default {
  id: "settings",
  name: S.name,
  icon: "settings",
  tint: { hue: 255, chroma: 0.18 },
  description: S.description,
  system: true,
  handles: [{ action: "APP_DETAILS" }],
  Component: Settings,
} satisfies AppDef;
