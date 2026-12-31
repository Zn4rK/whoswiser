import { useLayoutEffect, useRef } from "react";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Language, MapPoint } from "@whoswiser/shared";
import { mapLocation, mapPoint } from "../../../packages/shared/src/room-map";
import { MAX_MAP_ZOOM, QuizTiles } from "./map-tiles";
import fallback from "../../../brand/world.webp";

export interface QuizMapProps {
  region: "se" | "world";
  pin?: MapPoint;
  target?: MapPoint;
  guesses?: (MapPoint & { correct: boolean })[];
  interactive: boolean;
  onPin?: (point: MapPoint) => void;
  language: Language;
}

const world = L.latLngBounds([-85.05112878, -180], [85.05112878, 180]);
const initial = { se: L.latLngBounds([55.2, 10.5], [69.2, 24.5]), world: L.latLngBounds([-70, -180], [76, 180]) };
const attribution = '<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>';

function marker(at: L.LatLngExpression, text: string, color: string, priority: number) {
  // Only rank numbers and a fixed target symbol enter the icon.
  const icon = L.divIcon({
    className: "quiz-pin", iconSize: [27, 27], iconAnchor: [13.5, 13.5],
    html: `<span style="display:grid;place-items:center;box-sizing:border-box;width:100%;height:100%;border-radius:50%;border:2px solid white;color:white;font:700 14px system-ui;box-shadow:0 1px 5px #311b4877;background:${color}">${text}</span>`,
  });
  return L.marker(at, { icon, interactive: false, keyboard: false, zIndexOffset: priority });
}

export function QuizMap(props: QuizMapProps) {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  const instance = useRef<{ map: L.Map; tiles: QuizTiles } | null>(null);
  const { region, language, interactive, target, guesses, pin } = props;
  latest.current = props;
  useLayoutEffect(() => {
    const node = ref.current!;
    const map = L.map(node, {
      maxBounds: world, maxBoundsViscosity: 1, minZoom: 0, maxZoom: MAX_MAP_ZOOM, zoomSnap: .25,
      zoomControl: false, scrollWheelZoom: false, doubleClickZoom: false, attributionControl: false,
      // Retain the previous zoom level until the new tiles are ready.
      zoomAnimation: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      bounceAtZoomLimits: false,
    });
    function fit() {
      map.invalidateSize({ pan: false });
      const now = latest.current;
      if (now.target) {
        const group = [now.target, ...(now.guesses ?? [])].map(mapLocation);
        map.fitBounds(group, { padding: [32, 38], maxZoom: region === "se" ? 7 : 5, animate: false });
      } else map.fitBounds(initial[region], {
        paddingTopLeft: [3, 6], paddingBottomRight: [3, 26], animate: false,
      });
    }
    fit();
    // Public-domain Natural Earth overview underneath: visible immediately,
    // including when a tile fails or a TV cannot reach the tile service.
    L.imageOverlay(fallback, world, { pane: "tilePane", zIndex: 0 }).addTo(map);
    const tiles = new QuizTiles(() => latest.current.interactive).addTo(map);
    instance.current = { map, tiles };
    const credits = L.control.attribution({ prefix: false }).addTo(map);
    credits.addAttribution(attribution);
    const creditBox = credits.getContainer()!;
    // Keep copyright links inside the rounded crop and clear of southern Sweden.
    creditBox.parentElement!.style.width = "100%";
    creditBox.style.cssText = "font:10px/16px system-ui;background:#ffffffeb;max-width:calc(100% - 42px);margin:0 16px 3px 0;border-radius:8px;text-align:center";
    map.on("click", ({ latlng }) => {
      if (!latest.current.interactive || !world.contains(latlng)) return;
      const { x, y } = mapPoint(latlng.lat, latlng.lng);
      latest.current.onPin?.({ x, y: Math.min(1, Math.max(0, y)) });
    });
    const resize = new ResizeObserver(fit);
    resize.observe(node);
    return () => { resize.disconnect(); map.remove(); instance.current = null; };
  }, [region, !!target]);

  useLayoutEffect(() => {
    const { map, tiles } = instance.current!;
    if (!interactive) return;
    tiles.previews.addTo(map);
    const zoom = L.control.zoom({
      zoomInTitle: language === "sv" ? "Zooma in" : "Zoom in",
      zoomOutTitle: language === "sv" ? "Zooma ut" : "Zoom out",
    }).addTo(map);
    return () => { zoom.remove(); tiles.previews.remove(); };
  }, [interactive, region, !!target, language]);

  useLayoutEffect(() => {
    const { map } = instance.current!;
    const pins = L.layerGroup().addTo(map);
    function paint() {
      pins.clearLayers();
      if (!target) {
        if (pin) marker(mapLocation(pin), "●", "#7139bf", 0).addTo(pins);
        return;
      }
      const occupied = [map.latLngToContainerPoint(mapLocation(target))];
      marker(mapLocation(target), '<b style="color:#301b45;font-size:19px">◎</b>', "#ffcd48", 4000).addTo(pins);
      const size = map.getSize();
      guesses?.forEach((guess, index) => {
        const own = guess.x === pin?.x && guess.y === pin.y;
        const color = own ? "#7139bf" : "#301b45";
        const at = mapLocation(guess);
        const point = map.latLngToContainerPoint(at);
        let label = point;
        // Nearby guesses still need readable ranks. Leave a dot on the exact
        // location and connect it to the nearest free label on the screen.
        if (occupied.some(p => p.distanceTo(point) < 29)) {
          for (let n = 1; n <= 120; n++) {
            const angle = n * 2.4, radius = 30 + 9 * (Math.sqrt(n) - 1);
            const candidate = point.add([Math.cos(angle) * radius, Math.sin(angle) * radius]);
            if (candidate.x < 15 || candidate.y < 15 || candidate.x > size.x - 15 || candidate.y > size.y - 32) continue;
            if (occupied.every(p => p.distanceTo(candidate) >= 29)) { label = candidate; break; }
          }
        }
        occupied.push(label);
        const position = map.containerPointToLatLng(label);
        if (label !== point) {
          L.polyline([at, position], { color, weight: 1.5, interactive: false }).addTo(pins);
          L.circleMarker(at, { radius: 3, color, fillOpacity: 1, interactive: false }).addTo(pins);
        }
        marker(position, String(index + 1), color, own ? 2000 : 0).addTo(pins);
      });
    }
    paint();
    // Leaflet already moves a draft pin. Only ranked guesses need to be
    // laid out again when the viewport changes.
    if (target && guesses?.length) map.on("moveend", paint);
    return () => { map.off("moveend", paint); pins.remove(); };
  }, [region, target, guesses, pin]);
  return <div ref={ref} aria-label={language === "sv" ? "Karta" : "Map"} style={{
    width: "100%", height: "100%", isolation: "isolate", background: "#b4dfef", cursor: interactive ? "crosshair" : undefined,
  }} />;
}
