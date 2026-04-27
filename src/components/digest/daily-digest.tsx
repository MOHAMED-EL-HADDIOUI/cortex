import { useState, useMemo } from "react"
import { Sunrise, MessageSquare, FileText, TrendingUp, Lightbulb, ChevronRight, Sparkles, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useCortexStore } from "@/stores/cortex-store"
import { useChatStore } from "@/stores/chat-store"
import { useUsageStore } from "@/stores/usage-store"

interface DigestItem {
  icon: React.ReactNode
  title: string
  description: string
  category: "activity" | "insight" | "suggestion"
}

export function DailyDigest() {
  const project = useCortexStore((s) => s.project)
  const fileTree = useCortexStore((s) => s.fileTree)
  const messages = useChatStore((s) => s.messages)
  const conversations = useChatStore((s) => s.conversations)
  const records = useUsageStore((s) => s.records)
  const [refreshKey, setRefreshKey] = useState(0)

  const digest = useMemo((): DigestItem[] => {
    const items: DigestItem[] = []
    const today = new Date()
    const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000)
    const thisWeek = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000)

    // Activity stats
    const todayRecords = records.filter(r => new Date(r.timestamp).toDateString() === today.toDateString())
    const yesterdayRecords = records.filter(r => new Date(r.timestamp).toDateString() === yesterday.toDateString())
    const weekRecords = records.filter(r => r.timestamp > thisWeek.getTime())

    if (todayRecords.length > 0) {
      const tokens = todayRecords.reduce((s, r) => s + r.inputTokens + r.outputTokens, 0)
      items.push({
        icon: <Sparkles className="h-4 w-4 text-blue-400" />,
        title: `${todayRecords.length} AI requests today`,
        description: `You've used ${(tokens / 1000).toFixed(1)}k tokens across ${todayRecords.length} requests today.`,
        category: "activity",
      })
    }

    // Conversation activity
    const recentConvos = conversations.filter(c => c.updatedAt > thisWeek.getTime())
    if (recentConvos.length > 0) {
      items.push({
        icon: <MessageSquare className="h-4 w-4 text-green-400" />,
        title: `${recentConvos.length} active conversations this week`,
        description: `Your most recent conversation: "${recentConvos[0]?.title || "Untitled"}"`,
        category: "activity",
      })
    }

    // Knowledge base stats
    const totalSources = fileTree.filter(f => 
      f.name?.endsWith(".md") || f.name?.endsWith(".txt") || f.name?.endsWith(".pdf")
    ).length

    items.push({
      icon: <FileText className="h-4 w-4 text-purple-400" />,
      title: `${totalSources} source documents in your knowledge base`,
      description: `${fileTree.length} total files in project "${project?.name || "Unknown"}"`,
      category: "insight",
    })

    // Trend analysis
    const lastWeekRecords = records.filter(r => 
      r.timestamp > thisWeek.getTime() - 7 * 24 * 60 * 60 * 1000 && r.timestamp <= thisWeek.getTime()
    )
    if (weekRecords.length > 0 && lastWeekRecords.length > 0) {
      const change = ((weekRecords.length - lastWeekRecords.length) / lastWeekRecords.length * 100).toFixed(0)
      items.push({
        icon: <TrendingUp className="h-4 w-4 text-orange-400" />,
        title: `Activity ${parseInt(change) >= 0 ? "up" : "down"} ${Math.abs(parseInt(change))}% this week`,
        description: `${weekRecords.length} requests this week vs ${lastWeekRecords.length} last week`,
        category: "insight",
      })
    }

    // Provider usage
    const providerCounts: Record<string, number> = {}
    for (const r of weekRecords) {
      providerCounts[r.provider] = (providerCounts[r.provider] || 0) + 1
    }
    const topProvider = Object.entries(providerCounts).sort((a, b) => b[1] - a[1])[0]
    if (topProvider) {
      items.push({
        icon: <Sparkles className="h-4 w-4 text-cyan-400" />,
        title: `Most used provider: ${topProvider[0]}`,
        description: `${topProvider[1]} requests this week using ${topProvider[0]}`,
        category: "insight",
      })
    }

    // Suggestions
    if (totalSources < 5) {
      items.push({
        icon: <Lightbulb className="h-4 w-4 text-yellow-400" />,
        title: "Add more source documents",
        description: "Your knowledge base would benefit from more documents. Try adding PDFs, markdown files, or web clips.",
        category: "suggestion",
      })
    }

    if (conversations.length > 0 && messages.length < 20) {
      items.push({
        icon: <Lightbulb className="h-4 w-4 text-yellow-400" />,
        title: "Explore deeper",
        description: "Ask follow-up questions to deepen your understanding of the material in your knowledge base.",
        category: "suggestion",
      })
    }

    if (todayRecords.length === 0) {
      items.push({
        icon: <Lightbulb className="h-4 w-4 text-yellow-400" />,
        title: "Start your day with AI",
        description: "You haven't made any AI requests today. Try asking a question about your knowledge base!",
        category: "suggestion",
      })
    }

    items.push({
      icon: <Lightbulb className="h-4 w-4 text-yellow-400" />,
      title: "Try the Focus Timer",
      description: "Use the Pomodoro technique to stay focused. Navigate to the Focus Timer in the sidebar.",
      category: "suggestion",
    })

    return items
  }, [project, fileTree, messages, conversations, records, refreshKey])

  const greeting = useMemo(() => {
    const hour = new Date().getHours()
    if (hour < 12) return "Good morning"
    if (hour < 17) return "Good afternoon"
    return "Good evening"
  }, [])

  const activityItems = digest.filter(d => d.category === "activity")
  const insightItems = digest.filter(d => d.category === "insight")
  const suggestionItems = digest.filter(d => d.category === "suggestion")

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="border-b px-4 py-3 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Sunrise className="h-5 w-5 text-yellow-400" />
            Daily Digest
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            {greeting}! Here's your knowledge base summary.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => setRefreshKey(k => k + 1)} className="gap-1">
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      <div className="p-4 space-y-6">
        {/* Date header */}
        <div className="text-center">
          <p className="text-2xl font-bold">
            {new Date().toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}
          </p>
          <p className="text-sm text-muted-foreground mt-1">{project?.name || "No project open"}</p>
        </div>

        {/* Activity */}
        {activityItems.length > 0 && (
          <Section title="📊 Activity" items={activityItems} />
        )}

        {/* Insights */}
        {insightItems.length > 0 && (
          <Section title="💡 Insights" items={insightItems} />
        )}

        {/* Suggestions */}
        {suggestionItems.length > 0 && (
          <Section title="🎯 Suggestions" items={suggestionItems} />
        )}
      </div>
    </div>
  )
}

function Section({ title, items }: { title: string; items: DigestItem[] }) {
  return (
    <div>
      <h3 className="text-sm font-semibold mb-2">{title}</h3>
      <div className="space-y-2">
        {items.map((item, i) => (
          <div key={i} className="flex items-start gap-3 p-3 bg-muted/20 rounded-xl border hover:border-primary/20 transition-colors">
            <div className="mt-0.5 flex-shrink-0">{item.icon}</div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium">{item.title}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{item.description}</p>
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground mt-0.5 flex-shrink-0" />
          </div>
        ))}
      </div>
    </div>
  )
}
