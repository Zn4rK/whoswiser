import { Bounds, GridLayer, type Coords, type DoneCallback, type GridLayerOptions, type LatLng } from "leaflet";
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";

const source = "https://tiles.openfreemap.org/planet";
const water = "#b4dfef";
export const MAX_MAP_ZOOM = 12;
const mainRoads = new Set(["motorway", "trunk", "primary", "secondary"]);
const grid: GridLayerOptions = {
  noWrap: true, bounds: [[-85.051128, -180], [85.051128, 180]], maxZoom: MAX_MAP_ZOOM,
  updateWhenIdle: false, updateInterval: 80, keepBuffer: 1,
};
let template: Promise<string> | undefined;

// Resolve the current planet build instead of baking a dated tile URL into clients.
function tileUrl() {
  return template ??= fetch(source, { credentials: "omit", referrerPolicy: "strict-origin" })
    .then(async response => {
      if (!response.ok) throw new Error("Missing planet metadata");
      const path = (await response.json()).tiles?.[0];
      if (typeof path !== "string" || !path.startsWith(source + "/")) throw new Error("Invalid tile source");
      return path;
    }).catch(error => { template = undefined; throw error; });
}

// Draw only non-text layers. Canvas works on Cast receivers without WebGL,
// and place names, roadsigns and POIs can never give away the answer.
function draw(canvas: HTMLCanvasElement, bytes: ArrayBuffer, zoom: number) {
  const ctx = canvas.getContext("2d")!;
  const tile = new VectorTile(new PbfReader(bytes));
  ctx.fillStyle = "#ffedbb";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.lineJoin = "round";
  for (const id of ["landcover", "water", "waterway", "transportation", "boundary"]) {
    if (zoom < 5 && (id === "landcover" || id === "waterway")) continue;
    if (zoom < 10 && id === "transportation") continue;
    const layer = tile.layers[id];
    if (!layer) continue;
    const scale = canvas.width / layer.extent;
    for (let i = 0; i < layer.length; i++) {
      const feature = layer.feature(i);
      const props = feature.properties;
      if (id === "landcover" && props.class !== "wood") continue;
      if (id === "waterway" && props.class !== "river") continue;
      if (id === "transportation" && (feature.type !== 2 || !mainRoads.has(String(props.class)))) continue;
      if (id === "boundary" && (props.maritime || Number(props.admin_level) > (zoom >= 5 ? 4 : 2))) continue;
      ctx.beginPath();
      for (const ring of feature.loadGeometry()) {
        ring.forEach(({ x, y }, j) => j ? ctx.lineTo(x * scale, y * scale) : ctx.moveTo(x * scale, y * scale));
      }
      if (feature.type === 3) {
        ctx.fillStyle = id === "water" ? water : "#dce8b5";
        ctx.fill("evenodd");
      } else if (id === "transportation") {
        ctx.lineWidth = (zoom >= 12 ? 1.5 : 1) * canvas.width / 256;
        ctx.strokeStyle = "#deb780";
        ctx.stroke();
      } else {
        const national = Number(props.admin_level) === 2;
        ctx.lineWidth = (national ? 1.4 : .8) * canvas.width / 256;
        ctx.strokeStyle = id === "boundary" ? (national ? "#95716a" : "#c2a280") : "#92ccdf";
        ctx.stroke();
      }
    }
  }
}

// Leaflet 1.9 exposes this hook on GridLayer but omits it from its TS declarations.
declare module "leaflet" {
  interface GridLayer {
    _getTiledPixelBounds(center: LatLng): Bounds;
  }
}

// Keep a small, local-only layer between the overview and the live tiles.
// Panning past the previous viewport can reuse part of a coarser tile even
// after Leaflet has discarded that zoom level. At most 3 MiB of thumbnails.
class TilePreviews extends GridLayer {
  private readonly recent = new Map<string, HTMLCanvasElement>();

  remember({ x, y, z }: Coords, tile: HTMLCanvasElement) {
    const key = `${z}/${x}/${y}`;
    if (this.recent.has(key)) return;
    const preview = document.createElement("canvas");
    preview.width = preview.height = 128;
    preview.getContext("2d")!.drawImage(tile, 0, 0, 128, 128);
    this.recent.set(key, preview);
    if (this.recent.size > 48) this.recent.delete(this.recent.keys().next().value!);
  }

  override createTile({ x, y, z }: Coords) {
    for (let d = 0; d <= Math.min(3, z); d++) {
      const scale = 2 ** d;
      const parent = this.recent.get(`${z - d}/${Math.floor(x / scale)}/${Math.floor(y / scale)}`);
      if (!parent) continue;
      const tile = document.createElement("canvas");
      const size = 128 / scale;
      tile.width = tile.height = size;
      tile.getContext("2d")!.drawImage(parent, -(x % scale) * size, -(y % scale) * size);
      return tile;
    }
    return document.createElement("div");
  }
}

export class QuizTiles extends GridLayer {
  private requests = new WeakMap<HTMLElement, AbortController>();
  readonly previews = new TilePreviews({ ...grid, className: "quiz-map-previews", zIndex: 1 });

  constructor(private readonly interactive: () => boolean) {
    super({ ...grid, zIndex: 2 });
    this.on("tileunload", ({ tile, coords }) => {
      this.requests.get(tile)?.abort();
      if (this.interactive() && tile instanceof HTMLCanvasElement && tile.classList.contains("leaflet-tile-loaded")) {
        this.previews.remember(coords, tile);
      }
    });
  }

  override _getTiledPixelBounds(center: LatLng) {
    const visible = super._getTiledPixelBounds(center);
    // keepBuffer only retains tiles already seen. Load a short distance ahead
    // of the finger too, without fetching an extra ring on the TV.
    if (!this.interactive()) return visible;
    return new Bounds(visible.getTopLeft().subtract([96, 96]), visible.getBottomRight().add([96, 96]));
  }

  override createTile({ x, y, z }: Coords, done: DoneCallback) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = devicePixelRatio > 1 ? 512 : 256;
    const request = new AbortController();
    this.requests.set(canvas, request);
    tileUrl().then(async path => {
      if (request.signal.aborted) return;
      const url = path.replace("{x}", String(x)).replace("{y}", String(y)).replace("{z}", String(z));
      const response = await fetch(url, { signal: request.signal, credentials: "omit", referrerPolicy: "strict-origin" });
      if (!response.ok) throw new Error("Missing tile");
      const bytes = await response.arrayBuffer();
      if (request.signal.aborted) return;
      draw(canvas, bytes, z);
      done(undefined, canvas);
    }).catch(error => { if (!request.signal.aborted) done(error, canvas); });
    return canvas;
  }
}
