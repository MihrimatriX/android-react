import { useEffect, useState, type ReactNode } from "react";
import {
  answer, callerName, COMMON, decline, pick, dial, fileUrl, formatDate, formatDuration, formatNumber, hangup, toggleHold, toggleMute, toggleSpeaker,
  useCall, useCallLog, useLang, useNow, usePhone, useProvider, useT, type AppDef, type AppProps, type Contact, type Os,
} from "../kernel";
import { Avatar, BottomNav, EmptyState, Icon, IconButton, ListItem, Menu, Scaffold, Subheader } from "../ui";

const S = {
  ...COMMON,
  name: ["Telefon", "Phone"],
  description: ["Diğer WebDroid cihazlarını sesli arayın", "Voice-call other WebDroid devices"],
  favorites: ["Favoriler", "Favourites"],
  recents: ["Son aramalar", "Recents"],
  contacts: ["Kişiler", "Contacts"],
  keypad: ["Tuş takımı", "Keypad"],
  call: ["Ara", "Call"],
  yourNumber: ["Numaranız: {number}", "Your number: {number}"],
  noRecents: ["Arama geçmişi boş", "Your call history is empty"],
  noContacts: ["Kişi yok", "No contacts"],
  addContact: ["Kişilere ekle", "Add to contacts"],
  clearLog: ["Geçmişi temizle", "Clear history"],
  incoming: ["Gelen", "Incoming"],
  outgoing: ["Giden", "Outgoing"],
  missed: ["Cevapsız", "Missed"],
  dialing: ["Aranıyor…", "Calling…"],
  ringing: ["Çalıyor…", "Ringing…"],
  incomingCall: ["Gelen arama", "Incoming call"],
  onHold: ["Beklemede", "On hold"],
  remoteHold: ["Karşı taraf sizi beklemeye aldı", "The other side put you on hold"],
  mute: ["Sessiz", "Mute"],
  speaker: ["Hoparlör", "Speaker"],
  hold: ["Beklet", "Hold"],
  answer: ["Cevapla", "Answer"],
  decline: ["Reddet", "Decline"],
  hangUp: ["Kapat", "End call"],
  ongoing: ["Devam eden arama", "Ongoing call"],
  busy: ["Hat meşgul", "Line busy"],
  unreachable: ["Numaraya ulaşılamıyor", "Number unreachable"],
  declined: ["Arama reddedildi", "Call declined"],
  noAnswer: ["Cevap yok", "No answer"],
  ended: ["Arama sona erdi", "Call ended"],
  needMic: ["Arama için mikrofon izni gerekiyor", "Microphone permission is needed to call"],
  message: ["Mesaj", "Message"],
  details: ["Bilgi", "Info"],
  sendMessage: ["Mesaj gönder", "Send message"],
  callsChannel: ["Devam eden aramalar", "Ongoing calls"],
  missedChannel: ["Cevapsız aramalar", "Missed calls"],
} as const;

const KEYS = [["1", ""], ["2", "ABC"], ["3", "DEF"], ["4", "GHI"], ["5", "JKL"], ["6", "MNO"], ["7", "PQRS"], ["8", "TUV"], ["9", "WXYZ"], ["*", ""], ["0", "+"], ["#", ""]];
const digits = (number: string) => number.replace(/\D/g, "");
const numberFrom = (data?: string) => decodeURIComponent(data?.replace(/^tel:/, "") ?? "");

async function placeCall(os: Os, number: string): Promise<void> {
  if (!number.replace(/\D/g, "")) return;
  try {
    const stream = await os.media({ audio: true });
    os.push("call");
    await dial(number, stream);
  } catch {
    os.toast(pick(S.needMic));
  }
}

function InCall({ os, autoAnswer }: { os: Os; autoAnswer: boolean }) {
  const t = useT(S);
  const call = useCall();
  const now = useNow("second");
  const photo = useProvider("contacts", state => state.contacts).find(contact => digits(contact.number) === digits(call.number))?.photo;
  useEffect(() => {
    if (!autoAnswer || call.status !== "incoming") return;
    os.media({ audio: true }).then(answer).catch(() => decline());
  }, [autoAnswer]);
  useEffect(() => {
    if (call.status !== "idle") return;
    const timer = setTimeout(os.back, 300);
    return () => clearTimeout(timer);
  }, [call.status]);
  const statusText = () => {
    if (call.status === "ended") return t(call.reason === "missed" || !call.reason ? "ended" : call.reason);
    if (call.status === "active") return call.held ? t("onHold") : formatDuration(now - call.startedAt);
    if (call.status === "incoming") return t("incomingCall");
    return t(call.status === "ringing" ? "ringing" : "dialing");
  };
  const [keys, setKeys] = useState<string | null>(null);
  const control = (icon: string, label: string, selected: boolean, onClick: () => void, always = false) => (
    <button type="button" aria-pressed={selected} disabled={!always && call.status !== "active"} onClick={onClick} className="flex min-w-0 flex-col items-center gap-1.5 text-label-sm text-white disabled:opacity-40">
      <span className={`ripple grid size-15 place-items-center rounded-full ${selected ? "bg-white text-black" : ""}`}><Icon name={icon} filled={selected} size={28} /></span>
      <span className="max-w-full truncate">{label}</span>
    </button>
  );
  return (
    <Scaffold dark className="bg-[linear-gradient(165deg,#2b4a86,#1b4a5c_45%,#12352f_75%,#0b1a1c)]">
      <div className="flex h-full flex-col items-center px-6 pt-10 pb-8">
        <p className="text-title-sm text-white/75 tabular-nums">{statusText()}</p>
        <h1 className="mt-2 text-center text-[2.25rem] leading-tight font-semibold">{callerName(call.number)}</h1>
        {callerName(call.number) !== formatNumber(call.number) && <p className="mt-1 text-title text-white/75">{formatNumber(call.number)}</p>}
        {call.remoteHeld && <p className="mt-2 text-body text-white/75">{t("remoteHold")}</p>}
        {keys === null && <div className={`mt-12 rounded-full ring-8 ring-white/10 ${call.status === "incoming" || call.status === "ringing" ? "animate-pulse" : ""}`}><Avatar name={callerName(call.number)} src={photo && fileUrl(photo)} size={132} /></div>}
        {keys !== null && (
          <div className="mt-6 w-full">
            <p className="h-10 truncate text-center text-headline-lg font-light tabular-nums">{keys}</p>
            <div className="grid grid-cols-3 justify-items-center">
              {KEYS.map(([digit]) => (
                <button key={digit} type="button" onClick={() => {
                  os.sound("click");
                  setKeys(keys + digit);
                }} className="ripple h-14 w-20 rounded-full text-headline-lg font-light">{digit}</button>
              ))}
            </div>
          </div>
        )}
        {call.status === "incoming" ? (
          <div className="mt-auto flex w-full justify-between px-2 pb-8">
            <IconButton icon="call" label={t("answer")} size={72} className="bg-[#1fa84f] text-white" onClick={() => void os.media({ audio: true }).then(answer).catch(decline)} />
            <IconButton icon="call_end" label={t("decline")} size={72} className="bg-[#e8383d] text-white" onClick={decline} />
          </div>
        ) : (
          <>
            <div className="mt-auto grid w-full grid-cols-3 gap-y-3 rounded-[2.25rem] bg-white/12 px-3 py-5">
              {control("pause", t("hold"), call.held, toggleHold)}
              {control("chat_bubble", t("sendMessage"), false, () => void os.startActivity({ action: "SENDTO", data: `sms:${call.number}` }), true)}
              {control("contacts", t("contacts"), false, () => void os.startActivity({ app: "contacts", action: "MAIN" }), true)}
              {control("volume_up", t("speaker"), call.speaker, toggleSpeaker)}
              {control(call.muted ? "mic_off" : "mic", t("mute"), call.muted, toggleMute)}
              {control("dialpad", t("keypad"), keys !== null, () => setKeys(keys === null ? "" : null), true)}
            </div>
            <IconButton icon="call_end" label={t("hangUp")} size={72} className="mt-7 bg-[#e8383d] text-white" disabled={call.status === "ended"} onClick={hangup} />
          </>
        )}
      </div>
    </Scaffold>
  );
}

function Dialpad({ os, initial }: { os: Os; initial: string }) {
  const t = useT(S);
  const own = usePhone(state => state.number);
  const [number, setNumber] = useState(initial);
  const contacts = useProvider("contacts", state => state.contacts);
  const star = number.startsWith("*") || number.startsWith("#");
  // Contacts whose number contains what has been typed so far, as Samsung's dialer suggests them.
  const typed = digits(number);
  const matches = typed ? contacts.filter(contact => digits(contact.number).includes(typed)).slice(0, 2) : [];
  const press = (key: string) => {
    os.sound("click");
    setNumber(current => current + key);
  };
  return (
    <div className="flex h-full flex-col items-center px-6">
      <div className="flex min-h-24 w-full flex-1 flex-col items-center justify-center gap-1">
        <p aria-live="polite" className="flex h-13 max-w-full items-center truncate text-[2.5rem] font-light tracking-tight tabular-nums">{star ? number : formatNumber(number)}</p>
        {!number && <p className="text-note text-on-surface-variant">{t("yourNumber", { number: formatNumber(own) })}</p>}
        {matches.map(contact => (
          <button key={contact.id} type="button" onClick={() => setNumber(contact.number)} className="ripple flex max-w-full items-center gap-3 rounded-full py-1 pr-4 pl-1 text-body-lg">
            <Avatar name={contact.name} src={contact.photo && fileUrl(contact.photo)} size={32} />
            <span className="truncate font-medium">{contact.name}</span>
          </button>
        ))}
        {number && !matches.length && <button type="button" className="ripple rounded-full px-4 py-1.5 text-label font-semibold text-primary" onClick={() => void os.startActivity({ action: "INSERT", type: "vnd.android.cursor.item/contact", extras: { number } })}>{t("addContact")}</button>}
      </div>
      <div className="grid w-full grid-cols-3 justify-items-center">
        {KEYS.map(([digit, letters]) => (
          <button key={digit} type="button" aria-label={digit} onClick={() => press(digit)} className="ripple flex h-19 w-26 flex-col items-center justify-center rounded-full">
            <span className="text-[2.375rem] leading-none font-normal">{digit}</span>
            <span className="mt-1 h-3 text-[0.75rem] leading-none font-medium tracking-wide text-on-surface-variant">{letters}</span>
          </button>
        ))}
      </div>
      <div className="grid w-full grid-cols-3 items-center justify-items-center pt-2 pb-3">
        <span />
        <button type="button" aria-label={t("call")} onClick={() => void placeCall(os, number)} className="ripple grid size-17 place-items-center rounded-full bg-[#1fa84f] text-white active:scale-95"><Icon name="call" filled size={32} /></button>
        <IconButton icon="backspace" label={t("delete")} size={56} className={number ? "" : "invisible"} onClick={() => setNumber(number.slice(0, -1))} />
      </div>
    </div>
  );
}

/** One UI opens a call's options under it on the first tap instead of dialling straight away. */
function CallActions({ os, number, onCall }: { os: Os; number: string; onCall: () => void }) {
  const t = useT(S);
  const contact = useProvider("contacts", state => state.contacts).find(item => digits(item.number) === digits(number));
  const action = (icon: string, label: string, tone: string, run: () => void) => (
    <button type="button" onClick={run} className="flex w-20 flex-col items-center gap-1.5 text-label-sm"><span className="ripple grid size-12 place-items-center rounded-full text-white" style={{ background: tone }}><Icon name={icon} filled size={22} /></span>{label}</button>
  );
  return (
    <div className="card-row enter flex justify-center gap-6 px-5 pt-1 pb-4 after:hidden">
      {action("call", t("call"), "#1fa84f", onCall)}
      {action("chat_bubble", t("message"), "#387aff", () => void os.startActivity({ action: "SENDTO", data: `sms:${number}` }))}
      {contact
        ? action("info", t("details"), "#7d828c", () => void os.startActivity({ app: "contacts", action: "VIEW", extras: { id: contact.id } }))
        : action("person_add", t("add"), "#7d828c", () => void os.startActivity({ action: "INSERT", type: "vnd.android.cursor.item/contact", extras: { number } }))}
    </div>
  );
}

function Phone({ intent, route, os }: AppProps) {
  const t = useT(S);
  const lang = useLang();
  const contacts = useProvider("contacts", state => state.contacts);
  const calls = useCallLog(state => state.calls);
  const status = useCall(state => state.status);
  const [open, setOpen] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  // The tab is the route, so an intent can switch to it.
  const tab = route === "recents" || route === "contacts" ? route : "keypad";

  // tel: intents from Contacts/Browser: DIAL opens the keypad, CALL rings straight away.
  useEffect(() => {
    if (intent.action === "DIAL") os.replace("keypad");
    if (intent.action === "CALL") void placeCall(os, numberFrom(intent.data));
    if (intent.action === "IN_CALL") os.replace("call");
  }, [intent, os]);

  if (route === "call" || (intent.action === "IN_CALL" && status !== "idle")) return <InCall os={os} autoAnswer={!!intent.extras?.answer} />;


  const call = (number: string) => void placeCall(os, number);
  const toggle = (id: string) => setOpen(open === id ? null : id);

  const directionIcon = { in: "call_received", out: "call_made", missed: "call_missed" } as const;
  const directionLabel = { in: "incoming", out: "outgoing", missed: "missed" } as const;
  const person = (contact: Contact) => [
    <ListItem key={contact.id} leading={<Avatar name={contact.name} src={contact.photo && fileUrl(contact.photo)} />} headline={contact.name} supporting={open === contact.id && formatNumber(contact.number)} onClick={() => toggle(contact.id)} />,
    open === contact.id && <CallActions key={`${contact.id}-actions`} os={os} number={contact.number} onCall={() => call(contact.number)} />,
  ];
  const favorites = contacts.filter(contact => contact.starred);
  // Days head their own card, as in One UI's call history.
  const days = [...Map.groupBy(calls, entry => formatDate(entry.time, { weekday: "long", day: "numeric", month: "long" }, lang))];
  const lists: Record<"recents" | "contacts", ReactNode[]> = {
    recents: days.flatMap(([day, entries]) => [<Subheader key={day}>{day}</Subheader>, ...entries.flatMap(entry => [
      <ListItem
        key={entry.id}
        icon={directionIcon[entry.direction]}
        tone={{ in: "text-[#387aff]", out: "text-[#1fa84f]", missed: "text-error" }[entry.direction]}
        headline={<span className={entry.direction === "missed" ? "text-error" : ""}>{callerName(entry.number)}</span>}
        supporting={open === entry.id && `${t(directionLabel[entry.direction])}${entry.duration ? `, ${formatDuration(entry.duration)}` : ""}${callerName(entry.number) === formatNumber(entry.number) ? "" : ` • ${formatNumber(entry.number)}`}`}
        trailing={<span className="text-body tabular-nums">{formatDate(entry.time, { hour: "2-digit", minute: "2-digit" }, lang)}</span>}
        onClick={() => toggle(entry.id)}
      />,
      open === entry.id && <CallActions key={`${entry.id}-actions`} os={os} number={entry.number} onCall={() => call(entry.number)} />,
    ])]),
    contacts: contacts.length ? [
      ...(favorites.length ? [<Subheader key="favorites">{t("favorites")}</Subheader>, ...favorites.flatMap(person), <Subheader key="all">{t("contacts")}</Subheader>] : []),
      ...contacts.filter(contact => !contact.starred).toSorted((a, b) => a.name.localeCompare(b.name, lang)).flatMap(person),
    ] : [],
  };
  const empty = { recents: t("noRecents"), contacts: t("noContacts") };
  return (
    <Scaffold
      title={tab === "keypad" ? t("name") : t(tab)}
      large={tab !== "keypad"}
      actions={
        <>
          <IconButton icon="search" label={t("search")} onClick={() => void os.startActivity({ app: "contacts", action: "SEARCH" })} />
          <IconButton icon="more_vert" label={t("more")} onClick={() => setMenu(true)} />
        </>
      }
      nav={<BottomNav items={[{ value: "keypad", icon: "dialpad", label: t("keypad") }, { value: "recents", icon: "schedule", label: t("recents") }, { value: "contacts", icon: "contacts", label: t("contacts") }]} value={tab} onChange={os.replace} />}
    >
      {status !== "idle" && <ListItem icon="call" headline={callerName(useCall.getState().number)} supporting={t("ongoing")} onClick={() => os.push("call")} />}
      {tab === "keypad" && <Dialpad key={intent.data} os={os} initial={numberFrom(intent.data)} />}
      {tab !== "keypad" && (lists[tab].length ? lists[tab] : <EmptyState icon={{ recents: "history", contacts: "contacts" }[tab]} title={empty[tab]} />)}
      <Menu
        open={menu}
        onClose={() => setMenu(false)}
        items={[
          { label: t("addContact"), icon: "person_add", onClick: () => void os.startActivity({ action: "INSERT", type: "vnd.android.cursor.item/contact" }) },
          ...(calls.length ? [{ label: t("clearLog"), icon: "delete_sweep", onClick: () => useCallLog.setState({ calls: [] }) }] : []),
        ]}
      />
    </Scaffold>
  );
}

export default {
  id: "phone",
  name: S.name,
  icon: "call",
  tint: { hue: 150 },
  description: S.description,
  system: true,
  permissions: ["microphone", "notifications"],
  granted: ["microphone"],
  channels: { calls: { name: S.callsChannel, importance: "default" }, missed: { name: S.missedChannel, importance: "high" } },
  handles: [{ action: "DIAL", scheme: "tel" }, { action: "CALL", scheme: "tel" }],
  Component: Phone,
  receivers: { DECLINE: () => decline(), HANGUP: () => hangup() },
} satisfies AppDef;
