import { useCortexStore } from "@/stores/cortex-store"
import { ChatPanel } from "@/components/chat/chat-panel"
import { SettingsView } from "@/components/settings/settings-view"
import { SourcesView } from "@/components/sources/sources-view"
import { ReviewView } from "@/components/review/review-view"
import { LintView } from "@/components/lint/lint-view"
import { SearchView } from "@/components/search/search-view"
import { GraphView } from "@/components/graph/graph-view"
import { CanvasView } from "@/components/canvas/canvas-view"
import { SemanticSearchPanel } from "@/components/search/semantic-search-panel"
import { FocusTimer } from "@/components/focus/focus-timer"
import { KeyboardShortcuts } from "@/components/shortcuts/keyboard-shortcuts"
import { AnalyticsDashboard } from "@/components/analytics/analytics-dashboard"
import { PromptTemplates } from "@/components/templates/prompt-templates"
import { KnowledgeHealth } from "@/components/health/knowledge-health"
import { DailyDigest } from "@/components/digest/daily-digest"
import { AuditDashboard } from "@/components/audit/audit-dashboard"
import { SmartSummarizer } from "@/components/summarizer/smart-summarizer"
import { CitationManager } from "@/components/citations/citation-manager"
import { ComparativeAnalysis } from "@/components/compare/comparative-analysis"
import { ThemeEngine } from "@/components/themes/theme-engine"
import { DataRedaction } from "@/components/redaction/data-redaction"
import { FederatedSearch } from "@/components/search/federated-search"
import { SavedSearchDashboard } from "@/components/search/saved-searches-view"
import { ResearchPaperFinder } from "@/components/research/paper-finder"
import { WritingAssistant } from "@/components/editor/writing-assistant"
import { MultiModelChat } from "@/components/chat/multi-model-arena"
import { ResearchAgent } from "@/components/agent/research-agent"
import { MobilePreview } from "./mobile-preview"
import { WorkspaceDashboard } from "./workspace-dashboard"
import { SnippetLibrary } from "@/components/templates/snippet-library"
import { TableGenerator } from "@/components/editor/table-generator"
import { FlashcardStudy } from "@/components/focus/flashcard-study"
import { BookmarksManager } from "@/components/project/bookmarks-manager"
import { KanbanBoard } from "@/components/project/kanban-board"
import { AiAuditLog } from "@/components/project/ai-audit-log"
import { DataImporter } from "@/components/project/data-importer"
import { CloudBackup } from "@/components/project/cloud-backup"

export function ContentArea() {
  const activeView = useCortexStore((s) => s.activeView)

  switch (activeView) {
    case "settings":
      return <SettingsView />
    case "sources":
      return <SourcesView />
    case "review":
      return <ReviewView />
    case "lint":
      return <LintView />
    case "search":
      return <SearchView />
    case "graph":
      return <GraphView />
    case "canvas":
      return <CanvasView />
    case "semantic":
      return <SemanticSearchPanel />
    case "focus":
      return <FocusTimer />
    case "shortcuts":
      return <KeyboardShortcuts />
    case "analytics":
      return <AnalyticsDashboard />
    case "templates":
      return <PromptTemplates />
    case "health":
      return <KnowledgeHealth />
    case "digest":
      return <DailyDigest />
    case "audit":
      return <AuditDashboard />
    case "summarizer":
      return <SmartSummarizer />
    case "citations":
      return <CitationManager />
    case "compare":
      return <ComparativeAnalysis />
    case "themes":
      return <ThemeEngine />
    case "redaction":
      return <DataRedaction />
    case "federatedSearch":
      return <FederatedSearch />
    case "savedSearches":
      return <SavedSearchDashboard />
    case "paperFinder":
      return <ResearchPaperFinder />
    case "writingAssistant":
      return <WritingAssistant />
    case "modelArena":
      return <MultiModelChat />
    case "agentWorkflow":
      return <ResearchAgent />
    case "mobile":
      return <MobilePreview />
    case "dashboard":
      return <WorkspaceDashboard />
    case "snippets":
      return <SnippetLibrary />
    case "tableGen":
      return <TableGenerator />
    case "flashcards":
      return <FlashcardStudy />
    case "bookmarks":
      return <BookmarksManager />
    case "kanban":
      return <KanbanBoard />
    case "auditLog":
      return <AiAuditLog />
    case "importData":
      return (
        <div className="flex h-full flex-col">
          <DataImporter />
        </div>
      )
    case "cloudBackup":
      return (
        <div className="flex h-full flex-col">
          <CloudBackup />
        </div>
      )
    default:
      return <ChatPanel />
  }
}
