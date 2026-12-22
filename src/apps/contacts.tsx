import { useEffect, useMemo, useRef, useState } from "react";
import { appStore, COMMON, fileUrl, formatDate, formatNumber, formatTime, useCallLog, useLang, usePhone, useSettings, useT, type AppDef, type AppProps, type Contact, type Os } from "../kernel";
import { Avatar, Button, Dialog, EmptyState, Icon, IconButton, ListItem, Scaffold, SearchField, Subheader } from "../ui";

const S = {
  ...COMMON,
  name: ["Kişiler", "Contacts"],
  description: ["Kişileriniz, favorileriniz ve fotoğrafları", "Your contacts, favourites and their photos"],
  newContact: ["Kişi oluştur", "Create contact"],
  editContact: ["Kişiyi düzenle", "Edit contact"],
  firstLast: ["Ad soyad", "Name"],
  phone: ["Telefon", "Phone"],
  email: ["E-posta", "Email"],
  photo: ["Fotoğraf ekle", "Add photo"],
  favorites: ["Favoriler", "Favourites"],
  favorite: ["Favori", "Favourite"],
  call: ["Ara", "Call"],
  message: ["Mesaj", "Message"],
  searchContacts: ["Kişilerde ara", "Search contacts"],
  noContacts: ["Kişi yok", "No contacts"],
  noContactsHint: ["Başka bir cihazın numarasını ekleyip onu arayabilirsiniz", "Add another device's number to call or message it"],
  pick: ["Kişi seçin", "Choose a contact"],
  invalid: ["Ad ve numara gerekli", "Name and number are required"],
  dialer: ["Tuş takımı", "Keypad"],
  history: ["Geçmiş", "History"],
  myProfile: ["Profilim", "My profile"],
  count: ["{n} kişi", "{n} contacts"],
  noMatches: ["Sonuç bulunamadı", "No results found"],
} as const;

/** Also exposed to other apps as the "contacts" content provider. */
const useContacts = appStore("contacts", { contacts: [] as Contact[] });

const digits = (number: string) => number.replace(/\D/g, "");

function Editor({ contact, os }: { contact: Contact; os: Os }) {
  const t = useT(S);
  const [draft, setDraft] = useState(contact);
  const [error, setError] = useState(false);
  const existing = useContacts.getState().contacts.some(item => item.id === contact.id);
  const choosePhoto = async () => {
    const result = await os.startActivity({ action: "GET_CONTENT", type: "image/*" });
    if (result?.path) setDraft({ ...draft, photo: String(result.path) });
  };
  const save = () => {
    if (!draft.name.trim() || !draft.number.replace(/\D/g, "")) return setError(true);
    const clean = { ...draft, name: draft.name.trim(), number: draft.number.replace(/[^\d+]/g, "") };
    useContacts.setState(({ contacts }) => ({ contacts: [...contacts.filter(item => item.id !== clean.id), clean] }));
    os.replace(`contact/${clean.id}`);
  };
  const row = (icon: string, label: string, value: string, change: (value: string) => void, options: { type?: string; focus?: boolean; needed?: boolean } = {}) => {
    const missing = !!options.needed && error && !value.trim();
    return (
      <label className="mx-3 flex min-h-16 items-center gap-4 rounded-[1.625rem] bg-surface-container px-5">
        <Icon name={icon} size={24} className="text-on-surface-variant" />
        <span className="min-w-0 flex-1">
          <input type={options.type ?? "text"} value={value} autoFocus={options.focus} aria-label={label} aria-invalid={missing} placeholder={label} onChange={event => change(event.target.value)} className={`h-10 w-full border-b bg-transparent text-body-lg outline-none placeholder:text-on-surface-variant ${missing ? "border-error" : "border-transparent focus:border-outline"}`} />
          {missing && <span className="block pb-2 text-body-sm text-error">{t("invalid")}</span>}
        </span>
      </label>
    );
  };
  return (
    <Scaffold
      bottom={
        <div className="flex gap-2 px-4 py-2 *:h-12 *:flex-1 *:text-title-lg">
          <Button variant="text" onClick={os.back}>{t("cancel")}</Button>
          <Button variant="text" onClick={save}>{t("save")}</Button>
        </div>
      }
    >
      <div className="flex flex-col gap-2.5 pt-6 pb-4">
        <h1 className="sr-only">{t(existing ? "editContact" : "newContact")}</h1>
        <button type="button" aria-label={t("photo")} onClick={() => void choosePhoto()} className="mx-auto mb-5">
          <Avatar name={draft.name} src={draft.photo && fileUrl(draft.photo)} size={112} icon="add_a_photo" />
        </button>
        {row("person", t("firstLast"), draft.name, name => setDraft({ ...draft, name }), { focus: true, needed: true })}
        {row("call", t("phone"), draft.number, number => setDraft({ ...draft, number }), { type: "tel", needed: true })}
        {row("mail", t("email"), draft.email ?? "", email => setDraft({ ...draft, email }), { type: "email" })}
      </div>
    </Scaffold>
  );
}

function Details({ contact, os }: { contact: Contact; os: Os }) {
  const t = useT(S);
  const [confirm, setConfirm] = useState(false);
  const lang = useLang();
  const log = useCallLog(state => state.calls);
  const calls = log.filter(record => digits(record.number) === digits(contact.number)).toSorted((a, b) => b.time - a.time).slice(0, 5);
  const update = (patch: Partial<Contact>) => useContacts.setState(({ contacts }) => ({ contacts: contacts.map(item => (item.id === contact.id ? { ...item, ...patch } : item)) }));
  const remove = () => {
    useContacts.setState(({ contacts }) => ({ contacts: contacts.filter(item => item.id !== contact.id) }));
    os.back();
  };
  const tel = `tel:${contact.number}`;
  const quick = (icon: string, label: string, tone: string, run: () => void) => (
    <button type="button" aria-label={label} title={label} onClick={run} className="ripple grid size-12 place-items-center rounded-full text-white" style={{ background: tone }}><Icon name={icon} filled size={23} /></button>
  );
  const tool = (icon: string, label: string, run: () => void, filled = false) => (
    <button type="button" onClick={run} className="ripple flex min-w-0 flex-1 flex-col items-center gap-1 rounded-2xl py-1.5 text-[0.75rem] font-medium"><Icon name={icon} filled={filled} size={23} className={filled ? "text-[#f5b301]" : ""} /><span className="w-full truncate text-center">{label}</span></button>
  );
  const share = [contact.name, formatNumber(contact.number), contact.email].filter(Boolean).join("\n");
  return (
    <Scaffold
      title=""
      onBack={os.back}
      bottom={
        <div className="flex px-3 pb-1">
          {tool("star", t("favorite"), () => update({ starred: !contact.starred }), !!contact.starred)}
          {tool("edit", t("edit"), () => os.push(`edit/${contact.id}`))}
          {tool("share", t("share"), () => os.share({ type: "text/plain", text: share }))}
          {tool("delete", t("delete"), () => setConfirm(true))}
        </div>
      }
    >
      <div className="flex flex-col items-center gap-4 pt-4 pb-7">
        <Avatar name={contact.name} src={contact.photo && fileUrl(contact.photo)} size={128} />
        <h1 className="px-6 text-center text-[1.75rem] leading-9 font-semibold tracking-tight">{contact.name}</h1>
      </div>
      <div className="mx-3 flex flex-col items-center rounded-[1.625rem] bg-surface-container px-5 pt-5 pb-5">
        <p className="text-title-lg font-semibold tabular-nums">{formatNumber(contact.number)}</p>
        <p className="text-body-sm text-on-surface-variant">{t("phone")}</p>
        <div className="mt-4 flex gap-8">
          {quick("call", t("call"), "#1fa84f", () => void os.startActivity({ action: "CALL", data: tel }))}
          {quick("chat_bubble", t("message"), "#387aff", () => void os.startActivity({ action: "SENDTO", data: `sms:${contact.number}` }))}
          {quick("dialpad", t("dialer"), "#7d828c", () => void os.startActivity({ action: "DIAL", data: tel }))}
        </div>
      </div>
      {contact.email && <div className="mt-3"><ListItem icon="mail" headline={contact.email} supporting={t("email")} /></div>}
      {calls.length > 0 && <Subheader>{t("history")}</Subheader>}
      {calls.map(record => <ListItem key={record.id} icon={record.direction === "out" ? "call_made" : record.direction === "missed" ? "call_missed" : "call_received"} headline={formatDate(record.time, { day: "numeric", month: "long" }, lang)} trailing={<span className="text-body-sm text-on-surface-variant">{formatTime(record.time, lang)}</span>} />)}
      <Dialog open={confirm} onClose={() => setConfirm(false)} title={t("deleteConfirm")} actions={<><Button variant="text" onClick={() => setConfirm(false)}>{t("cancel")}</Button><Button variant="text" onClick={remove}>{t("delete")}</Button></>}>
        {contact.name}
      </Dialog>
    </Scaffold>
  );
}

function Contacts({ intent, route, os }: AppProps) {
  const t = useT(S);
  const lang = useLang();
  const contacts = useContacts(state => state.contacts);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(intent.action === "SEARCH");
  const userName = useSettings(state => state.userName);
  const ownNumber = usePhone(state => state.number);
  const sections = useRef<Record<string, HTMLDivElement | null>>({});
  const picking = intent.action === "PICK";

  // "Add to contacts" from the dialer arrives as INSERT with the number prefilled.
  useEffect(() => {
    if (intent.action === "INSERT") os.replace(`edit/${crypto.randomUUID()}`);
    if (intent.action === "VIEW" && intent.extras?.id) os.push(`contact/${intent.extras.id}`);
  }, [intent, os]);
  const sorted = useMemo(() => contacts.toSorted((a, b) => a.name.localeCompare(b.name, lang)), [contacts, lang]);
  const id = route.split("/")[1];
  if (route.startsWith("edit/")) return <Editor key={id} contact={contacts.find(item => item.id === id) ?? { id, name: "", number: String(intent.extras?.number ?? "") }} os={os} />;
  const current = route.startsWith("contact/") ? contacts.find(item => item.id === id) : undefined;
  if (current) return <Details contact={current} os={os} />;

  const needle = query.toLocaleLowerCase(lang).trim();
  const matches = sorted.filter(item => item.name.toLocaleLowerCase(lang).includes(needle) || item.number.includes(needle.replace(/\D/g, "") || "\u0000"));
  const letterOf = (contact: Contact) => contact.name[0]?.toLocaleUpperCase(lang) ?? "#";
  const groups = [...Map.groupBy(matches, letterOf)];
  const open = (contact: Contact) => (picking ? os.finish({ id: contact.id, name: contact.name, number: contact.number }) : os.push(`contact/${contact.id}`));
  const row = (contact: Contact) => (
    <ListItem key={contact.id} leading={<Avatar name={contact.name} src={contact.photo && fileUrl(contact.photo)} />} headline={contact.name} supporting={needle && formatNumber(contact.number)} onClick={() => open(contact)} />
  );
  const starred = matches.filter(item => item.starred);

  return (
    <Scaffold
      title={picking ? t("pick") : t("name")}
      onBack={picking ? os.back : undefined}
      large={!picking}
      subtitle={!picking && contacts.length > 0 && t("count", { n: contacts.length })}
      actions={
        <>
          {!picking && <IconButton icon="add" label={t("newContact")} onClick={() => os.push(`edit/${crypto.randomUUID()}`)} />}
          <IconButton icon={searching ? "close" : "search"} label={t(searching ? "close" : "search")} onClick={() => {
            setSearching(!searching);
            setQuery("");
          }} />
        </>
      }
    >
      {searching && <div className="px-3 pb-3"><SearchField value={query} onChange={setQuery} placeholder={t("searchContacts")} autoFocus /></div>}
      {!picking && !needle && <div><ListItem leading={<Avatar name={userName} size={48} />} headline={userName || t("myProfile")} supporting={`${t("myProfile")} · ${formatNumber(ownNumber)}`} onClick={() => void os.startActivity({ app: "settings", action: "MAIN", extras: { page: "account" } })} /></div>}
      {contacts.length === 0 && <EmptyState icon="contacts" title={t("noContacts")} text={t("noContactsHint")} />}
      {contacts.length > 0 && matches.length === 0 && <EmptyState icon="search" title={t("noMatches")} />}
      {starred.length > 0 && !needle && <Subheader>{t("favorites")}</Subheader>}
      {!needle && starred.map(row)}
      <div className="flex">
        <div className="min-w-0 flex-1 pb-24">
          {groups.map(([letter, items]) => (
            <div key={letter} ref={element => {
              sections.current[letter] = element;
            }}>
              <Subheader>{letter}</Subheader>
              {items.map(row)}
            </div>
          ))}
        </div>
        {/* Letter index: tap a letter to jump to its section. */}
        <nav className="sticky top-14 z-[4] flex h-fit w-0 flex-col items-end py-2">
          {groups.map(([letter]) => (
            <button key={letter} type="button" onClick={() => sections.current[letter]?.scrollIntoView({ behavior: "smooth" })} className="px-1 text-[0.625rem] leading-4 font-semibold text-on-surface-variant">
              {letter}
            </button>
          ))}
        </nav>
      </div>
    </Scaffold>
  );
}

export default {
  id: "contacts",
  name: S.name,
  icon: "contacts",
  tint: { hue: 48 },
  description: S.description,
  system: true,
  handles: [{ action: "PICK", type: "vnd.android.cursor.item/contact" }, { action: "INSERT", type: "vnd.android.cursor.item/contact" }],
  Component: Contacts,
  providers: { contacts: useContacts },
} satisfies AppDef;
