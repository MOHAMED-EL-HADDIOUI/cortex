import type { LlmConfig } from "@/stores/cortex-store"
import { getProviderConfig } from "./llm-providers"
import { fetch as tauriFetch } from "@tauri-apps/plugin-http"

export type { ChatMessage } from "./llm-providers"

export interface StreamCallbacks {
  onToken: (token: string) => void
  onDone: () => void
  onError: (error: Error) => void
}

const DECODER = new TextDecoder()

function parseLines(chunk: Uint8Array, buffer: string): [string[], string] {
  const text = buffer + DECODER.decode(chunk, { stream: true })
  const lines = text.split("\n")
  const remaining = lines.pop() ?? ""
  return [lines, remaining]
}

interface RetryConfig {
  maxRetries: number
  baseDelay: number
  maxDelay: number
}

const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  baseDelay: 1000, // 1 second
  maxDelay: 8000, // 8 seconds
}

function isRetryableError(error: Error): boolean {
  const retryablePatterns = [
    /network/i,
    /timeout/i,
    /ECONNRESET/i,
    /ETIMEDOUT/i,
    /429/, // Rate limit
    /500/, // Server error
    /502/, // Bad gateway
    /503/, // Service unavailable
    /504/, // Gateway timeout
  ]
  return retryablePatterns.some(pattern => pattern.test(error.message))
}

function calculateBackoff(attempt: number, config: RetryConfig): number {
  const exponentialDelay = config.baseDelay * Math.pow(2, attempt)
  const jitter = Math.random() * 0.3 * exponentialDelay // 0-30% jitter
  return Math.min(exponentialDelay + jitter, config.maxDelay)
}

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export async function streamChat(
  config: LlmConfig,
  messages: import("./llm-providers").ChatMessage[],
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
  retryConfig: RetryConfig = DEFAULT_RETRY_CONFIG,
): Promise<void> {
  const { onDone, onError } = callbacks

  let lastError: Error | null = null

  for (let attempt = 0; attempt <= retryConfig.maxRetries; attempt++) {
    try {
      await streamChatAttempt(config, messages, callbacks, signal)
      return // Success - exit retry loop
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err))

      // Don't retry if user aborted
      if (signal?.aborted) {
        onDone()
        return
      }

      // Don't retry if error is not retryable
      if (!isRetryableError(lastError)) {
        onError(lastError)
        return
      }

      // Don't retry on last attempt
      if (attempt === retryConfig.maxRetries) {
        break
      }

      // Wait before retrying
      const delay = calculateBackoff(attempt, retryConfig)
      console.warn("LLM request failed (attempt %s/%s), retrying in %sms...", attempt + 1, retryConfig.maxRetries + 1, Math.round(delay), lastError.message)
      await sleep(delay)
    }
  }

  // All retries exhausted
  if (lastError) {
    const enhancedError = new Error(
      `LLM request failed after ${retryConfig.maxRetries + 1} attempts: ${lastError.message}`
    )
    onError(enhancedError)
  }
}

async function streamChatAttempt(
  config: LlmConfig,
  messages: import("./llm-providers").ChatMessage[],
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  const { onToken, onDone } = callbacks
  const providerConfig = getProviderConfig(config)

  const isLocal = providerConfig.url.includes("localhost") || providerConfig.url.includes("127.0.0.1")

  if (isLocal) {
    // Use XMLHttpRequest for local providers (OpenCode, Ollama).
    // Tauri patches window.fetch via http:allow-fetch, routing it through Rust reqwest
    // which corrupts chunked/streaming responses from local proxies.
    // XHR is NOT intercepted by Tauri and uses the real Chromium network stack.
    return streamViaXHR(providerConfig, messages, callbacks, signal)
  }

  // ── Remote providers use Tauri fetch (handles CORS, TLS properly) ──

  const timeoutMs = 15 * 60 * 1000
  let combinedSignal = signal
  let timeoutController: AbortController | undefined

  if (typeof AbortSignal.timeout === "function") {
    timeoutController = new AbortController()
    const timeoutId = setTimeout(() => timeoutController?.abort(), timeoutMs)
    if (signal) {
      signal.addEventListener("abort", () => {
        clearTimeout(timeoutId)
        timeoutController?.abort()
      })
    }
    combinedSignal = timeoutController.signal
  }

  let response: any
  try {
    response = await tauriFetch(providerConfig.url, {
      method: "POST",
      headers: providerConfig.headers,
      body: JSON.stringify(providerConfig.buildBody(messages)),
      signal: combinedSignal,
      // @ts-ignore
      keepalive: false,
    })
  } catch (err) {
    if (err instanceof Error && (err.name === "AbortError" || err.message === "Load failed")) {
      if (signal?.aborted) throw new Error("Request cancelled by user")
      throw new Error("Request timed out or network error")
    }
    throw err
  }

  if (!response.ok) {
    let errorDetail = `HTTP ${response.status}: ${response.statusText}`
    try {
      const body = await response.text()
      if (body) {
        try {
          const parsed = JSON.parse(body)
          if (parsed.error?.message) errorDetail = parsed.error.message
          else if (parsed.message) errorDetail = parsed.message
        } catch {
          errorDetail += ` — ${body.slice(0, 200)}`
        }
      }
    } catch { /* ignore */ }

    if (response.status === 401) throw new Error("Authentication failed: Invalid API key.")
    if (response.status === 429) throw new Error("Rate limit exceeded. Please wait and try again.")
    if (response.status === 400 && errorDetail.includes("context_length")) throw new Error("Context too large for model.")
    if (response.status >= 500) throw new Error(`Provider server error (${response.status}). Try again.`)
    throw new Error(errorDetail)
  }

  if (!response.body) throw new Error("Response body is null")

  const reader = response.body.getReader()
  let lineBuffer = ""

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) {
        if (lineBuffer.trim()) {
          const token = providerConfig.parseStream(lineBuffer.trim())
          if (token !== null) onToken(token)
        }
        break
      }
      const [lines, remaining] = parseLines(value, lineBuffer)
      lineBuffer = remaining
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed) continue
        const token = providerConfig.parseStream(trimmed)
        if (token !== null) onToken(token)
      }
    }
    onDone()
  } catch (err) {
    if (err instanceof Error && (err.name === "AbortError" || signal?.aborted)) throw new Error("Request cancelled by user")
    if (err instanceof Error && err.message === "Load failed") throw new Error("Connection lost during streaming")
    throw err
  } finally {
    reader.releaseLock()
  }
}

/**
 * Stream chat via XMLHttpRequest for local providers.
 * Tauri intercepts ALL fetch calls (including window.fetch) via its
 * http:allow-fetch capability and routes them through Rust reqwest,
 * which corrupts chunked SSE streams. XHR bypasses Tauri entirely
 * and uses the real Chromium network stack.
 */
function streamViaXHR(
  providerConfig: ReturnType<typeof getProviderConfig>,
  messages: import("./llm-providers").ChatMessage[],
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  const { onToken, onDone } = callbacks

  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("POST", providerConfig.url, true)

    for (const [key, value] of Object.entries(providerConfig.headers)) {
      xhr.setRequestHeader(key, value)
    }

    let seenBytes = 0

    xhr.onprogress = () => {
      const newText = xhr.responseText.substring(seenBytes)
      seenBytes = xhr.responseText.length

      const lines = newText.split("\n")
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed) continue
        const token = providerConfig.parseStream(trimmed)
        if (token !== null) onToken(token)
      }
    }

    xhr.onload = () => {
      const remaining = xhr.responseText.substring(seenBytes)
      if (remaining.trim()) {
        for (const line of remaining.split("\n")) {
          const trimmed = line.trim()
          if (!trimmed) continue
          const token = providerConfig.parseStream(trimmed)
          if (token !== null) onToken(token)
        }
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        onDone()
        resolve()
      } else {
        reject(new Error(`HTTP ${xhr.status}: ${xhr.statusText}`))
      }
    }

    xhr.onerror = () => reject(new Error("Network error connecting to local provider"))
    xhr.ontimeout = () => reject(new Error("Request timed out"))

    if (signal) {
      signal.addEventListener("abort", () => {
        xhr.abort()
        reject(new Error("Request cancelled by user"))
      })
    }

    xhr.timeout = 15 * 60 * 1000
    xhr.send(JSON.stringify(providerConfig.buildBody(messages)))
  })
}

