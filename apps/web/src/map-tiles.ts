import { GridLayer, type Coords, type DoneCallback } from "leaflet";
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";

const source = "https://tiles.openfreemap.org/planet";
const water = "#b4dfef";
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
  for (const id of ["landcover", "water", "waterway", "boundary"]) {
    if (zoom < 5 && (id === "landcover" || id === "waterway")) continue;
    const layer = tile.layers[id];
    if (!layer) continue;
    const scale = canvas.width / layer.extent;
    for (let i = 0; i < layer.length; i++) {
      const feature = layer.feature(i);
      const props = feature.properties;
      if (id === "landcover" && props.class !== "wood") continue;
      if (id === "waterway" && props.class !== "river") continue;
      if (id === "boundary" && (props.maritime || Number(props.admin_level) > (zoom >= 5 ? 4 : 2))) continue;
      ctx.beginPath();
      for (const ring of feature.loadGeometry()) {
        ring.forEach(({ x, y }, j) => j ? ctx.lineTo(x * scale, y * scale) : ctx.moveTo(x * scale, y * scale));
      }
      if (feature.type === 3) {
        ctx.fillStyle = id === "water" ? water : "#dce8b5";
        ctx.fill("evenodd");
      } else {
        const national = Number(props.admin_level) === 2;
        ctx.lineWidth = (national ? 1.4 : .8) * canvas.width / 256;
        ctx.strokeStyle = id === "boundary" ? (national ? "#95716a" : "#c2a280") : "#92ccdf";
        ctx.stroke();
      }
    }
  }
}

export class QuizTiles extends GridLayer {
  private requests = new WeakMap<HTMLElement, AbortController>();

  constructor() {
    super({ noWrap: true, bounds: [[-85.051128, -180], [85.051128, 180]], updateWhenIdle: true, keepBuffer: 1 });
    this.on("tileunload", e => this.requests.get(e.tile)?.abort());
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
      draw(canvas, await response.arrayBuffer(), z);
      done(undefined, canvas);
    }).catch(error => { if (!request.signal.aborted) done(error, canvas); });
    return canvas;
  }
}
