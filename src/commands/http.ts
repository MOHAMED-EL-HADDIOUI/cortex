import { invoke } from "@/lib/safe-invoke"

/**
 * Fetch JSON from a URL using Tauri's backend (bypasses CORS)
 */
export async function fetchJson<T = unknown>(
  url: string,
  headers: Record<string, string> = {}
): Promise<T> {
  try {
    const result = await invoke<T>("fetch_json", {
      url,
      headers,
    })
    return result
  } catch (error) {
    throw new Error(error as string)
  }
}
