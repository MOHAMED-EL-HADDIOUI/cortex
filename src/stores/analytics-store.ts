import { create } from "zustand"
import { useUsageStore, type UsageRecord } from "./usage-store"
import { useAuditStore } from "./audit-store"
import type { AuditAction } from "@/lib/audit-logger"
import * as dbClient from "@/lib/db-client"

export interface AnalyticsMetrics {
  // Usage metrics
  totalQueries: number
  totalIngests: number
  totalResearch: number
  totalTokens: number
  totalCost: number

  // Time-based metrics
  queriesPerDay: number
  ingestsPerDay: number
  avgQueryDuration: number
  avgIngestDuration: number

  // Content metrics
  totalPages: number
  totalSources: number
  avgPageSize: number
  totalCortexSize: number

  // User activity
  activeUsers: number
  topUsers: Array<{ userId: string; actionCount: number }>

  // Popular content
  topPages: Array<{ path: string; views: number }>
  topSearches: Array<{ query: string; count: number }>

  // Knowledge coverage
  coverageByType: Record<string, number>
  orphanedPages: number
  brokenLinks: number

  // Trends
  queryTrend: Array<{ date: string; count: number }>
  costTrend: Array<{ date: string; cost: number }>
}

export interface AnalyticsFilters {
  startDate?: Date
  endDate?: Date
  userId?: string
  operation?: "ingest" | "query" | "research"
}

interface AnalyticsState {
  metrics: AnalyticsMetrics | null
  isLoading: boolean
  filters: AnalyticsFilters

  // Actions
  loadMetrics: (projectPath: string) => Promise<void>
  setFilters: (filters: AnalyticsFilters) => void
  exportMetrics: (projectPath: string, format: "json" | "csv") => Promise<string>
  refresh: (projectPath: string) => Promise<void>
}

export const useAnalyticsStore = create<AnalyticsState>((set, get) => ({
  metrics: null,
  isLoading: false,
  filters: {},

  loadMetrics: async (projectPath: string) => {
    set({ isLoading: true })

    try {
      const { filters } = get()
      const metrics = await calculateMetrics(projectPath, filters)
      set({ metrics, isLoading: false })
    } catch (error) {
      console.error("Failed to load analytics:", error)
      set({ isLoading: false })
    }
  },

  setFilters: (filters) => {
    set({ filters })
  },

  exportMetrics: async (projectPath: string, format: "json" | "csv") => {
    const { metrics } = get()
    if (!metrics) return ""

    if (format === "json") {
      return JSON.stringify(metrics, null, 2)
    } else {
      // Convert to CSV
      const rows = [
        ["Metric", "Value"],
        ["Total Queries", metrics.totalQueries.toString()],
        ["Total Ingests", metrics.totalIngests.toString()],
        ["Total Research", metrics.totalResearch.toString()],
        ["Total Tokens", metrics.totalTokens.toString()],
        ["Total Cost", `$${metrics.totalCost.toFixed(4)}`],
        ["Queries Per Day", metrics.queriesPerDay.toFixed(2)],
        ["Ingests Per Day", metrics.ingestsPerDay.toFixed(2)],
        ["Total Pages", metrics.totalPages.toString()],
        ["Total Sources", metrics.totalSources.toString()],
        ["Active Users", metrics.activeUsers.toString()],
      ]

      return rows.map((row) => row.join(",")).join("\n")
    }
  },

  refresh: async (projectPath: string) => {
    await get().loadMetrics(projectPath)
  },
}))

/**
 * Calculate analytics metrics
 */
async function calculateMetrics(
  projectPath: string,
  filters: AnalyticsFilters
): Promise<AnalyticsMetrics> {
  // Get usage data
  const usageStore = useUsageStore.getState()
  let records = usageStore.getProjectRecords(projectPath)

  // Apply filters
  if (filters.startDate) {
    records = records.filter((r) => r.timestamp >= filters.startDate!.getTime())
  }

  if (filters.endDate) {
    records = records.filter((r) => r.timestamp <= filters.endDate!.getTime())
  }

  if (filters.operation) {
    records = records.filter((r) => r.operation === filters.operation)
  }

  // Calculate basic metrics
  const totalQueries = records.filter((r) => r.operation === "query").length
  const totalIngests = records.filter((r) => r.operation === "ingest").length
  const totalResearch = records.filter((r) => r.operation === "research").length

  const totalTokens = records.reduce(
    (sum, r) => sum + r.inputTokens + r.outputTokens,
    0
  )

  const totalCost = records.reduce((sum, r) => sum + r.cost, 0)

  // Calculate time-based metrics
  const dateRange = filters.endDate && filters.startDate
    ? (filters.endDate.getTime() - filters.startDate.getTime()) / (1000 * 60 * 60 * 24)
    : 30 // Default 30 days

  const queriesPerDay = totalQueries / dateRange
  const ingestsPerDay = totalIngests / dateRange

  const avgQueryDuration =
    records.filter((r) => r.operation === "query").reduce((sum, r) => sum + r.duration, 0) /
    totalQueries || 0

  const avgIngestDuration =
    records.filter((r) => r.operation === "ingest").reduce((sum, r) => sum + r.duration, 0) /
    totalIngests || 0

  // Get audit data for user activity
  const auditStore = useAuditStore.getState()
  const auditEntries = auditStore.entries

  const uniqueUsers = new Set(auditEntries.map((e) => e.userId).filter(Boolean))
  const activeUsers = uniqueUsers.size

  // Top users by action count
  const userCounts = new Map<string, number>()
  for (const entry of auditEntries) {
    if (entry.userId) {
      userCounts.set(entry.userId, (userCounts.get(entry.userId) || 0) + 1)
    }
  }

  const topUsers = Array.from(userCounts.entries())
    .map(([userId, actionCount]) => ({ userId, actionCount }))
    .sort((a, b) => b.actionCount - a.actionCount)
    .slice(0, 10)

  // Calculate trends
  const queryTrend = calculateTrend(
    records.filter((r) => r.operation === "query"),
    dateRange
  )

  const costTrend = calculateCostTrend(records, dateRange)

  // Calculate from Cortex Graph Stats
  let totalPages = 0
  let totalSources = 0
  let avgPageSize = 0
  let totalCortexSize = 0
  let coverageByType: Record<string, number> = {}
  
  try {
    const stats = await dbClient.getGraphStats()
    totalPages = stats.totalPages
    
    // Count sources from page types
    const types = stats.pagesByType
    totalSources = types.find((t) => t[0] === "source")?.[1] || 0
    
    // Coverage
    if (totalPages > 0) {
      types.forEach(([type, count]) => {
        coverageByType[type] = count / totalPages
      })
    }
    
    const pages = await dbClient.getAllPages()
    totalCortexSize = pages.reduce((acc, p) => acc + (p.content?.length || 0), 0)
    avgPageSize = totalPages > 0 ? totalCortexSize / totalPages : 0
  } catch (err) {
    console.error("Failed to fetch graph stats:", err)
  }

  // Calculate orphaned pages (pages with no incoming links)
  let orphanedPages = 0
  let topPages: Array<{ path: string; views: number }> = []
  let topSearches: Array<{ query: string; count: number }> = []

  try {
    const pages = await dbClient.getAllPages()
    const links = await dbClient.getAllLinks()
    
    // Pages that are never a target of any link
    const targetIds = new Set(links.map((l) => l.targetPageId))
    orphanedPages = pages.filter((p) => !targetIds.has(p.id)).length

    // Top pages by word count (proxy for importance/size since we don't track views)
    topPages = pages
      .sort((a, b) => (b.wordCount || 0) - (a.wordCount || 0))
      .slice(0, 10)
      .map((p) => ({ path: p.path, views: p.wordCount || 0 }))

    // Top searches from query records
    const queryRecords = records.filter((r) => r.operation === "query")
    const searchCounts = new Map<string, number>()
    for (const r of queryRecords) {
      const q = (r as any).query || (r as any).model || "unknown"
      searchCounts.set(q, (searchCounts.get(q) || 0) + 1)
    }
    topSearches = Array.from(searchCounts.entries())
      .map(([query, count]) => ({ query, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10)
  } catch (err) {
    console.error("Failed to calculate graph analytics:", err)
  }

  return {
    totalQueries,
    totalIngests,
    totalResearch,
    totalTokens,
    totalCost,
    queriesPerDay,
    ingestsPerDay,
    avgQueryDuration,
    avgIngestDuration,
    totalPages,
    totalSources,
    avgPageSize,
    totalCortexSize,
    activeUsers,
    topUsers,
    topPages,
    topSearches,
    coverageByType,
    orphanedPages,
    brokenLinks: 0, // Requires lint pass integration
    queryTrend,
    costTrend,
  }
}

/**
 * Calculate trend data
 */
function calculateTrend(
  records: UsageRecord[],
  days: number
): Array<{ date: string; count: number }> {
  const trend: Array<{ date: string; count: number }> = []
  const now = Date.now()

  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(now - i * 24 * 60 * 60 * 1000)
    const dateStr = date.toISOString().split("T")[0]

    const count = records.filter((r) => {
      const recordDate = new Date(r.timestamp).toISOString().split("T")[0]
      return recordDate === dateStr
    }).length

    trend.push({ date: dateStr, count })
  }

  return trend
}

/**
 * Calculate cost trend
 */
function calculateCostTrend(
  records: UsageRecord[],
  days: number
): Array<{ date: string; cost: number }> {
  const trend: Array<{ date: string; cost: number }> = []
  const now = Date.now()

  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(now - i * 24 * 60 * 60 * 1000)
    const dateStr = date.toISOString().split("T")[0]

    const cost = records
      .filter((r) => {
        const recordDate = new Date(r.timestamp).toISOString().split("T")[0]
        return recordDate === dateStr
      })
      .reduce((sum, r) => sum + r.cost, 0)

    trend.push({ date: dateStr, cost })
  }

  return trend
}
