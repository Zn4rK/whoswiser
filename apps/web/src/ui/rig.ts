import owl from "../../../../brand/owl.bin?url";
import sofa from "../../../../brand/sofa.bin?url";
import duel from "../../../../brand/duel.bin?url";
import trophy from "../../../../brand/trophy.bin?url";
import code from "../../../../brand/code.bin?url";
import friends from "../../../../brand/friends.bin?url";
import vertex from "../../../../brand/owl.vert?raw";
import fragment from "../../../../brand/owl.frag?raw";

const models = { owl, sofa, duel, trophy, code, friends };
export type Model = keyof typeof models;
const poses = ["wave", "spin", "peek", "sleep", "cheer", "shy", "worry"] as const;
export type Pose = typeof poses[number];
const loaded: Partial<Record<Model, Promise<Mesh>>> = {};

// OWL1 stores an indexed mesh and world transforms, shared with Metal and Android.
// The owl has seven gestures. Each game piece has one, with a smaller joint palette.
export function readMesh(model: Model | "topic", data: ArrayBuffer) {
  if (data.byteLength < 32) throw new Error("Missing mesh header");
  const [magic, verts, count, , end, joints, samples, length] = new Uint32Array(data, 0, 8);
  const clips = model === "owl" ? poses.length : 1;
  if (magic !== 0x314c574f || !verts || verts > 65535 || !count || count % 3 || !end || end < count ||
      !joints || joints > 16 || length !== 36 || samples !== clips * length) throw new Error("Invalid mesh header");
  const offset = 32 + verts * 48;
  const start = Math.ceil((offset + end * 2) / 4) * 4;
  const stride = joints * 16;
  if (data.byteLength !== start + samples * stride * 4) throw new Error("Incomplete mesh");
  const frames = new Float32Array(data, start);
  return {
    vertices: new Uint8Array(data, 32, verts * 48),
    indices: new Uint16Array(data, offset, count),
    stride,
    sample(out: Float32Array, progress: number, pose?: Pose) {
      const t = progress * (length - 1), i = Math.floor(t);
      const clip = pose && clips > 1 ? poses.indexOf(pose) : 0;
      const a = (clip * length + i) * stride;
      const b = i === length - 1 ? a : a + stride;
      for (let j = 0; j < stride; j++) out[j] = frames[a+j]! * (1-(t-i)) + frames[b+j]! * (t-i);
    },
  };
}

type Mesh = ReturnType<typeof readMesh>;
function geometry(model: Model) {
  return loaded[model] ??= fetch(models[model]).then(async response => {
    if (!response.ok) throw new Error("Missing mesh");
    return readMesh(model, await response.arrayBuffer());
  }).catch(error => { delete loaded[model]; throw error; });
}

export function context(canvas: Pick<HTMLCanvasElement, "getContext">) {
  try {
    return canvas.getContext("webgl", { alpha: true, antialias: true, preserveDrawingBuffer: true });
  } catch { return null; }
}

export async function makeRig(model: Model, canvas: Pick<HTMLCanvasElement, "getContext">, live: () => boolean) {
  const gl = context(canvas);
  if (!gl) return;
  const mesh = await geometry(model);
  if (!live() || gl.isContextLost()) return;
  const renderer = makeRenderer(gl);
  if (renderer) return { draw: renderer.bind(mesh), release: renderer.release };
}

/** Reuse the same program, vertex layout and buffers across topic changes on Cast. */
export function makeRenderer(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  if (!program) return;
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) { gl.deleteProgram(program); return; }
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return; }
  const buffer = gl.createBuffer(), indices = gl.createBuffer();
  const uniform = gl.getUniformLocation(program, "joints[0]");
  const release = () => {
    gl.deleteBuffer(buffer);
    gl.deleteBuffer(indices);
    gl.useProgram(null);
    gl.deleteProgram(program);
  };
  if (!buffer || !indices || !uniform) { release(); return; }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  for (const [i, name] of ["point", "direction", "pigment"].entries()) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 4, gl.FLOAT, false, 48, i * 16);
  }
  gl.enable(gl.DEPTH_TEST);
  function bind(mesh: Mesh) {
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    const matrices = new Float32Array(mesh.stride);
    return (progress: number, pose?: Pose) => {
      mesh.sample(matrices, progress, pose);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.uniformMatrix4fv(uniform, false, matrices);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
    };
  }
  return { bind, release };
}

// Each gesture leaves its final pose on the GPU. No frame callbacks run
// during the pauses, including the seven seconds between prop animations.
export type Motion = { duration: number; pose?: Pose; delay?: number };
export function play(draw: (progress: number, pose?: Pose) => void, motions: Motion[], repeatAfter?: number) {
  let raf = 0, timer = 0;
  function next(index: number, wait?: number) {
    const { pose, duration, delay = 0 } = motions[index]!;
    let start: number | undefined;
    const paint = (now: number) => {
      start ??= now;
      const progress = Math.min(1, (now - start) / duration);
      draw(progress, pose);
      if (progress < 1) raf = requestAnimationFrame(paint);
      else if (index + 1 < motions.length) next(index + 1);
      else if (repeatAfter) next(0, repeatAfter);
    };
    const begin = () => { raf = requestAnimationFrame(paint); };
    const pause = wait ?? delay;
    if (pause) timer = window.setTimeout(begin, pause);
    else begin();
  }
  next(0);
  return () => { cancelAnimationFrame(raf); clearTimeout(timer); };
}
