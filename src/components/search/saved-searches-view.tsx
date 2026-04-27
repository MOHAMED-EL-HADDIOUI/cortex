import { useState, useCallback } from "react"
import { Search as SearchIcon, Filter, Layers, FolderOpen, Bookmark, Clock, CheckCircle2, Copy, Settings, BellRing } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

interface SavedSearch {
  id: string
  title: string
  query: string
  domain: string
  filters: string[]
  alertsEnabled: boolean
  lastRun: number
  resultCount: number
}

const DEMO_SAVED_SEARCHES: SavedSearch[] = [
  { id: "1", title: "API Documentation", query: "api endpoint authentication", domain: "files", filters: [".md"], alertsEnabled: false, lastRun: Date.now() - 86400000, resultCount: 12 },
  { id: "2", title: "Security Mentions", query: "vulnerability OR security OR password", domain: "all", filters: [], alertsEnabled: true, lastRun: Date.now() - 3600000, resultCount: 5 },
  { id: "3", title: "Recent AI Research", query: "transformer architecture", domain: "graph", filters: ["paper", "article"], alertsEnabled: false, lastRun: Date.now() - 172800000, resultCount: 8 },
]

export function SavedSearchDashboard() {
  const [searches, setSearches] = useState<SavedSearch[]>(DEMO_SAVED_SEARCHES)
  const [filter, setFilter] = useState("")

  const filtered = searches.filter(s => s.title.toLowerCase().includes(filter.toLowerCase()) || s.query.toLowerCase().includes(filter.toLowerCase()))

  const toggleAlert = (id: string) => {
    setSearches(prev => prev.map(s => s.id === id ? { ...s, alertsEnabled: !s.alertsEnabled } : s))
  }

  const runSearch = (id: string) => {
    // In a real implementation, this would trigger the federated search with these parameters
    setSearches(prev => prev.map(s => s.id === id ? { ...s, lastRun: Date.now() } : s))
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-4 py-3 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Bookmark className="h-5 w-5 text-primary" />
            Saved Searches
          </h2>
          <p className="text-xs text-muted-foreground mt-1">Manage and monitor your frequent queries</p>
        </div>
        <Button variant="outline" size="sm" className="gap-1">
          <Settings className="h-3.5 w-3.5" />
          Alert Settings
        </Button>
      </div>

      <div className="p-4 border-b">
        <div className="relative">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input className="pl-9" placeholder="Filter saved searches..." value={filter} onChange={e => setFilter(e.target.value)} />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {filtered.map(s => (
          <div key={s.id} className="bg-muted/20 border rounded-xl p-4 hover:border-primary/20 transition-colors">
            <div className="flex items-start justify-between">
              <div className="flex-1 min-w-0 pr-4">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="text-sm font-medium">{s.title}</h3>
                  <button
                    onClick={() => toggleAlert(s.id)}
                    className={`p-1 rounded-full transition-colors ${s.alertsEnabled ? "text-yellow-400 bg-yellow-400/10" : "text-muted-foreground hover:bg-muted"}`}
                    title={s.alertsEnabled ? "Alerts active" : "Enable alerts"}
                  >
                    <BellRing className="h-3 w-3" />
                  </button>
                </div>
                <code className="text-xs bg-muted px-1.5 py-0.5 rounded text-primary">{s.query}</code>
                
                <div className="flex items-center gap-2 mt-3 text-[10px] text-muted-foreground">
                  <span className="flex items-center gap-1 bg-background border px-1.5 py-0.5 rounded uppercase">
                    <Layers className="h-3 w-3" /> {s.domain}
                  </span>
                  {s.filters.length > 0 && (
                    <span className="flex items-center gap-1 bg-background border px-1.5 py-0.5 rounded">
                      <Filter className="h-3 w-3" /> {s.filters.join(", ")}
                    </span>
                  )}
                </div>
              </div>
              
              <div className="flex flex-col items-end gap-2 shrink-0">
                <Button size="sm" onClick={() => runSearch(s.id)}>Run Search</Button>
                <div className="flex flex-col items-end gap-0.5 text-[10px] text-muted-foreground mt-1">
                  <span className="flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" />
                    {s.resultCount} results
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {new Date(s.lastRun).toLocaleDateString()}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="text-center py-8 text-muted-foreground text-sm">
            No saved searches found.
          </div>
        )}
      </div>
    </div>
  )
}
