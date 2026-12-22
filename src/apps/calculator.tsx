import { useMemo, useState } from "react";
import { appStore, COMMON, locale, useLang, useT, type AppDef, type AppProps, type Os } from "../kernel";
import { Icon, IconButton, Scaffold } from "../ui";

const S = {
  ...COMMON,
  name: ["Hesap Makinesi", "Calculator"],
  description: ["Bilimsel işlevli hesap makinesi, geçmiş ve birim dönüştürücü", "Scientific calculator with history and a unit converter"],
  units: ["Birim dönüştürücü", "Unit converter"],
  unit: ["Birim", "Unit"],
  area: ["Alan", "Area"],
  length: ["Uzunluk", "Length"],
  temperature: ["Sıcaklık", "Temperature"],
  volume: ["Hacim", "Volume"],
  mass: ["Kütle", "Mass"],
  data: ["Veri", "Data"],
  speed: ["Hız", "Speed"],
  time: ["Süre", "Time"],
  history: ["Geçmiş", "History"],
  clearHistory: ["Geçmişi temizle", "Clear history"],
  noHistory: ["Henüz hesap yok", "No calculations yet"],
  scientific: ["Bilimsel", "Scientific"],
  badExpression: ["Hatalı ifade", "Bad expression"],
  divideByZero: ["Sıfıra bölünemez", "Can't divide by 0"],
  degrees: ["Der", "Deg"], radians: ["Rad", "Rad"],
} as const;

export class CalcError extends Error {}

type Operand = { value: number; percent: boolean };
type Token = { kind: "num"; value: number } | { kind: "op"; value: string } | { kind: "name"; value: string };

const FUNCTIONS = ["sin", "cos", "tan", "ln", "log", "√"];
const CONSTANTS: Record<string, number> = { π: Math.PI, e: Math.E };

function tokenize(source: string): Token[] {
  const text = source.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/,/g, ".");
  const tokens: Token[] = [];
  for (let index = 0; index < text.length; ) {
    const rest = text.slice(index);
    const number = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/.exec(rest);
    const name = /^(sin|cos|tan|ln|log|√|π|e)/.exec(rest);
    if (/^\s/.test(rest)) index++;
    else if (number) {
      tokens.push({ kind: "num", value: Number(number[0]) });
      index += number[0].length;
    } else if (name) {
      tokens.push({ kind: "name", value: name[0] });
      index += name[0].length;
    } else if ("+-*/^()!%".includes(rest[0])) tokens.push({ kind: "op", value: text[index++] });
    else throw new CalcError(`unexpected ${rest[0]}`);
  }
  return tokens;
}

function factorial(value: number): number {
  if (value < 0 || !Number.isInteger(value) || value > 170) throw new CalcError("factorial");
  let result = 1;
  for (let step = 2; step <= value; step++) result *= step;
  return result;
}

/**
 * Precedence, loosest first: + −, × ÷ (and implicit 2π), unary −, ^ (right-assoc), postfix ! %.
 * So −2^2 = −4 and 2^3^2 = 512. "a + b%" means a plus b percent of a, as on Pixel.
 */
export function evaluate(source: string, degrees = true): number {
  const tokens = tokenize(source);
  let position = 0;
  const peek = () => tokens[position];
  const isOp = (value: string) => peek()?.kind === "op" && peek()?.value === value;
  const startsOperand = () => {
    const token = peek();
    return !!token && (token.kind !== "op" || token.value === "(");
  };
  const toRadians = (value: number) => (degrees ? (value * Math.PI) / 180 : value);
  const apply: Record<string, (value: number) => number> = {
    sin: value => Math.sin(toRadians(value)),
    cos: value => Math.cos(toRadians(value)),
    tan: value => Math.tan(toRadians(value)),
    ln: Math.log,
    log: Math.log10,
    "√": Math.sqrt,
  };

  function primary(): number {
    const token = peek();
    if (!token) throw new CalcError("missing operand");
    position++;
    if (token.kind === "num") return token.value;
    if (token.kind === "name" && token.value in CONSTANTS) return CONSTANTS[token.value];
    if (token.kind === "name" && FUNCTIONS.includes(token.value)) return apply[token.value](power().value);
    if (token.kind === "op" && token.value === "(") {
      const value = sum();
      if (isOp(")")) position++;
      return value;
    }
    throw new CalcError(`unexpected ${token.value}`);
  }
  function postfix(): Operand {
    let value = primary();
    let percent = false;
    while (isOp("!") || isOp("%")) {
      percent = peek()?.value === "%";
      value = percent ? value / 100 : factorial(value);
      position++;
    }
    return { value, percent };
  }
  function power(): Operand {
    const base = postfix();
    if (!isOp("^")) return base;
    position++;
    return { value: base.value ** unary().value, percent: false };
  }
  function unary(): Operand {
    if (!isOp("-") && !isOp("+")) return power();
    const negative = tokens[position++].value === "-";
    const inner = unary();
    return { value: negative ? -inner.value : inner.value, percent: inner.percent };
  }
  function product(): Operand {
    let left = unary();
    while (isOp("*") || isOp("/") || startsOperand()) {
      const op = isOp("*") || isOp("/") ? tokens[position++].value : "*";
      const right = unary().value;
      if (op === "/" && right === 0) throw new CalcError("divide by zero");
      left = { value: op === "*" ? left.value * right : left.value / right, percent: false };
    }
    return left;
  }
  function sum(): number {
    let value = product().value;
    while (isOp("+") || isOp("-")) {
      const op = tokens[position++].value;
      const right = product();
      const amount = right.percent ? value * right.value : right.value;
      value = op === "+" ? value + amount : value - amount;
    }
    return value;
  }

  const result = sum();
  if (position < tokens.length) throw new CalcError("trailing input");
  if (!Number.isFinite(result)) throw new CalcError("not finite");
  return result;
}

const useCalc = appStore("calculator", { history: [] as { expression: string; result: string }[], scientific: false, degrees: true });

/** Samsung's keypad: grey operator keys with green signs, a red clear key and a solid green equals key. */
const KEYS = ["C", "( )", "%", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "+/−", "0", ".", "="];
const KEY = "bg-black/5 font-medium text-[#1a9b48] dark:bg-white/14 dark:text-[#4cc778]";
const TONES: Record<string, string> = { "=": "bg-[#1fa84f] text-white", C: "bg-black/5 font-medium text-[#e2493d] dark:bg-white/14", "+/−": "bg-black/2.5 dark:bg-white/7", ".": "bg-black/2.5 dark:bg-white/7" };
const toneOf = (key: string) => TONES[key] ?? (/^\d$/.test(key) ? "bg-black/2.5 dark:bg-white/7" : KEY);
const SCIENTIFIC = ["sin", "cos", "tan", "^", "ln", "log", "√", "!", "π", "e", "(", "DEG"];

/** Opens a bracket, or closes one when the text before can end it. */
function bracket(expression: string): string {
  const open = expression.split("(").length - expression.split(")").length;
  return open > 0 && /[\d.)%!πe]$/.test(expression) ? ")" : "(";
}
/** Flips the sign of the number being typed, "(−" as on Samsung's calculator. */
function flipSign(expression: string): string {
  if (/\(−[\d.]*$/.test(expression)) return expression.replace(/\(−([\d.]*)$/, "$1");
  return expression.replace(/([\d.]*)$/, "(−$1");
}

/** An expression with grouped digits, the locale's decimal sign and green operators. */
function Expression({ text }: { text: string }) {
  const lang = useLang();
  const comma = lang === "tr";
  const number = (digits: string) => {
    const [whole, fraction] = digits.split(".");
    const grouped = whole.replace(/\B(?=(\d{3})+$)/g, comma ? "." : ",");
    return fraction === undefined ? grouped : `${grouped}${comma ? "," : "."}${fraction}`;
  };
  return text.split(/(\d+\.?\d*(?:e[+-]?\d+)?)/).map((part, index) => (index % 2 ? <span key={index}>{number(part)}</span> : part && <span key={index} className="text-[#1a9b48] dark:text-[#4cc778]">{part}</span>));
}

function Calculator({ route, os }: AppProps) {
  const t = useT(S);
  const lang = useLang();
  const { history, scientific, degrees } = useCalc();
  const [expression, setExpression] = useState("");
  const [error, setError] = useState("");
  /** The line shows a result; the next digit starts over. */
  const [settled, setSettled] = useState(false);
  const [log, setLog] = useState(false);
  const format = (value: number) => new Intl.NumberFormat(locale(lang), { maximumSignificantDigits: 12 }).format(value);

  const preview = useMemo(() => {
    try {
      return /[+\-−×÷*/^!%(a-zπ√]/.test(expression) ? format(evaluate(expression, degrees)) : "";
    } catch {
      return "";
    }
  }, [expression, degrees, lang]);

  const edit = (next: string) => {
    setError("");
    setSettled(false);
    setExpression(next);
  };
  const press = (key: string) => {
    if (key === "C") return edit("");
    if (key === "⌫") return edit(expression.slice(0, -1));
    if (key === "DEG") return useCalc.setState({ degrees: !degrees });
    if (key === "( )") return edit(expression + bracket(expression));
    if (key === "+/−") return edit(flipSign(expression));
    if (key === "=") {
      if (!expression) return;
      try {
        const result = String(Number(evaluate(expression, degrees).toPrecision(12)));
        useCalc.setState({ history: [{ expression, result }, ...history].slice(0, 100) });
        edit(result.replace("-", "−"));
        setSettled(true);
      } catch (failure) {
        setError(t(failure instanceof CalcError && failure.message === "divide by zero" ? "divideByZero" : "badExpression"));
        os.vibrate(40);
      }
      return;
    }
    const typed = FUNCTIONS.includes(key) ? `${key}(` : key;
    edit(settled && /^[\d.(a-zπ√]/.test(typed) ? typed : expression + typed);
  };

  if (route === "units") return <Units os={os} />;
  const tool = (icon: string, label: string, on: boolean, onClick: () => void) => <IconButton icon={icon} label={label} size={44} className={on ? "text-[#1fa84f]" : "text-on-surface-variant"} aria-pressed={on} onClick={onClick} />;
  return (
    <Scaffold className="bg-white text-on-surface dark:bg-black">
      <div className="flex h-full flex-col">
        <div className="flex min-h-0 flex-1 flex-col items-end justify-end gap-3 px-7 pt-10 pb-5">
          <p aria-live="polite" className={`max-h-full w-full overflow-y-auto text-right leading-tight break-all ${settled ? "text-[#1a9b48] dark:text-[#4cc778]" : ""}`} style={{ fontSize: expression.length > 24 ? "2rem" : expression.length > 12 ? "2.5rem" : "3.125rem" }}><Expression text={expression} />{!settled && <span className="ml-0.5 inline-block h-[0.95em] w-0.5 animate-pulse bg-[#1fa84f] align-[-0.12em]" />}</p>
          <p className="min-h-9 text-[1.625rem] leading-9 text-on-surface-variant">{error || preview}</p>
        </div>
        <div className="mx-5 flex items-center border-b border-outline-variant pb-1.5">
          {tool(log ? "calculate" : "schedule", t("history"), log, () => setLog(!log))}
          {tool("straighten", t("units"), false, () => os.push("units"))}
          {tool("function", t("scientific"), scientific, () => useCalc.setState({ scientific: !scientific }))}
          <IconButton icon="backspace" label={t("delete")} size={44} disabled={!expression} className="ml-auto text-[#1fa84f]" onClick={() => press("⌫")} />
        </div>
        {scientific && (
          <div className="grid grid-cols-6 gap-x-2 gap-y-1 px-5 pt-2">
            {SCIENTIFIC.map(key => (
              <button key={key} type="button" onClick={() => press(key)} className="ripple h-10 rounded-full text-body-lg">
                {key === "DEG" ? <span className="text-label text-[#1a9b48]">{t(degrees ? "degrees" : "radians")}</span> : key}
              </button>
            ))}
          </div>
        )}
        <div className="relative px-5 pt-4 pb-3">
          <div className="grid grid-cols-4 gap-x-3.5 gap-y-2.5">
            {KEYS.map(key => (
              <button key={key} type="button" aria-label={key} onClick={() => press(key)} className={`ripple grid place-items-center rounded-full text-[1.875rem] leading-none active:scale-95 ${scientific ? "h-15" : "aspect-square"} ${toneOf(key)}`}>
                {key === "." && lang === "tr" ? "," : <span className={key.length > 2 ? "text-[1.5rem] tracking-tighter" : ""}>{key}</span>}
              </button>
            ))}
          </div>
          {log && (
            // History covers the digits and leaves the operators in reach, as on the phone.
            <div className="enter absolute inset-y-0 left-0 flex w-[calc(75%-0.375rem)] flex-col border-r border-outline-variant bg-white pt-3 pl-3 dark:bg-black">
              <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto pr-4 text-right">
                {!history.length && <p className="m-auto text-body text-on-surface-variant">{t("noHistory")}</p>}
                {history.map((entry, index) => (
                  <button key={index} type="button" className="py-2 text-right" onClick={() => edit(entry.expression)}>
                    <span className="block text-title break-all"><Expression text={entry.expression} /></span>
                    <span className="block text-title-lg text-[#1a9b48] dark:text-[#4cc778]">={format(Number(entry.result))}</span>
                  </button>
                ))}
              </div>
              {history.length > 0 && <button type="button" onClick={() => useCalc.setState({ history: [] })} className="ripple mx-auto my-3 h-10 shrink-0 rounded-full bg-black/5 px-6 text-label dark:bg-white/14">{t("clearHistory")}</button>}
            </div>
          )}
        </div>
      </div>
    </Scaffold>
  );
}

/** Units by kind, each with its size in the kind's first unit; temperature converts by formula below. */
const UNITS = {
  area: { "m²": 1, "km²": 1e6, "cm²": 1e-4, dönüm: 1000, ha: 1e4, "ft²": 0.09290304, acre: 4046.8564224 },
  length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, inç: 0.0254, ft: 0.3048, yd: 0.9144, mil: 1609.344 },
  temperature: { "°C": 1, "°F": 1, K: 1 },
  volume: { L: 1, mL: 0.001, "m³": 1000, "gal (US)": 3.785411784, "fl oz (US)": 0.0295735295625, bardak: 0.2 },
  mass: { kg: 1, g: 0.001, mg: 1e-6, t: 1000, lb: 0.45359237, oz: 0.028349523125 },
  data: { MB: 1, B: 1 / 1024 ** 2, KB: 1 / 1024, GB: 1024, TB: 1024 ** 2 },
  speed: { "km/sa": 1, "m/sn": 3.6, "mil/sa": 1.609344, kn: 1.852 },
  time: { dk: 1, sn: 1 / 60, sa: 60, gün: 1440, hafta: 10080 },
} as const;
type UnitKind = keyof typeof UNITS;
/** English names where the Turkish sign differs. */
const UNIT_EN: Record<string, string> = { dönüm: "decare", inç: "in", mil: "mi", bardak: "cup", "km/sa": "km/h", "m/sn": "m/s", "mil/sa": "mph", dk: "min", sn: "s", sa: "h", gün: "day", hafta: "week" };

export function convert(kind: UnitKind, value: number, from: string, to: string): number {
  if (kind === "temperature") {
    const celsius = from === "°F" ? ((value - 32) * 5) / 9 : from === "K" ? value - 273.15 : value;
    return to === "°F" ? (celsius * 9) / 5 + 32 : to === "K" ? celsius + 273.15 : celsius;
  }
  const sizes = UNITS[kind] as Record<string, number>;
  return (value * sizes[from]) / sizes[to];
}

function Units({ os }: { os: Os }) {
  const t = useT(S);
  const lang = useLang();
  const [kind, setKind] = useState<UnitKind>("area");
  const names = Object.keys(UNITS[kind]);
  const [units, setUnits] = useState<[string, string]>(["m²", "km²"]);
  const [typed, setTyped] = useState("1");
  /** Which of the two lines is being typed; the other one follows. */
  const [line, setLine] = useState<0 | 1>(0);
  const pickKind = (next: UnitKind) => {
    const [first, second] = Object.keys(UNITS[next]);
    setKind(next);
    setUnits([first, second]);
    setTyped("1");
    setLine(0);
  };
  const value = Number(typed) || 0;
  const other = convert(kind, value, units[line], units[1 - line]);
  const format = (amount: number) => new Intl.NumberFormat(locale(lang), { maximumSignificantDigits: 9 }).format(amount);
  const press = (key: string) => {
    if (key === "C") return setTyped("");
    if (key === "⌫") return setTyped(typed.slice(0, -1));
    if (key === "+/−") return setTyped(typed.startsWith("-") ? typed.slice(1) : `-${typed}`);
    if (key === "." && typed.includes(".")) return;
    if (typed.length < 14) setTyped(typed + key);
  };
  const move = (next: 0 | 1) => {
    if (next === line) return;
    setTyped(String(Number(other.toPrecision(9))));
    setLine(next);
  };
  const label = (unit: string) => (lang === "en" ? (UNIT_EN[unit] ?? unit) : unit);
  return (
    <Scaffold title={t("units")} onBack={os.back} className="bg-white text-on-surface dark:bg-black">
      <div className="flex h-full flex-col">
        <div className="flex shrink-0 gap-6 overflow-x-auto border-b border-outline-variant px-7">
          {(Object.keys(UNITS) as UnitKind[]).map(item => <button key={item} type="button" aria-pressed={kind === item} onClick={() => pickKind(item)} className={`shrink-0 border-b-2 py-3 text-title ${kind === item ? "border-[#1fa84f] font-bold" : "border-transparent text-on-surface-variant"}`}>{t(item)}</button>)}
        </div>
        <div className="flex flex-1 flex-col justify-center gap-8 px-7">
          {([0, 1] as const).map(index => (
            <div key={index} className="flex items-end gap-4 border-b border-outline-variant pb-3">
              <select aria-label={t("unit")} value={units[index]} onChange={event => setUnits(index ? [units[0], event.target.value] : [event.target.value, units[1]])} className="h-10 max-w-32 bg-transparent text-title-lg font-semibold text-[#1a9b48] outline-none dark:bg-black dark:text-[#4cc778]">
                {names.map(unit => <option key={unit} value={unit}>{label(unit)}</option>)}
              </select>
              <button type="button" onClick={() => move(index)} className={`min-w-0 flex-1 truncate text-right text-[2.25rem] leading-10 tabular-nums ${index === line ? "font-medium" : "text-on-surface-variant"}`}>
                {index === line ? (typed ? (lang === "tr" ? typed.replace(".", ",") : typed) : "0") : format(other)}
              </button>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-x-3.5 gap-y-2.5 px-5 pt-2 pb-3">
          {["7", "8", "9", "⌫", "4", "5", "6", "C", "1", "2", "3", "up", "+/−", "0", ".", "down"].map(key => (
            <button
              key={key}
              type="button"
              aria-label={key === "⌫" ? t("delete") : key}
              onClick={() => (key === "up" || key === "down" ? move(key === "up" ? 0 : 1) : press(key))}
              className={`ripple grid aspect-square place-items-center rounded-full text-[1.875rem] leading-none active:scale-95 ${key.length > 3 || key === "up" || key === "⌫" ? KEY : toneOf(key)}`}
            >
              {key === "⌫" ? <Icon name="backspace" /> : key === "up" || key === "down" ? <Icon name={key === "up" ? "keyboard_arrow_up" : "keyboard_arrow_down"} size={30} /> : key === "." && lang === "tr" ? "," : <span className={key.length > 2 ? "text-[1.5rem] tracking-tighter" : ""}>{key}</span>}
            </button>
          ))}
        </div>
      </div>
    </Scaffold>
  );
}

export default {
  id: "calculator",
  name: S.name,
  icon: "calculate",
  tint: { hue: 150 },
  description: S.description,
  Component: Calculator,
} satisfies AppDef;
