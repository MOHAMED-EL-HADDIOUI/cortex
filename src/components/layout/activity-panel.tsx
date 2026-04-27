import { useState, useEffect, useRef, useCallback } from "react"
import {
  ChevronUp, ChevronDown, Loader2, CheckCircle2, AlertCircle,
  FileText, Users, Lightbulb, BookOpen, GitMerge, BarChart3, HelpCircle, Layout, Bot, Send, Mic, MicOff
} from "lucide-react"
import { useActivityStore, type ActivityItem } from "@/stores/activity-store"
import { runTaskAgent } from "@/lib/task-agent"
import { useCortexStore } from "@/stores/cortex-store"
import { normalizePath, getFileName } from "@/lib/path-utils"

const FILE_TYPE_ICONS: Record<string, typeof FileText> = {
  sources: BookOpen,
  entities: Users,
  concepts: Lightbulb,
  queries: HelpCircle,
  synthesis: GitMerge,
  comparisons: BarChart3,
}

function getFileTypeInfo(path: string): { icon: typeof FileText; type: string } {
  for (const [dir, icon] of Object.entries(FILE_TYPE_ICONS)) {
    if (path.includes(`/${dir}/`) || path.startsWith(`cortex/${dir}/`)) {
      return { icon, type: dir.charAt(0).toUpperCase() + dir.slice(1, -1) }
    }
  }
  if (path.includes("index.md")) return { icon: Layout, type: "Index" }
  if (path.includes("log.md")) return { icon: FileText, type: "Log" }
  return { icon: FileText, type: "File" }
}

export function ActivityPanel() {
  const items = useActivityStore((s) => s.items)
  const clearDone = useActivityStore((s) => s.clearDone)
  const [expanded, setExpanded] = useState(false)
  const prevRunningRef = useRef(0)

  const runningCount = items.filter((i) => i.status === "running").length

  const [agentInput, setAgentInput] = useState("")
  const [isListening, setIsListening] = useState(false)
  const recognitionRef = useRef<any>(null)

  useEffect(() => {
    // Initialize Web Speech API
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition()
      recognition.continuous = true
      recognition.interimResults = true
      
      recognition.onresult = (event: any) => {
        let currentTranscript = ""
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript
          if (event.results[i].isFinal) {
            setAgentInput((prev) => prev + (prev.endsWith(" ") || prev === "" ? "" : " ") + transcript)
          } else {
            currentTranscript += transcript
          }
        }
      }

      recognition.onerror = (event: any) => {
        console.error("Speech recognition error", event.error)
        setIsListening(false)
      }

      recognition.onend = () => {
        setIsListening(false)
      }

      recognitionRef.current = recognition
    }
  }, [])

  const toggleListening = useCallback(() => {
    if (isListening) {
      recognitionRef.current?.stop()
      setIsListening(false)
    } else {
      recognitionRef.current?.start()
      setIsListening(true)
    }
  }, [isListening])

  // Auto-expand when a new task starts running
  useEffect(() => {
    if (runningCount > 0 && prevRunningRef.current === 0) {
      setExpanded(true)
    }
    prevRunningRef.current = runningCount
  }, [runningCount])

  const handleAgentSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!agentInput.trim()) return
    
    const store = useCortexStore.getState()
    if (!store.project || !store.llmConfig) return

    const id = Date.now().toString()
    useActivityStore.getState().addItem({
      type: "query",
      title: "Autonomous Task",
      detail: "Initializing...",
      status: "running",
      filesWritten: [],
    })
    
    // Run in background without awaiting
    runTaskAgent(id, agentInput, store.project.path, store.llmConfig).catch((err) => {
      useActivityStore.getState().updateItem(id, {
        status: "error",
        detail: `Agent error: ${err.message}`
      })
    })

    setAgentInput("")
    setExpanded(true)
  }

  const latestItem = items[0]

  return (
    <div className="border-t bg-muted/30">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-muted-foreground hover:bg-accent/50"
      >
        {runningCount > 0 ? (
          <Loader2 className="h-3 w-3 animate-spin shrink-0" />
        ) : (
          <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-500" />
        )}
        <span className="flex-1 truncate text-left">
          {runningCount > 0
            ? `Processing: ${latestItem?.title ?? "..."}`
            : `Done: ${latestItem?.title ?? "All tasks complete"}`}
        </span>
        {expanded ? (
          <ChevronDown className="h-3 w-3 shrink-0" />
        ) : (
          <ChevronUp className="h-3 w-3 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="max-h-64 overflow-y-auto border-t flex flex-col">
          {items.map((item) => (
            <ActivityRow key={item.id} item={item} />
          ))}
          {items.some((i) => i.status !== "running") && (
            <button
              onClick={clearDone}
              className="w-full px-3 py-1 text-center text-[10px] text-muted-foreground hover:underline"
            >
              Clear completed
            </button>
          )}
          {items.length === 0 && (
            <div className="px-3 py-4 text-center text-xs text-muted-foreground italic">
              No recent activity.
            </div>
          )}
        </div>
      )}

      {/* Task Agent Input */}
      <form onSubmit={handleAgentSubmit} className="flex items-center gap-2 border-t p-2">
        <Bot className="h-4 w-4 shrink-0 text-primary" />
        <input
          type="text"
          value={agentInput}
          onChange={(e) => setAgentInput(e.target.value)}
          placeholder="Ask Cortex Agent to perform a task..."
          className="flex-1 bg-transparent text-xs outline-none placeholder:text-muted-foreground"
        />
        {recognitionRef.current && (
          <button
            type="button"
            className={`rounded p-1 text-muted-foreground hover:bg-accent/50 hover:text-foreground shrink-0 ${isListening ? "animate-pulse text-destructive" : ""}`}
            onClick={toggleListening}
            title={isListening ? "Stop listening" : "Voice input"}
          >
            {isListening ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
          </button>
        )}
        <button
          type="submit"
          disabled={!agentInput.trim()}
          className="rounded p-1 text-muted-foreground hover:bg-accent/50 hover:text-foreground disabled:opacity-50 shrink-0"
        >
          <Send className="h-3 w-3" />
        </button>
      </form>
    </div>
  )
}

function ActivityRow({ item }: { item: ActivityItem }) {
  const setSelectedFile = useCortexStore((s) => s.setSelectedFile)
  const project = useCortexStore((s) => s.project)

  function handleFileClick(filePath: string) {
    if (!project) return
    const pp = normalizePath(project.path)
    const fullPath = filePath.startsWith("/") ? normalizePath(filePath) : `${pp}/${filePath}`
    setSelectedFile(fullPath)
  }

  return (
    <div className="px-3 py-2 text-xs border-b border-border/50 last:border-b-0">
      <div className="flex items-start gap-2">
        <div className="mt-0.5 shrink-0">
          {item.status === "running" && <Loader2 className="h-3 w-3 animate-spin text-primary" />}
          {item.status === "done" && <CheckCircle2 className="h-3 w-3 text-emerald-500" />}
          {item.status === "error" && <AlertCircle className="h-3 w-3 text-destructive" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-medium">{item.title}</div>
          <div className="text-muted-foreground mt-0.5">{item.detail}</div>
        </div>
      </div>

      {/* File list with types */}
      {item.filesWritten.length > 0 && item.status === "done" && (
        <div className="mt-1.5 ml-5 flex flex-col gap-0.5">
          {item.filesWritten.map((filePath) => {
            const { icon: Icon, type } = getFileTypeInfo(filePath)
            const fileName = getFileName(filePath)
            return (
              <button
                key={filePath}
                type="button"
                onClick={() => handleFileClick(filePath)}
                className="flex items-center gap-1.5 rounded px-1 py-0.5 text-left text-muted-foreground hover:bg-accent/50 hover:text-foreground transition-colors"
              >
                <Icon className="h-3 w-3 shrink-0" />
                <span className="text-[10px] font-medium text-muted-foreground/70 w-14 shrink-0">{type}</span>
                <span className="truncate">{fileName}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
