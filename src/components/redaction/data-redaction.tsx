import { useState, useCallback } from "react"
import { ShieldAlert, Loader2, FileText, Eye, EyeOff, Copy, AlertTriangle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useCortexStore } from "@/stores/cortex-store"
import { streamChat } from "@/lib/llm-client"

interface RedactionResult {
  id: string
  original: string
  redacted: string
  entities: { text: string; type: string; replacement: string }[]
  generatedAt: number
}

export function DataRedaction() {
  const llmConfig = useCortexStore((s) => s.llmConfig)
  const [inputText, setInputText] = useState("")
  const [results, setResults] = useState<RedactionResult[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showOriginal, setShowOriginal] = useState<Record<string, boolean>>({})

  const handleRedact = useCallback(async () => {
    if (!inputText.trim()) return
    if (!llmConfig.model) {
      setError("Configure LLM provider first.")
      return
    }

    setLoading(true)
    setError(null)

    const prompt = `Analyze the following text for personally identifiable information (PII) and sensitive data. Return:

1. A redacted version where all PII is replaced with placeholders like [NAME], [EMAIL], [PHONE], [ADDRESS], [SSN], [CREDIT_CARD], [DATE_OF_BIRTH], [COMPANY], [IP_ADDRESS]
2. A list of all detected entities

Format your response exactly as:
REDACTED:
[the full text with PII replaced]

ENTITIES:
- "[original text]" -> [TYPE] -> "[replacement]"

Text to redact:
---
${inputText.slice(0, 5000)}
---`

    let fullResponse = ""

    try {
      await streamChat(
        llmConfig,
        [{ role: "user", content: prompt }],
        {
          onToken: (token) => { fullResponse += token },
          onDone: () => {
            const redactedMatch = fullResponse.match(/REDACTED:\s*([\s\S]*?)(?=ENTITIES:|$)/i)
            const entitiesMatch = fullResponse.match(/ENTITIES:\s*([\s\S]*?)$/i)

            const entities: RedactionResult["entities"] = []
            if (entitiesMatch?.[1]) {
              const lines = entitiesMatch[1].match(/^- .+/gm) || []
              for (const line of lines) {
                const match = line.match(/^- "(.+?)"\s*->\s*(\w+)\s*->\s*"(.+?)"/)
                if (match) {
                  entities.push({ text: match[1], type: match[2], replacement: match[3] })
                }
              }
            }

            const result: RedactionResult = {
              id: crypto.randomUUID(),
              original: inputText,
              redacted: redactedMatch?.[1]?.trim() || fullResponse,
              entities,
              generatedAt: Date.now(),
            }

            setResults(prev => [result, ...prev])
            setLoading(false)
          },
          onError: (err) => {
            setError(err.message)
            setLoading(false)
          },
        }
      )
    } catch (err: any) {
      setError(err.message || "Failed to redact")
      setLoading(false)
    }
  }, [inputText, llmConfig])

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-4 py-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-primary" />
          Data Redaction
        </h2>
        <p className="text-xs text-muted-foreground mt-1">AI-powered PII detection and redaction</p>
      </div>

      <div className="p-4 border-b space-y-3">
        <textarea
          className="w-full h-28 bg-background border rounded-lg p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary"
          placeholder="Paste text containing sensitive information to redact..."
          value={inputText}
          onChange={e => setInputText(e.target.value)}
        />
        <div className="flex items-center gap-3">
          <Button className="gap-2" onClick={handleRedact} disabled={loading || !inputText.trim()}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldAlert className="h-4 w-4" />}
            {loading ? "Scanning..." : "Redact PII"}
          </Button>
          {error && <span className="text-xs text-red-400">{error}</span>}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {results.length === 0 && !loading && (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <ShieldAlert className="h-12 w-12 mb-3 opacity-30" />
            <p className="text-sm">No redactions yet</p>
          </div>
        )}

        {results.map(r => (
          <div key={r.id} className="bg-muted/20 border rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">{new Date(r.generatedAt).toLocaleString()}</span>
              <div className="flex gap-1">
                <button
                  onClick={() => setShowOriginal(p => ({ ...p, [r.id]: !p[r.id] }))}
                  className="p-1.5 rounded hover:bg-accent" title="Toggle original"
                >
                  {showOriginal[r.id] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
                <button onClick={() => navigator.clipboard.writeText(r.redacted)} className="p-1.5 rounded hover:bg-accent" title="Copy redacted">
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="bg-background/50 rounded-lg p-3 border">
              <p className="text-sm whitespace-pre-wrap leading-relaxed">
                {showOriginal[r.id] ? r.original : r.redacted}
              </p>
            </div>

            {r.entities.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-muted-foreground mb-1.5 flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3 text-yellow-400" />
                  {r.entities.length} sensitive items detected
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {r.entities.map((e, i) => (
                    <span key={i} className="bg-red-500/10 text-red-400 text-xs px-2 py-0.5 rounded-full border border-red-500/20">
                      {e.type}: {e.replacement}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
