/**
 * OpenCode API Wrapper
 * 
 * Browser-compatible wrapper for the OpenCode local proxy providing:
 * - OpenAI-compatible chat completions via /v1/chat/completions
 * - Model listing via /v1/models
 * - Token tracking
 * - Usage analytics
 * 
 * Designed to work with `opencode serve` running on http://127.0.0.1:4096
 * Uses window.fetch (browser-native) to avoid Tauri reqwest decoding issues.
 */

interface SessionData {
  id: string;
  title: string;
  createdAt: number;
  messages: Array<{ role: string; content: string }>;
  tokenUsage: { input: number; output: number };
}

interface UsageStats {
  input: number;
  output: number;
  requests: number;
}

class OpenCodeAPI {
  baseUrl: string;
  sessions: Map<string, SessionData>;
  usageStats: Map<string, UsageStats>;

  constructor(baseUrl: string = "http://127.0.0.1:4096") {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.sessions = new Map();
    this.usageStats = new Map();
  }

  private getHeaders(): Record<string, string> {
    return {
      "Content-Type": "application/json",
      "Accept": "text/event-stream",
      "Accept-Encoding": "identity",
    };
  }

  // ─── Session Management (local-only, in-memory) ──────────────────────────

  createSession(title = "bridge-session"): string {
    const sessionId = crypto.randomUUID();
    this.sessions.set(sessionId, {
      id: sessionId,
      title,
      createdAt: Date.now(),
      messages: [],
      tokenUsage: { input: 0, output: 0 },
    });
    return sessionId;
  }

  getSession(sessionId: string): SessionData | undefined {
    return this.sessions.get(sessionId);
  }

  deleteSession(sessionId: string): boolean {
    return this.sessions.delete(sessionId);
  }

  // ─── Message Handling (OpenAI-compatible) ─────────────────────────────────

  async sendMessage(sessionId: string, message: string, options: any = {}) {
    const {
      model = "minimax-m2.5-free",
      temperature = 0.7,
      maxTokens = 4096,
    } = options;

    const session = this.sessions.get(sessionId);
    if (session) {
      session.messages.push({ role: "user", content: message });
    }

    const startTime = Date.now();

    const response = await window.fetch(`${this.baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({
        model: typeof model === "object" ? model.modelID : model,
        messages: [{ role: "user", content: message }],
        temperature,
        max_tokens: maxTokens,
        stream: false,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenCode API error ${response.status}: ${errorText}`);
    }

    const result = await response.json();
    const duration = Date.now() - startTime;
    const responseText = result.choices?.[0]?.message?.content || "";

    // Track usage
    const inputTokens = result.usage?.prompt_tokens || Math.ceil(message.length / 4);
    const outputTokens = result.usage?.completion_tokens || Math.ceil(responseText.length / 4);
    this.trackUsage(sessionId, inputTokens, outputTokens);

    if (session) {
      session.messages.push({ role: "assistant", content: responseText });
    }

    return {
      success: true,
      sessionId,
      response: responseText,
      usage: {
        inputTokens,
        outputTokens,
        totalTokens: inputTokens + outputTokens,
      },
      duration,
      model,
    };
  }

  async sendStreamingMessage(
    sessionId: string,
    message: string,
    onChunk?: (text: string) => void,
    options: any = {},
  ) {
    const {
      model = "minimax-m2.5-free",
      temperature = 0.7,
      maxTokens = 4096,
    } = options;

    const session = this.sessions.get(sessionId);
    if (session) {
      session.messages.push({ role: "user", content: message });
    }

    const startTime = Date.now();
    let fullResponse = "";

    const response = await window.fetch(`${this.baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({
        model: typeof model === "object" ? model.modelID : model,
        messages: [{ role: "user", content: message }],
        temperature,
        max_tokens: maxTokens,
        stream: true,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OpenCode API error ${response.status}: ${errorText}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error("No readable stream available");
    }

    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith("data: ")) continue;
        const data = trimmed.slice(6);
        if (data === "[DONE]") continue;

        try {
          const parsed = JSON.parse(data);
          const content = parsed.choices?.[0]?.delta?.content;
          if (content) {
            fullResponse += content;
            if (onChunk) {
              onChunk(content);
            }
          }
        } catch {
          // Skip malformed JSON chunks
        }
      }
    }

    const duration = Date.now() - startTime;
    const inputTokens = Math.ceil(message.length / 4);
    const outputTokens = Math.ceil(fullResponse.length / 4);
    this.trackUsage(sessionId, inputTokens, outputTokens);

    if (session) {
      session.messages.push({ role: "assistant", content: fullResponse });
    }

    return {
      success: true,
      sessionId,
      response: fullResponse,
      usage: {
        inputTokens,
        outputTokens,
        totalTokens: inputTokens + outputTokens,
      },
      duration,
    };
  }

  // ─── Model Information ────────────────────────────────────────────────────

  async listModels() {
    const response = await window.fetch(`${this.baseUrl}/v1/models`, {
      headers: this.getHeaders(),
    });

    if (!response.ok) {
      throw new Error(`Failed to list models: ${response.status}`);
    }

    const result = await response.json();
    return result.data || [];
  }

  // ─── Usage Tracking ───────────────────────────────────────────────────────

  trackUsage(sessionId: string, inputTokens: number, outputTokens: number) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.tokenUsage.input += inputTokens;
      session.tokenUsage.output += outputTokens;
    }

    const date = new Date().toISOString().slice(0, 10);
    if (!this.usageStats.has(date)) {
      this.usageStats.set(date, { input: 0, output: 0, requests: 0 });
    }
    const stats = this.usageStats.get(date)!;
    stats.input += inputTokens;
    stats.output += outputTokens;
    stats.requests += 1;
  }

  getUsageStats(sessionId: string | null = null) {
    if (sessionId) {
      const session = this.sessions.get(sessionId);
      return session ? session.tokenUsage : null;
    }

    return {
      sessions: Array.from(this.sessions.entries()).map(([id, data]) => ({
        id,
        title: data.title,
        tokenUsage: data.tokenUsage,
        messageCount: data.messages.length,
      })),
      daily: Array.from(this.usageStats.entries()).map(([date, stats]) => ({
        date,
        ...stats,
      })),
    };
  }

  // ─── Cleanup ──────────────────────────────────────────────────────────────

  cleanup() {
    this.sessions.clear();
    console.log("✅ OpenCode API cleanup complete");
  }
}

// Factory function (matches the API surface the rest of Cortex expects)
export function createOpenCodeAPI(baseUrl = "http://127.0.0.1:4096") {
  return new OpenCodeAPI(baseUrl);
}

export { OpenCodeAPI };
export default OpenCodeAPI;
