declare module "*.txt" {
  const text: string;
  export default text;
}
declare module "*.bin" {
  const data: ArrayBuffer;
  export default data;
}
// The only piece of Node the Worker uses. The full Node types would shadow the Workers ones.
declare module "node:zlib" {
  export function gunzipSync(data: Uint8Array): Uint8Array;
}
