export const TOKEN_KEY = "whoswiser:token";

/** localStorage that degrades to memory when storage is blocked (private mode, sandboxed iframes). */
interface KeyValue {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

function memoryStorage(): KeyValue {
  const map = new Map<string, string>();
  return { get: (key) => map.get(key) ?? null, set: (key, value) => void map.set(key, value) };
}

export function safeStorage(): KeyValue {
  const memory = memoryStorage();
  return {
    get(key) {
      try {
        return localStorage.getItem(key) ?? memory.get(key);
      } catch {
        return memory.get(key);
      }
    },
    set(key, value) {
      memory.set(key, value);
      try {
        localStorage.setItem(key, value);
      } catch {
        // Storage unavailable: the in-memory copy keeps the session playable.
      }
    },
  };
}
