import { useSyncExternalStore } from "react";
import { fileUrl } from "./fs";
import { setSettings, useSettings } from "./settings";

/**
 * The Galaxy S22 wallpaper, redrawn: glittering sand flowing past smooth, pale ground.
 * The turbulence tears the edges into grains and speckles the sand.
 */
function sand(ground: [string, string], [deep, mid, bright, glint]: [string, string, string, string]): string {
  const dune = "M66 -30C78 40 98 76 146 132C196 190 240 236 254 300C262 344 240 384 196 402C168 412 150 404 130 412C104 424 82 440 80 470C80 496 92 524 106 566C116 606 96 628 40 640C10 648 -10 656 -30 664V930H56C80 880 150 836 236 814C300 802 372 782 440 730V-30z";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 412 892" preserveAspectRatio="xMidYMid slice"><defs>
<linearGradient id="g" x2=".6" y2="1"><stop stop-color="${ground[0]}"/><stop offset="1" stop-color="${ground[1]}"/></linearGradient>
<linearGradient id="d" x1=".1" y1="0" x2=".9" y2="1"><stop stop-color="${bright}"/><stop offset=".32" stop-color="${mid}"/><stop offset=".6" stop-color="${bright}"/><stop offset=".8" stop-color="${mid}"/><stop offset="1" stop-color="${bright}"/></linearGradient>
<filter id="f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="22"/></filter>
<filter id="h" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter>
<filter id="t" x="-10%" y="-5%" width="120%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="26" xChannelSelector="R" yChannelSelector="G"/></filter>
<filter id="k" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="9"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 .95  0 0 0 0 .8  0 0 6 0 -3.55"/></filter>
<filter id="q" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="3" seed="21"/><feColorMatrix values="0 0 0 0 .2  0 0 0 0 .1  0 0 0 0 0  0 5 0 0 -2.9"/></filter>
<clipPath id="c"><path d="${dune}"/></clipPath></defs>
<path fill="url(#g)" d="M0 0h412v892H0z"/>
<path d="${dune}" fill="none" stroke="${deep}" stroke-opacity=".28" stroke-width="26" filter="url(#h)"/>
<g filter="url(#t)"><path d="${dune}" fill="url(#d)"/><g clip-path="url(#c)">
<g fill="none" stroke-linecap="round" filter="url(#f)"><path d="M150 40C260 200 330 250 330 420S180 640 60 760" stroke="${deep}" stroke-width="54" opacity=".55"/><path d="M250 -20C330 130 420 210 400 430" stroke="${glint}" stroke-width="46" opacity=".75"/><path d="M430 500C330 560 210 640 120 860" stroke="${glint}" stroke-width="40" opacity=".5"/><path d="M90 470C200 500 300 440 420 330" stroke="${deep}" stroke-width="34" opacity=".5"/><path d="M440 640C340 690 230 700 60 900" stroke="${deep}" stroke-width="44" opacity=".5"/></g></g></g>
<g clip-path="url(#c)"><path d="M0 0h412v892H0z" filter="url(#q)" opacity=".5"/><path d="M0 0h412v892H0z" filter="url(#k)" opacity=".7"/></g></svg>`;
  return `center / cover no-repeat url("data:image/svg+xml,${encodeURIComponent(svg.replaceAll("\n", ""))}"), ${ground[0]}`;
}

/** `light` wallpapers get dark status icons and a dark lock screen clock. */
export const WALLPAPERS: Record<string, { css: string; seed: string; light?: boolean }> = {
  galaxy: { seed: "#c99a1e", light: true, css: sand(["#f1f1ea", "#dfe0d6"], ["#a87608", "#e0ab1b", "#f0c638", "#f8e08c"]) },
  s22green: { seed: "#3f7d63", css: sand(["#2f4a40", "#1c2f29"], ["#0f2a22", "#2f6a56", "#4c8f76", "#a9d3bd"]) },
  s22pink: { seed: "#c0627a", light: true, css: sand(["#f7ebe8", "#ecd8d4"], ["#8f3448", "#c9607a", "#e08a9c", "#f7c9cf"]) },
  s22black: { seed: "#5b6472", css: sand(["#25272c", "#101114"], ["#050506", "#2c2f36", "#474c57", "#9aa2b2"]) },
  s22violet: { seed: "#7a6bd0", light: true, css: sand(["#efecf8", "#dcd6ee"], ["#3d2f86", "#7564cf", "#9c8fe6", "#d3ccfa"]) },
  titanium: {
    seed: "#6d7a8c",
    css: "radial-gradient(75% 40% at 25% 20%, #dfe6ee 0%, transparent 65%), radial-gradient(90% 50% at 90% 60%, #8796a8 0%, transparent 65%), radial-gradient(70% 40% at 15% 95%, #2c3440 0%, transparent 70%), linear-gradient(165deg, #9aa7b6, #5b6878 50%, #2a313c)",
  },
  dusk: {
    seed: "#5b6cc9",
    css: "radial-gradient(90% 60% at 15% 10%, #9fb0ff 0%, transparent 60%), radial-gradient(80% 60% at 90% 95%, #f2a7c9 0%, transparent 60%), linear-gradient(165deg, #273071, #5a3f8d 55%, #b9679a)",
  },
  forest: {
    seed: "#3f7d5a",
    css: "radial-gradient(80% 50% at 80% 15%, #c9e7a7 0%, transparent 55%), radial-gradient(90% 70% at 10% 90%, #1d4d3a 0%, transparent 70%), linear-gradient(170deg, #2f6b4f, #4f8f5f 50%, #183c2e)",
  },
  ember: {
    seed: "#c4622d",
    css: "radial-gradient(70% 50% at 25% 20%, #ffd29a 0%, transparent 60%), radial-gradient(90% 60% at 85% 85%, #7a1f2b 0%, transparent 65%), linear-gradient(160deg, #e0813f, #b8452f 55%, #5d1e2c)",
  },
  ocean: {
    seed: "#1f7a8c",
    css: "radial-gradient(80% 50% at 70% 10%, #a6f0f0 0%, transparent 55%), radial-gradient(90% 70% at 20% 100%, #0b2e4a 0%, transparent 70%), linear-gradient(175deg, #2a9bab, #1a6a86 50%, #0d3150)",
  },
  sand: {
    seed: "#a07a4f",
    css: "radial-gradient(80% 60% at 20% 15%, #fff1d6 0%, transparent 60%), radial-gradient(70% 50% at 90% 90%, #8b6844 0%, transparent 60%), linear-gradient(170deg, #e9d2ae, #c8a477 55%, #8d6a47)",
  },
  night: {
    seed: "#4b4f9e",
    css: "radial-gradient(60% 40% at 75% 18%, #6a6fd6 0%, transparent 60%), radial-gradient(90% 60% at 10% 90%, #301a52 0%, transparent 65%), linear-gradient(180deg, #0f1230, #1d1f4a 50%, #120d26)",
  },
};

/** Built-in ids map to gradients; anything else is a file path from the gallery. */
export function wallpaperCss(wallpaper: string): string {
  // Ids of built-in pictures from older versions fall back to the default one.
  const builtIn = WALLPAPERS[wallpaper] ?? (wallpaper.startsWith("/") ? undefined : WALLPAPERS.galaxy);
  return builtIn?.css ?? `center / cover no-repeat url("${fileUrl(wallpaper)}"), #222`;
}

export const isLightWallpaper = (wallpaper: string): boolean => !!(WALLPAPERS[wallpaper] ?? (wallpaper.startsWith("/") ? undefined : WALLPAPERS.galaxy))?.light;

/**
 * Material You seeds the palette from the wallpaper's most prominent *colourful* colour,
 * not its average (which tends to mud). Pixels are bucketed by hue and weighted by chroma.
 */
function pickSeed(pixels: Uint8ClampedArray): string {
  const buckets = Array.from({ length: 24 }, () => ({ weight: 0, red: 0, green: 0, blue: 0 }));
  for (let offset = 0; offset < pixels.length; offset += 4) {
    const [red, green, blue] = [pixels[offset], pixels[offset + 1], pixels[offset + 2]];
    const max = Math.max(red, green, blue);
    const chroma = max - Math.min(red, green, blue);
    if (chroma < 24 || max < 40) continue;
    let hue = (red - green) / chroma + 4;
    if (max === red) hue = ((green - blue) / chroma + 6) % 6;
    else if (max === green) hue = (blue - red) / chroma + 2;
    const bucket = buckets[Math.floor((hue / 6) * 24) % 24];
    bucket.weight += chroma;
    bucket.red += red * chroma;
    bucket.green += green * chroma;
    bucket.blue += blue * chroma;
  }
  const best = buckets.reduce((top, bucket) => (bucket.weight > top.weight ? bucket : top));
  if (!best.weight) return "#6b6f80";
  const hex = (sum: number) => Math.round(sum / best.weight).toString(16).padStart(2, "0");
  return `#${hex(best.red)}${hex(best.green)}${hex(best.blue)}`;
}

async function seedFromImage(url: string): Promise<string> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return "#6b6f80";
  context.drawImage(image, 0, 0, 64, 64);
  return pickSeed(context.getImageData(0, 0, 64, 64).data);
}

export async function setWallpaper(wallpaper: string): Promise<void> {
  const seed = WALLPAPERS[wallpaper]?.seed ?? (await seedFromImage(fileUrl(wallpaper)).catch(() => "#6b6f80"));
  setSettings({ wallpaper, seed });
}

const darkQuery = () => globalThis.matchMedia?.("(prefers-color-scheme: dark)");
const subscribeDark = (notify: () => void) => {
  darkQuery()?.addEventListener("change", notify);
  return () => darkQuery()?.removeEventListener("change", notify);
};

/** Battery saver forces dark theme, as on Pixel. */
export function useDarkMode(): boolean {
  const systemDark = useSyncExternalStore(subscribeDark, () => darkQuery()?.matches ?? false);
  return useSettings(({ theme, batterySaver }) => batterySaver || theme === "dark" || (theme === "auto" && systemDark));
}
