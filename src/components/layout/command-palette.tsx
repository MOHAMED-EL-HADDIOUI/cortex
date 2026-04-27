import { useState, useEffect } from "react"
import { Search, Mic, FileText, X } from "lucide-react"
import { useCortexStore } from "@/stores/cortex-store"
import { searchCortex } from "@/lib/db-client"
import { readFile } from "@/commands/fs"
import { normalizePath } from "@/lib/path-utils"
import { VoiceRecorder } from "@/components/audio/voice-recorder"

export function CommandPalette() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<{ path: string; title: string; content: string }[]>([])
  const [mode, setMode] = useState<"search" | "voice">("search")
  
  const project = useCortexStore((s) => s.project)
  const setSelectedFile = useCortexStore((s) => s.setSelectedFile)
  const setFileContent = useCortexStore((s) => s.setFileContent)

  // Toggle shortcut (Cmd/Ctrl + K)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen((o) => !o)
        setQuery("")
        setMode("search")
      }
      if (e.key === "Escape") {
        setOpen(false)
      }
    }
    document.addEventListener("keydown", down)
    return () => document.removeEventListener("keydown", down)
  }, [])

  // Auto-search
  useEffect(() => {
    if (!project || query.length < 2) {
      setResults([])
      return
    }
    const timer = setTimeout(async () => {
      try {
        const hits = await searchCortex(query, 10)
        setResults(hits)
      } catch (err) {
        console.error("Search error", err)
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [query, project])

  if (!open) return null

  const handleSelect = async (path: string) => {
    if (!project) return
    const pp = normalizePath(project.path)
    try {
      const content = await readFile(`${pp}/${path}`)
      setSelectedFile(`${pp}/${path}`)
      setFileContent(content)
      setOpen(false)
    } catch (err) {
      console.error(err)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] bg-background/50 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl bg-card border shadow-2xl rounded-xl overflow-hidden flex flex-col neon-glow animate-in fade-in zoom-in-95 duration-200">
        
        <div className="flex items-center px-4 py-3 border-b">
          {mode === "search" ? <Search className="h-5 w-5 text-muted-foreground mr-3" /> : <Mic className="h-5 w-5 text-primary animate-pulse mr-3" />}
          <input
            className="flex-1 bg-transparent text-foreground placeholder:text-muted-foreground outline-none text-lg"
            placeholder={mode === "search" ? "Search Cortex or type a command..." : "Listening to voice memo..."}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoFocus
            disabled={mode === "voice"}
          />
          <button 
            className="ml-2 p-1 rounded hover:bg-accent text-muted-foreground transition-colors"
            onClick={() => setMode(mode === "search" ? "voice" : "search")}
            title="Toggle Voice Recorder"
          >
            {mode === "search" ? <Mic className="h-5 w-5" /> : <Search className="h-5 w-5" />}
          </button>
          <button 
            className="ml-2 p-1 rounded hover:bg-accent text-muted-foreground transition-colors"
            onClick={() => setOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {mode === "voice" ? (
          <div className="p-6 flex flex-col items-center justify-center bg-card/50">
             <VoiceRecorder onComplete={() => { setMode("search"); setOpen(false); }} />
          </div>
        ) : (
          <div className="max-h-[60vh] overflow-y-auto">
            {query.length > 0 && results.length === 0 ? (
              <div className="p-6 text-center text-muted-foreground">No results found for "{query}"</div>
            ) : (
              <div className="p-2 flex flex-col gap-1">
                {results.map((r, i) => (
                  <button
                    key={i}
                    className="flex items-center text-left w-full p-3 rounded-lg hover:bg-accent hover:text-accent-foreground transition-all group"
                    onClick={() => handleSelect(r.path)}
                  >
                    <FileText className="h-4 w-4 mr-3 text-muted-foreground group-hover:text-primary transition-colors" />
                    <div className="flex-1 overflow-hidden">
                      <div className="font-medium truncate">{r.title}</div>
                      <div className="text-xs text-muted-foreground truncate opacity-70">
                        {r.path}
                      </div>
                    </div>
                  </button>
                ))}
                
                {results.length === 0 && query === "" && (
                  <div className="p-4 text-center">
                    <p className="text-sm text-muted-foreground mb-4">Quick Commands</p>
                    <div className="flex justify-center gap-4">
                      <button 
                        onClick={() => setMode("voice")}
                        className="flex flex-col items-center p-4 border rounded-xl hover:bg-accent hover:border-primary/50 transition-all text-muted-foreground hover:text-primary w-28"
                      >
                        <Mic className="h-8 w-8 mb-2" />
                        <span className="text-xs font-medium">Record Voice</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        
        <div className="p-2 border-t bg-muted/20 text-xs text-center text-muted-foreground flex justify-between px-4">
          <span><kbd className="bg-muted px-1.5 py-0.5 rounded border">Ctrl</kbd> + <kbd className="bg-muted px-1.5 py-0.5 rounded border">K</kbd> to toggle</span>
          <span><kbd className="bg-muted px-1.5 py-0.5 rounded border">ESC</kbd> to close</span>
        </div>
      </div>
    </div>
  )
}
