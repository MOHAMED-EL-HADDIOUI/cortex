import { invoke } from "@/lib/safe-invoke"
import { normalizePath } from "./path-utils"

export type AuditAction =
  | "project.create"
  | "project.open"
  | "file.create"
  | "file.update"
  | "file.delete"
  | "file.import"
  | "ingest.start"
  | "ingest.complete"
  | "ingest.error"
  | "query.execute"
  | "research.start"
  | "research.complete"
  | "settings.update"
  | "user.login"
  | "user.logout"
  | "export.execute"
  | "backup.create"
  | "backup.restore"

export interface AuditEntry {
  id: string
  timestamp: number
  action: AuditAction
  userId?: string
  projectPath?: string
  details: Record<string, any>
  success: boolean
  errorMessage?: string
  duration?: number
  ipAddress?: string
}

let auditCounter = 0

function generateAuditId(): string {
  auditCounter += 1
  return `audit_${Date.now()}_${auditCounter}`
}

/**
 * Log an audit entry
 */
export async function logAudit(entry: Omit<AuditEntry, "id" | "timestamp">): Promise<void> {
  const auditEntry: AuditEntry = {
    id: generateAuditId(),
    timestamp: Date.now(),
    ...entry,
  }

  // Write to audit log file
  if (entry.projectPath) {
    const logPath = `${normalizePath(entry.projectPath)}/.cortex/audit.log`
    const logLine = JSON.stringify(auditEntry) + "\n"

    try {
      await invoke("append_to_file", { path: logPath, content: logLine })
    } catch (error) {
      console.error("Failed to write audit log:", error)
    }
  }

  // Also log to console in development
  if (import.meta.env.DEV) {
    console.log("[AUDIT]", auditEntry)
  }
}

/**
 * Read audit logs for a project
 */
export async function readAuditLogs(
  projectPath: string,
  options?: {
    limit?: number
    offset?: number
    action?: AuditAction
    startDate?: Date
    endDate?: Date
    userId?: string
  }
): Promise<AuditEntry[]> {
  const logPath = `${normalizePath(projectPath)}/.cortex/audit.log`

  try {
    const content = await invoke<string>("read_file", { path: logPath })
    const lines = content.trim().split("\n").filter(Boolean)

    let entries = lines.map((line) => JSON.parse(line) as AuditEntry)

    // Apply filters
    if (options?.action) {
      entries = entries.filter((e) => e.action === options.action)
    }

    if (options?.userId) {
      entries = entries.filter((e) => e.userId === options.userId)
    }

    if (options?.startDate) {
      entries = entries.filter((e) => e.timestamp >= options.startDate!.getTime())
    }

    if (options?.endDate) {
      entries = entries.filter((e) => e.timestamp <= options.endDate!.getTime())
    }

    // Sort by timestamp descending (newest first)
    entries.sort((a, b) => b.timestamp - a.timestamp)

    // Apply pagination
    const offset = options?.offset || 0
    const limit = options?.limit || 100

    return entries.slice(offset, offset + limit)
  } catch (error) {
    console.error("Failed to read audit logs:", error)
    return []
  }
}

/**
 * Export audit logs to CSV
 */
export async function exportAuditLogs(
  projectPath: string,
  outputPath: string
): Promise<void> {
  const entries = await readAuditLogs(projectPath, { limit: 10000 })

  const csv = [
    "Timestamp,Action,User ID,Success,Duration (ms),Details,Error",
    ...entries.map((e) =>
      [
        new Date(e.timestamp).toISOString(),
        e.action,
        e.userId || "",
        e.success,
        e.duration || "",
        JSON.stringify(e.details).replace(/"/g, '""'),
        e.errorMessage || "",
      ].join(",")
    ),
  ].join("\n")

  await invoke("write_file", { path: outputPath, content: csv })
}

/**
 * Clear old audit logs (older than N days)
 */
export async function clearOldAuditLogs(
  projectPath: string,
  daysToKeep: number
): Promise<number> {
  const cutoffDate = Date.now() - daysToKeep * 24 * 60 * 60 * 1000
  const logPath = `${normalizePath(projectPath)}/.cortex/audit.log`

  try {
    const content = await invoke<string>("read_file", { path: logPath })
    const lines = content.trim().split("\n").filter(Boolean)

    const entries = lines.map((line) => JSON.parse(line) as AuditEntry)
    const kept = entries.filter((e) => e.timestamp >= cutoffDate)
    const removed = entries.length - kept.length

    // Rewrite log file with only recent entries
    const newContent = kept.map((e) => JSON.stringify(e)).join("\n") + "\n"
    await invoke("write_file", { path: logPath, content: newContent })

    return removed
  } catch (error) {
    console.error("Failed to clear old audit logs:", error)
    return 0
  }
}

/**
 * Get audit statistics
 */
export async function getAuditStats(projectPath: string): Promise<{
  totalEntries: number
  actionCounts: Record<AuditAction, number>
  successRate: number
  avgDuration: number
  lastActivity: number
}> {
  const entries = await readAuditLogs(projectPath, { limit: 10000 })

  const actionCounts = {} as Record<AuditAction, number>
  let totalDuration = 0
  let durationCount = 0

  for (const entry of entries) {
    actionCounts[entry.action] = (actionCounts[entry.action] || 0) + 1

    if (entry.duration) {
      totalDuration += entry.duration
      durationCount += 1
    }
  }

  const successCount = entries.filter((e) => e.success).length
  const successRate = entries.length > 0 ? successCount / entries.length : 0
  const avgDuration = durationCount > 0 ? totalDuration / durationCount : 0
  const lastActivity = entries.length > 0 ? entries[0].timestamp : 0

  return {
    totalEntries: entries.length,
    actionCounts,
    successRate,
    avgDuration,
    lastActivity,
  }
}
