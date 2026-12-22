import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  COMMON, dispatch, formatDate, formatTime, getApp, isOnline, MODES, pick, setMode, setSettings, useBattery, useInstalledApps, useLang, useModes, useProvider, useSettings, useT, appStore,
  type AppDef, type AppProps, type Contact, type Lang, type Os, type SystemSettings, type Text,
} from "../kernel";
import { AppGlyph, Button, Icon, IconButton, Scaffold } from "../ui";

const S = {
  ...COMMON,
  name: ["Bixby", "Bixby"],
  description: ["Ayarları, alarmları ve uygulamaları yazarak veya konuşarak yönetin", "Control settings, alarms and apps by typing or talking"],
  hello: ["Merhaba{name}", "Hi{name}"], help: ["Nasıl yardımcı olabilirim?", "How can I help?"], ask: ["Bixby'ye sorun", "Ask Bixby"], listening: ["Dinliyorum…", "Listening…"], talk: ["Konuş", "Talk"], stopListening: ["Dinlemeyi durdur", "Stop listening"],
  send: ["Gönder", "Send"], speak: ["Yanıtları sesli oku", "Read replies aloud"], voiceNote: ["Konuşmanız, tarayıcınızın ses tanıma hizmetiyle yazıya çevrilir. Yazdıklarınız cihazda kalır.", "Speech is turned into text by your browser's recognition service. What you type stays on this device."],
  micFailed: ["Sizi duyamadım. Yazarak da sorabilirsiniz.", "I couldn't hear you. You can type instead."],
  turnedOn: ["{what} açıldı.", "{what} is on."], turnedOff: ["{what} kapatıldı.", "{what} is off."],
  brightnessSet: ["Parlaklık %{n} yapıldı.", "Brightness set to {n}%."], volumeSet: ["Medya sesi %{n} yapıldı.", "Media volume set to {n}%."], muted: ["Telefon sessize alındı.", "Your phone is muted."], vibrating: ["Telefon titreşime alındı.", "Your phone is on vibrate."], soundOn: ["Zil sesi açıldı.", "Sound is on."],
  modeOn: ["{mode} modu açıldı.", "{mode} mode is on."], modeOff: ["Mod kapatıldı.", "The mode is off."],
  time: ["Saat {time}.", "It's {time}."], date: ["Bugün {date}.", "Today is {date}."], battery: ["Pil %{n}{extra}.", "The battery is at {n}%{extra}."], charging: [", şarj oluyor", " and charging"],
  alarmSet: ["{time} için alarm kuruldu.", "Alarm set for {time}."], alarmWhen: ["Alarmı saat kaça kurayım? Örneğin \"7:30'a alarm kur\" deyin.", "What time? Try \"set an alarm for 7:30\"."],
  timerSet: ["{time} zamanlayıcı başladı.", "{time} timer started."], minutes: ["{n} dakikalık", "{n}-minute"], seconds: ["{n} saniyelik", "{n}-second"],
  reminderSet: ["\"{title}\" anımsatıcısı {time} için eklendi.", "I'll remind you \"{title}\" on {time}."], reminderAdded: ["\"{title}\" anımsatıcılara eklendi.", "Added \"{title}\" to your reminders."],
  calling: ["{name} aranıyor.", "Calling {name}."], texting: ["{name} ile sohbet açılıyor.", "Opening your chat with {name}."], noContact: ["Rehberde bu kişiyi bulamadım.", "I couldn't find that contact."],
  opening: ["{app} açılıyor.", "Opening {app}."], result: ["{sum} = {result}", "{sum} = {result}"], weather: ["Hava durumuna baktım.", "I checked the weather."], noWeather: ["Önce Hava Durumu uygulamasında bir konum seçin.", "Choose a location in the Weather app first."], briefing: ["Gününüzün özeti hazır.", "Your brief is ready."],
  thanks: ["Rica ederim!", "You're welcome!"], who: ["Ben Bixby. Bu telefondaki ayarları değiştirebilir, alarm ve anımsatıcı kurabilir, uygulama açabilir, arama yapabilirim.", "I'm Bixby. I can change settings, set alarms and reminders, open apps and place calls on this phone."],
  unknown: ["Bunu henüz yapamıyorum.", "I can't do that yet."], searchWeb: ["Web'de ara", "Search the web"],
  tryLight: ["El fenerini aç", "Turn on the flashlight"], tryAlarm: ["7:30'a alarm kur", "Set an alarm for 7:30"], tryTimer: ["5 dakika zamanlayıcı kur", "Set a 5 minute timer"], tryRemind: ["18:00'de su içmeyi hatırlat", "Remind me to drink water at 18:00"], tryDark: ["Karanlık modu aç", "Turn on dark mode"], tryBattery: ["Pil ne kadar?", "How much battery is left?"], tryWeather: ["Hava nasıl?", "What's the weather like?"], tryMode: ["Uyku modunu aç", "Turn on sleep mode"],
} as const;

/** The parts of the Web Speech API used here; TypeScript's DOM types leave it out. */
interface Recognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  start(): void;
  abort(): void;
}
const speechApi = globalThis as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
const SpeechInput = speechApi.SpeechRecognition ?? speechApi.webkitSpeechRecognition;

interface Reply {
  text: string;
  /** An app whose Now Brief card illustrates the answer. */
  card?: string;
  search?: string;
}
interface Context {
  /** Lower-case sentence without quotes and final punctuation. */
  text: string;
  /** The sentence as it was typed. */
  raw: string;
  lang: Lang;
  os: Os;
  contacts: Contact[];
  apps: AppDef[];
}

const useBixby = appStore("bixby", { speak: false });

const OFF = /kapat|kapal|devre dışı|turn off|switch off|disable|\boff\b/;
const ON = /\baç|başlat|etkinleştir|\bturn on|switch on|enable|\bon\b/;
const SWITCHES: { words: RegExp; name: Text; patch: (on: boolean) => Partial<SystemSettings> }[] = [
  { words: /fener|flash ?light|torch/, name: ["El feneri", "Flashlight"], patch: flashlight => ({ flashlight }) },
  { words: /wi-?fi|kablosuz ağ/, name: ["Wi-Fi", "Wi-Fi"], patch: wifi => ({ wifi }) },
  { words: /bluetooth/, name: ["Bluetooth", "Bluetooth"], patch: bluetooth => ({ bluetooth }) },
  { words: /uçak|airplane|flight mode/, name: ["Uçak modu", "Airplane mode"], patch: airplane => ({ airplane }) },
  { words: /karanlık|koyu|dark/, name: ["Koyu mod", "Dark mode"], patch: on => ({ theme: on ? "dark" : "light" }) },
  { words: /rahatsız|do not disturb|\bdnd\b/, name: ["Rahatsız Etmeyin", "Do Not Disturb"], patch: dnd => ({ dnd }) },
  { words: /tasarruf|power saving|battery saver/, name: ["Güç tasarrufu", "Power saving"], patch: batterySaver => ({ batterySaver }) },
  { words: /göz konfor|mavi ışık|eye comfort|blue light/, name: ["Göz konforu", "Eye comfort"], patch: eyeComfort => ({ eyeComfort }) },
  { words: /mobil veri|mobile data/, name: ["Mobil veri", "Mobile data"], patch: mobileData => ({ mobileData }) },
  { words: /erişim noktası|hotspot/, name: ["Mobil Erişim Noktası", "Mobile Hotspot"], patch: hotspot => ({ hotspot }) },
  { words: /\bnfc\b/, name: ["NFC", "NFC"], patch: nfc => ({ nfc }) },
  { words: /konum(u|)\b|location|\bgps\b/, name: ["Konum", "Location"], patch: location => ({ location }) },
  { words: /always on|\baod\b/, name: ["Always On Display", "Always On Display"], patch: aod => ({ aod }) },
];

const clamp = (value: number, low: number) => Math.min(1, Math.max(low, value));

/** Finds "7:30", "7.30", "7 buçuk" or "at 7", with morning and evening words deciding the half of the day. */
function clockTime(text: string): { hour: number; minute: number; match: string } | null {
  const ending = "(?:'?\\s?[dt][ea]\\b|'?y?[ea]\\b)";
  const found = new RegExp(`(\\d{1,2})[:.](\\d{2})${ending}?|(\\d{1,2})\\s?(buçu\\S*)|(?:saat|at|for|sabah|akşam|gece|öğlen)\\s(\\d{1,2})(?!\\d|[:.]\\d|\\s?buçu)${ending}?|(\\d{1,2})${ending}`).exec(text);
  if (!found) return null;
  let hour = Number(found[1] ?? found[3] ?? found[5] ?? found[6]);
  const minute = found[2] ? Number(found[2]) : found[4] ? 30 : 0;
  if (hour < 12 && /akşam|öğleden sonra|\bpm\b|evening|tonight/.test(text)) hour += 12;
  return hour < 24 && minute < 60 ? { hour, minute, match: found[0] } : null;
}

function nextAt(hour: number, minute: number, tomorrow: boolean): number {
  const date = new Date();
  date.setHours(hour, minute, 0, 0);
  if (tomorrow || date.getTime() <= Date.now()) date.setDate(date.getDate() + 1);
  return date.getTime();
}

const UNITS: [RegExp, number][] = [[/(\d+)\s*(?:saat|hours?)/, 3600000], [/(\d+)\s*(?:dakika|dk|minutes?|min)/, 60000], [/(\d+)\s*(?:saniye|sn|seconds?|sec)/, 1000]];
const durationIn = (text: string) => UNITS.reduce((sum, [pattern, size]) => sum + Number(pattern.exec(text)?.[1] ?? 0) * size, 0);

const OPERATORS: Record<string, (a: number, b: number) => number> = { "+": (a, b) => a + b, "-": (a, b) => a - b, "×": (a, b) => a * b, "÷": (a, b) => a / b };
function calculate(text: string): { sum: string; result: number } | null {
  const plain = text.replace(/artı|plus/g, "+").replace(/eksi|minus/g, "-").replace(/çarpı|times|[x*]/g, "×").replace(/bölü|divided by|\//g, "÷");
  const found = /(-?\d+(?:[.,]\d+)?)\s*([+\-×÷])\s*(-?\d+(?:[.,]\d+)?)/.exec(plain);
  if (!found) return null;
  const [, a, sign, b] = found;
  return { sum: `${a} ${sign} ${b}`, result: OPERATORS[sign](Number(a.replace(",", ".")), Number(b.replace(",", "."))) };
}

function contactIn({ text, contacts, lang }: Context): Contact | undefined {
  const words = text.split(/[\s']+/);
  const fits = (contact: Contact) => contact.name.toLocaleLowerCase(lang).split(" ").filter(part => part.length > 2 && words.some(word => word.startsWith(part))).length;
  return contacts.map(contact => ({ contact, score: fits(contact) })).filter(item => item.score > 0).sort((a, b) => b.score - a.score)[0]?.contact;
}

/** Other names people use for an app. */
const ALIASES: Record<string, RegExp> = { browser: /internet|tarayıcı|browser/, calculator: /hesap makine|calculator/, store: /mağaza|galaxy store|store/, files: /dosya|files/, gallery: /galeri|fotoğraf|gallery|photos/, reminder: /anımsatıcı|hatırlatıcı|reminders?/, phone: /telefon|phone/, contacts: /rehber|kişiler|contacts/ };

/** Turns a sentence into an action. Rules run from the most specific to the most general. */
function respond(context: Context): Reply {
  const { text, raw, lang, os, apps } = context;
  const say = (key: keyof typeof S, vars?: Record<string, string | number>): Reply => ({ text: pick(S[key], vars, lang) });
  const has = (pattern: RegExp) => pattern.test(text);

  if (has(/hatırlat|anımsat|remind me/)) {
    const at = clockTime(text);
    const title = raw.replace(new RegExp(at?.match.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") ?? "$^", "i"), " ")
      .replace(/\b(?:bana|bugün|yarın|akşam|sabah|saat|please|lütfen|today|tomorrow|tonight)\b|remind me (?:to )?|\bat\b(?=\s*$)|(?:hatırlat|anımsat)\S*/gi, " ").replace(/\s+/g, " ").trim()
      // "toplantıyı", "su içmeyi": the title drops the object ending.
      .replace(/([aeıioöuü])y[ıiuü]$/i, "$1");
    if (title) {
      const time = at ? nextAt(at.hour, at.minute, has(/yarın|tomorrow/)) : 0;
      const label = title[0].toLocaleUpperCase(lang) + title.slice(1);
      dispatch({ app: "reminder", action: "ADD", extras: { title: label, at: time } });
      return time ? say("reminderSet", { title: label, time: formatDate(time, { weekday: "long", hour: "2-digit", minute: "2-digit" }, lang) }) : say("reminderAdded", { title: label });
    }
  }
  if (has(/zamanlayıcı|geri say|sayaç|timer/) && durationIn(text)) {
    const ms = durationIn(text);
    dispatch({ app: "clock", action: "SET_TIMER", extras: { ms } });
    return say("timerSet", { time: ms % 60000 ? pick(S.seconds, { n: ms / 1000 }, lang) : pick(S.minutes, { n: ms / 60000 }, lang) });
  }
  if (has(/alarm|uyandır|wake me/) && !has(OFF)) {
    const at = clockTime(text);
    if (!at) return say("alarmWhen");
    dispatch({ app: "clock", action: "SET_ALARM", extras: { hour: at.hour, minute: at.minute } });
    return say("alarmSet", { time: formatTime(nextAt(at.hour, at.minute, false), lang) });
  }
  if (has(/mesaj|\bsms\b|text |message/) && !has(/mesajları aç|open messages/)) {
    const contact = contactIn(context);
    if (!contact) return say("noContact");
    void os.startActivity({ action: "SENDTO", data: `sms:${contact.number}` });
    return say("texting", { name: contact.name });
  }
  if (has(/\bara\b|\bcall\b|telefon et/) && !has(/web|internet|google/)) {
    const contact = contactIn(context);
    const number = contact?.number ?? /\d[\d\s]{2,}/.exec(text)?.[0].replace(/\s/g, "");
    if (!number) return say("noContact");
    void os.startActivity({ app: "phone", action: "CALL", data: `tel:${number}` });
    return say("calling", { name: contact?.name ?? number });
  }

  const percent = /(?:%\s?|yüzde\s)?(\d{1,3})\s?%?/.exec(text)?.[1];
  const up = has(/artır|yükselt|\baç|\bup\b|increase|raise|louder|brighter/);
  if (has(/parlaklı|brightness/)) {
    const { brightness } = useSettings.getState();
    const next = clamp(percent ? Number(percent) / 100 : brightness + (up ? 0.2 : -0.2), 0.1);
    setSettings({ brightness: next });
    return say("brightnessSet", { n: Math.round(next * 100) });
  }
  if (has(/sessiz|\bmute\b|silent/)) {
    setSettings({ ringer: has(OFF) ? "sound" : "silent" });
    return say(has(OFF) ? "soundOn" : "muted");
  }
  if (has(/titreşim|vibrate/)) {
    setSettings({ ringer: "vibrate" });
    return say("vibrating");
  }
  if (has(/\bses(i|in|ini)?\b|volume/)) {
    const { volumes } = useSettings.getState();
    const media = clamp(percent ? Number(percent) / 100 : volumes.media + (up ? 0.2 : -0.2), 0);
    setSettings({ volumes: { ...volumes, media } });
    return say("volumeSet", { n: Math.round(media * 100) });
  }
  const mode = has(/mod|mode/) && MODES.find(item => item.name.some(name => text.includes(name.toLocaleLowerCase(lang))));
  if (mode) {
    setMode(has(OFF) ? null : mode.id);
    return has(OFF) ? say("modeOff") : say("modeOn", { mode: pick(mode.name, undefined, lang) });
  }
  const target = SWITCHES.find(item => item.words.test(text));
  if (target && (has(ON) || has(OFF))) {
    const on = !has(OFF);
    setSettings(target.patch(on));
    return say(on ? "turnedOn" : "turnedOff", { what: pick(target.name, undefined, lang) });
  }

  if (has(/hava\b|weather|yağmur|sıcaklık|temperature/)) {
    return apps.some(app => app.id === "weather") ? { ...say("weather"), card: "weather" } : say("noWeather");
  }
  if (has(/saat kaç|what time/)) return say("time", { time: formatTime(Date.now(), lang) });
  if (has(/hangi gün|günlerden|ayın kaçı|what day|what's the date|today's date/)) return say("date", { date: formatDate(Date.now(), { weekday: "long", day: "numeric", month: "long", year: "numeric" }, lang) });
  if (has(/\bpil|şarj|battery/)) {
    const { level, charging } = useBattery.getState();
    return say("battery", { n: Math.round(level * 100), extra: charging ? pick(S.charging, undefined, lang) : "" });
  }
  const sum = calculate(text);
  if (sum) return say("result", { sum: sum.sum, result: new Intl.NumberFormat(lang === "tr" ? "tr-TR" : "en-US", { maximumFractionDigits: 6 }).format(sum.result) });
  if (has(/özet|brief|günüm nasıl|my day/)) {
    void os.startActivity({ app: "brief", action: "MAIN" });
    return say("briefing");
  }
  const app = apps.find(item => item.name.some(name => text.includes(name.toLocaleLowerCase(lang))) || ALIASES[item.id]?.test(text));
  if (app && has(/\baç|göster|başlat|\bopen|launch|show|start/)) {
    void os.startActivity({ app: app.id, action: "MAIN" });
    return say("opening", { app: pick(app.name, undefined, lang) });
  }
  if (has(/teşekkür|sağ ?ol|thank/)) return say("thanks");
  if (has(/kimsin|neler yap|yardım|who are you|what can you do|help/)) return say("who");
  if (has(/^(merhaba|selam|hey|hi|hello)/)) return { text: `${pick(S.hello, { name: "" }, lang)}! ${pick(S.help, undefined, lang)}` };
  return { ...say("unknown"), search: raw };
}

/** Bixby's glowing orb; it breathes faster while listening. */
function Orb({ size, busy }: { size: number; busy?: boolean }) {
  return (
    <span aria-hidden className="relative grid shrink-0 place-items-center" style={{ width: `${size / 16}rem`, height: `${size / 16}rem` }}>
      <span className="absolute -inset-[18%] rounded-full opacity-55 blur-xl" style={{ background: "conic-gradient(#43b7ff, #8a35e8, #ff5fa8, #43b7ff)", animation: `orb ${busy ? 1.6 : 6}s linear infinite` }} />
      <span className="absolute inset-0 rounded-full" style={{ background: "radial-gradient(circle at 32% 26%, #d4f0ff, #58a6ff 34%, #5b4df0 66%, #9b37e4)" }} />
      <Icon name="graphic_eq" size={Math.round(size * 0.24) * 2} className={`relative text-white ${busy ? "animate-pulse" : ""}`} />
    </span>
  );
}

function speak(text: string, lang: Lang): void {
  if (!("speechSynthesis" in globalThis)) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang === "tr" ? "tr-TR" : "en-US";
  speechSynthesis.speak(utterance);
}

type Message = Reply & { id: number; mine: boolean };

function Bixby({ os }: AppProps) {
  const t = useT(S);
  const lang = useLang();
  const apps = useInstalledApps();
  const contacts = useProvider("contacts", state => state.contacts);
  const name = useSettings(state => state.userName);
  const aloud = useBixby(state => state.speak);
  useModes();
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [listening, setListening] = useState(false);
  const input = useRef<Recognition | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => () => input.current?.abort(), []);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  const send = (raw: string) => {
    const said = raw.trim();
    if (!said) return;
    setDraft("");
    const text = said.toLocaleLowerCase(lang).replace(/[’‘]/g, "'").replace(/[?!.]+$/, "").replace(/["“”]/g, "");
    const reply = respond({ text, raw: said.replace(/[?!.]+$/, ""), lang, os, contacts, apps });
    setMessages(list => [...list, { id: list.length, mine: true, text: said }, { id: list.length + 1, mine: false, ...reply }]);
    if (aloud) speak(reply.text, lang);
  };
  const listen = async () => {
    if (!SpeechInput) return;
    if (listening) return input.current?.abort();
    // The kernel's microphone permission comes first; the browser then asks for its own.
    try {
      (await os.media({ audio: true })).getTracks().forEach(track => track.stop());
    } catch {
      return os.toast(t("micFailed"));
    }
    const recognition = new SpeechInput();
    recognition.lang = lang === "tr" ? "tr-TR" : "en-US";
    recognition.interimResults = true;
    recognition.onresult = event => {
      const result = event.results[event.results.length - 1];
      setDraft(result[0].transcript);
      if (result.isFinal) send(result[0].transcript);
    };
    recognition.onerror = event => event.error !== "aborted" && os.toast(t("micFailed"));
    recognition.onend = () => setListening(false);
    input.current = recognition;
    setListening(true);
    recognition.start();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    send(draft);
  };
  const search = (query: string) => void os.startActivity({ app: "browser", action: "VIEW", data: `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}` });
  const suggestions = (["tryLight", "tryAlarm", "tryTimer", "tryRemind", "tryDark", "tryBattery", "tryWeather", "tryMode"] as const).map(key => t(key));

  const composer = (
    <form onSubmit={submit} className="px-4 pt-2 pb-3">
      <div className="mb-3 flex gap-2 overflow-x-auto">
        {messages.length > 0 && suggestions.slice(0, 5).map(text => <button key={text} type="button" onClick={() => send(text)} className="ripple h-9 shrink-0 rounded-full bg-surface-container/80 px-4 text-label ring-1 ring-on-surface/10 ring-inset">{text}</button>)}
      </div>
      <div className="flex items-center gap-1 rounded-full bg-surface-container p-1.5 shadow-lg ring-1 ring-on-surface/10">
        <input value={draft} onChange={event => setDraft(event.target.value)} aria-label={t("ask")} placeholder={t(listening ? "listening" : "ask")} className="h-11 min-w-0 flex-1 bg-transparent px-4 text-body-lg outline-none placeholder:text-on-surface-variant" />
        {draft.trim() && !listening ? <IconButton icon="arrow_upward" label={t("send")} variant="filled" size={44} type="submit" /> : SpeechInput && <IconButton icon={listening ? "stop" : "mic"} label={t(listening ? "stopListening" : "talk")} variant="filled" size={44} onClick={() => void listen()} />}
      </div>
    </form>
  );
  return (
    <div className="relative h-full bg-surface">
      <div aria-hidden className="absolute inset-0" style={{ background: "radial-gradient(90% 36% at 30% 104%, rgb(67 183 255 / 0.42), transparent 72%), radial-gradient(80% 34% at 82% 102%, rgb(168 70 240 / 0.4), transparent 72%)" }} />
      <div className="relative h-full">
        <Scaffold title="" onBack={os.back} className="bg-transparent text-on-surface" bottom={composer} actions={<IconButton icon={aloud ? "volume_up" : "volume_off"} label={t("speak")} aria-pressed={aloud} onClick={() => useBixby.setState({ speak: !aloud })} />}>
          {!messages.length ? (
            <div className="flex min-h-full flex-col px-6 pb-4">
              <div className="pt-6"><Orb size={64} busy={listening} /></div>
              <h1 className="mt-7 text-[2rem] leading-tight font-bold tracking-tight">{t("hello", { name: name ? ` ${name}` : "" })}<br />{t("help")}</h1>
              <div className="mt-7 flex flex-wrap gap-2.5">{suggestions.map(text => <button key={text} type="button" onClick={() => send(text)} className="ripple rounded-full bg-surface-container px-4 py-2.5 text-body font-medium shadow-sm">{text}</button>)}</div>
              {SpeechInput && <p className="mt-auto pt-6 text-body-sm text-on-surface-variant">{t("voiceNote")}</p>}
            </div>
          ) : (
            <div aria-live="polite" className="flex flex-col gap-3 px-4 py-3">
              {messages.map(message => {
                const Card = message.card ? getApp(message.card)?.Brief : undefined;
                const app = message.card ? getApp(message.card) : undefined;
                return message.mine ? (
                  <p key={message.id} className="enter-up max-w-[82%] self-end rounded-3xl bg-primary px-4 py-2.5 text-body-lg text-on-primary">{message.text}</p>
                ) : (
                  <div key={message.id} className="enter-up flex max-w-[92%] items-start gap-3">
                    <Orb size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="pt-1 text-body-lg">{message.text}</p>
                      {Card && app && <button type="button" onClick={() => void os.startActivity({ app: app.id, action: "MAIN" })} className="peer mt-3 block w-full rounded-card bg-surface-container p-4 text-left empty:hidden"><Card /></button>}
                      {Card && <p className="hidden pt-1 text-body text-on-surface-variant peer-empty:block">{t("noWeather")}</p>}
                      {Card && app && <span className="mt-2 flex items-center gap-2 text-body-sm text-on-surface-variant"><AppGlyph app={app} size={18} />{pick(app.name, undefined, lang)}</span>}
                      {message.search && isOnline() && <Button variant="tonal" icon="travel_explore" className="mt-3" onClick={() => search(message.search ?? "")}>{t("searchWeb")}</Button>}
                    </div>
                  </div>
                );
              })}
              <div ref={end} />
            </div>
          )}
        </Scaffold>
      </div>
    </div>
  );
}

export default {
  id: "bixby",
  name: S.name,
  icon: "graphic_eq",
  tint: { hue: 275 },
  description: S.description,
  system: true,
  permissions: ["microphone"],
  Component: Bixby,
} satisfies AppDef;
