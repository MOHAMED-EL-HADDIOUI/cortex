import { useState, useRef, useEffect } from "react"
import { Bot, CheckCircle2, ChevronRight, Circle, Loader2, Play, Search, FileText, Globe } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useCortexStore } from "@/stores/cortex-store"
import { streamChat } from "@/lib/llm-client"
import { webSearch } from "@/lib/web-search"
import { writeFile } from "@/commands/fs"

interface AgentTask {
  id: string
  description: string
  status: "pending" | "running" | "success" | "error"
  result?: string
}

export function ResearchAgent() {
  const project = useCortexStore(s => s.project)
  const llmConfig = useCortexStore(s => s.llmConfig)
  const searchApiConfig = useCortexStore(s => s.searchApiConfig)
  const setSelectedFile = useCortexStore(s => s.setSelectedFile)
  const setActiveView = useCortexStore(s => s.setActiveView)

  const [topic, setTopic] = useState("")
  const [isRunning, setIsRunning] = useState(false)
  const [tasks, setTasks] = useState<AgentTask[]>([])
  const [finalReport, setFinalReport] = useState("")
  const abortController = useRef<AbortController | null>(null)

  const stopAgent = () => {
    if (abortController.current) {
      abortController.current.abort()
      setIsRunning(false)
    }
  }

  const runAgent = async () => {
    if (!topic.trim() || !project) return
    setIsRunning(true)
    setFinalReport("")
    abortController.current = new AbortController()
    const signal = abortController.current.signal

    try {
      // Step 1: Generate Research Plan
      setTasks([{ id: "plan", description: "Generating research plan", status: "running" }])
      let planText = ""
      await streamChat(llmConfig, [
        { role: "system", content: "You are an expert research agent. Given a topic, output exactly 3 specific search queries to research the topic thoroughly. Return ONLY the queries, one per line." },
        { role: "user", content: `Topic: ${topic}` }
      ], {
        onToken: t => planText += t,
        onDone: () => {},
        onError: () => {}
      }, signal)

      const queries = planText.split("\n").map(q => q.replace(/^\d+\.\s*/, "").trim()).filter(Boolean).slice(0, 3)
      
      const newTasks = queries.map((q, i) => ({ id: `search_${i}`, description: `Search: ${q}`, status: "pending" as const }))
      setTasks(prev => [
        { ...prev[0], status: "success", result: queries.join(", ") },
        ...newTasks,
        { id: "synthesize", description: "Synthesizing final report", status: "pending" }
      ])

      // Step 2: Execute Searches
      const allResults: string[] = []
      for (let i = 0; i < queries.length; i++) {
        if (signal.aborted) throw new Error("Aborted")
        setTasks(prev => prev.map(t => t.id === `search_${i}` ? { ...t, status: "running" } : t))
        
        try {
          const results = await webSearch(queries[i], searchApiConfig)
          const context = results.slice(0, 3).map(r => `Source: ${r.url}\n${r.content}`).join("\n\n")
          allResults.push(`### Query: ${queries[i]}\n\n${context}`)
          setTasks(prev => prev.map(t => t.id === `search_${i}` ? { ...t, status: "success" } : t))
        } catch (err: any) {
          allResults.push(`### Query: ${queries[i]}\n\nFailed to fetch: ${err.message}`)
          setTasks(prev => prev.map(t => t.id === `search_${i}` ? { ...t, status: "error", result: err.message } : t))
        }
      }

      // Step 3: Synthesize
      if (signal.aborted) throw new Error("Aborted")
      setTasks(prev => prev.map(t => t.id === "synthesize" ? { ...t, status: "running" } : t))
      
      const fullContext = allResults.join("\n\n---\n\n")
      let reportText = ""
      
      await streamChat(llmConfig, [
        { role: "system", content: "You are an expert analyst. Write a comprehensive, well-structured markdown report synthesizing the following research data. Include citations to the sources provided." },
        { role: "user", content: `Topic: ${topic}\n\nResearch Data:\n${fullContext}` }
      ], {
        onToken: t => {
          reportText += t
          setFinalReport(reportText)
        },
        onDone: () => {},
        onError: () => {}
      }, signal)

      setTasks(prev => prev.map(t => t.id === "synthesize" ? { ...t, status: "success" } : t))
      
      // Auto-save to project
      if (!signal.aborted) {
        const filename = `Research_${topic.replace(/[^a-z0-9]/gi, '_').slice(0, 20)}.md`
        const filepath = `${project.path}/cortex/${filename}`
        await writeFile(filepath, `# ${topic}\n\n${reportText}`)
        setTasks(prev => [...prev, { id: "save", description: `Saved to ${filename}`, status: "success" }])
      }

    } catch (err: any) {
      if (err.message !== "Aborted") {
        setTasks(prev => [...prev, { id: "error", description: `Fatal error: ${err.message}`, status: "error" }])
      }
    } finally {
      setIsRunning(false)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-4 py-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Bot className="h-5 w-5 text-primary" />
          Autonomous Research Agent
        </h2>
        <p className="text-xs text-muted-foreground mt-1">Multi-step agent workflow for deep deep-dives</p>
      </div>

      <div className="p-4 border-b bg-muted/10">
        <div className="flex gap-2">
          <Input 
            placeholder="What should I research? (e.g. 'Advances in solid state batteries 2024')" 
            value={topic}
            onChange={e => setTopic(e.target.value)}
            disabled={isRunning}
            onKeyDown={e => e.key === "Enter" && !isRunning && runAgent()}
          />
          {isRunning ? (
            <Button variant="destructive" onClick={stopAgent} className="shrink-0 gap-1">
              <Loader2 className="h-4 w-4 animate-spin" />
              Stop
            </Button>
          ) : (
            <Button onClick={runAgent} disabled={!topic.trim()} className="shrink-0 gap-1">
              <Play className="h-4 w-4" />
              Start Agent
            </Button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 flex flex-col md:flex-row gap-6">
        {/* Task List */}
        <div className="w-full md:w-1/3 space-y-2">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <Globe className="h-4 w-4" />
            Execution Plan
          </h3>
          {tasks.length === 0 && !isRunning && (
            <p className="text-xs text-muted-foreground italic">Enter a topic to generate an execution plan.</p>
          )}
          {tasks.map(t => (
            <div key={t.id} className="flex items-start gap-2 bg-muted/20 p-2.5 rounded-lg border">
              {t.status === "pending" && <Circle className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />}
              {t.status === "running" && <Loader2 className="h-4 w-4 text-primary animate-spin shrink-0 mt-0.5" />}
              {t.status === "success" && <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />}
              {t.status === "error" && <Circle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />}
              <div className="flex-1 min-w-0">
                <p className={`text-sm ${t.status === "pending" ? "text-muted-foreground" : "text-foreground"}`}>
                  {t.description}
                </p>
                {t.result && <p className="text-[10px] text-muted-foreground truncate mt-1">{t.result}</p>}
              </div>
            </div>
          ))}
        </div>

        {/* Output */}
        <div className="w-full md:w-2/3 flex flex-col">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Synthesized Report
          </h3>
          <div className="flex-1 bg-muted/10 border rounded-xl p-4 overflow-y-auto relative">
            {!finalReport && !isRunning && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground opacity-50">
                <Bot className="h-12 w-12 mb-2" />
                <p className="text-sm">Waiting for agent to compile report...</p>
              </div>
            )}
            <div className="prose prose-sm prose-invert max-w-none whitespace-pre-wrap">
              {finalReport}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
