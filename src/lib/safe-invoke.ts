import { invoke as tauriInvoke } from "@tauri-apps/api/core"

/**
 * Safe invoke wrapper — returns a clear error when Tauri backend
 * is unavailable (e.g. running in a plain browser for development).
 */
export async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (typeof tauriInvoke !== "function") {
    throw new Error(
      `Tauri backend is not available. Please run the app with "npm run tauri dev" instead of "npm run dev".`
    )
  }
  return tauriInvoke<T>(cmd, args)
}
