import L from "leaflet";
import { useEffect, useRef, useState } from "react";
import { appStore, COMMON, pick, useForeground, useLang, useOnline, useSettings, useT, type AppDef, type AppProps } from "../kernel";
import { Avatar, BottomNav, Button, EmptyState, Icon, IconButton, ListItem, OfflineState, Spinner, Subheader } from "../ui";

const S = {
  ...COMMON,
  name: ["Haritalar", "Maps"],
  description: ["Harita, konumunuz ve yer arama", "Maps, your location and place search"],
  searchPlaces: ["Burada arayın", "Search here"],
  myLocation: ["Konumum", "My location"],
  locationFailed: ["Konum alınamadı", "Couldn't get your location"],
  noPlaces: ["Yer bulunamadı", "No places found"],
  droppedPin: ["İşaretlenen konum", "Dropped pin"],
  explore: ["Keşfet", "Explore"],
  you: ["Siz", "You"],
  save: ["Kaydet", "Save"],
  saved: ["Kaydedildi", "Saved"],
  savedPlaces: ["Kaydedilen yerler", "Saved places"],
  nothingSaved: ["Kaydedilen yer yok", "No saved places"],
  nothingSavedHint: ["Bir yeri açıp Kaydet'e dokunun", "Open a place and tap Save"],
  restaurant: ["Restoranlar", "Restaurants"],
  cafe: ["Kafe", "Coffee"],
  fuel: ["Benzin", "Petrol"],
  hotel: ["Oteller", "Hotels"],
  pharmacy: ["Eczaneler", "Pharmacies"],
  supermarket: ["Marketler", "Groceries"],
} as const;

/** The shortcuts under the search bar; `tag` is what OpenStreetMap calls the kind of place. */
const KINDS = [
  { id: "restaurant", icon: "restaurant", tag: "restaurant" },
  { id: "cafe", icon: "local_cafe", tag: "cafe" },
  { id: "fuel", icon: "local_gas_station", tag: "fuel" },
  { id: "hotel", icon: "hotel", tag: "hotel" },
  { id: "pharmacy", icon: "local_pharmacy", tag: "pharmacy" },
  { id: "supermarket", icon: "shopping_cart", tag: "supermarket" },
] as const;
type Tab = "explore" | "you";

interface Place {
  name: string;
  detail: string;
  lat: number;
  lng: number;
}

const useMaps = appStore("maps", { center: [41.0082, 28.9784] as [number, number], zoom: 12, places: [] as Place[] });
const same = (a: Place, b: Place | null) => a.lat === b?.lat && a.lng === b.lng;
const pinIcon = (symbol: string) => L.divIcon({ className: "", html: `<span class="icon filled" style="font-size:40px;color:#d93025;text-shadow:0 2px 4px #0006">${symbol}</span>`, iconSize: [40, 40], iconAnchor: [20, 38] });
const fixed = (value: number) => value.toFixed(5);

/** The four-coloured drop in the search bar. */
function MapsPin() {
  return (
    <svg viewBox="0 0 24 34" aria-hidden className="h-6.5 shrink-0">
      <clipPath id="maps-pin"><path d="M12 0a12 12 0 0 1 12 12c0 5-2.6 8.2-5.6 12C16 27 14 30 13 33.2c-.3 1-1.7 1-2 0C10 30 8 27 5.6 24 2.6 20.2 0 17 0 12A12 12 0 0 1 12 0Z" /></clipPath>
      <g clipPath="url(#maps-pin)">
        <rect width="24" height="34" fill="#34a853" />
        <path d="M0 0h24v6L4 30 0 20Z" fill="#fbbc04" />
        <path d="M0 0h17L2 20 0 18Z" fill="#ea4335" />
        <path d="M7 0h17v12L12 12Z" fill="#4285f4" />
        <path d="M7 0 12 12 24 8V0Z" fill="#1a73e8" />
      </g>
      <circle cx="12" cy="12" r="4.5" fill="#fff" />
    </svg>
  );
}

function Maps({ intent, os }: AppProps) {
  const t = useT(S);
  const lang = useLang();
  const online = useOnline();
  const foreground = useForeground();
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const me = useRef<L.CircleMarker | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[] | null>(null);
  const [selected, setSelected] = useState<Place | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("explore");
  const places = useMaps(state => state.places);
  const userName = useSettings(state => state.userName);

  const show = (place: Place) => {
    setSelected(place);
    setResults(null);
    setTab("explore");
    marker.current?.remove();
    if (!map.current) return;
    marker.current = L.marker([place.lat, place.lng], { icon: pinIcon("location_on") }).addTo(map.current);
    map.current.flyTo([place.lat, place.lng], Math.max(map.current.getZoom(), 15));
  };

  useEffect(() => {
    if (!element.current || map.current) return;
    const { center, zoom } = useMaps.getState();
    const instance = L.map(element.current, { zoomControl: false, attributionControl: true }).setView(center, zoom);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(instance);
    instance.on("moveend", () => useMaps.setState({ center: [instance.getCenter().lat, instance.getCenter().lng], zoom: instance.getZoom() }));
    // Long press (contextmenu on touch) drops a pin, as in Android map apps.
    instance.on("contextmenu", event => show({ name: pick(S.droppedPin), detail: `${fixed(event.latlng.lat)}, ${fixed(event.latlng.lng)}`, lat: event.latlng.lat, lng: event.latlng.lng }));
    map.current = instance;
    return () => {
      instance.remove();
      map.current = null;
    };
  }, []);

  // A hidden window has no size, so Leaflet must re-measure when the app comes back.
  useEffect(() => {
    if (foreground) setTimeout(() => map.current?.invalidateSize(), 50);
  }, [foreground]);

  useEffect(() => {
    const match = /^geo:(-?[\d.]+),(-?[\d.]+)(?:\?q=(.*))?/.exec(intent.data ?? "");
    if (match) show({ name: decodeURIComponent(match[3] ?? "") || pick(S.droppedPin), detail: `${match[1]}, ${match[2]}`, lat: Number(match[1]), lng: Number(match[2]) });
  }, [intent]);

  const locate = async () => {
    setBusy(true);
    try {
      const { lat, lng } = await os.locate();
      me.current?.remove();
      if (map.current) me.current = L.circleMarker([lat, lng], { radius: 9, color: "#fff", weight: 3, fillColor: "#1a73e8", fillOpacity: 1 }).addTo(map.current);
      map.current?.flyTo([lat, lng], 16);
    } catch {
      os.toast(t("locationFailed"));
    } finally {
      setBusy(false);
    }
  };

  /** `nearby` keeps the search inside the part of the map that is on screen. */
  const search = async (text: string, nearby = false) => {
    if (!text.trim()) return;
    const box = map.current?.getBounds();
    const area = nearby && box ? `&bounded=1&viewbox=${box.getWest()},${box.getNorth()},${box.getEast()},${box.getSouth()}` : "";
    setBusy(true);
    try {
      const response = await os.fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=8&accept-language=${lang}${area}&q=${encodeURIComponent(text)}`);
      const rows = (await response.json()) as { name: string; display_name: string; lat: string; lon: string }[];
      setResults(rows.map(row => ({ name: row.name || row.display_name.split(",")[0], detail: row.display_name, lat: Number(row.lat), lng: Number(row.lon) })));
    } catch {
      setResults([]);
    } finally {
      setBusy(false);
    }
  };

  const saved = places.some(place => same(place, selected));
  const toggleSaved = () => selected && useMaps.setState({ places: saved ? places.filter(place => !same(place, selected)) : [selected, ...places] });
  const list = (items: Place[]) => items.map(place => <ListItem key={`${place.lat},${place.lng}`} icon="location_on" headline={place.name} supporting={place.detail} onClick={() => show(place)} />);

  return (
    <div className="flex h-full flex-col bg-surface text-on-surface">
      {/* Edge to edge, below the status bar too. The tiles are toned towards the pale, quiet look of a phone's map, and inverted at night. */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div ref={element} className="absolute inset-0 z-0 dark:bg-[#1c2530]! [&_.leaflet-control-attribution]:text-[0.5625rem]! [&_.leaflet-tile-pane]:[filter:saturate(0.8)_brightness(1.03)] dark:[&_.leaflet-tile-pane]:[filter:invert(1)_hue-rotate(180deg)_brightness(0.9)_contrast(0.85)]" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-[500] h-24 bg-linear-to-b from-surface/70 to-transparent" />
        {!online && <div className="absolute inset-0 z-[500] bg-surface"><OfflineState /></div>}
        {tab === "explore" && (
          <form className="absolute inset-x-3 z-[600]" style={{ top: "calc(var(--inset-top) + 0.5rem)" }} onSubmit={event => {
            event.preventDefault();
            void search(query);
          }}>
            <div className="flex h-12 items-center gap-3 rounded-full bg-surface-container pr-1.5 pl-4 shadow-md">
              <MapsPin />
              <input value={query} aria-label={t("searchPlaces")} placeholder={t("searchPlaces")} onChange={event => setQuery(event.target.value)} className="min-w-0 flex-1 bg-transparent text-body-lg outline-none placeholder:text-on-surface-variant" />
              {busy && <Spinner size={22} />}
              {query || results ? <IconButton icon="close" label={t("close")} onClick={() => {
                setQuery("");
                setResults(null);
              }} /> : <Avatar name={userName} size={34} />}
            </div>
            {results ? (
              <div className="mt-2 max-h-80 overflow-y-auto rounded-3xl bg-surface-container shadow-xl">
                {results.length === 0 && <p className="p-4 text-body text-on-surface-variant">{t("noPlaces")}</p>}
                {list(results)}
              </div>
            ) : (
              <div className="-mx-3 mt-2.5 flex gap-2 overflow-x-auto px-3 pb-2">
                {KINDS.map(({ id, icon, tag }) => (
                  <button key={id} type="button" onClick={() => {
                    setQuery(t(id));
                    void search(tag, true);
                  }} className="ripple flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-surface-container px-3.5 text-body font-medium shadow-md"><Icon name={icon} filled size={18} className="text-on-surface-variant" />{t(id)}</button>
                ))}
              </div>
            )}
          </form>
        )}
        {tab === "explore" && !selected && (
          <button type="button" aria-label={t("myLocation")} onClick={() => void locate()} className="ripple absolute right-4 bottom-8 z-[600] grid size-14 place-items-center rounded-full bg-surface-container text-on-surface-variant shadow-lg"><Icon name="my_location" size={24} /></button>
        )}
        {tab === "explore" && selected && (
          <div className="enter-up absolute inset-x-0 bottom-0 z-[600] rounded-t-[1.75rem] bg-surface-container px-5 pt-5 pb-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-title-lg font-semibold">{selected.name}</p>
                <p className="line-clamp-2 text-body text-on-surface-variant">{selected.detail}</p>
              </div>
              <IconButton icon="close" label={t("close")} variant="tonal" size={34} onClick={() => {
                setSelected(null);
                marker.current?.remove();
              }} />
            </div>
            <div className="mt-4 flex gap-2">
              <Button variant={saved ? "filled" : "tonal"} icon={saved ? "bookmark_added" : "bookmark"} onClick={toggleSaved}>{t(saved ? "saved" : "save")}</Button>
              <Button variant="tonal" icon="share" onClick={() => os.share({ type: "text/plain", text: `${selected.name}\nhttps://www.openstreetmap.org/?mlat=${selected.lat}&mlon=${selected.lng}#map=16/${selected.lat}/${selected.lng}` })}>{t("share")}</Button>
            </div>
          </div>
        )}
        {tab === "you" && (
          <div className="absolute inset-0 z-[600] overflow-y-auto bg-surface" style={{ paddingTop: "var(--inset-top)" }}>
            <h1 className="px-6 pt-5 pb-4 text-headline font-semibold">{t("you")}</h1>
            {places.length ? <><Subheader>{t("savedPlaces")}</Subheader>{list(places)}</> : <EmptyState icon="bookmark" title={t("nothingSaved")} text={t("nothingSavedHint")} />}
          </div>
        )}
      </div>
      <div className="shrink-0" style={{ paddingBottom: "var(--inset-bottom)" }}>
        <BottomNav<Tab> items={[{ value: "explore", icon: "location_on", label: t("explore") }, { value: "you", icon: "bookmark", label: t("you") }]} value={tab} onChange={setTab} />
      </div>
    </div>
  );
}

export default {
  id: "maps",
  name: S.name,
  icon: "map",
  tint: { hue: 125 },
  description: S.description,
  permissions: ["location"],
  preinstalled: false,
  handles: [{ action: "VIEW", scheme: "geo" }],
  Component: Maps,
} satisfies AppDef;
