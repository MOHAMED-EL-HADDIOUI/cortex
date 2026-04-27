import { useState, useMemo } from "react"
import { Shield, Search, Filter, Clock, User, CheckCircle2, XCircle, AlertTriangle, Download } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { useAuditStore } from "@/stores/audit-store"

type Severity = "info" | "warning" | "error" | "success"

export function AuditDashboard() {
  const logs = useAuditStore((s) => s.entries)
  const [filter, setFilter] = useState("")
  const [severityFilter, setSeverityFilter] = useState<Severity | "all">("all")
  const [timeRange, setTimeRange] = useState<"1h" | "24h" | "7d" | "all">("24h")

  const filteredLogs = useMemo(() => {
    let result = [...logs].sort((a, b) => b.timestamp - a.timestamp)

    // Time filter
    if (timeRange !== "all") {
      const ms = timeRange === "1h" ? 3600000 : timeRange === "24h" ? 86400000 : 604800000
      const cutoff = Date.now() - ms
      result = result.filter(l => l.timestamp > cutoff)
    }

    // Severity filter
    if (severityFilter !== "all") {
      result = result.filter(l => {
        if (severityFilter === "success") return l.success === true
        if (severityFilter === "error") return l.success === false
        if (severityFilter === "warning") return l.action.includes("warning")
        return true
      })
    }

    // Text filter
    if (filter) {
      const q = filter.toLowerCase()
      result = result.filter(l =>
        l.action.toLowerCase().includes(q) ||
        (l.projectPath || "").toLowerCase().includes(q) ||
        JSON.stringify(l.details || {}).toLowerCase().includes(q)
      )
    }

    return result
  }, [logs, filter, severityFilter, timeRange])

  const stats = useMemo(() => {
    const total = filteredLogs.length
    const success = filteredLogs.filter(l => l.success).length
    const errors = filteredLogs.filter(l => !l.success).length
    const actions = new Set(filteredLogs.map(l => l.action)).size
    return { total, success, errors, actions }
  }, [filteredLogs])

  const handleExport = () => {
    const csv = [
      "Timestamp,Action,Success,Project,Details",
      ...filteredLogs.map(l =>
        `"${new Date(l.timestamp).toISOString()}","${l.action}","${l.success}","${l.projectPath || ""}","${JSON.stringify(l.details || {}).replace(/"/g, '""')}"`
      )
    ].join("\n")
    const blob = new Blob([csv], { type: "text/csv" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-4 py-3 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            Audit Log
          </h2>
          <p className="text-xs text-muted-foreground mt-1">{stats.total} events logged</p>
        </div>
        <Button variant="outline" size="sm" className="gap-1" onClick={handleExport}>
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-3 p-4">
        <div className="bg-muted/20 rounded-lg border p-3 text-center">
          <span className="text-xl font-bold">{stats.total}</span>
          <p className="text-[10px] text-muted-foreground">Total Events</p>
        </div>
        <div className="bg-green-500/5 rounded-lg border border-green-500/20 p-3 text-center">
          <span className="text-xl font-bold text-green-400">{stats.success}</span>
          <p className="text-[10px] text-muted-foreground">Successful</p>
        </div>
        <div className="bg-red-500/5 rounded-lg border border-red-500/20 p-3 text-center">
          <span className="text-xl font-bold text-red-400">{stats.errors}</span>
          <p className="text-[10px] text-muted-foreground">Errors</p>
        </div>
        <div className="bg-blue-500/5 rounded-lg border border-blue-500/20 p-3 text-center">
          <span className="text-xl font-bold text-blue-400">{stats.actions}</span>
          <p className="text-[10px] text-muted-foreground">Unique Actions</p>
        </div>
      </div>

      {/* Filters */}
      <div className="px-4 pb-3 flex gap-2 items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search audit logs..." value={filter} onChange={e => setFilter(e.target.value)} />
        </div>
        <div className="flex gap-1">
          {(["1h", "24h", "7d", "all"] as const).map(t => (
            <button key={t} onClick={() => setTimeRange(t)}
              className={`px-2.5 py-1 text-xs rounded transition-colors ${timeRange === t ? "bg-primary text-primary-foreground" : "bg-muted/50 hover:bg-muted text-muted-foreground"}`}
            >{t === "all" ? "All" : t}</button>
          ))}
        </div>
      </div>

      {/* Log list */}
      <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-1">
        {filteredLogs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <Shield className="h-12 w-12 mb-3 opacity-30" />
            <p className="text-sm">No audit events found</p>
          </div>
        ) : (
          filteredLogs.slice(0, 200).map((log, i) => (
            <div key={i} className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-muted/30 transition-colors text-sm">
              <div className="mt-0.5">
                {log.success ? (
                  <CheckCircle2 className="h-4 w-4 text-green-400" />
                ) : (
                  <XCircle className="h-4 w-4 text-red-400" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-medium">{log.action}</span>
                  {log.projectPath && (
                    <span className="text-[10px] text-muted-foreground truncate max-w-[200px]">
                      {log.projectPath.split(/[/\\]/).pop()}
                    </span>
                  )}
                </div>
                {log.details && Object.keys(log.details).length > 0 && (
                  <p className="text-[10px] text-muted-foreground mt-0.5 truncate">
                    {JSON.stringify(log.details).slice(0, 120)}
                  </p>
                )}
              </div>
              <span className="text-[10px] text-muted-foreground whitespace-nowrap flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {new Date(log.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
