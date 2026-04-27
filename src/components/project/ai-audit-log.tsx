import { useState, useMemo } from "react"
import { Shield, Search, Clock, Database, Cpu, ChevronDown, ChevronUp, FileText, CheckCircle2, AlertTriangle, Fingerprint } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

type AuditAction = "chat" | "rag_search" | "research_agent" | "summary" | "co_writer"
type AuditStatus = "success" | "error" | "running"

interface AuditLogEntry {
  id: string
  timestamp: number
  action: AuditAction
  model: string
  prompt: string
  tokensUsed: number
  latencyMs: number
  status: AuditStatus
  contextFiles?: string[]
  error?: string
}

// Mock data representing the audit log of local AI actions
const MOCK_LOGS: AuditLogEntry[] = [
  {
    id: "log_1",
    timestamp: Date.now() - 1000 * 60 * 5,
    action: "chat",
    model: "llama-3-8b-instruct",
    prompt: "Can you explain the architecture of Cortex V2?",
    tokensUsed: 450,
    latencyMs: 1200,
    status: "success",
    contextFiles: ["docs/architecture/overview.md", "docs/architecture/auth.md"]
  },
  {
    id: "log_2",
    timestamp: Date.now() - 1000 * 60 * 25,
    action: "co_writer",
    model: "mistral-7b",
    prompt: "Continue the following text about React performance...",
    tokensUsed: 120,
    latencyMs: 800,
    status: "success",
    contextFiles: ["src/components/editor/cortex-editor.tsx"]
  },
  {
    id: "log_3",
    timestamp: Date.now() - 1000 * 60 * 60,
    action: "rag_search",
    model: "nomic-embed-text",
    prompt: "Vectorize query: 'How does the encryption vault work?'",
    tokensUsed: 12,
    latencyMs: 150,
    status: "success",
  },
  {
    id: "log_4",
    timestamp: Date.now() - 1000 * 60 * 120,
    action: "research_agent",
    model: "llama-3-8b-instruct",
    prompt: "Analyze the attached academic paper and extract key findings.",
    tokensUsed: 8500,
    latencyMs: 45000,
    status: "error",
    error: "Context window exceeded. Maximum tokens: 8192.",
    contextFiles: ["papers/local_first_sync.pdf"]
  }
]

export function AiAuditLog() {
  const [logs, setLogs] = useState<AuditLogEntry[]>(MOCK_LOGS)
  const [search, setSearch] = useState("")
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const filteredLogs = useMemo(() => {
    return logs.filter(log => 
      log.prompt.toLowerCase().includes(search.toLowerCase()) || 
      log.model.toLowerCase().includes(search.toLowerCase()) ||
      log.action.toLowerCase().includes(search.toLowerCase())
    ).sort((a, b) => b.timestamp - a.timestamp)
  }, [logs, search])

  const toggleExpand = (id: string) => {
    setExpandedId(prev => prev === id ? null : id)
  }

  const getActionColor = (action: AuditAction) => {
    switch (action) {
      case "chat": return "bg-blue-500/10 text-blue-500"
      case "rag_search": return "bg-purple-500/10 text-purple-500"
      case "research_agent": return "bg-emerald-500/10 text-emerald-500"
      case "summary": return "bg-amber-500/10 text-amber-500"
      case "co_writer": return "bg-pink-500/10 text-pink-500"
      default: return "bg-muted text-muted-foreground"
    }
  }

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-primary" />
          <div>
            <h2 className="text-lg font-semibold">AI Audit Log</h2>
            <p className="text-xs text-muted-foreground">Transparent history of all local AI model interactions</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search prompts, models, actions..."
              className="pl-9 h-8 text-sm bg-muted/50 border-none"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Button variant="outline" size="sm" className="h-8 text-xs">Export JSON</Button>
        </div>
      </div>

      {/* Log List */}
      <div className="flex-1 overflow-auto p-4 custom-scrollbar">
        <div className="max-w-5xl mx-auto space-y-3">
          {filteredLogs.map(log => {
            const isExpanded = expandedId === log.id
            return (
              <div key={log.id} className="border border-border/50 rounded-xl bg-card overflow-hidden transition-all hover:border-border">
                {/* Compact Row */}
                <div 
                  className="flex items-center p-3 cursor-pointer hover:bg-muted/30 transition-colors"
                  onClick={() => toggleExpand(log.id)}
                >
                  <div className="w-8 shrink-0 flex justify-center">
                    {log.status === "success" ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : 
                     log.status === "error" ? <AlertTriangle className="h-4 w-4 text-rose-500" /> : 
                     <Clock className="h-4 w-4 text-amber-500 animate-pulse" />}
                  </div>
                  
                  <div className="flex-1 min-w-0 flex items-center gap-4">
                    <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-sm ${getActionColor(log.action)}`}>
                      {log.action.replace('_', ' ')}
                    </span>
                    <span className="text-sm font-medium truncate opacity-90">{log.prompt}</span>
                  </div>

                  <div className="flex items-center gap-6 shrink-0 text-xs text-muted-foreground px-4">
                    <div className="flex items-center gap-1 w-24">
                      <Cpu className="h-3 w-3" /> <span className="truncate">{log.model}</span>
                    </div>
                    <div className="flex items-center gap-1 w-20 text-right">
                      {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>

                  <div className="w-8 shrink-0 flex justify-center">
                    {isExpanded ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
                  </div>
                </div>

                {/* Expanded Details */}
                {isExpanded && (
                  <div className="border-t border-border/50 bg-muted/10 p-4 text-sm animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="grid grid-cols-2 gap-6">
                      <div className="space-y-4">
                        <div>
                          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 flex items-center gap-1">
                            <Fingerprint className="h-3 w-3" /> Full Prompt
                          </h4>
                          <div className="bg-background border rounded-md p-2.5 text-xs font-mono text-muted-foreground whitespace-pre-wrap max-h-32 overflow-y-auto">
                            {log.prompt}
                          </div>
                        </div>
                        
                        {log.error && (
                          <div>
                            <h4 className="text-xs font-semibold text-rose-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                              <AlertTriangle className="h-3 w-3" /> Error Details
                            </h4>
                            <div className="bg-rose-500/10 text-rose-500 border border-rose-500/20 rounded-md p-2.5 text-xs font-mono">
                              {log.error}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="space-y-4">
                        <div>
                          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1 flex items-center gap-1">
                            <Database className="h-3 w-3" /> Context Provided (RAG)
                          </h4>
                          {log.contextFiles && log.contextFiles.length > 0 ? (
                            <div className="space-y-1">
                              {log.contextFiles.map((file, idx) => (
                                <div key={idx} className="flex items-center gap-1.5 text-xs bg-background border rounded px-2 py-1">
                                  <FileText className="h-3 w-3 text-blue-400 shrink-0" />
                                  <span className="truncate">{file}</span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground italic">No local files accessed.</span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div className="bg-background border rounded-md p-2">
                            <span className="text-[10px] text-muted-foreground uppercase block mb-0.5">Tokens Used</span>
                            <span className="font-mono text-xs">{log.tokensUsed.toLocaleString()}</span>
                          </div>
                          <div className="bg-background border rounded-md p-2">
                            <span className="text-[10px] text-muted-foreground uppercase block mb-0.5">Latency</span>
                            <span className="font-mono text-xs">{log.latencyMs}ms</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
