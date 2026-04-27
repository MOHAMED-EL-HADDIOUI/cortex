import { useState, useCallback } from "react"
import { Scale, Loader2, Copy, FileText, ArrowLeftRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useCortexStore } from "@/stores/cortex-store"
import { streamChat } from "@/lib/llm-client"

interface ComparisonResult {
  id: string
  docA: string
  docB: string
  analysis: string
  generatedAt: number
}

export function ComparativeAnalysis() {
  const llmConfig = useCortexStore((s) => s.llmConfig)
  const [docA, setDocA] = useState("")
  const [docB, setDocB] = useState("")
  const [docALabel, setDocALabel] = useState("Document A")
  const [docBLabel, setDocBLabel] = useState("Document B")
  const [results, setResults] = useState<ComparisonResult[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleCompare = useCallback(async () => {
    if (!docA.trim() || !docB.trim()) {
      setError("Please provide both documents to compare.")
      return
    }
    if (!llmConfig.model) {
      setError("Please configure your LLM provider first.")
      return
    }

    setLoading(true)
    setError(null)

    const prompt = `Compare and contrast the following two documents/texts. Provide a structured analysis including:

## Similarities
List the key similarities between both documents.

## Key Differences
Highlight the major differences.

## Strengths & Weaknesses
For each document, identify its strengths and weaknesses.

## Synthesis
Provide a synthesized conclusion drawing from both documents.

## Recommendation
Based on the analysis, provide your recommendation.

---
**${docALabel}:**
${docA.slice(0, 4000)}

---
**${docBLabel}:**
${docB.slice(0, 4000)}
---`

    let fullResponse = ""

    try {
      await streamChat(
        llmConfig,
        [{ role: "user", content: prompt }],
        {
          onToken: (token) => { fullResponse += token },
          onDone: () => {
            const result: ComparisonResult = {
              id: crypto.randomUUID(),
              docA: docALabel,
              docB: docBLabel,
              analysis: fullResponse,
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
      setError(err.message || "Failed to compare documents")
      setLoading(false)
    }
  }, [docA, docB, docALabel, docBLabel, llmConfig])

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-4 py-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Scale className="h-5 w-5 text-primary" />
          Comparative Analysis
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          AI-powered comparison of two documents or texts
        </p>
      </div>

      <div className="p-4 space-y-4 border-b">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <input
              className="text-sm font-medium mb-2 bg-transparent border-b border-dashed focus:outline-none focus:border-primary w-full"
              value={docALabel}
              onChange={e => setDocALabel(e.target.value)}
              placeholder="Document A label"
            />
            <textarea
              className="w-full h-32 bg-background border rounded-lg p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Paste first document content here..."
              value={docA}
              onChange={e => setDocA(e.target.value)}
            />
            <span className="text-[10px] text-muted-foreground">{docA.length} chars</span>
          </div>
          <div>
            <input
              className="text-sm font-medium mb-2 bg-transparent border-b border-dashed focus:outline-none focus:border-primary w-full"
              value={docBLabel}
              onChange={e => setDocBLabel(e.target.value)}
              placeholder="Document B label"
            />
            <textarea
              className="w-full h-32 bg-background border rounded-lg p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Paste second document content here..."
              value={docB}
              onChange={e => setDocB(e.target.value)}
            />
            <span className="text-[10px] text-muted-foreground">{docB.length} chars</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button className="gap-2" onClick={handleCompare} disabled={loading || !docA.trim() || !docB.trim()}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowLeftRight className="h-4 w-4" />}
            {loading ? "Comparing..." : "Compare Documents"}
          </Button>
          {error && <span className="text-xs text-red-400">{error}</span>}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {results.length === 0 && !loading && (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <Scale className="h-12 w-12 mb-3 opacity-30" />
            <p className="text-sm">No comparisons yet</p>
            <p className="text-xs mt-1">Paste two documents above and click Compare</p>
          </div>
        )}

        {results.map(r => (
          <div key={r.id} className="bg-muted/20 border rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-sm">
                <FileText className="h-4 w-4 text-primary" />
                <span className="font-medium">{r.docA}</span>
                <ArrowLeftRight className="h-3 w-3 text-muted-foreground" />
                <span className="font-medium">{r.docB}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-muted-foreground">
                  {new Date(r.generatedAt).toLocaleString()}
                </span>
                <button onClick={() => navigator.clipboard.writeText(r.analysis)} className="p-1 rounded hover:bg-accent">
                  <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
              </div>
            </div>
            <div className="prose prose-sm prose-invert max-w-none text-sm leading-relaxed whitespace-pre-wrap">
              {r.analysis}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
