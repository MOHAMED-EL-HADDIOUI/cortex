import { create } from "zustand"

export interface UsageRecord {
  id: string
  timestamp: number
  projectPath: string
  operation: "ingest" | "query" | "research"
  provider: string
  model: string
  inputTokens: number
  outputTokens: number
  cost: number
  duration: number // milliseconds
}

interface UsageState {
  records: UsageRecord[]

  // Add usage record
  addRecord: (record: Omit<UsageRecord, "id" | "timestamp">) => void

  // Get records for a project
  getProjectRecords: (projectPath: string) => UsageRecord[]

  // Get total cost for a project
  getProjectCost: (projectPath: string) => number

  // Get total tokens for a project
  getProjectTokens: (projectPath: string) => { input: number; output: number }

  // Get records within date range
  getRecordsInRange: (startDate: Date, endDate: Date) => UsageRecord[]

  // Clear old records (older than N days)
  clearOldRecords: (days: number) => void

  // Export records as CSV
  exportRecords: () => string
}

let recordCounter = 0

function generateId(): string {
  recordCounter += 1
  return `usage_${Date.now()}_${recordCounter}`
}

// Load records from localStorage on initialization
function loadRecordsFromStorage(): UsageRecord[] {
  if (typeof window === "undefined") return []
  try {
    const stored = localStorage.getItem("cortex-usage-records")
    if (stored) {
      return JSON.parse(stored)
    }
  } catch (error) {
    console.error("Failed to load usage records:", error)
  }
  return []
}

// Save records to localStorage
function saveRecordsToStorage(records: UsageRecord[]) {
  if (typeof window === "undefined") return
  try {
    localStorage.setItem("cortex-usage-records", JSON.stringify(records))
  } catch (error) {
    console.error("Failed to save usage records:", error)
  }
}

export const useUsageStore = create<UsageState>((set, get) => ({
  records: loadRecordsFromStorage(),

  addRecord: (record) => {
    const newRecord: UsageRecord = {
      ...record,
      id: generateId(),
      timestamp: Date.now(),
    }

    set((state) => {
      const newRecords = [...state.records, newRecord]
      saveRecordsToStorage(newRecords)
      return { records: newRecords }
    })
  },

  getProjectRecords: (projectPath) => {
    return get().records.filter((r) => r.projectPath === projectPath)
  },

  getProjectCost: (projectPath) => {
    const records = get().getProjectRecords(projectPath)
    return records.reduce((sum, r) => sum + r.cost, 0)
  },

  getProjectTokens: (projectPath) => {
    const records = get().getProjectRecords(projectPath)
    return records.reduce(
      (acc, r) => ({
        input: acc.input + r.inputTokens,
        output: acc.output + r.outputTokens,
      }),
      { input: 0, output: 0 }
    )
  },

  getRecordsInRange: (startDate, endDate) => {
    const start = startDate.getTime()
    const end = endDate.getTime()
    return get().records.filter(
      (r) => r.timestamp >= start && r.timestamp <= end
    )
  },

  clearOldRecords: (days) => {
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000
    set((state) => {
      const newRecords = state.records.filter((r) => r.timestamp >= cutoff)
      saveRecordsToStorage(newRecords)
      return { records: newRecords }
    })
  },

  exportRecords: () => {
    const records = get().records
    const headers = [
      "Timestamp",
      "Project",
      "Operation",
      "Provider",
      "Model",
      "Input Tokens",
      "Output Tokens",
      "Cost",
      "Duration (ms)",
    ]

    const rows = records.map((r) => [
      new Date(r.timestamp).toISOString(),
      r.projectPath,
      r.operation,
      r.provider,
      r.model,
      r.inputTokens.toString(),
      r.outputTokens.toString(),
      r.cost.toFixed(4),
      r.duration.toString(),
    ])

    const csv = [
      headers.join(","),
      ...rows.map((row) => row.map((cell) => `"${cell}"`).join(",")),
    ].join("\n")

    return csv
  },
}))
