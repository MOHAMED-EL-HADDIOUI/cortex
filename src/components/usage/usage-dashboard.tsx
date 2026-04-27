import { useEffect, useState } from "react"
import { useUsageStore } from "@/stores/usage-store"
import { useCortexStore } from "@/stores/cortex-store"
import { formatCost, formatTokens } from "@/lib/token-counter"
import { Download, TrendingUp, Zap, DollarSign } from "lucide-react"
import { Button } from "@/components/ui/button"

export function UsageDashboard() {
  const project = useCortexStore((s) => s.project)
  const records = useUsageStore((s) => s.records)
  const getProjectCost = useUsageStore((s) => s.getProjectCost)
  const getProjectTokens = useUsageStore((s) => s.getProjectTokens)
  const exportRecords = useUsageStore((s) => s.exportRecords)

  const [timeRange, setTimeRange] = useState<"day" | "week" | "month" | "all">("week")

  if (!project) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        No project selected
      </div>
    )
  }

  const projectRecords = records.filter((r) => r.projectPath === project.path)

  // Filter by time range
  const now = Date.now()
  const cutoffs = {
    day: now - 24 * 60 * 60 * 1000,
    week: now - 7 * 24 * 60 * 60 * 1000,
    month: now - 30 * 24 * 60 * 60 * 1000,
    all: 0,
  }

  const filteredRecords = projectRecords.filter(
    (r) => r.timestamp >= cutoffs[timeRange]
  )

  const totalCost = filteredRecords.reduce((sum, r) => sum + r.cost, 0)
  const tokens = filteredRecords.reduce(
    (acc, r) => ({
      input: acc.input + r.inputTokens,
      output: acc.output + r.outputTokens,
    }),
    { input: 0, output: 0 }
  )

  const operationCounts = filteredRecords.reduce(
    (acc, r) => {
      acc[r.operation] = (acc[r.operation] || 0) + 1
      return acc
    },
    {} as Record<string, number>
  )

  function handleExport() {
    const csv = exportRecords()
    const blob = new Blob([csv], { type: "text/csv" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `cortex-usage-${Date.now()}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="h-full overflow-auto p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold">Token Usage & Costs</h2>
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button>
        </div>

        {/* Time range selector */}
        <div className="flex gap-2">
          {(["day", "week", "month", "all"] as const).map((range) => (
            <button
              key={range}
              onClick={() => setTimeRange(range)}
              className={`rounded-md border px-3 py-1.5 text-sm transition-colors ${
                timeRange === range
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border hover:bg-accent"
              }`}
            >
              {range === "day" ? "Last 24h" : range === "week" ? "Last 7d" : range === "month" ? "Last 30d" : "All time"}
            </button>
          ))}
        </div>

        {/* Summary cards */}
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-lg border p-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <DollarSign className="h-4 w-4" />
              Total Cost
            </div>
            <div className="mt-2 text-2xl font-bold">{formatCost(totalCost)}</div>
          </div>

          <div className="rounded-lg border p-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Zap className="h-4 w-4" />
              Input Tokens
            </div>
            <div className="mt-2 text-2xl font-bold">{formatTokens(tokens.input)}</div>
          </div>

          <div className="rounded-lg border p-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <TrendingUp className="h-4 w-4" />
              Output Tokens
            </div>
            <div className="mt-2 text-2xl font-bold">{formatTokens(tokens.output)}</div>
          </div>
        </div>

        {/* Operations breakdown */}
        <div className="rounded-lg border p-4">
          <h3 className="mb-3 font-semibold">Operations</h3>
          <div className="space-y-2">
            {Object.entries(operationCounts).map(([op, count]) => (
              <div key={op} className="flex items-center justify-between text-sm">
                <span className="capitalize">{op}</span>
                <span className="font-medium">{count}</span>
              </div>
            ))}
            {Object.keys(operationCounts).length === 0 && (
              <p className="text-sm text-muted-foreground">No operations in this time range</p>
            )}
          </div>
        </div>

        {/* Recent activity */}
        <div className="rounded-lg border p-4">
          <h3 className="mb-3 font-semibold">Recent Activity</h3>
          <div className="space-y-2">
            {filteredRecords.slice(-10).reverse().map((record) => (
              <div key={record.id} className="flex items-center justify-between border-b pb-2 text-sm last:border-b-0">
                <div className="flex-1">
                  <div className="font-medium capitalize">{record.operation}</div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(record.timestamp).toLocaleString()} · {record.model}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-medium">{formatCost(record.cost)}</div>
                  <div className="text-xs text-muted-foreground">
                    {formatTokens(record.inputTokens + record.outputTokens)}
                  </div>
                </div>
              </div>
            ))}
            {filteredRecords.length === 0 && (
              <p className="text-sm text-muted-foreground">No activity yet</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
