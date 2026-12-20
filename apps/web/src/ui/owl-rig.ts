import model from "../../../../brand/owl.bin?url";
import vertex from "../../../../brand/owl.vert?raw";
import fragment from "../../../../brand/owl.frag?raw";

export type Pose = "wave" | "spin" | "peek" | "sleep" | "cheer" | "shy" | "worry";
const order: Pose[] = ["wave", "spin", "peek", "sleep", "cheer", "shy", "worry"];
let source: Promise<ArrayBuffer> | undefined;
const geometry = () => source ??= fetch(model).then(r => {
  if (!r.ok) throw new Error("Missing owl");
  return r.arrayBuffer();
}).catch(e => { source = undefined; throw e; });

/** Same indexed mesh, joint transforms and clip order as Metal and Android. */
export async function makeOwl(canvas: HTMLCanvasElement, live: () => boolean) {
  const file = await geometry();
  if (!live()) return;
  const [magic, verts, count, , end, joints, poses, length] = new Uint32Array(file, 0, 8);
  if (magic !== 0x314c574f || joints !== 16 || length !== 36 || poses !== 252 || !verts || !count || !end) return;
  const offset = 32 + verts * 48;
  const frames = new Float32Array(file, (offset + end * 2 + 3) & ~3);
  if (frames.length !== poses * 256) return;
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, preserveDrawingBuffer: true });
  if (!gl) return;
  const program = gl.createProgram()!;
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return; }
  gl.useProgram(program);
  const buffer = gl.createBuffer(), indices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(file, 32, verts * 48), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(file, offset, count), gl.STATIC_DRAW);
  for (const [i, name] of ["point", "direction", "pigment"].entries()) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 4, gl.FLOAT, false, 48, i * 16);
  }
  gl.enable(gl.DEPTH_TEST);
  const uniform = gl.getUniformLocation(program, "joints[0]");
  const pose = new Float32Array(256);
  return {
    draw(clip: Pose, progress: number) {
      const t = progress * 35, i = Math.floor(t);
      const a = (order.indexOf(clip) * 36 + i) * 256;
      const b = i === 35 ? a : a + 256;
      for (let j = 0; j < pose.length; j++) pose[j] = frames[a+j]! * (1-(t-i)) + frames[b+j]! * (t-i);
      gl.uniformMatrix4fv(uniform, false, pose);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    },
    release() {
      gl.deleteBuffer(buffer);
      gl.deleteBuffer(indices);
      gl.deleteProgram(program);
    }
  };
}
