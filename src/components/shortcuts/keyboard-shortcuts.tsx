import { useState, useEffect, useCallback } from "react"
import { Keyboard, Search, X, Command } from "lucide-react"
import { Input } from "@/components/ui/input"
import { useCortexStore } from "@/stores/cortex-store"

interface Shortcut {
  id: string
  label: string
  category: string
  keys: string[]
  action: () => void
}

function getShortcutLabel(keys: string[]): string {
  return keys.map(k => {
    switch (k) {
      case "ctrl": return "Ctrl"
      case "meta": return "⌘"
      case "shift": return "Shift"
      case "alt": return "Alt"
      default: return k.toUpperCase()
    }
  }).join(" + ")
}

export function KeyboardShortcuts() {
  const setActiveView = useCortexStore((s) => s.setActiveView)
  const [filter, setFilter] = useState("")
  const [showOverlay, setShowOverlay] = useState(false)

  const shortcuts: Shortcut[] = [
    { id: "cmd-palette", label: "Open Command Palette", category: "General", keys: ["ctrl", "k"], action: () => {} },
    { id: "nav-chat", label: "Go to Chat", category: "Navigation", keys: ["ctrl", "1"], action: () => setActiveView("Cortex") },
    { id: "nav-sources", label: "Go to Sources", category: "Navigation", keys: ["ctrl", "2"], action: () => setActiveView("sources") },
    { id: "nav-canvas", label: "Go to Canvas", category: "Navigation", keys: ["ctrl", "3"], action: () => setActiveView("canvas") },
    { id: "nav-graph", label: "Go to Graph", category: "Navigation", keys: ["ctrl", "4"], action: () => setActiveView("graph") },
    { id: "nav-search", label: "Go to Search", category: "Navigation", keys: ["ctrl", "5"], action: () => setActiveView("search") },
    { id: "nav-review", label: "Go to Review", category: "Navigation", keys: ["ctrl", "6"], action: () => setActiveView("review") },
    { id: "nav-lint", label: "Go to Lint", category: "Navigation", keys: ["ctrl", "7"], action: () => setActiveView("lint") },
    { id: "nav-settings", label: "Go to Settings", category: "Navigation", keys: ["ctrl", ","], action: () => setActiveView("settings") },
    { id: "nav-focus", label: "Go to Focus Timer", category: "Navigation", keys: ["ctrl", "8"], action: () => setActiveView("focus") },
    { id: "nav-analytics", label: "Go to Analytics", category: "Navigation", keys: ["ctrl", "9"], action: () => setActiveView("analytics") },
    { id: "shortcut-help", label: "Show Keyboard Shortcuts", category: "General", keys: ["ctrl", "/"], action: () => setShowOverlay(true) },
    { id: "close-overlay", label: "Close Overlay", category: "General", keys: ["Escape"], action: () => setShowOverlay(false) },
    { id: "search-focus", label: "Focus Search", category: "General", keys: ["ctrl", "f"], action: () => {} },
    { id: "new-chat", label: "New Chat Conversation", category: "Chat", keys: ["ctrl", "n"], action: () => {} },
    { id: "save", label: "Save Current Document", category: "Editor", keys: ["ctrl", "s"], action: () => {} },
    { id: "undo", label: "Undo", category: "Editor", keys: ["ctrl", "z"], action: () => {} },
    { id: "redo", label: "Redo", category: "Editor", keys: ["ctrl", "shift", "z"], action: () => {} },
    { id: "zoom-in", label: "Zoom In (Canvas)", category: "Canvas", keys: ["ctrl", "="], action: () => {} },
    { id: "zoom-out", label: "Zoom Out (Canvas)", category: "Canvas", keys: ["ctrl", "-"], action: () => {} },
    { id: "zoom-fit", label: "Fit to Screen (Canvas)", category: "Canvas", keys: ["ctrl", "0"], action: () => {} },
  ]

  // Register keyboard shortcuts
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    const key = e.key.toLowerCase()
    const ctrl = e.ctrlKey || e.metaKey

    if (ctrl && key === "/") {
      e.preventDefault()
      setShowOverlay(prev => !prev)
      return
    }

    if (e.key === "Escape" && showOverlay) {
      setShowOverlay(false)
      return
    }

    // Navigation shortcuts
    if (ctrl && !e.shiftKey) {
      const navMap: Record<string, string> = {
        "1": "Cortex", "2": "sources", "3": "canvas", "4": "graph",
        "5": "search", "6": "review", "7": "lint", "8": "focus",
        "9": "analytics", ",": "settings",
      }
      if (navMap[key]) {
        e.preventDefault()
        setActiveView(navMap[key])
      }
    }
  }, [setActiveView, showOverlay])

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [handleKeyDown])

  const categories = [...new Set(shortcuts.map(s => s.category))]
  const filtered = filter
    ? shortcuts.filter(s => s.label.toLowerCase().includes(filter.toLowerCase()))
    : shortcuts

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-4 py-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Keyboard className="h-5 w-5 text-primary" />
          Keyboard Shortcuts
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Press <kbd className="bg-muted px-1.5 py-0.5 rounded border text-[10px]">Ctrl</kbd> + <kbd className="bg-muted px-1.5 py-0.5 rounded border text-[10px]">/</kbd> anywhere to show shortcuts overlay
        </p>
      </div>

      <div className="p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search shortcuts..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-6">
        {categories.map(cat => {
          const catShortcuts = filtered.filter(s => s.category === cat)
          if (catShortcuts.length === 0) return null
          return (
            <div key={cat}>
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                {cat}
              </h3>
              <div className="space-y-1">
                {catShortcuts.map(s => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between p-2.5 rounded-lg hover:bg-muted/50 transition-colors"
                  >
                    <span className="text-sm">{s.label}</span>
                    <div className="flex items-center gap-1">
                      {s.keys.map((k, i) => (
                        <span key={i}>
                          {i > 0 && <span className="text-muted-foreground mx-0.5 text-xs">+</span>}
                          <kbd className="bg-muted px-2 py-1 rounded border text-xs font-mono min-w-[28px] text-center inline-block">
                            {k === "ctrl" ? "Ctrl" : k === "shift" ? "⇧" : k === "alt" ? "Alt" : k === "meta" ? "⌘" : k.toUpperCase()}
                          </kbd>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>

      {/* Floating overlay */}
      {showOverlay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/60 backdrop-blur-sm" onClick={() => setShowOverlay(false)}>
          <div className="w-full max-w-lg bg-card border shadow-2xl rounded-xl p-6 animate-in fade-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <Command className="h-5 w-5 text-primary" />
                Keyboard Shortcuts
              </h3>
              <button onClick={() => setShowOverlay(false)} className="p-1 rounded hover:bg-accent">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 max-h-[60vh] overflow-y-auto">
              {categories.map(cat => (
                <div key={cat}>
                  <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">{cat}</h4>
                  {shortcuts.filter(s => s.category === cat).map(s => (
                    <div key={s.id} className="flex items-center justify-between py-1.5 text-sm">
                      <span>{s.label}</span>
                      <span className="text-xs text-muted-foreground font-mono">
                        {getShortcutLabel(s.keys)}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
