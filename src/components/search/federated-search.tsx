import { useState, useMemo, useCallback } from "react"
import { Search as SearchIcon, Layers, FileText, MessageSquare, Map, Network, Clock, Filter } from "lucide-react"
import { Input } from "@/components/ui/input"
import { useCortexStore } from "@/stores/cortex-store"
import { useChatStore } from "@/stores/chat-store"
import { searchCortex } from "@/lib/db-client"

type SearchDomain = "all" | "files" | "chat" | "canvas" | "graph"

interface UnifiedResult {
  id: string
  title: string
  snippet: string
  source: SearchDomain
  path?: string
  timestamp?: number
  relevance: number
}

export function FederatedSearch() {
  const project = useCortexStore((s) => s.project)
  const fileTree = useCortexStore((s) => s.fileTree)
  const messages = useChatStore((s) => s.messages)
  const conversations = useChatStore((s) => s.conversations)
  const setActiveView = useCortexStore((s) => s.setActiveView)
  const setSelectedFile = useCortexStore((s) => s.setSelectedFile)

  const [query, setQuery] = useState("")
  const [domain, setDomain] = useState<SearchDomain>("all")
  const [results, setResults] = useState<UnifiedResult[]>([])
  const [loading, setLoading] = useState(false)
  const [searched, setSearched] = useState(false)

  const handleSearch = useCallback(async () => {
    if (!query.trim() || !project) return
    setLoading(true)
    setSearched(true)
    const allResults: UnifiedResult[] = []
    const q = query.toLowerCase()

    // Search files via Cortex DB
    if (domain === "all" || domain === "files") {
      try {
        const hits = await searchCortex(query, 20)
        for (const hit of hits) {
          allResults.push({
            id: `file-${hit.path}`,
            title: hit.title || hit.path.split(/[/\\]/).pop() || hit.path,
            snippet: (hit.content || "").slice(0, 150),
            source: "files",
            path: hit.path,
            relevance: 0.9,
          })
        }
      } catch { /* ignore DB search errors */ }
    }

    // Search chat messages
    if (domain === "all" || domain === "chat") {
      for (const msg of messages) {
        if (msg.content.toLowerCase().includes(q)) {
          const conv = conversations.find(c => c.id === msg.conversationId)
          allResults.push({
            id: `chat-${msg.id}`,
            title: `Chat: ${conv?.title || "Conversation"}`,
            snippet: msg.content.slice(0, 150),
            source: "chat",
            timestamp: msg.timestamp,
            relevance: 0.7,
          })
        }
      }
    }

    // Search file tree (file names)
    if (domain === "all" || domain === "files") {
      for (const file of fileTree) {
        if (file.name?.toLowerCase().includes(q)) {
          const alreadyFound = allResults.some(r => r.path === file.path)
          if (!alreadyFound) {
            allResults.push({
              id: `tree-${file.path}`,
              title: file.name || file.path,
              snippet: `File: ${file.path}`,
              source: "files",
              path: file.path,
              relevance: 0.5,
            })
          }
        }
      }
    }

    // Sort by relevance
    allResults.sort((a, b) => b.relevance - a.relevance)
    setResults(allResults.slice(0, 50))
    setLoading(false)
  }, [query, domain, project, messages, conversations, fileTree])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSearch()
  }

  const sourceIcons: Record<SearchDomain, React.ReactNode> = {
    all: <Layers className="h-3.5 w-3.5" />,
    files: <FileText className="h-3.5 w-3.5" />,
    chat: <MessageSquare className="h-3.5 w-3.5" />,
    canvas: <Map className="h-3.5 w-3.5" />,
    graph: <Network className="h-3.5 w-3.5" />,
  }

  const sourceCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const r of results) {
      counts[r.source] = (counts[r.source] || 0) + 1
    }
    return counts
  }, [results])

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-4 py-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <SearchIcon className="h-5 w-5 text-primary" />
          Federated Search
        </h2>
        <p className="text-xs text-muted-foreground mt-1">Search across all data sources simultaneously</p>
      </div>

      {/* Search bar */}
      <div className="p-4 border-b">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search across files, chat, canvas, graph..."
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
            />
          </div>
          <button onClick={handleSearch} disabled={loading || !query.trim()}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
          >
            {loading ? "Searching..." : "Search"}
          </button>
        </div>

        {/* Domain filter */}
        <div className="flex gap-1.5 mt-3">
          {(["all", "files", "chat", "canvas", "graph"] as SearchDomain[]).map(d => (
            <button
              key={d}
              onClick={() => setDomain(d)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs transition-colors ${
                domain === d ? "bg-primary text-primary-foreground" : "bg-muted/50 hover:bg-muted text-muted-foreground"
              }`}
            >
              {sourceIcons[d]}
              <span className="capitalize">{d}</span>
              {searched && sourceCounts[d] !== undefined && (
                <span className="ml-0.5 text-[10px] opacity-70">({sourceCounts[d]})</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2">
        {!searched && (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <SearchIcon className="h-12 w-12 mb-3 opacity-30" />
            <p className="text-sm">Search across all your data</p>
            <p className="text-xs mt-1">Files, chat history, canvas nodes, and knowledge graph</p>
          </div>
        )}

        {searched && results.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">
            <p className="text-sm">No results found for "{query}"</p>
          </div>
        )}

        {searched && results.length > 0 && (
          <p className="text-xs text-muted-foreground mb-2">{results.length} results found</p>
        )}

        {results.map(r => (
          <button
            key={r.id}
            className="w-full text-left p-3 rounded-xl border bg-muted/10 hover:bg-muted/30 hover:border-primary/20 transition-all"
            onClick={() => {
              if (r.source === "files" && r.path) {
                setSelectedFile(r.path)
                setActiveView("sources")
              } else if (r.source === "chat") {
                setActiveView("Cortex")
              }
            }}
          >
            <div className="flex items-start gap-3">
              <span className="mt-0.5 text-muted-foreground">{sourceIcons[r.source]}</span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{r.title}</p>
                <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{r.snippet}</p>
                <div className="flex items-center gap-2 mt-1.5">
                  <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded capitalize">{r.source}</span>
                  {r.timestamp && (
                    <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                      <Clock className="h-2.5 w-2.5" />
                      {new Date(r.timestamp).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}
