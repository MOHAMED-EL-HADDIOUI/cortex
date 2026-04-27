import { useState, useMemo } from "react"
import { Activity, AlertTriangle, CheckCircle2, Clock, FileText, Link2, Unlink, TrendingUp, BarChart } from "lucide-react"
import { useCortexStore } from "@/stores/cortex-store"
import { useChatStore } from "@/stores/chat-store"
import { useUsageStore } from "@/stores/usage-store"

interface HealthMetric {
  label: string
  value: number
  max: number
  status: "good" | "warning" | "critical"
  description: string
  icon: React.ReactNode
}

export function KnowledgeHealth() {
  const project = useCortexStore((s) => s.project)
  const fileTree = useCortexStore((s) => s.fileTree)
  const messages = useChatStore((s) => s.messages)
  const conversations = useChatStore((s) => s.conversations)
  const records = useUsageStore((s) => s.records)

  const metrics = useMemo((): HealthMetric[] => {
    const totalFiles = fileTree.length
    const mdFiles = fileTree.filter(f => f.name?.endsWith(".md") || f.name?.endsWith(".txt")).length
    const pdfFiles = fileTree.filter(f => f.name?.endsWith(".pdf")).length
    const totalSources = mdFiles + pdfFiles
    const totalMessages = messages.length
    const totalConversations = conversations.length
    const recentActivity = records.filter(r => r.timestamp > Date.now() - 7 * 24 * 60 * 60 * 1000).length

    // Calculate scores
    const sourceScore = Math.min(totalSources * 10, 100) // Up to 10 sources = 100%
    const conversationScore = Math.min(totalConversations * 15, 100) // Up to ~7 convos = 100%
    const activityScore = Math.min(recentActivity * 5, 100) // Up to 20 requests/week = 100%
    const diversityScore = Math.min(
      ((mdFiles > 0 ? 33 : 0) + (pdfFiles > 0 ? 33 : 0) + (totalMessages > 0 ? 34 : 0)),
      100
    )

    return [
      {
        label: "Source Coverage",
        value: sourceScore,
        max: 100,
        status: sourceScore >= 70 ? "good" : sourceScore >= 40 ? "warning" : "critical",
        description: `${totalSources} source files ingested`,
        icon: <FileText className="h-4 w-4" />,
      },
      {
        label: "Knowledge Connections",
        value: conversationScore,
        max: 100,
        status: conversationScore >= 70 ? "good" : conversationScore >= 40 ? "warning" : "critical",
        description: `${totalConversations} conversations, ${totalMessages} messages`,
        icon: <Link2 className="h-4 w-4" />,
      },
      {
        label: "Weekly Activity",
        value: activityScore,
        max: 100,
        status: activityScore >= 70 ? "good" : activityScore >= 40 ? "warning" : "critical",
        description: `${recentActivity} AI requests this week`,
        icon: <Activity className="h-4 w-4" />,
      },
      {
        label: "Content Diversity",
        value: diversityScore,
        max: 100,
        status: diversityScore >= 70 ? "good" : diversityScore >= 40 ? "warning" : "critical",
        description: `${mdFiles} docs, ${pdfFiles} PDFs, ${totalMessages} chat messages`,
        icon: <BarChart className="h-4 w-4" />,
      },
    ]
  }, [fileTree, messages, conversations, records])

  const overallScore = useMemo(() => {
    if (metrics.length === 0) return 0
    return Math.round(metrics.reduce((sum, m) => sum + m.value, 0) / metrics.length)
  }, [metrics])

  const overallStatus = overallScore >= 70 ? "good" : overallScore >= 40 ? "warning" : "critical"
  const statusColors = {
    good: "text-green-400",
    warning: "text-yellow-400",
    critical: "text-red-400",
  }
  const statusBgColors = {
    good: "bg-green-400/10 border-green-400/20",
    warning: "bg-yellow-400/10 border-yellow-400/20",
    critical: "bg-red-400/10 border-red-400/20",
  }

  const suggestions = useMemo(() => {
    const items: string[] = []
    const totalSources = fileTree.filter(f => f.name?.endsWith(".md") || f.name?.endsWith(".txt") || f.name?.endsWith(".pdf")).length
    if (totalSources < 3) items.push("Add more source documents to build a richer knowledge base")
    if (conversations.length < 2) items.push("Start more conversations to explore different topics")
    if (messages.length < 10) items.push("Ask more questions to deepen your understanding of the material")
    const recentActivity = records.filter(r => r.timestamp > Date.now() - 7 * 24 * 60 * 60 * 1000).length
    if (recentActivity < 5) items.push("Increase weekly usage to maintain knowledge freshness")
    if (items.length === 0) items.push("Your knowledge base is in great shape! Keep exploring.")
    return items
  }, [fileTree, messages, conversations, records])

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="border-b px-4 py-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Activity className="h-5 w-5 text-primary" />
          Knowledge Health
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          {project ? project.name : "No project open"}
        </p>
      </div>

      <div className="p-4 space-y-6">
        {/* Overall score */}
        <div className={`rounded-xl border p-6 ${statusBgColors[overallStatus]} flex items-center gap-6`}>
          <div className="relative w-24 h-24">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" className="text-muted/20" strokeWidth="6" />
              <circle
                cx="50" cy="50" r="42" fill="none" stroke="currentColor"
                className={statusColors[overallStatus]}
                strokeWidth="6" strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 42}`}
                strokeDashoffset={`${2 * Math.PI * 42 * (1 - overallScore / 100)}`}
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className={`text-2xl font-bold ${statusColors[overallStatus]}`}>{overallScore}</span>
            </div>
          </div>
          <div>
            <h3 className="text-lg font-semibold">Overall Health Score</h3>
            <p className="text-sm text-muted-foreground mt-1">
              {overallStatus === "good" && "Your knowledge base is healthy and well-maintained!"}
              {overallStatus === "warning" && "Your knowledge base needs some attention."}
              {overallStatus === "critical" && "Your knowledge base needs significant improvement."}
            </p>
          </div>
        </div>

        {/* Individual metrics */}
        <div className="grid grid-cols-2 gap-4">
          {metrics.map(m => (
            <div key={m.label} className="bg-muted/20 rounded-xl border p-4">
              <div className="flex items-center gap-2 mb-3">
                <span className={statusColors[m.status]}>{m.icon}</span>
                <span className="text-sm font-medium">{m.label}</span>
              </div>
              <div className="w-full h-2 bg-muted/30 rounded-full overflow-hidden mb-2">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    m.status === "good" ? "bg-green-400" : m.status === "warning" ? "bg-yellow-400" : "bg-red-400"
                  }`}
                  style={{ width: `${m.value}%` }}
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{m.description}</span>
                <span className={`text-xs font-bold ${statusColors[m.status]}`}>{m.value}%</span>
              </div>
            </div>
          ))}
        </div>

        {/* Suggestions */}
        <div className="bg-muted/20 rounded-xl border p-4">
          <h3 className="text-sm font-medium mb-3 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-primary" />
            Improvement Suggestions
          </h3>
          <div className="space-y-2">
            {suggestions.map((s, i) => (
              <div key={i} className="flex items-start gap-2 text-sm">
                {overallStatus === "good" ? (
                  <CheckCircle2 className="h-4 w-4 text-green-400 mt-0.5 flex-shrink-0" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-yellow-400 mt-0.5 flex-shrink-0" />
                )}
                <span className="text-muted-foreground">{s}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
