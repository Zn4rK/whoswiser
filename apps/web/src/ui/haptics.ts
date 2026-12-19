/** Subtle haptics where the platform has them (Android browsers; iOS Safari ignores vibrate). */
const patterns = {
  tap: 8,
  right: [14, 50, 22],
  wrong: [36, 40, 36],
  tick: 5,
} as const;

export function haptic(kind: keyof typeof patterns): void {
  try {
    navigator.vibrate?.(patterns[kind] as number | number[]);
  } catch {
    // Not allowed before a user gesture, or unsupported: silence is fine.
  }
}
