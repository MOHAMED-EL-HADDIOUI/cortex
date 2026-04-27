import { useState, useMemo } from "react"
import { BarChart3, TrendingUp, DollarSign, Zap, Calendar, ArrowUpRight, ArrowDownRight } from "lucide-react"
import { useUsageStore } from "@/stores/usage-store"

type TimeRange = "7d" | "30d" | "90d" | "all"

export function AnalyticsDashboard() {
  const records = useUsageStore((s) => s.records)
  const [timeRange, setTimeRange] = useState<TimeRange>("30d")

  const filteredRecords = useMemo(() => {
    if (timeRange === "all") return records
    const days = parseInt(timeRange)
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000
    return records.filter(r => r.timestamp > cutoff)
  }, [records, timeRange])

  const stats = useMemo(() => {
    const totalTokens = filteredRecords.reduce((sum, r) => sum + r.inputTokens + r.outputTokens, 0)
    const totalCost = filteredRecords.reduce((sum, r) => sum + (r.cost || 0), 0)
    const totalRequests = filteredRecords.length
    const avgResponseTime = filteredRecords.length > 0
      ? filteredRecords.reduce((sum, r) => sum + (r.duration || 0), 0) / filteredRecords.length
      : 0

    // Provider breakdown
    const byProvider: Record<string, { requests: number; tokens: number; cost: number }> = {}
    for (const r of filteredRecords) {
      if (!byProvider[r.provider]) byProvider[r.provider] = { requests: 0, tokens: 0, cost: 0 }
      byProvider[r.provider].requests++
      byProvider[r.provider].tokens += r.inputTokens + r.outputTokens
      byProvider[r.provider].cost += r.cost || 0
    }

    // Model breakdown
    const byModel: Record<string, { requests: number; tokens: number }> = {}
    for (const r of filteredRecords) {
      if (!byModel[r.model]) byModel[r.model] = { requests: 0, tokens: 0 }
      byModel[r.model].requests++
      byModel[r.model].tokens += r.inputTokens + r.outputTokens
    }

    // Daily usage (last 7 days)
    const dailyUsage: { date: string; tokens: number; requests: number }[] = []
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000)
      const dateStr = d.toISOString().slice(0, 10)
      const dayRecords = filteredRecords.filter(r => new Date(r.timestamp).toISOString().slice(0, 10) === dateStr)
      dailyUsage.push({
        date: d.toLocaleDateString([], { weekday: "short" }),
        tokens: dayRecords.reduce((s, r) => s + r.inputTokens + r.outputTokens, 0),
        requests: dayRecords.length,
      })
    }

    // Operation breakdown
    const byOperation: Record<string, number> = {}
    for (const r of filteredRecords) {
      byOperation[r.operation] = (byOperation[r.operation] || 0) + 1
    }

    return { totalTokens, totalCost, totalRequests, avgResponseTime, byProvider, byModel, dailyUsage, byOperation }
  }, [filteredRecords])

  const maxDailyTokens = Math.max(...stats.dailyUsage.map(d => d.tokens), 1)

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="border-b px-4 py-3 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" />
            Analytics Dashboard
          </h2>
          <p className="text-xs text-muted-foreground mt-1">Usage analytics and cost tracking</p>
        </div>
        <div className="flex gap-1">
          {(["7d", "30d", "90d", "all"] as TimeRange[]).map(range => (
            <button
              key={range}
              onClick={() => setTimeRange(range)}
              className={`px-3 py-1 text-xs rounded-md transition-colors ${
                timeRange === range
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted/50 hover:bg-muted text-muted-foreground"
              }`}
            >
              {range === "all" ? "All" : range}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 space-y-6">
        {/* Summary cards */}
        <div className="grid grid-cols-4 gap-4">
          <StatCard icon={<Zap className="h-4 w-4" />} label="Total Tokens" value={stats.totalTokens.toLocaleString()} color="text-blue-400" />
          <StatCard icon={<DollarSign className="h-4 w-4" />} label="Total Cost" value={`$${stats.totalCost.toFixed(4)}`} color="text-green-400" />
          <StatCard icon={<TrendingUp className="h-4 w-4" />} label="Requests" value={stats.totalRequests.toString()} color="text-purple-400" />
          <StatCard icon={<Calendar className="h-4 w-4" />} label="Avg Response" value={`${(stats.avgResponseTime / 1000).toFixed(1)}s`} color="text-orange-400" />
        </div>

        {/* Daily usage chart */}
        <div className="bg-muted/20 rounded-xl border p-4">
          <h3 className="text-sm font-medium mb-4">Daily Token Usage (Last 7 Days)</h3>
          <div className="flex items-end gap-2 h-32">
            {stats.dailyUsage.map((d, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-1">
                <span className="text-[10px] text-muted-foreground">{d.tokens > 0 ? (d.tokens / 1000).toFixed(1) + "k" : "0"}</span>
                <div
                  className="w-full bg-gradient-to-t from-primary/80 to-primary/40 rounded-t-md transition-all duration-500"
                  style={{ height: `${Math.max((d.tokens / maxDailyTokens) * 100, 2)}%` }}
                />
                <span className="text-[10px] text-muted-foreground">{d.date}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {/* Provider breakdown */}
          <div className="bg-muted/20 rounded-xl border p-4">
            <h3 className="text-sm font-medium mb-3">By Provider</h3>
            <div className="space-y-2">
              {Object.entries(stats.byProvider).sort((a, b) => b[1].requests - a[1].requests).map(([name, data]) => (
                <div key={name} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-primary" />
                    <span className="capitalize">{name}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span>{data.requests} req</span>
                    <span>{(data.tokens / 1000).toFixed(1)}k tok</span>
                    {data.cost > 0 && <span>${data.cost.toFixed(3)}</span>}
                  </div>
                </div>
              ))}
              {Object.keys(stats.byProvider).length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-4">No data yet</p>
              )}
            </div>
          </div>

          {/* Model breakdown */}
          <div className="bg-muted/20 rounded-xl border p-4">
            <h3 className="text-sm font-medium mb-3">By Model</h3>
            <div className="space-y-2">
              {Object.entries(stats.byModel).sort((a, b) => b[1].requests - a[1].requests).slice(0, 8).map(([name, data]) => (
                <div key={name} className="flex items-center justify-between text-sm">
                  <span className="truncate max-w-[180px] text-xs">{name}</span>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span>{data.requests} req</span>
                    <span>{(data.tokens / 1000).toFixed(1)}k tok</span>
                  </div>
                </div>
              ))}
              {Object.keys(stats.byModel).length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-4">No data yet</p>
              )}
            </div>
          </div>
        </div>

        {/* Operations */}
        <div className="bg-muted/20 rounded-xl border p-4">
          <h3 className="text-sm font-medium mb-3">By Operation</h3>
          <div className="flex flex-wrap gap-2">
            {Object.entries(stats.byOperation).sort((a, b) => b[1] - a[1]).map(([op, count]) => (
              <div key={op} className="flex items-center gap-1.5 bg-muted/50 rounded-full px-3 py-1 text-xs">
                <span className="font-medium capitalize">{op}</span>
                <span className="text-muted-foreground">{count}</span>
              </div>
            ))}
            {Object.keys(stats.byOperation).length === 0 && (
              <p className="text-xs text-muted-foreground">No data yet</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function StatCard({ icon, label, value, color }: { icon: React.ReactNode; label: string; value: string; color: string }) {
  return (
    <div className="bg-muted/20 rounded-xl border p-4 flex flex-col">
      <div className={`${color} mb-2`}>{icon}</div>
      <span className="text-2xl font-bold">{value}</span>
      <span className="text-xs text-muted-foreground mt-1">{label}</span>
    </div>
  )
}
