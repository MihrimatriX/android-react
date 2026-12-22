/**
 * App icon artwork in the One UI 8 style: flat shapes with a few tints of white on a soft gradient.
 * Every icon is drawn here by hand as its own SVG image, so gradient ids never clash between icons
 * and the browser rasterises each one only once.
 */

type Stops = readonly string[];

const gradient = (id: string, stops: Stops, x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map((color, index) => `<stop offset="${index / (stops.length - 1)}" stop-color="${color}"/>`).join("")}</linearGradient>`;


function tile(background: Stops, art: string, { defs = "", x2 = 0, y2 = 1 } = {}): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>${gradient("b", background, x2, y2)}${defs}</defs><rect width="100" height="100" fill="url(#b)"/>${art}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const white = (art: string) => `<g fill="#fff">${art}</g>`;
const spin = (count: number, art: (index: number) => string) => Array.from({ length: count }, (_, index) => `<g transform="rotate(${(360 / count) * index} 50 50)">${art(index)}</g>`).join("");

const DARK = ["#363747", "#111215"] as const;

export const ICONS: Record<string, string> = {
  phone: tile(["#74ec7e", "#5fcb68", "#3f9a53"],
    white(`<path d="M55.5 14.5C42 14.5 34.5 31 34.5 50S42 85.5 55.5 85.5c3.4 0 5-1.7 5-4.6v-9.7c0-2.5-1.3-3.9-3.7-4.3l-4.2-.7C50 61.5 49 56 49 50s1-11.5 3.6-16.2l4.2-.7c2.4-.4 3.7-1.8 3.7-4.3v-9.7c0-2.9-1.6-4.6-5-4.6z"/>`) +
    `<path d="M50.5 15.3c-1 5.5-.4 12.4 2.1 18.5l4.2-.7c2.4-.4 3.7-1.8 3.7-4.3v-9.7c0-2.9-1.6-4.6-5-4.6-1.8 0-3.5.3-5 .8zM50.5 84.7c-1-5.5-.4-12.4 2.1-18.5l4.2.7c2.4.4 3.7 1.8 3.7 4.3v9.7c0 2.9-1.6 4.6-5 4.6-1.8 0-3.5-.3-5-.8z" fill="#5cb866" opacity=".32"/>`),

  contacts: tile(["#ee6c63", "#e9463e"],
    `<circle cx="50" cy="50" r="38" fill="#b9372d"/>` + white(`<circle cx="50" cy="38.5" r="9.3"/><path d="M50 52.5c11 0 19 7.3 19 17.3 0 3.8-8.2 6-19 6s-19-2.2-19-6c0-10 8-17.3 19-17.3z"/>`)),

  messages: tile(["#ffffff", "#fbfcff"],
    `<rect x="16" y="18" width="62" height="42" rx="21" fill="#8dadf7"/><path d="M42 28h20.5a20.5 20.5 0 0 1 0 41H50v13.5c0 1.7-2 2.5-3.2 1.3L31.5 67.5A20.5 20.5 0 0 1 42 28z" fill="#5a8cf3"/><path d="M41.5 28H75.8A21 21 0 0 1 57 60H37a16 16 0 0 1 4.5-32z" fill="#2156c4"/>`),

  browser: tile(["#5f35ea", "#4a22dd", "#3614c8"],
    `<g transform="rotate(-45 50 50)"><ellipse cx="50" cy="50" rx="41" ry="10.5" fill="none" stroke="#7fd4f7" stroke-width="7"/><circle cx="50" cy="50" r="26.5" fill="#fff"/><path d="M9 50c0 5.8 18.4 10.5 41 10.5S91 55.8 91 50" fill="none" stroke="url(#r)" stroke-width="7" stroke-linecap="round"/></g>`,
    { defs: gradient("r", ["#5a8dfb", "#8fe0fb"], 1, 0) }),

  camera: tile(["#cbd3d5", "#a4acb2"],
    white(`<rect x="14" y="20" width="72" height="60" rx="9"/>`) +
    `<circle cx="50" cy="50" r="21.5" fill="#1b1b1d"/><circle cx="50" cy="50" r="14.5" fill="#48484b"/><path d="M50 50V35.5A14.5 14.5 0 0 0 37.4 43z" fill="url(#l)"/><circle cx="50" cy="50" r="6" fill="#050506"/><circle cx="25.5" cy="31" r="3.7" fill="#e03a34"/>`,
    { defs: gradient("l", ["#9aa7ff", "#43b9c9"], 1, 1) }),

  gallery: tile(["#b91ef2", "#e42f5c", "#ea3f3c", "#ee7430"],
    spin(6, index => `<rect x="41" y="15" width="18" height="29" rx="9" fill="#fff" opacity="${[1, 0.74, 1, 0.58, 1, 0.74][index]}"/>`) + `<circle cx="50" cy="50" r="7.5" fill="#ee642b"/>`,
    { x2: 1, y2: 0.35 }),

  store: tile(["#ea2f74", "#ec4b62", "#ee5a24"],
    `<path d="M36.5 34v-2.5C36.5 23.5 42 18.5 50 18.5s13.5 5 13.5 13V34" fill="none" stroke="#f9b3c4" stroke-width="5"/>` +
    white(`<path d="M24 30.5h52c2.8 0 4.5 1.7 4.5 4.5v37c0 5.5-3.3 8.8-8.8 8.8H28.3c-5.5 0-8.8-3.3-8.8-8.8V35c0-2.8 1.7-4.5 4.5-4.5z"/>`) +
    `<path d="M19.5 71.5h61v.5c0 5.5-3.3 8.8-8.8 8.8H28.3c-5.5 0-8.8-3.3-8.8-8.8z" fill="#f7b7b9"/><circle cx="35.5" cy="37.5" r="3.7" fill="#d92c55"/><circle cx="64.5" cy="37.5" r="3.7" fill="#e4463d"/>`,
    { x2: 1, y2: 0.8 }),

  health: tile(["#8fe06a", "#35c3a0", "#2a86ea"],
    `<circle cx="60" cy="23.5" r="8" fill="#fff"/><g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="8.5"><path d="M54 38 45 55.5 58 64l-4 17"/><path d="M45 56 37 68l-15 1.5" opacity=".72"/><path d="M53 38.5 37.5 40 30 51.5" stroke-width="7"/><path d="M55 39.5 63.5 50l12.5-3.5" stroke-width="7" opacity=".72"/></g>`,
    { x2: 0.4, y2: 1 }),

  music: tile(["#6b6cf6", "#5a3fe0", "#7a2fc8"],
    `<ellipse cx="44.5" cy="67" rx="15.5" ry="13.5" fill="#fff" opacity=".7"/>` + white(`<path d="M53 22c0-2.2 1.4-3.5 3.5-3.2 10.5 1.7 17.2 7.6 18.3 17.3.3 2.8-2.5 3.9-4.6 2-2.7-2.4-5.7-3.9-9.2-4.6V67c0 8-6.5 13.5-16.5 13.5 5 0 8.5-3.7 8.5-9.5z"/>`)),

  settings: tile(DARK,
    `<g fill="#fff"><circle cx="50" cy="50" r="33"/>${spin(12, () => `<rect x="45" y="12.5" width="10" height="13" rx="3.2"/>`)}</g><circle cx="50" cy="50" r="24.5" fill="#b9b9bc"/><circle cx="50" cy="50" r="17" fill="#26272f"/><g fill="#b9b9bc">${spin(4, () => `<path d="M46 31h8l-1.7 14h-4.6z" transform="rotate(45 50 50)"/>`)}<circle cx="50" cy="50" r="8"/></g><circle cx="50" cy="50" r="4" fill="#26272f"/>`),

  files: tile(["#f8cf55", "#f3a920"],
    `<path d="M20 33c0-4.6 2.7-7.3 7.3-7.3h12.2c2.7 0 4.6.9 6.3 2.9l3 3.5h24c4.6 0 7.2 2.7 7.2 7.3V56H20z" fill="#fff" opacity=".62"/>` +
    white(`<rect x="20" y="40" width="60" height="35" rx="7.5"/>`)),

  notes: tile(["#ec5d52", "#c5281e"],
    white(`<path d="M31 19.5h42c4 0 6.5 2.5 6.5 6.5v33.5l-22 21.5H31z"/>`) +
    `<path d="M29.5 19.5H36V81h-6.5c-4 0-6.5-2.5-6.5-6.5v-3.3a4.5 4.5 0 0 0 0-8.9v-7.8a4.5 4.5 0 0 0 0-8.9v-7.8a4.5 4.5 0 0 0 0-8.9V26c0-4 2.5-6.5 6.5-6.5z" fill="#f4bdb8"/><path d="M79.5 59.5 57.5 81V66c0-4 2.5-6.5 6.5-6.5z" fill="#eda39c"/>`),

  calculator: tile(["#f4f4f4", "#c8c8ca"],
    `<circle cx="29.5" cy="30" r="18" fill="#2c2c2e"/><circle cx="29.5" cy="70" r="18" fill="#2c2c2e"/><rect x="52" y="12" width="36" height="76" rx="18" fill="url(#q)"/><g stroke="#fff" stroke-width="4.6" stroke-linecap="round"><path d="M29.5 21.5v17M21 30h17M21 70h17M61.5 46h17M61.5 55h17"/></g>`,
    { defs: gradient("q", ["#64c93f", "#4bae35"]) }),

  weather: tile(["#5aa7f2", "#2f79de"],
    `<circle cx="61" cy="38" r="18" fill="url(#y)"/>` +
    white(`<path d="M35 43c8.3 0 15.2 5 17.7 12.2 1.8-.8 3.7-1.2 5.8-1.2C66.5 54 72 59.4 72 66s-5.5 12-13.5 12H33c-10 0-17-7.3-17-17.3S24.5 43 35 43z"/>`),
    { defs: gradient("y", ["#ffe07a", "#ffb52e"]) }),

  recorder: tile(["#ee6a62", "#cf2f28"],
    `<g stroke="#fff" stroke-width="5.5" stroke-linecap="round">${[[20, 5, 0.6], [32, 13, 1], [44, 27, 1], [56, 18, 1], [68, 10, 1], [80, 4, 0.6]].map(([x, half, opacity]) => `<path opacity="${opacity}" d="M${x} ${50 - half}v${half * 2}"/>`).join("")}</g>`),

  reminder: tile(["#5f8ff8", "#2f56e0"],
    white(`<path d="M50 20c12.5 0 21 8.8 21 21v10.5c0 3 1 5.2 3.2 8l2 2.6c2.6 3.4.7 7.4-3.7 7.4h-45c-4.4 0-6.3-4-3.7-7.4l2-2.6c2.2-2.8 3.2-5 3.2-8V41c0-12.2 8.5-21 21-21z"/><path d="M41.5 73.5h17c-.8 4.6-4.1 7.5-8.5 7.5s-7.7-2.9-8.5-7.5z"/>`) +
    `<path d="m40.5 47 7 7 13-14" fill="none" stroke="#3b62f0" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round"/>`),

  /** Google's search mark, for the home screen's search bar. */
  google: tile(["#ffffff", "#ffffff"],
    `<g fill="none" stroke-width="13"><path d="M72.3 29.2A30.5 30.5 0 0 0 23.6 34.7" stroke="#ea4335"/><path d="M23.6 34.7a30.5 30.5 0 0 0 0 30.6" stroke="#fbbc04"/><path d="M23.6 65.3a30.5 30.5 0 0 0 47 6.9" stroke="#34a853"/><path d="M70.6 72.2A30.5 30.5 0 0 0 80.5 50H50" stroke="#4285f4"/></g>`),

  maps: tile(["#eef4ea", "#dcebdc", "#c4dcc8"],
    `<path d="M0 62 62 0h38v22L22 100H0z" fill="#fff"/><path d="M0 74 74 0h13L0 87z" fill="#ffd257"/><path d="M56 100 100 56v44z" fill="#a9d8ff"/><path d="M0 0h42L0 42z" fill="#a8dba4"/>` +
    `<g><path d="M54 18c14 0 24 10 24 23.5C78 57 62 66 56.5 80c-1 2.6-4 2.6-5 0C46 66 30 57 30 41.5 30 28 40 18 54 18z" fill="url(#p)"/><circle cx="54" cy="41" r="9" fill="#fff"/></g>`,
    { defs: gradient("p", ["#ff6a5a", "#e8352b"]) }),

  bixby: tile(["#43b7ff", "#4a63f5", "#8a35e8"],
    `<g><path d="M31 21.5c8.5 0 14.5 5.7 14.5 14v2.3c2-.6 4.2-.8 6.5-.8 13 0 22.5 9 22.5 21.5S65 80 52 80 27 71 27 57.5V26c0-2.8 1.3-4.5 4-4.5z" fill="#fff"/></g><path d="M45.5 37.8v18.7c0 4.3 3 7 7.5 7h21c.3-1.6.5-3.3.5-5C74.5 46 65 37 52 37c-2.3 0-4.5.2-6.5.8z" fill="url(#g)" opacity=".75"/>`,
    { defs: gradient("g", ["#7fd0ff", "#7a5bf2"], 1, 1), x2: 0.7, y2: 1 }),

  brief: tile(["#efd27a", "#8fd0a0", "#3fc4d2"],
    white(`<path d="M50 26a26 26 0 0 1 26 26c0 1.6-.9 2.5-2.5 2.5h-47c-1.6 0-2.5-.9-2.5-2.5a26 26 0 0 1 26-26z"/><rect x="31" y="60.5" width="38" height="5.5" rx="2.750" opacity=".85"/><rect x="37" y="71" width="26" height="5.5" rx="2.750" opacity=".6"/>`)),

  themes: tile(["#4a8dff", "#9a55f0", "#f0559a", "#ff9a4a"],
    white(`<path d="M69.5 20.5c3.2-2.6 7.8-2.2 10 .4s1.6 7-1.5 9.7L53 53.5 44.5 44z"/>`) +
    `<path d="M41 46.5 50.5 57l-3.3 3-9.7-10.7z" fill="#fff" opacity=".72"/>` +
    white(`<path d="M34.5 51.5 45 63c-1 8.5-8 15.5-22.5 15.2-2 0-2.7-2-1.2-3.3 4.2-3.6 3.5-7 4-12.2.5-5.6 4-10 9.2-11.2z"/>`),
    { x2: 1, y2: 1 }),

  wallet: tile(["#5b8cff", "#2f56e6", "#1d2fae"],
    `<path d="M25 37c0-4.5 2.5-7.5 7-8.3l31-5.4c5-.9 8.5 1.9 8.5 6.9v6.3z" fill="#fff" opacity=".6"/>` +
    white(`<path d="M27 35h46c5 0 8 3 8 8v26c0 5-3 8-8 8H27c-5 0-8-3-8-8V43c0-5 3-8 8-8z"/>`) +
    `<path d="M81 49H66.5c-4.4 0-7.5 2.9-7.5 7s3.1 7 7.5 7H81z" fill="#9db6ff"/><circle cx="67.5" cy="56" r="3" fill="#2a49d6"/>`),

  smartthings: tile(["#4fc6ff", "#1f92f2", "#1668d8"],
    `<g><g stroke="#fff" stroke-width="4.6">${spin(5, () => `<path d="M50 50V26"/>`)}</g>${spin(5, () => `<circle cx="50" cy="25" r="7.6" fill="#fff"/>`)}<circle cx="50" cy="50" r="10.5" fill="#fff"/></g>`),

  tips: tile(["#f0a550", "#ee7f2f"],
    white(`<path d="M50 19c13.5 0 23 9.5 23 22 0 8-3.7 13.5-8.3 18-2.2 2.2-3.2 4-3.2 6.5H38.5c0-2.5-1-4.3-3.2-6.5C30.7 54.5 27 49 27 41c0-12.5 9.5-22 23-22z"/><rect x="38.5" y="69" width="23" height="5" rx="2.5"/><rect x="42" y="77" width="16" height="5" rx="2.5"/>`) +
    `<path d="m43 43 7 6 7-6M50 49v14" fill="none" stroke="#ee8a35" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>`),

  care: tile(DARK,
    `<g fill="none" stroke-width="7" stroke-linecap="round" stroke="url(#r)">${spin(3, () => `<path d="M39.5 20.2A31.6 31.6 0 0 1 60.5 20.2"/>`)}${spin(3, () => `<path d="M71 26.5A31.6 31.6 0 0 1 81.3 45" opacity=".75"/>`)}</g>` + white(`<rect x="37.5" y="30" width="25" height="40" rx="6.5"/>`),
    { defs: `<linearGradient id="r" gradientUnits="userSpaceOnUse" x1="20" y1="20" x2="80" y2="80"><stop offset="0" stop-color="#5df0d0"/><stop offset="1" stop-color="#22a7f5"/></linearGradient>` }),
};

/** Backgrounds of the two icons that draw live content on top (see AppGlyph). */
export const CLOCK_TILE = tile(["#dcdfe3", "#b5b8c0"], `<circle cx="50" cy="50" r="37" fill="#fff"/>`);
export const CALENDAR_TILE = tile(["#ffffff", "#ffffff"], `<path d="M0 0h100v33H0z" fill="#5bbfb3"/><path d="M12 30h6v7.5a3 3 0 0 1-6 0zM82 30h6v7.5a3 3 0 0 1-6 0z" fill="#5bbfb3"/>`);
