import { create } from "zustand"
import type { CortexProject, FileNode } from "@/types/cortex"
import { initializeProjectDatabase } from "@/lib/db-sync"
import { migrateProjectDirectory } from "@/lib/migrate-directory"

interface LlmConfig {
  provider: "openai" | "anthropic" | "google" | "ollama" | "custom" | "opencode"
  apiKey: string
  model: string
  ollamaUrl: string
  opencodeUrl: string
  customEndpoint: string
  maxContextSize: number // max context window in characters
}

interface SearchApiConfig {
  provider: "tavily" | "none"
  apiKey: string
}

interface CortexState {
  project: CortexProject | null
  fileTree: FileNode[]
  selectedFile: string | null
  fileContent: string
  chatExpanded: boolean
  collaborationPanelOpen: boolean
  activeView: "Cortex" | "sources" | "search" | "graph" | "lint" | "review" | "settings" | "canvas" | "semantic" | "focus" | "shortcuts" | "analytics" | "templates" | "health" | "digest" | "audit" | "summarizer" | "citations" | "compare" | "themes" | "redaction" | "writingAssistant" | "federatedSearch" | "savedSearches" | "paperFinder" | "modelArena" | "agentWorkflow" | "mobile" | "dashboard" | "snippets" | "tableGen" | "flashcards" | "bookmarks" | "kanban" | "auditLog" | "importData" | "cloudBackup"
  llmConfig: LlmConfig
  searchApiConfig: SearchApiConfig
  vaultEnabled: boolean
  vaultPassword?: string
  dataVersion: number
  databaseInitialized: boolean
  focusMode: boolean

  setProject: (project: CortexProject | null) => void
  setFileTree: (tree: FileNode[]) => void
  setSelectedFile: (path: string | null) => void
  setFileContent: (content: string) => void
  setChatExpanded: (expanded: boolean) => void
  setCollaborationPanelOpen: (open: boolean) => void
  setActiveView: (view: CortexState["activeView"]) => void
  setLlmConfig: (config: LlmConfig) => void
  setSearchApiConfig: (config: SearchApiConfig) => void
  setVaultEnabled: (enabled: boolean) => void
  setVaultPassword: (password: string) => void
  bumpDataVersion: () => void
  initializeDatabase: (projectPath: string) => Promise<void>
  setFocusMode: (focus: boolean) => void
}

export const useCortexStore = create<CortexState>((set, get) => ({
  project: null,
  fileTree: [],
  selectedFile: null,
  fileContent: "",
  chatExpanded: false,
  collaborationPanelOpen: false,
  activeView: "Cortex",
  llmConfig: {
    provider: "openai",
    apiKey: "",
    maxContextSize: 204800,
    model: "",
    ollamaUrl: "http://localhost:11434",
    opencodeUrl: "http://127.0.0.1:4096",
    customEndpoint: "",
  },

  dataVersion: 0,
  databaseInitialized: false,
  focusMode: false,
  vaultEnabled: false,
  vaultPassword: "",

  setProject: async (project) => {
    set({ project, databaseInitialized: false })
    // Migrate and initialize database when project is set
    if (project) {
      // First, attempt migration from .llm-Cortex to .cortex
      try {
        const migrationResult = await migrateProjectDirectory(project.path)
        if (migrationResult.migrated) {
          console.log("✅ Migration successful:", migrationResult.message)
        }
      } catch (error) {
        console.warn("Migration check failed (non-critical):", error)
      }

      // Then initialize database
      get().initializeDatabase(project.path)
    }
  },
  setFileTree: (fileTree) => set({ fileTree }),
  setSelectedFile: (selectedFile) => set({ selectedFile }),
  setFileContent: (fileContent) => set({ fileContent }),
  setChatExpanded: (chatExpanded) => set({ chatExpanded }),
  setCollaborationPanelOpen: (collaborationPanelOpen) => set({ collaborationPanelOpen }),
  setActiveView: (activeView) => set({ activeView }),
  setFocusMode: (focusMode) => set({ focusMode }),
  searchApiConfig: {
    provider: "none",
    apiKey: "",
  },

  setLlmConfig: (llmConfig) => set({ llmConfig }),
  setSearchApiConfig: (searchApiConfig) => set({ searchApiConfig }),
  setVaultEnabled: (vaultEnabled) => set({ vaultEnabled }),
  setVaultPassword: (vaultPassword) => set({ vaultPassword }),
  bumpDataVersion: () => set((state) => ({ dataVersion: state.dataVersion + 1 })),

  initializeDatabase: async (projectPath: string) => {
    try {
      console.log("Initializing database for project:", projectPath)
      const result = await initializeProjectDatabase(projectPath)
      console.log(`Database initialized: ${result.synced}/${result.total} pages synced`)
      set({ databaseInitialized: true })
    } catch (error) {
      console.error("Failed to initialize database:", error)
      set({ databaseInitialized: false })
    }
  },
}))

export type { CortexState, LlmConfig, SearchApiConfig }
