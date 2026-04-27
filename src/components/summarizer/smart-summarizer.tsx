import { useState, useMemo, useCallback } from "react"
import { FileText, Sparkles, Loader2, Copy, ChevronDown, ChevronUp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useCortexStore } from "@/stores/cortex-store"
import { streamChat } from "@/lib/llm-client"

interface Summary {
  id: string
  fileName: string
  filePath: string
  summary: string
  keyTakeaways: string[]
  entities: string[]
  generatedAt: number
  tokenCount: number
}

export function SmartSummarizer() {
  const project = useCortexStore((s) => s.project)
  const fileTree = useCortexStore((s) => s.fileTree)
  const llmConfig = useCortexStore((s) => s.llmConfig)
  const selectedFile = useCortexStore((s) => s.selectedFile)
  const fileContent = useCortexStore((s) => s.fileContent)

  const [summaries, setSummaries] = useState<Summary[]>([])
  const [loading, setLoading] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const summarizableFiles = useMemo(() => {
    return fileTree.filter(f =>
      f.name?.endsWith(".md") || f.name?.endsWith(".txt") || f.name?.endsWith(".json")
    )
  }, [fileTree])

  const handleSummarize = useCallback(async () => {
    if (!selectedFile || !fileContent || !llmConfig.model) {
      setError("Please select a file and configure your LLM provider first.")
      return
    }

    setLoading(true)
    setError(null)

    const truncatedContent = fileContent.slice(0, 8000)

    const prompt = `Analyze the following document and provide:

1. **Summary** (2-3 paragraphs)
2. **Key Takeaways** (bullet points, 3-5 items)
3. **Named Entities** (people, organizations, concepts, technologies mentioned)

Format your response exactly as:
SUMMARY:
[your summary here]

KEY_TAKEAWAYS:
- [takeaway 1]
- [takeaway 2]
- [takeaway 3]

ENTITIES:
- [entity 1]
- [entity 2]

Document:
---
${truncatedContent}
---`

    let fullResponse = ""

    try {
      await streamChat(
        llmConfig,
        [{ role: "user", content: prompt }],
        {
          onToken: (token) => { fullResponse += token },
          onDone: () => {
            // Parse the response
            const summaryMatch = fullResponse.match(/SUMMARY:\s*([\s\S]*?)(?=KEY_TAKEAWAYS:|$)/i)
            const takeawaysMatch = fullResponse.match(/KEY_TAKEAWAYS:\s*([\s\S]*?)(?=ENTITIES:|$)/i)
            const entitiesMatch = fullResponse.match(/ENTITIES:\s*([\s\S]*?)$/i)

            const summary: Summary = {
              id: crypto.randomUUID(),
              fileName: selectedFile.split(/[/\\]/).pop() || selectedFile,
              filePath: selectedFile,
              summary: summaryMatch?.[1]?.trim() || fullResponse,
              keyTakeaways: (takeawaysMatch?.[1]?.match(/^- .+/gm) || []).map(l => l.replace(/^- /, "")),
              entities: (entitiesMatch?.[1]?.match(/^- .+/gm) || []).map(l => l.replace(/^- /, "")),
              generatedAt: Date.now(),
              tokenCount: Math.ceil(fullResponse.length / 4),
            }

            setSummaries(prev => [summary, ...prev])
            setExpandedId(summary.id)
            setLoading(false)
          },
          onError: (err) => {
            setError(err.message)
            setLoading(false)
          },
        }
      )
    } catch (err: any) {
      setError(err.message || "Failed to generate summary")
      setLoading(false)
    }
  }, [selectedFile, fileContent, llmConfig])

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text)
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-4 py-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" />
          Smart Summarizer
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          AI-powered document summarization with entity extraction
        </p>
      </div>

      {/* Current file */}
      <div className="p-4 border-b bg-muted/20">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="h-4 w-4 text-muted-foreground flex-shrink-0" />
            <span className="text-sm truncate">
              {selectedFile ? selectedFile.split(/[/\\]/).pop() : "No file selected"}
            </span>
          </div>
          <Button
            size="sm"
            className="gap-1"
            onClick={handleSummarize}
            disabled={loading || !selectedFile || !fileContent}
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {loading ? "Summarizing..." : "Summarize"}
          </Button>
        </div>
        {!selectedFile && (
          <p className="text-xs text-muted-foreground mt-2">
            Select a file from the Sources panel to summarize it
          </p>
        )}
        {error && (
          <p className="text-xs text-red-400 mt-2">{error}</p>
        )}
      </div>

      {/* Summaries */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {summaries.length === 0 && !loading && (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <Sparkles className="h-12 w-12 mb-3 opacity-30" />
            <p className="text-sm">No summaries yet</p>
            <p className="text-xs mt-1">Select a file and click Summarize</p>
          </div>
        )}

        {summaries.map(s => (
          <div key={s.id} className="bg-muted/20 border rounded-xl overflow-hidden">
            <button
              className="w-full p-3 flex items-center gap-3 text-left hover:bg-muted/30 transition-colors"
              onClick={() => setExpandedId(expandedId === s.id ? null : s.id)}
            >
              <FileText className="h-4 w-4 text-primary flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{s.fileName}</p>
                <p className="text-[10px] text-muted-foreground">
                  {new Date(s.generatedAt).toLocaleString()} • {s.tokenCount} tokens
                </p>
              </div>
              {expandedId === s.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {expandedId === s.id && (
              <div className="border-t p-4 space-y-4">
                {/* Summary */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Summary</h4>
                    <button onClick={() => handleCopy(s.summary)} className="p-1 rounded hover:bg-accent">
                      <Copy className="h-3 w-3 text-muted-foreground" />
                    </button>
                  </div>
                  <p className="text-sm leading-relaxed text-foreground/90">{s.summary}</p>
                </div>

                {/* Key Takeaways */}
                {s.keyTakeaways.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Key Takeaways</h4>
                    <ul className="space-y-1">
                      {s.keyTakeaways.map((t, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm">
                          <span className="text-primary mt-1">•</span>
                          <span>{t}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Entities */}
                {s.entities.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Entities</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {s.entities.map((e, i) => (
                        <span key={i} className="bg-primary/10 text-primary text-xs px-2 py-0.5 rounded-full">{e}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
