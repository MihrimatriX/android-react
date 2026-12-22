import { useState } from "react";
import { appStore, COMMON, useT, type AppDef, type AppProps, type Os } from "../kernel";
import { Button, EmptyState, Fab, Icon, IconButton, Scaffold, TextField } from "../ui";

const S = {
  ...COMMON,
  name: ["Samsung Wallet", "Samsung Wallet"],
  description: ["Sadakat ve üyelik kartlarınızı barkoduyla saklayın", "Keep loyalty and membership cards with their barcodes"],
  addCard: ["Kart ekle", "Add card"], cardName: ["Mağaza veya üyelik adı", "Store or membership name"], number: ["Kart numarası", "Card number"], colour: ["Kart rengi", "Card colour"],
  empty: ["Henüz kart yok", "No cards yet"], emptyHint: ["Sadakat kartınızın numarasını ekleyin; kasada barkodunu gösterin.", "Add the number on a loyalty card and show its barcode at the till."],
  show: ["Kasada bu barkodu okutun", "Scan this barcode at the till"], payment: ["Bu bir ödeme kartı numarasına benziyor. Güvenliğiniz için burada saklanmaz.", "This looks like a payment card number. For your safety it can't be stored here."],
  invalid: ["Yalnızca harf, rakam ve temel işaretler kullanın", "Use letters, digits and basic symbols only"], note: ["Yalnızca sadakat ve üyelik kartları içindir; ödeme yapmaz.", "For loyalty and membership cards only; it does not make payments."],
} as const;

interface Card {
  id: string;
  name: string;
  number: string;
  hue: number;
}

const useWallet = appStore("wallet", { cards: [] as Card[] });
const HUES = [255, 285, 330, 20, 55, 150, 190];
const face = (hue: number) => `linear-gradient(135deg, oklch(0.62 0.17 ${hue}), oklch(0.42 0.16 ${hue + 25}))`;

/** Code 128 bar and space widths by symbol value; 104 starts code set B, 106 stops. */
const CODE128 = "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112".split(" ");

/** Bars of `text` in code set B as [x, width] pairs in modules, plus the total width. */
export function code128(text: string): { bars: [number, number][]; width: number } {
  const values = [...text].map(letter => letter.charCodeAt(0) - 32);
  const checksum = values.reduce((sum, value, index) => sum + value * (index + 1), 104) % 103;
  const bars: [number, number][] = [];
  let x = 0;
  for (const value of [104, ...values, checksum, 106]) {
    [...CODE128[value]].forEach((size, index) => {
      if (index % 2 === 0) bars.push([x, Number(size)]);
      x += Number(size);
    });
  }
  return { bars, width: x };
}

const isEncodable = (text: string) => /^[\x20-\x7e]+$/.test(text);

/** 15 or 16 digits with a valid Luhn checksum: almost certainly a credit or debit card. */
export function looksLikePaymentCard(number: string): boolean {
  const digits = number.replace(/[\s-]/g, "");
  if (!/^\d{15,16}$/.test(digits)) return false;
  const sum = [...digits].reverse().reduce((total, digit, index) => {
    const value = Number(digit) * (index % 2 ? 2 : 1);
    return total + (value > 9 ? value - 9 : value);
  }, 0);
  return sum % 10 === 0;
}

function Barcode({ text }: { text: string }) {
  const { bars, width } = code128(text);
  // Ten quiet modules on each side let scanners find the start.
  return <svg viewBox={`-10 0 ${width + 20} 60`} preserveAspectRatio="none" role="img" aria-label={text} className="h-28 w-full" shapeRendering="crispEdges">{bars.map(([x, size]) => <rect key={x} x={x} width={size} height={60} />)}</svg>;
}

function CardFace({ card }: { card: Card }) {
  return (
    <span className="flex h-48 w-full flex-col justify-between rounded-[1.5rem] p-5 text-left text-white shadow-[0_-2px_14px_rgb(0_0_0/0.18)]" style={{ background: face(card.hue) }}>
      <span className="flex items-center justify-between text-title-lg font-bold"><span className="truncate">{card.name}</span><Icon name="loyalty" filled /></span>
      <span className="truncate text-body-lg tracking-wider tabular-nums opacity-85">{card.number}</span>
    </span>
  );
}

function AddCard({ os }: { os: Os }) {
  const t = useT(S);
  const [card, setCard] = useState<Card>({ id: crypto.randomUUID(), name: "", number: "", hue: HUES[0] });
  const number = card.number.trim();
  let error: string | undefined;
  if (looksLikePaymentCard(number)) error = t("payment");
  else if (number && !isEncodable(number)) error = t("invalid");
  const save = () => {
    useWallet.setState(({ cards }) => ({ cards: [...cards, { ...card, name: card.name.trim(), number }] }));
    os.back();
  };
  return (
    <Scaffold title={t("addCard")} onBack={os.back}>
      <div className="flex flex-col gap-4 p-4">
        <CardFace card={{ ...card, name: card.name || t("cardName"), number: number || "0000 0000" }} />
        <TextField label={t("cardName")} value={card.name} onChange={name => setCard({ ...card, name })} />
        <TextField label={t("number")} value={card.number} error={error} onChange={value => setCard({ ...card, number: value })} />
        <div className="flex justify-between px-1">{HUES.map(hue => <button key={hue} type="button" aria-label={`${t("colour")} ${hue}`} aria-pressed={card.hue === hue} onClick={() => setCard({ ...card, hue })} className={`size-9 rounded-full ${card.hue === hue ? "ring-2 ring-primary ring-offset-2 ring-offset-surface" : ""}`} style={{ background: face(hue) }} />)}</div>
        <Button className="h-12" disabled={!card.name.trim() || !number || !!error} onClick={save}>{t("save")}</Button>
      </div>
    </Scaffold>
  );
}

function Wallet({ os, route }: AppProps) {
  const t = useT(S);
  const cards = useWallet(state => state.cards);
  if (route === "add") return <AddCard os={os} />;
  const card = cards.find(item => route === `card/${item.id}`);
  if (card) {
    const remove = () => {
      os.back();
      useWallet.setState({ cards: cards.filter(item => item.id !== card.id) });
    };
    return (
      <Scaffold title={card.name} onBack={os.back} actions={<IconButton icon="delete" label={t("delete")} onClick={remove} />}>
        <div className="flex flex-col gap-5 p-4">
          <CardFace card={card} />
          <div className="rounded-card bg-white p-5 text-center text-black"><Barcode text={card.number} /><p className="pt-3 text-title tracking-widest tabular-nums">{card.number}</p></div>
          <p className="text-center text-body text-on-surface-variant">{t("show")}</p>
        </div>
      </Scaffold>
    );
  }
  return (
    <Scaffold title={t("name")} large fab={<Fab icon="add" label={t("addCard")} onClick={() => os.push("add")} />}>
      {!cards.length && <EmptyState icon="wallet" title={t("empty")} text={t("emptyHint")} />}
      {/* Cards overlap like in a real wallet; each keeps its name in sight. */}
      <div className="px-4">{cards.map((item, index) => <button key={item.id} type="button" onClick={() => os.push(`card/${item.id}`)} className={`block w-full transition-transform active:-translate-y-2 ${index ? "-mt-28" : ""}`}><CardFace card={item} /></button>)}</div>
      <p className="px-8 pt-6 pb-24 text-center text-body-sm text-on-surface-variant">{t("note")}</p>
    </Scaffold>
  );
}

export default {
  id: "wallet",
  name: S.name,
  icon: "wallet",
  tint: { hue: 262 },
  description: S.description,
  Component: Wallet,
} satisfies AppDef;
