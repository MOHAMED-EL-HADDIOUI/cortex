import { Tiktoken } from "js-tiktoken/lite"
import cl100k_base from "js-tiktoken/ranks/cl100k_base"

// Token counting for different providers
export interface TokenCount {
  tokens: number
  estimatedCost: number
  provider: string
  model: string
}

// Pricing per 1M tokens (input/output) - updated as of 2024
const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  // OpenAI
  "gpt-4o": { input: 2.5, output: 10 },
  "gpt-4o-mini": { input: 0.15, output: 0.6 },
  "gpt-4-turbo": { input: 10, output: 30 },
  "gpt-3.5-turbo": { input: 0.5, output: 1.5 },

  // Anthropic
  "claude-sonnet-4-5-20250514": { input: 3, output: 15 },
  "claude-opus-4-5-20250514": { input: 15, output: 75 },
  "claude-haiku-4-5-20251001": { input: 0.8, output: 4 },

  // Google
  "gemini-2.5-pro": { input: 1.25, output: 5 },
  "gemini-2.5-flash": { input: 0.075, output: 0.3 },

  // Default fallback
  "default": { input: 1, output: 3 },
}

let tiktoken: Tiktoken | null = null

function getTiktoken(): Tiktoken {
  if (!tiktoken) {
    tiktoken = new Tiktoken(cl100k_base)
  }
  return tiktoken
}

/**
 * Count tokens in text using tiktoken (OpenAI's tokenizer)
 * Works reasonably well for most models as an approximation
 */
export function countTokens(text: string): number {
  try {
    const encoder = getTiktoken()
    const tokens = encoder.encode(text)
    return tokens.length
  } catch (error) {
    // Fallback: rough approximation (1 token ≈ 4 characters)
    return Math.ceil(text.length / 4)
  }
}

/**
 * Count tokens in an array of messages
 */
export function countMessageTokens(messages: Array<{ role: string; content: string }>): number {
  let total = 0
  for (const msg of messages) {
    // Add tokens for message formatting overhead (role, delimiters, etc.)
    total += 4 // Approximate overhead per message
    total += countTokens(msg.content)
  }
  return total
}

/**
 * Estimate cost for a given token count
 */
export function estimateCost(
  inputTokens: number,
  outputTokens: number,
  provider: string,
  model: string,
): number {
  const pricing = MODEL_PRICING[model] || MODEL_PRICING["default"]

  const inputCost = (inputTokens / 1_000_000) * pricing.input
  const outputCost = (outputTokens / 1_000_000) * pricing.output

  return inputCost + outputCost
}

/**
 * Get token count and cost estimate for messages
 */
export function analyzeTokenUsage(
  messages: Array<{ role: string; content: string }>,
  provider: string,
  model: string,
  estimatedOutputTokens: number = 1000,
): TokenCount {
  const inputTokens = countMessageTokens(messages)
  const cost = estimateCost(inputTokens, estimatedOutputTokens, provider, model)

  return {
    tokens: inputTokens,
    estimatedCost: cost,
    provider,
    model,
  }
}

/**
 * Format cost as currency
 */
export function formatCost(cost: number): string {
  if (cost < 0.01) {
    return `$${(cost * 100).toFixed(3)}¢`
  }
  return `$${cost.toFixed(3)}`
}

/**
 * Format token count with K/M suffix
 */
export function formatTokens(tokens: number): string {
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(2)}M`
  }
  if (tokens >= 1_000) {
    return `${(tokens / 1_000).toFixed(1)}K`
  }
  return tokens.toString()
}

/**
 * Check if token count exceeds model's context window
 */
export function exceedsContextWindow(
  tokens: number,
  maxContextSize: number,
): boolean {
  return tokens > maxContextSize
}

/**
 * Truncate text to fit within token budget
 */
export function truncateToTokenBudget(text: string, maxTokens: number): string {
  const tokens = countTokens(text)
  if (tokens <= maxTokens) {
    return text
  }

  // Rough approximation: remove characters proportionally
  const ratio = maxTokens / tokens
  const targetLength = Math.floor(text.length * ratio * 0.95) // 5% safety margin

  return text.slice(0, targetLength) + "\n\n[...truncated to fit token budget...]"
}
