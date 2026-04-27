import { useState, useCallback, useMemo } from "react"
import { X, FileText, ChevronRight } from "lucide-react"
import { useCortexStore } from "@/stores/cortex-store"

/**
 * A horizontal tab bar for open files — sits above the content area.
 * Allows multi-document browsing with one-click switching and close buttons.
 */
export function FileTabs() {
  const selectedFile = useCortexStore((s) => s.selectedFile)
  const setSelectedFile = useCortexStore((s) => s.setSelectedFile)
  const activeView = useCortexStore((s) => s.activeView)
  const setActiveView = useCortexStore((s) => s.setActiveView)

  const [openTabs, setOpenTabs] = useState<string[]>([])

  // Keep tabs synced with file selections
  useMemo(() => {
    if (selectedFile && !openTabs.includes(selectedFile)) {
      setOpenTabs((prev) => [...prev, selectedFile])
    }
  }, [selectedFile])

  const closeTab = useCallback((filePath: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setOpenTabs((prev) => {
      const next = prev.filter((t) => t !== filePath)
      if (filePath === selectedFile) {
        if (next.length > 0) {
          setSelectedFile(next[next.length - 1])
        } else {
          setSelectedFile(null)
        }
      }
      return next
    })
  }, [selectedFile, setSelectedFile])

  const switchTab = useCallback((filePath: string) => {
    setSelectedFile(filePath)
    if (activeView !== "sources") {
      setActiveView("sources")
    }
  }, [setSelectedFile, setActiveView, activeView])

  if (openTabs.length === 0) return null

  return (
    <div className="flex items-center bg-muted/30 border-b overflow-x-auto scrollbar-none">
      {openTabs.map((tab) => {
        const isActive = tab === selectedFile
        const name = tab.split(/[/\\]/).pop() || tab
        const ext = name.split(".").pop()?.toLowerCase()

        return (
          <button
            key={tab}
            onClick={() => switchTab(tab)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs border-r border-border/30 transition-colors shrink-0 group max-w-[180px] ${
              isActive
                ? "bg-background text-foreground border-b-2 border-b-primary"
                : "text-muted-foreground hover:bg-background/50 hover:text-foreground"
            }`}
          >
            <FileText className={`h-3 w-3 shrink-0 ${
              ext === "md" ? "text-purple-400" :
              ext === "json" ? "text-amber-400" :
              ext === "txt" ? "text-blue-400" :
              "text-muted-foreground"
            }`} />
            <span className="truncate">{name}</span>
            <button
              onClick={(e) => closeTab(tab, e)}
              className="ml-1 opacity-0 group-hover:opacity-100 hover:bg-destructive/20 rounded p-0.5 transition-all shrink-0"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          </button>
        )
      })}
    </div>
  )
}
