import {
  FileText, FolderOpen, Search, Network, ClipboardCheck, Settings, ArrowLeftRight, ClipboardList, Globe, Download, Users, Map, Brain,
  Timer, BarChart3, BookTemplate, Activity, Keyboard, Sunrise, Shield, Heart,
  Sparkles, Quote, Scale, Palette, ShieldAlert, Layers, Bookmark, GraduationCap, Wand2, SplitSquareHorizontal, Bot, Smartphone, LayoutDashboard, Braces, TableProperties, WalletCards, Bookmark as BookmarkIcon, Kanban, Fingerprint, HardDriveDownload, Cloud
} from "lucide-react"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { ThemeToggle } from "@/components/ui/theme-toggle"
import { useCortexStore } from "@/stores/cortex-store"
import { useReviewStore } from "@/stores/review-store"
import { useResearchStore } from "@/stores/research-store"
import { useTranslation } from "react-i18next"
import logoImg from "@/assets/logo.png"
import { ExportDialog } from "@/components/project/export-dialog"
import { NotificationCenter } from "./notification-center"
import { useState } from "react"
import type { CortexState } from "@/stores/cortex-store"

type NavView = CortexState["activeView"]

interface NavGroup {
  id: string
  items: { view: NavView; icon: typeof FileText; labelKey: string }[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: "core",
    items: [
      { view: "dashboard", icon: LayoutDashboard, labelKey: "nav.dashboard" },
      { view: "Cortex", icon: Bot, labelKey: "nav.Cortex" },
      { view: "canvas", icon: Map, labelKey: "nav.canvas" },
      { view: "sources", icon: FolderOpen, labelKey: "nav.sources" },
      { view: "search", icon: Search, labelKey: "nav.search" },
    ]
  },
  {
    id: "workspace",
    items: [
      { view: "kanban", icon: Kanban, labelKey: "nav.kanban" },
      { view: "bookmarks", icon: BookmarkIcon, labelKey: "nav.bookmarks" },
      { view: "graph", icon: Network, labelKey: "nav.graph" },
      { view: "snippets", icon: Braces, labelKey: "nav.snippets" },
      { view: "templates", icon: BookTemplate, labelKey: "nav.templates" },
    ]
  },
  {
    id: "ai",
    items: [
      { view: "agentWorkflow", icon: Brain, labelKey: "nav.agentWorkflow" },
      { view: "modelArena", icon: SplitSquareHorizontal, labelKey: "nav.modelArena" },
      { view: "semantic", icon: Layers, labelKey: "nav.semantic" },
      { view: "summarizer", icon: Sparkles, labelKey: "nav.summarizer" },
      { view: "writingAssistant", icon: Wand2, labelKey: "nav.writingAssistant" },
    ]
  },
  {
    id: "tools",
    items: [
      { view: "tableGen", icon: TableProperties, labelKey: "nav.tableGen" },
      { view: "focus", icon: Timer, labelKey: "nav.focus" },
      { view: "flashcards", icon: WalletCards, labelKey: "nav.flashcards" },
      { view: "lint", icon: ClipboardCheck, labelKey: "nav.lint" },
      { view: "review", icon: ClipboardList, labelKey: "nav.review" },
      { view: "compare", icon: Scale, labelKey: "nav.compare" },
      { view: "shortcuts", icon: Keyboard, labelKey: "nav.shortcuts" },
    ]
  },
  {
    id: "data",
    items: [
      { view: "cloudBackup", icon: Cloud, labelKey: "nav.cloudBackup" },
      { view: "auditLog", icon: Fingerprint, labelKey: "nav.auditLog" },
      { view: "importData", icon: HardDriveDownload, labelKey: "nav.importData" },
      { view: "analytics", icon: BarChart3, labelKey: "nav.analytics" },
      { view: "health", icon: Activity, labelKey: "nav.health" },
      { view: "digest", icon: Sunrise, labelKey: "nav.digest" },
      { view: "audit", icon: Shield, labelKey: "nav.audit" },
      { view: "citations", icon: Quote, labelKey: "nav.citations" },
      { view: "themes", icon: Palette, labelKey: "nav.themes" },
      { view: "redaction", icon: ShieldAlert, labelKey: "nav.redaction" },
      { view: "federatedSearch", icon: Globe, labelKey: "nav.federatedSearch" },
      { view: "savedSearches", icon: Bookmark, labelKey: "nav.savedSearches" },
      { view: "paperFinder", icon: GraduationCap, labelKey: "nav.paperFinder" },
      { view: "mobile", icon: Smartphone, labelKey: "nav.mobile" },
    ]
  }
]

interface IconSidebarProps {
  onSwitchProject: () => void
}

export function IconSidebar({ onSwitchProject }: IconSidebarProps) {
  const { t } = useTranslation()
  const activeView = useCortexStore((s) => s.activeView)
  const setActiveView = useCortexStore((s) => s.setActiveView)
  const pendingCount = useReviewStore((s) => s.items.filter((i) => !i.resolved).length)
  const researchPanelOpen = useResearchStore((s) => s.panelOpen)
  const collabPanelOpen = useCortexStore((s) => s.collaborationPanelOpen)
  const toggleCollabPanel = useCortexStore((s) => s.setCollaborationPanelOpen)
  const researchActiveCount = useResearchStore((s) => s.tasks.filter((t) => t.status !== "done" && t.status !== "error").length)
  const toggleResearchPanel = useResearchStore((s) => s.setPanelOpen)
  const [showExportDialog, setShowExportDialog] = useState(false)

  return (
    <TooltipProvider>
      <div className="flex h-full w-[64px] flex-col items-center border-r bg-muted/20 py-4 shadow-[1px_0_10px_rgba(0,0,0,0.03)] z-20 relative">
        {/* Logo */}
        <div className="mb-5 flex items-center justify-center relative group cursor-pointer">
          <div className="absolute inset-0 bg-primary/20 blur-md rounded-full opacity-0 group-hover:opacity-100 transition-opacity" />
          <img
            src={logoImg}
            alt="Cortex"
            className="h-9 w-9 rounded-xl relative z-10 shadow-sm border border-border/50"
          />
        </div>

        {/* Top: main nav items + Deep Research */}
        <div className="flex flex-1 flex-col items-center gap-5 overflow-y-auto w-full custom-scrollbar px-2 pb-4">

          {NAV_GROUPS.map((group, index) => (
            <div key={group.id} className="w-full flex flex-col items-center gap-1.5 relative">
              {group.items.map(({ view, icon: Icon, labelKey }) => (
                <Tooltip key={view}>
                  <TooltipTrigger
                    onClick={() => setActiveView(view)}
                    className={`relative flex h-11 w-full items-center justify-center rounded-xl transition-all duration-200 group overflow-hidden ${activeView === view
                        ? "bg-primary/15 text-primary shadow-inner"
                        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                      }`}
                  >
                    {activeView === view && (
                      <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-1/2 bg-primary rounded-r-full shadow-[0_0_8px_rgba(var(--primary),0.5)]" />
                    )}
                    <Icon className={`h-[22px] w-[22px] transition-transform duration-200 ${activeView === view ? "scale-110" : "group-hover:scale-110 group-hover:opacity-90"}`} />

                    {view === "review" && pendingCount > 0 && (
                      <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white shadow-sm ring-2 ring-background">
                        {pendingCount > 99 ? "99+" : pendingCount}
                      </span>
                    )}
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={12} className="font-medium px-3 py-1.5 text-xs">
                    {t(labelKey)}
                    {view === "review" && pendingCount > 0 && ` (${pendingCount})`}
                  </TooltipContent>
                </Tooltip>
              ))}

              {/* Special Deep Research / Collab buttons in the core group */}
              {group.id === "core" && (
                <>
                  <Tooltip>
                    <TooltipTrigger
                      onClick={() => toggleResearchPanel(!researchPanelOpen)}
                      className={`relative flex h-11 w-full items-center justify-center rounded-xl transition-all duration-200 group overflow-hidden ${researchPanelOpen
                          ? "bg-blue-500/15 text-blue-500 shadow-inner"
                          : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                        }`}
                    >
                      {researchPanelOpen && (
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-1/2 bg-blue-500 rounded-r-full shadow-[0_0_8px_rgba(59,130,246,0.5)]" />
                      )}
                      <Globe className={`h-[22px] w-[22px] transition-transform duration-200 ${researchPanelOpen ? "scale-110" : "group-hover:scale-110 group-hover:opacity-90"}`} />
                      {researchActiveCount > 0 && (
                        <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-blue-500 px-1 text-[9px] font-bold text-white shadow-sm ring-2 ring-background">
                          {researchActiveCount}
                        </span>
                      )}
                    </TooltipTrigger>
                    <TooltipContent side="right" sideOffset={12} className="font-medium px-3 py-1.5 text-xs">Deep Research</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger
                      onClick={() => toggleCollabPanel(!collabPanelOpen)}
                      className={`relative flex h-11 w-full items-center justify-center rounded-xl transition-all duration-200 group overflow-hidden ${collabPanelOpen
                          ? "bg-purple-500/15 text-purple-500 shadow-inner"
                          : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                        }`}
                    >
                      {collabPanelOpen && (
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-1/2 bg-purple-500 rounded-r-full shadow-[0_0_8px_rgba(168,85,247,0.5)]" />
                      )}
                      <Users className={`h-[22px] w-[22px] transition-transform duration-200 ${collabPanelOpen ? "scale-110" : "group-hover:scale-110 group-hover:opacity-90"}`} />
                    </TooltipTrigger>
                    <TooltipContent side="right" sideOffset={12} className="font-medium px-3 py-1.5 text-xs">Collaboration</TooltipContent>
                  </Tooltip>
                </>
              )}

              {/* Separator between groups */}
              {index < NAV_GROUPS.length - 1 && (
                <div className="w-8 h-px bg-border/80 my-1 rounded-full opacity-70" />
              )}
            </div>
          ))}
        </div>

        {/* Bottom: notifications + theme toggle + settings + switch project */}
        <div className="flex flex-col items-center gap-2 pt-4 border-t border-border/60 w-full px-2 mt-1">
          <NotificationCenter />
          <ThemeToggle />
          <Tooltip>
            <TooltipTrigger
              onClick={() => setShowExportDialog(true)}
              className="flex h-11 w-full items-center justify-center rounded-xl text-muted-foreground transition-all duration-200 hover:bg-accent/60 hover:text-foreground group"
            >
              <Download className="h-[22px] w-[22px] group-hover:scale-110 transition-transform group-hover:opacity-90" />
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={12} className="font-medium px-3 py-1.5 text-xs">Export Cortex</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              onClick={() => setActiveView("settings")}
              className={`relative flex h-11 w-full items-center justify-center rounded-xl transition-all duration-200 group overflow-hidden ${activeView === "settings"
                  ? "bg-primary/15 text-primary shadow-inner"
                  : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                }`}
            >
              {activeView === "settings" && (
                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-1/2 bg-primary rounded-r-full shadow-[0_0_8px_rgba(var(--primary),0.5)]" />
              )}
              <Settings className={`h-[22px] w-[22px] transition-transform duration-200 ${activeView === "settings" ? "scale-110" : "group-hover:scale-110 group-hover:opacity-90"}`} />
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={12} className="font-medium px-3 py-1.5 text-xs">{t("nav.settings")}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              onClick={onSwitchProject}
              className="flex h-11 w-full items-center justify-center rounded-xl text-muted-foreground transition-all duration-200 hover:bg-accent/60 hover:text-foreground group"
            >
              <ArrowLeftRight className="h-[22px] w-[22px] group-hover:scale-110 transition-transform group-hover:opacity-90" />
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={12} className="font-medium px-3 py-1.5 text-xs">{t("nav.switchProject")}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              onClick={() => window.open("https://github.com/sponsors/cortex", "_blank")}
              className="flex h-11 w-full items-center justify-center rounded-xl text-rose-500 transition-all duration-200 hover:bg-rose-500/10 group mt-1"
            >
              <Heart className="h-[22px] w-[22px] group-hover:scale-110 transition-transform group-hover:opacity-90 group-hover:fill-rose-500" />
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={12} className="font-medium px-3 py-1.5 text-xs text-rose-500 bg-rose-500/10 border-rose-500/20">Sponsor Cortex</TooltipContent>
          </Tooltip>
        </div>
      </div>
      <ExportDialog open={showExportDialog} onOpenChange={setShowExportDialog} />
    </TooltipProvider>
  )
}
