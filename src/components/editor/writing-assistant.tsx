import { useState, useCallback } from "react"
import { Wand2, Loader2, Copy, Check, Type, FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useCortexStore } from "@/stores/cortex-store"
import { streamChat } from "@/lib/llm-client"

type AssistantMode = "improve" | "expand" | "summarize" | "tone_prof" | "tone_casual" | "fix_grammar"

export function WritingAssistant() {
  const llmConfig = useCortexStore((s) => s.llmConfig)
  const [inputText, setInputText] = useState("")
  const [outputText, setOutputText] = useState("")
  const [loading, setLoading] = useState(false)
  const [activeMode, setActiveMode] = useState<AssistantMode | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const handleProcess = useCallback(async (mode: AssistantMode) => {
    if (!inputText.trim()) return
    if (!llmConfig.model) {
      setError("Please configure your LLM provider first.")
      return
    }

    setLoading(true)
    setError(null)
    setActiveMode(mode)
    setOutputText("")

    let systemPrompt = ""
    switch (mode) {
      case "improve":
        systemPrompt = "You are an expert editor. Improve the following text for clarity, flow, and impact while maintaining the original meaning. Only output the improved text."
        break
      case "expand":
        systemPrompt = "You are an expert writer. Expand on the following text, adding relevant details, examples, and depth. Only output the expanded text."
        break
      case "summarize":
        systemPrompt = "You are an expert summarizer. Provide a concise, clear summary of the following text. Only output the summary."
        break
      case "tone_prof":
        systemPrompt = "Rewrite the following text to sound highly professional, formal, and corporate. Only output the rewritten text."
        break
      case "tone_casual":
        systemPrompt = "Rewrite the following text to sound casual, friendly, and approachable. Only output the rewritten text."
        break
      case "fix_grammar":
        systemPrompt = "Fix all grammar, spelling, and punctuation errors in the following text. Make no other changes to style or tone. Only output the corrected text."
        break
    }

    let result = ""
    try {
      await streamChat(
        llmConfig,
        [
          { role: "system", content: systemPrompt },
          { role: "user", content: inputText }
        ],
        {
          onToken: (token) => {
            result += token
            setOutputText(result)
          },
          onDone: () => setLoading(false),
          onError: (err) => {
            setError(err.message)
            setLoading(false)
          },
        }
      )
    } catch (err: any) {
      setError(err.message || "Failed to process text")
      setLoading(false)
    }
  }, [inputText, llmConfig])

  const copyToClipboard = () => {
    navigator.clipboard.writeText(outputText)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const modes: { id: AssistantMode; label: string; desc: string }[] = [
    { id: "improve", label: "Improve", desc: "Enhance clarity & flow" },
    { id: "expand", label: "Expand", desc: "Add more detail" },
    { id: "summarize", label: "Summarize", desc: "Make it concise" },
    { id: "fix_grammar", label: "Fix Grammar", desc: "Correct errors" },
    { id: "tone_prof", label: "Professional", desc: "Formal tone" },
    { id: "tone_casual", label: "Casual", desc: "Friendly tone" },
  ]

  return (
    <div className="flex flex-col h-full">
      <div className="border-b px-4 py-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Wand2 className="h-5 w-5 text-primary" />
          AI Writing Assistant
        </h2>
        <p className="text-xs text-muted-foreground mt-1">Refine, expand, and perfect your text</p>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Input */}
        <div className="space-y-2">
          <label className="text-sm font-medium flex items-center gap-2">
            <Type className="h-4 w-4 text-muted-foreground" />
            Original Text
          </label>
          <textarea
            className="w-full h-40 bg-background border rounded-lg p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder="Type or paste your text here..."
            value={inputText}
            onChange={e => setInputText(e.target.value)}
          />
          <div className="flex justify-between items-center text-[10px] text-muted-foreground">
            <span>{inputText.length} characters</span>
            <span>{inputText.split(/\s+/).filter(Boolean).length} words</span>
          </div>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 py-2">
          {modes.map(m => (
            <button
              key={m.id}
              onClick={() => handleProcess(m.id)}
              disabled={loading || !inputText.trim()}
              className={`flex flex-col items-start p-2.5 rounded-lg border text-left transition-colors ${
                activeMode === m.id && loading 
                ? "border-primary bg-primary/10" 
                : "hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
              }`}
            >
              <span className="text-sm font-medium flex items-center gap-1.5">
                {activeMode === m.id && loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3 text-primary" />}
                {m.label}
              </span>
              <span className="text-[10px] text-muted-foreground mt-1">{m.desc}</span>
            </button>
          ))}
        </div>
        {error && <p className="text-xs text-red-400">{error}</p>}

        {/* Output */}
        {(outputText || loading) && (
          <div className="space-y-2 pt-4 border-t">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                Result
              </label>
              {outputText && !loading && (
                <Button variant="outline" size="sm" onClick={copyToClipboard} className="h-7 px-2 text-xs gap-1">
                  {copied ? <Check className="h-3.5 w-3.5 text-green-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </Button>
              )}
            </div>
            <div className="bg-muted/20 border rounded-lg p-3 min-h-[160px] relative group">
              {loading && !outputText && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              )}
              <div className="prose prose-sm prose-invert max-w-none text-sm leading-relaxed whitespace-pre-wrap">
                {outputText}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
