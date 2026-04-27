import type { LlmConfig } from "@/stores/cortex-store"
import { fetch } from "@tauri-apps/plugin-http"

interface TestResult {
  success: boolean
  message: string
  model?: string
}

/**
 * Test LLM API connection with a simple request
 */
export async function testLlmConnection(config: LlmConfig): Promise<TestResult> {
  if (!config.apiKey && config.provider !== "ollama" && config.provider !== "opencode") {
    return {
      success: false,
      message: "API key is required",
    }
  }

  if (!config.model) {
    return {
      success: false,
      message: "Model is required",
    }
  }

  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 30000) // 30s timeout for slow endpoints

    let url: string
    let headers: Record<string, string>
    let body: unknown

    switch (config.provider) {
      case "openai":
        url = "https://api.openai.com/v1/chat/completions"
        headers = {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
        }
        body = {
          model: config.model,
          messages: [{ role: "user", content: "Hi" }],
          max_tokens: 5,
        }
        break

      case "anthropic":
        url = "https://api.anthropic.com/v1/messages"
        headers = {
          "Content-Type": "application/json",
          "x-api-key": config.apiKey,
          "anthropic-version": "2023-06-01",
        }
        body = {
          model: config.model,
          messages: [{ role: "user", content: "Hi" }],
          max_tokens: 5,
        }
        break

      case "google":
        url = `https://generativelanguage.googleapis.com/v1beta/models/${config.model}:generateContent?key=${config.apiKey}`
        headers = {
          "Content-Type": "application/json",
        }
        body = {
          contents: [{ parts: [{ text: "Hi" }] }],
        }
        break

      case "ollama":
        url = `${config.ollamaUrl || "http://localhost:11434"}/api/generate`
        headers = {
          "Content-Type": "application/json",
        }
        body = {
          model: config.model,
          prompt: "Hi",
          stream: false,
        }
        break


      case "opencode": {
        const baseUrl = (config.opencodeUrl || "http://127.0.0.1:4096").replace(/\/$/, "")
        url = `${baseUrl}/v1/chat/completions`
        headers = {
          "Content-Type": "application/json",
          "Accept-Encoding": "identity",
        }
        body = {
          model: config.model,
          messages: [{ role: "user", content: "Hi" }],
          max_tokens: 5,
        }
        break
      }

      case "custom": {
        if (!config.customEndpoint) {
          return {
            success: false,
            message: "Custom endpoint URL is required",
          }
        }
        // Match the URL construction in llm-providers.ts exactly
        const baseUrl = config.customEndpoint.replace(/\/$/, "")
        url = baseUrl.endsWith("/chat/completions")
          ? baseUrl
          : `${baseUrl}/chat/completions`
        headers = {
          "Content-Type": "application/json",
          ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
        }
        body = {
          model: config.model,
          messages: [{ role: "user", content: "Hi" }],
          max_tokens: 5,
          stream: false,
        }
        break
      }

      default:
        return {
          success: false,
          message: `Unknown provider: ${config.provider}`,
        }
    }

    const isLocal = url.includes("localhost") || url.includes("127.0.0.1")

    if (isLocal) {
      // Use XHR for local providers — Tauri patches window.fetch via
      // http:allow-fetch and routes it through Rust reqwest, which
      // corrupts responses from local proxies like opencode serve.
      const result = await new Promise<TestResult>((resolve) => {
        const xhr = new XMLHttpRequest()
        xhr.open("POST", url, true)
        for (const [key, value] of Object.entries(headers)) {
          xhr.setRequestHeader(key, value)
        }
        xhr.timeout = 30000

        xhr.onload = () => {
          clearTimeout(timeoutId)
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve({ success: true, message: "Connection successful", model: config.model })
          } else {
            let errorMessage = `HTTP ${xhr.status}`
            try {
              const errorJson = JSON.parse(xhr.responseText)
              errorMessage = errorJson.error?.message || errorJson.message || errorMessage
            } catch {
              errorMessage = xhr.statusText || errorMessage
            }
            resolve({ success: false, message: errorMessage })
          }
        }

        xhr.onerror = () => {
          clearTimeout(timeoutId)
          resolve({ success: false, message: "Network error — is the local server running?" })
        }

        xhr.ontimeout = () => {
          clearTimeout(timeoutId)
          resolve({ success: false, message: "Connection timed out" })
        }

        xhr.send(JSON.stringify(body))
      })
      return result
    }

    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    })

    clearTimeout(timeoutId)

    if (!response.ok) {
      const errorText = await response.text()
      let errorMessage = `HTTP ${response.status}`

      try {
        const errorJson = JSON.parse(errorText)
        errorMessage = errorJson.error?.message || errorJson.message || errorMessage
      } catch {
        errorMessage = response.statusText || errorMessage
      }

      return {
        success: false,
        message: errorMessage,
      }
    }

    // Connection successful
    return {
      success: true,
      message: "Connection successful",
      model: config.model,
    }
  } catch (error: unknown) {
    // Extract message from any thrown value (Tauri fetch can throw non-Error objects)
    const msg = error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : typeof error === "object" && error !== null && "message" in error
          ? String((error as any).message)
          : JSON.stringify(error)

    if (
      (error instanceof Error && error.name === "AbortError") ||
      msg.includes("abort")
    ) {
      return {
        success: false,
        message: "Connection timeout (30s) — the endpoint may be unreachable",
      }
    }

    // Provide user-friendly messages for common network errors
    if (msg.includes("Failed to fetch") || msg.includes("NetworkError") || msg.includes("Load failed")) {
      return {
        success: false,
        message: `Network error: Could not reach ${config.customEndpoint || config.provider}. Check the URL and your internet connection.`,
      }
    }

    return {
      success: false,
      message: msg || "Connection failed",
    }
  }
}
