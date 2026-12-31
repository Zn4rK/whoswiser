import type { MapPoint } from "./contract";
import type { Language } from "./language";

export type MapTarget = MapPoint & { region: "se" | "world"; sv: string; en: string; key: string };
export const mapRadius = (region: MapTarget["region"]) => region === "se" ? 75 : 250;
export const mapTopic = (region: MapTarget["region"], language: Language) =>
  region === "se" ? (language === "en" ? "Map of Sweden" : "Sverigekartan")
    : (language === "en" ? "World map" : "Världskartan");

// Coordinates on the wire use one Web Mercator world, independent of the screen and zoom.
export function mapPoint(lat: number, lon: number): MapPoint {
  return { x: (lon + 180) / 360, y: .5 - Math.asinh(Math.tan(lat * Math.PI / 180)) / (2 * Math.PI) };
}

const latitude = (y: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y)));
export function mapLocation(point: MapPoint): [number, number] {
  return [latitude(point.y) * 180 / Math.PI, point.x * 360 - 180];
}

export function distanceKm(a: MapPoint, b: MapPoint): number {
  const x = latitude(a.y), y = latitude(b.y);
  const h = Math.sin((x - y) / 2) ** 2 + Math.cos(x) * Math.cos(y) * Math.sin((a.x - b.x) * Math.PI) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.sqrt(Math.min(1, h)));
}
