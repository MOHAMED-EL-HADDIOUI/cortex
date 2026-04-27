import { create } from "zustand"
import type { AuditEntry, AuditAction } from "@/lib/audit-logger"
import { readAuditLogs, getAuditStats } from "@/lib/audit-logger"

interface AuditState {
  entries: AuditEntry[]
  isLoading: boolean
  filters: {
    action?: AuditAction
    userId?: string
    startDate?: Date
    endDate?: Date
  }
  stats: {
    totalEntries: number
    actionCounts: Record<AuditAction, number>
    successRate: number
    avgDuration: number
    lastActivity: number
  } | null

  // Actions
  loadAuditLogs: (projectPath: string) => Promise<void>
  setFilters: (filters: AuditState["filters"]) => void
  clearFilters: () => void
  loadStats: (projectPath: string) => Promise<void>
  refresh: (projectPath: string) => Promise<void>
}

export const useAuditStore = create<AuditState>((set, get) => ({
  entries: [],
  isLoading: false,
  filters: {},
  stats: null,

  loadAuditLogs: async (projectPath: string) => {
    set({ isLoading: true })

    try {
      const { filters } = get()
      const entries = await readAuditLogs(projectPath, {
        limit: 1000,
        ...filters,
      })

      set({ entries, isLoading: false })
    } catch (error) {
      console.error("Failed to load audit logs:", error)
      set({ isLoading: false })
    }
  },

  setFilters: (filters) => {
    set({ filters })
  },

  clearFilters: () => {
    set({ filters: {} })
  },

  loadStats: async (projectPath: string) => {
    try {
      const stats = await getAuditStats(projectPath)
      set({ stats })
    } catch (error) {
      console.error("Failed to load audit stats:", error)
    }
  },

  refresh: async (projectPath: string) => {
    await Promise.all([
      get().loadAuditLogs(projectPath),
      get().loadStats(projectPath),
    ])
  },
}))
