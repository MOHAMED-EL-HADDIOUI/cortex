import { useCortexStore } from "@/stores/cortex-store"
import { ChevronRight, Home, FileText, Map, Network, Settings, Search, Brain } from "lucide-react"
import type { CortexState } from "@/stores/cortex-store"

const VIEW_META: Record<string, { label: string; icon: typeof Home }> = {
  Cortex: { label: "Chat", icon: Home },
  sources: { label: "Sources", icon: FileText },
  canvas: { label: "Canvas", icon: Map },
  graph: { label: "Knowledge Graph", icon: Network },
  settings: { label: "Settings", icon: Settings },
  search: { label: "Search", icon: Search },
  semantic: { label: "Semantic Search", icon: Brain },
  focus: { label: "Focus Timer", icon: Home },
  shortcuts: { label: "Keyboard Shortcuts", icon: Home },
  analytics: { label: "Analytics", icon: Home },
  templates: { label: "Templates", icon: Home },
  health: { label: "Knowledge Health", icon: Home },
  digest: { label: "Daily Digest", icon: Home },
  audit: { label: "Audit Log", icon: Home },
  summarizer: { label: "Summarizer", icon: Home },
  citations: { label: "Citations", icon: Home },
  compare: { label: "Compare", icon: Home },
  themes: { label: "Theme Engine", icon: Home },
  redaction: { label: "Data Redaction", icon: Home },
  federatedSearch: { label: "Federated Search", icon: Search },
  savedSearches: { label: "Saved Searches", icon: Search },
  paperFinder: { label: "Paper Finder", icon: Home },
  writingAssistant: { label: "Writing Assistant", icon: Home },
  modelArena: { label: "Model Arena", icon: Home },
  agentWorkflow: { label: "Research Agent", icon: Brain },
  mobile: { label: "Mobile Sync", icon: Home },
  dashboard: { label: "Dashboard", icon: Home },
  lint: { label: "Lint", icon: Home },
  review: { label: "Review", icon: Home },
}

export function Breadcrumbs() {
  const activeView = useCortexStore((s) => s.activeView)
  const project = useCortexStore((s) => s.project)
  const selectedFile = useCortexStore((s) => s.selectedFile)
  const setActiveView = useCortexStore((s) => s.setActiveView)

  const meta = VIEW_META[activeView] || { label: activeView, icon: Home }
  const ViewIcon = meta.icon

  const crumbs: { label: string; onClick?: () => void }[] = [
    { label: project?.name || "Cortex", onClick: () => setActiveView("Cortex") },
    { label: meta.label },
  ]

  if (selectedFile && activeView === "sources") {
    const parts = selectedFile.split(/[/\\]/)
    const fileName = parts.pop() || selectedFile
    crumbs.push({ label: fileName })
  }

  return (
    <div className="flex items-center gap-1 text-[11px] text-muted-foreground px-1 py-0.5 select-none">
      {crumbs.map((crumb, i) => (
        <div key={i} className="flex items-center gap-1">
          {i > 0 && <ChevronRight className="h-3 w-3 opacity-40" />}
          {crumb.onClick ? (
            <button
              onClick={crumb.onClick}
              className="hover:text-foreground transition-colors px-1 py-0.5 rounded hover:bg-accent/50"
            >
              {crumb.label}
            </button>
          ) : (
            <span className={i === crumbs.length - 1 ? "text-foreground font-medium px-1" : "px-1"}>
              {crumb.label}
            </span>
          )}
        </div>
      ))}
    </div>
  )
}
