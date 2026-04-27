/**
 * Fetch available models from various LLM providers
 */

import { fetchJson } from "@/commands/http"

export interface ModelInfo {
  id: string
  name: string
}

/**
 * Fetch models from a custom OpenAI-compatible endpoint
 */
export async function fetchCustomModels(
  endpoint: string,
  apiKey?: string
): Promise<ModelInfo[]> {
  try {
    // Remove trailing slash and ensure proper URL format
    const baseUrl = endpoint.replace(/\/$/, "")
    // If endpoint already includes /v1, just append /models, otherwise append /v1/models
    const url = baseUrl.endsWith("/v1")
      ? `${baseUrl}/models`
      : `${baseUrl}/v1/models`

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "Accept-Encoding": "identity",
    }

    if (apiKey) {
      headers["Authorization"] = `Bearer ${apiKey}`
    }

    const data = await fetchJson<{
      data?: Array<{ id: string; object?: string }>
      models?: Array<{ id: string; name?: string }>
    }>(url, headers)

    // Handle OpenAI-compatible format
    if (data.data && Array.isArray(data.data)) {
      return data.data
        .filter((model) => model.id)
        .map((model) => ({
          id: model.id,
          name: model.id,
        }))
    }

    // Handle alternative format (some providers use "models" key)
    if (data.models && Array.isArray(data.models)) {
      return data.models
        .filter((model) => model.id)
        .map((model) => ({
          id: model.id,
          name: model.name || model.id,
        }))
    }

    return []
  } catch (error) {
    console.error("Error fetching custom models:", error)
    throw error
  }
}

/**
 * Fetch models from Ollama
 */
export async function fetchOllamaModels(ollamaUrl: string): Promise<ModelInfo[]> {
  try {
    const baseUrl = ollamaUrl.replace(/\/$/, "")
    const url = `${baseUrl}/api/tags`

    const data = await fetchJson<{
      models?: Array<{ name: string; model?: string }>
    }>(url, {})

    if (data.models && Array.isArray(data.models)) {
      return data.models.map((model) => ({
        id: model.name,
        name: model.name,
      }))
    }

    return []
  } catch (error) {
    console.error("Error fetching Ollama models:", error)
    throw error
  }
}
