import { useState, useCallback, useRef, useEffect } from "react"
import { Send, Loader2, SplitSquareHorizontal, Bot, Copy, ArrowRightLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useCortexStore } from "@/stores/cortex-store"
import { streamChat, type ChatMessage } from "@/lib/llm-client"
import { countMessageTokens } from "@/lib/token-counter"

interface ModelResponse {
  provider: string
  model: string
  content: string
  loading: boolean
  error?: string
  tokens: number
  timeMs: number
}

const AVAILABLE_MODELS = [
  { provider: "openai", model: "gpt-4o", label: "GPT-4o" },
  { provider: "openai", model: "gpt-4o-mini", label: "GPT-4o-Mini" },
  { provider: "anthropic", model: "claude-sonnet-4-5-20250514", label: "Claude 3.5 Sonnet" },
  { provider: "anthropic", model: "claude-haiku-4-5-20251001", label: "Claude 3.5 Haiku" },
  { provider: "google", model: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
  { provider: "google", model: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
  { provider: "opencode", model: "minimax-m2.5-free", label: "Zen Opencode" },
]

export function MultiModelChat() {
  const llmConfig = useCortexStore((s) => s.llmConfig)
  const [modelA, setModelA] = useState(AVAILABLE_MODELS[0])
  const [modelB, setModelB] = useState(AVAILABLE_MODELS[2])
  
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState("")
  
  const [responseA, setResponseA] = useState<ModelResponse | null>(null)
  const [responseB, setResponseB] = useState<ModelResponse | null>(null)
  
  const [isProcessing, setIsProcessing] = useState(false)
  const abortControllers = useRef<{ a: AbortController | null; b: AbortController | null }>({ a: null, b: null })

  const handleSend = useCallback(async () => {
    if (!input.trim() || !llmConfig.apiKey) return
    
    const userMsg: ChatMessage = { role: "user", content: input }
    const newMessages = [...messages, userMsg]
    setMessages(newMessages)
    setInput("")
    setIsProcessing(true)

    setResponseA({ provider: modelA.provider, model: modelA.model, content: "", loading: true, tokens: 0, timeMs: 0 })
    setResponseB({ provider: modelB.provider, model: modelB.model, content: "", loading: true, tokens: 0, timeMs: 0 })

    abortControllers.current.a = new AbortController()
    abortControllers.current.b = new AbortController()

    const startA = Date.now()
    const startB = Date.now()

    // Stream Model A
    const promiseA = streamChat(
      { ...llmConfig, provider: modelA.provider as any, model: modelA.model },
      newMessages,
      {
        onToken: (t) => setResponseA(prev => prev ? { ...prev, content: prev.content + t } : null),
        onDone: () => {
          setResponseA(prev => {
            if (!prev) return null
            const tokens = countMessageTokens([{ role: "assistant", content: prev.content }])
            return { ...prev, loading: false, tokens, timeMs: Date.now() - startA }
          })
        },
        onError: (e) => setResponseA(prev => prev ? { ...prev, loading: false, error: e.message } : null)
      },
      abortControllers.current.a.signal
    ).catch(() => {})

    // Stream Model B
    const promiseB = streamChat(
      { ...llmConfig, provider: modelB.provider as any, model: modelB.model },
      newMessages,
      {
        onToken: (t) => setResponseB(prev => prev ? { ...prev, content: prev.content + t } : null),
        onDone: () => {
          setResponseB(prev => {
            if (!prev) return null
            const tokens = countMessageTokens([{ role: "assistant", content: prev.content }])
            return { ...prev, loading: false, tokens, timeMs: Date.now() - startB }
          })
        },
        onError: (e) => setResponseB(prev => prev ? { ...prev, loading: false, error: e.message } : null)
      },
      abortControllers.current.b.signal
    ).catch(() => {})

    await Promise.all([promiseA, promiseB])
    setIsProcessing(false)
    
  }, [input, messages, modelA, modelB, llmConfig])

  // Cleanup abort controllers
  useEffect(() => {
    return () => {
      abortControllers.current.a?.abort()
      abortControllers.current.b?.abort()
    }
  }, [])

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-4 py-3 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <SplitSquareHorizontal className="h-5 w-5 text-primary" />
            Model Arena
          </h2>
          <p className="text-xs text-muted-foreground mt-1">Compare LLM responses side-by-side</p>
        </div>
      </div>

      {/* Model Selectors */}
      <div className="grid grid-cols-2 gap-px bg-border border-b">
        <div className="bg-background p-3 flex flex-col gap-2">
          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Model A</label>
          <select 
            className="bg-muted/50 border rounded-md p-1.5 text-sm outline-none focus:ring-1 focus:ring-primary"
            value={modelA.model}
            onChange={e => setModelA(AVAILABLE_MODELS.find(m => m.model === e.target.value) || AVAILABLE_MODELS[0])}
            disabled={isProcessing}
          >
            {AVAILABLE_MODELS.map(m => <option key={m.model} value={m.model}>{m.label}</option>)}
          </select>
        </div>
        <div className="bg-background p-3 flex flex-col gap-2">
          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Model B</label>
          <select 
            className="bg-muted/50 border rounded-md p-1.5 text-sm outline-none focus:ring-1 focus:ring-primary"
            value={modelB.model}
            onChange={e => setModelB(AVAILABLE_MODELS.find(m => m.model === e.target.value) || AVAILABLE_MODELS[2])}
            disabled={isProcessing}
          >
            {AVAILABLE_MODELS.map(m => <option key={m.model} value={m.model}>{m.label}</option>)}
          </select>
        </div>
      </div>

      {/* Results Arena */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {messages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground p-8 text-center">
            <ArrowRightLeft className="h-12 w-12 mb-4 opacity-20" />
            <h3 className="text-lg font-medium">Head-to-Head Comparison</h3>
            <p className="text-sm mt-2 max-w-md">
              Ask a question to test how {modelA.label} and {modelB.label} compare in reasoning, speed, and formatting.
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 space-y-6">
            {messages.map((m, i) => (
              <div key={i} className="bg-muted/30 rounded-xl p-4 border max-w-3xl mx-auto">
                <span className="text-xs font-bold text-primary uppercase mb-2 block">You</span>
                <p className="text-sm whitespace-pre-wrap">{m.content}</p>
              </div>
            ))}

            {(responseA || responseB) && (
              <div className="grid grid-cols-2 gap-4 h-full">
                {/* Response A */}
                <div className="border rounded-xl bg-card flex flex-col overflow-hidden">
                  <div className="bg-muted/30 px-3 py-2 border-b flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Bot className="h-4 w-4 text-primary" />
                      <span className="text-sm font-medium">{modelA.label}</span>
                    </div>
                    {responseA?.loading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
                  </div>
                  <div className="flex-1 p-4 overflow-y-auto prose prose-sm prose-invert max-w-none">
                    {responseA?.error ? (
                      <span className="text-red-400 text-sm">{responseA.error}</span>
                    ) : (
                      <div className="whitespace-pre-wrap text-sm">{responseA?.content}</div>
                    )}
                  </div>
                  {!responseA?.loading && responseA?.timeMs > 0 && (
                    <div className="bg-muted/20 px-3 py-1.5 border-t text-[10px] text-muted-foreground flex justify-between">
                      <span>{(responseA.timeMs / 1000).toFixed(2)}s</span>
                      <span>{responseA.tokens} tokens</span>
                      <span>{((responseA.tokens / responseA.timeMs) * 1000).toFixed(1)} t/s</span>
                    </div>
                  )}
                </div>

                {/* Response B */}
                <div className="border rounded-xl bg-card flex flex-col overflow-hidden">
                  <div className="bg-muted/30 px-3 py-2 border-b flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Bot className="h-4 w-4 text-primary" />
                      <span className="text-sm font-medium">{modelB.label}</span>
                    </div>
                    {responseB?.loading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
                  </div>
                  <div className="flex-1 p-4 overflow-y-auto prose prose-sm prose-invert max-w-none">
                    {responseB?.error ? (
                      <span className="text-red-400 text-sm">{responseB.error}</span>
                    ) : (
                      <div className="whitespace-pre-wrap text-sm">{responseB?.content}</div>
                    )}
                  </div>
                  {!responseB?.loading && responseB?.timeMs > 0 && (
                    <div className="bg-muted/20 px-3 py-1.5 border-t text-[10px] text-muted-foreground flex justify-between">
                      <span>{(responseB.timeMs / 1000).toFixed(2)}s</span>
                      <span>{responseB.tokens} tokens</span>
                      <span>{((responseB.tokens / responseB.timeMs) * 1000).toFixed(1)} t/s</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Input */}
      <div className="p-4 border-t bg-background">
        <div className="relative max-w-4xl mx-auto">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault()
                handleSend()
              }
            }}
            placeholder="Send a message to both models... (Shift+Enter for new line)"
            className="w-full bg-muted/30 border rounded-xl pl-4 pr-12 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary min-h-[52px] max-h-32 resize-none"
            rows={1}
            disabled={isProcessing}
          />
          <Button
            size="icon"
            onClick={handleSend}
            disabled={!input.trim() || isProcessing}
            className="absolute right-2 bottom-2 h-8 w-8 rounded-lg"
          >
            {isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </div>
      </div>
    </div>
  )
}
