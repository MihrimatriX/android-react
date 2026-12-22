import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { feedback, useBackHandler, useLang, useSettings, useT } from "../kernel";
import { Icon } from "../ui";
import { S } from "./strings";
import { useUi } from "./store";

type Field = HTMLInputElement | HTMLTextAreaElement;
type Page = "letters" | "symbols" | "more" | "digits";

const BOTTOM = ["page", "lang", ",", "space", ".", "enter"];
const NUMBERS = "1234567890";
const EMOJI = Array.from("😀😃😄😁😆😅😂🤣😊😇🙂😉😍🥰😘😋😛😜🤪🤔🤗🤭😐😏🙄😬😴😷🤒😎🥳😕😟😮😳🥺😢😭😱😡👍👎👏🙌🙏💪👋🤝✌🤞👌👀💯🔥✨🎉🎂🎁❤🧡💛💚💙💜💔☀🌙⭐🌈☕🍕🍎🚗🏠⚽🎵📷📱💡✅❌❓❗");
const LETTERS = {
  tr: ["qwertyuıopğü", "asdfghjklşi", "⇧zxcvbnmöç⌫"],
  en: ["qwertyuiop", "asdfghjkl", "⇧zxcvbnm⌫"],
};
const SYMBOLS = ["+×÷=/_€£₺$", "!@#%^&*()-", "⇧'\":;,?`⌫"];
const MORE = ["~\\|•√π¶∆°§", "{}[]<>«»¿¡", "⇧©®™✓¢¥₩⌫"];
/** The number pad for phone numbers and amounts, with the deleting and finishing keys on the right. */
const DIGITS = { tel: ["123⌫", "456-", "789+", "*0#"], number: ["123⌫", "456-", "789.", "/0,"] };
const TEXT_TYPES = ["text", "search", "email", "url", "tel", "password", "number", ""];

const isField = (element: Element | null): element is Field =>
  (element instanceof HTMLTextAreaElement || (element instanceof HTMLInputElement && TEXT_TYPES.includes(element.type))) &&
  !element.readOnly &&
  !element.disabled &&
  !!element.closest(".device");

// React tracks input values itself, so the native setter plus an input event is what makes onChange fire.
function replaceSelection(field: Field, text: string, deleteBefore = 0): void {
  const end = field.selectionEnd ?? field.value.length;
  const selected = (field.selectionStart ?? end) !== end;
  const start = Math.max(0, (field.selectionStart ?? end) - (selected ? 0 : deleteBefore));
  const value = field.value.slice(0, start) + text + field.value.slice(end);
  const prototype = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(field, value);
  try {
    field.setSelectionRange(start + text.length, start + text.length);
  } catch {
    // number/email inputs have no selection API; the caret simply stays at the end
  }
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

function pressEnter(field: Field): void {
  if (field instanceof HTMLTextAreaElement) return replaceSelection(field, "\n");
  const event = new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true, cancelable: true });
  if (field.dispatchEvent(event)) field.form?.requestSubmit();
}

const sentenceStart = (field: Field) => /(^|[.!?]\s+)$/.test(field.value.slice(0, field.selectionStart ?? field.value.length));

export function Keyboard() {
  const t = useT(S);
  const systemLang = useLang();
  const navMode = useSettings(state => state.navMode);
  const [field, setField] = useState<Field | null>(null);
  const [lang, setLang] = useState(systemLang);
  const [page, setPage] = useState<Page>("letters");
  const [shift, setShift] = useState<"off" | "once" | "lock">("off");
  const [pressed, setPressed] = useState<string | null>(null);
  const [emoji, setEmoji] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const repeat = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastShift = useRef(0);

  useEffect(() => {
    setLang(systemLang);
  }, [systemLang]);
  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      const target = event.target as Element;
      if (!isField(target)) return;
      // The original inputMode is kept so numeric fields still open on the number page.
      target.dataset.mode ??= target.inputMode || target.type;
      target.inputMode = "none";
      setField(target);
      setPage(["numeric", "decimal", "tel", "number"].includes(target.dataset.mode) ? "digits" : "letters");
      setShift(target.value ? "off" : "once");
      setEmoji(false);
    };
    const onBlur = () => setTimeout(() => !isField(document.activeElement) && setField(null), 50);
    // A hardware keyboard replaces the on-screen one, as on Android.
    const onKey = (event: KeyboardEvent) => event.isTrusted && event.key.length === 1 && !event.ctrlKey && setField(null);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onBlur);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onBlur);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  useLayoutEffect(() => {
    // The keyboard also covers the navigation bar area, which --inset-bottom already counts.
    const covered = (navMode === "gesture" ? 1.5 : 3) * parseFloat(getComputedStyle(document.documentElement).fontSize);
    useUi.setState({ keyboardHeight: field ? Math.max(0, (ref.current?.offsetHeight ?? 0) - covered) : 0 });
    field?.scrollIntoView({ block: "nearest" });
  }, [field, emoji, navMode]);
  useBackHandler(() => field?.blur(), !!field);

  if (!field) return null;
  const upper = shift !== "off";
  const caseOf = (key: string) => (upper ? key.toLocaleUpperCase(lang === "tr" ? "tr" : "en") : key);
  const type = (text: string) => {
    replaceSelection(field, text);
    if (shift === "once") setShift(sentenceStart(field) ? "once" : "off");
    else if (shift === "off" && sentenceStart(field) && page === "letters") setShift("once");
  };
  const erase = () => {
    replaceSelection(field, "", 1);
    feedback("click");
  };
  const onKey = (key: string) => {
    feedback("click");
    if (key === "⇧" && page !== "letters") return setPage(page === "symbols" ? "more" : "symbols");
    if (key === "⇧") {
      const now = Date.now();
      if (now - lastShift.current < 300) setShift("lock");
      else setShift(shift === "off" ? "once" : "off");
      lastShift.current = now;
      return;
    }
    if (key === "page") return setPage(page === "letters" ? "symbols" : "letters");
    if (key === "lang") return setLang(lang === "tr" ? "en" : "tr");
    if (key === "space") return type(" ");
    if (key === "enter") return pressEnter(field);
    type(caseOf(key));
  };
  const startPress = (key: string) => (event: PointerEvent) => {
    event.preventDefault();
    setPressed(key);
    if (key !== "⌫") return onKey(key);
    erase();
    const again = () => {
      erase();
      repeat.current = setTimeout(again, 60);
    };
    repeat.current = setTimeout(again, 400);
  };
  const endPress = () => {
    clearTimeout(repeat.current);
    setPressed(null);
  };
  const pad = page === "digits";
  let lines: string[][];
  if (pad) lines = DIGITS[field.dataset.mode === "tel" ? "tel" : "number"].map((row, index) => (index === 3 ? [...row, "enter"] : [...row]));
  else lines = [...[NUMBERS, ...{ letters: LETTERS[lang], symbols: SYMBOLS, more: MORE }[page]].map(row => [...row]), BOTTOM];
  const label = (key: string): ReactNode => {
    if (key === "⌫") return <Icon name="backspace" size={20} />;
    if (key === "⇧" && page === "letters") return <Icon name={shift === "lock" ? "keyboard_capslock" : "shift"} filled={upper} size={20} />;
    if (key === "⇧") return page === "symbols" ? "1/2" : "2/2";
    if (key === "enter") return <Icon name={field instanceof HTMLTextAreaElement ? "keyboard_return" : "done"} size={20} />;
    if (key === "lang") return <Icon name="language" size={20} />;
    if (key === "page") return page === "letters" ? "!#1" : "ABC";
    if (key === "space") return <span className="text-body text-on-surface-variant">{lang === "tr" ? "Türkçe" : "English (US)"}</span>;
    return caseOf(key);
  };
  const special = (key: string) => ["⌫", "⇧", "page", "lang"].includes(key);
  const keyClass = (key: string) => {
    if (pad && key !== "enter") return `flex-1 ${/[\d*#/,]/.test(key) ? "bg-surface-container" : "bg-surface-highest"}`;
    if (pad) return "flex-1 bg-primary text-on-primary";
    if (key === "space") return "flex-[4] bg-surface-container";
    if (key === "enter") return "flex-[1.4] bg-primary text-on-primary";
    return special(key) ? "flex-[1.4] bg-surface-highest text-body-lg" : "flex-1 bg-surface-container";
  };
  const paste = () =>
    void navigator.clipboard
      ?.readText()
      .then(text => text && replaceSelection(field, text))
      .catch(() => undefined);
  const tool = (icon: string, name: Parameters<typeof t>[0], run: () => void, active = false) => (
    <button type="button" aria-label={t(name)} aria-pressed={active} onClick={run} className={`ripple grid size-9 place-items-center rounded-full ${active ? "text-primary" : "text-on-surface-variant"}`}>
      <Icon name={icon} filled={active} size={22} />
    </button>
  );

  return (
    <div
      ref={ref}
      data-no-feedback
      onPointerDown={event => event.preventDefault()}
      className="enter-up absolute inset-x-0 bottom-0 z-[95] flex flex-col gap-1.5 rounded-t-3xl bg-surface-high px-1.5 pt-1 text-on-surface select-none"
      style={{ paddingBottom: navMode === "gesture" ? "2rem" : "3.5rem" }}
    >
      {/* Toolbar, then a permanent number row, as on the Galaxy keyboard. */}
      <div className="flex h-10 items-center justify-between px-2">
        {tool("mood", "emoji", () => setEmoji(!emoji), emoji)}
        {tool("content_paste", "paste", paste)}
        {tool("keyboard_hide", "hideKeyboard", () => field.blur())}
      </div>
      {emoji && (
        <div className="grid h-[14.5rem] grid-cols-8 content-start gap-y-1 overflow-y-auto pb-2">
          {EMOJI.map(symbol => (
            <button key={symbol} type="button" onClick={() => replaceSelection(field, symbol)} className="ripple grid h-11 place-items-center rounded-xl text-headline-sm">{symbol}</button>
          ))}
        </div>
      )}
      {!emoji && lines.map((row, rowIndex) => (
        <div key={rowIndex} className="flex justify-center gap-1.5">
          {row.map(key => (
            <button
              key={key}
              type="button"
              onPointerDown={startPress(key)}
              onPointerUp={endPress}
              onPointerLeave={endPress}
              // The invisible ::before covers half of each gap, so taps between two keys still type something.
              className={`relative grid min-w-0 place-items-center rounded-xl before:absolute before:-inset-[0.1875rem] shadow-[0_1px_0_rgb(0_0_0/0.12)] ${pad ? "h-13 text-headline-sm" : rowIndex ? "h-11 text-title-lg" : "h-9 text-title"} ${keyClass(key)}`}
            >
              {label(key)}
              {pressed === key && !special(key) && key.length === 1 && (
                <span className="absolute -top-12 z-10 grid h-12 w-10 place-items-center rounded-xl bg-surface-container text-headline-sm shadow-lg">{caseOf(key)}</span>
              )}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
