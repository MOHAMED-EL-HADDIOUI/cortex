import { useState, useEffect, useMemo } from "react"
import { useCortexStore } from "@/stores/cortex-store"
import { useChatStore } from "@/stores/chat-store"
import {
  FileText, MessageSquare, Network, Map, Brain, Activity,
  Clock, TrendingUp, Sparkles, ArrowRight, Zap
} from "lucide-react"
import { Button } from "@/components/ui/button"

interface StatCard {
  label: string
  value: string | number
  icon: typeof FileText
  color: string
  bg: string
}

export function WorkspaceDashboard() {
  const project = useCortexStore((s) => s.project)
  const fileTree = useCortexStore((s) => s.fileTree)
  const setActiveView = useCortexStore((s) => s.setActiveView)
  const conversations = useChatStore((s) => s.conversations)
  const messages = useChatStore((s) => s.messages)
  const [greeting, setGreeting] = useState("")
  const [currentTime, setCurrentTime] = useState(new Date())

  useEffect(() => {
    const hour = new Date().getHours()
    if (hour < 12) setGreeting("Good morning")
    else if (hour < 17) setGreeting("Good afternoon")
    else setGreeting("Good evening")

    const interval = setInterval(() => setCurrentTime(new Date()), 60000)
    return () => clearInterval(interval)
  }, [])

  const mdFiles = useMemo(() =>
    fileTree.filter((f) => f.name?.endsWith(".md")).length,
    [fileTree]
  )

  const stats: StatCard[] = useMemo(() => [
    {
      label: "Knowledge Pages",
      value: mdFiles,
      icon: FileText,
      color: "text-purple-400",
      bg: "bg-purple-500/10",
    },
    {
      label: "Chat Conversations",
      value: conversations.length,
      icon: MessageSquare,
      color: "text-blue-400",
      bg: "bg-blue-500/10",
    },
    {
      label: "Total Messages",
      value: messages.length,
      icon: Brain,
      color: "text-emerald-400",
      bg: "bg-emerald-500/10",
    },
    {
      label: "Source Files",
      value: fileTree.length,
      icon: Activity,
      color: "text-amber-400",
      bg: "bg-amber-500/10",
    },
  ], [mdFiles, conversations.length, messages.length, fileTree.length])

  const quickActions = [
    { label: "New Chat", icon: MessageSquare, view: "Cortex" as const, desc: "Start an AI conversation" },
    { label: "Canvas", icon: Map, view: "canvas" as const, desc: "Visual brainstorming" },
    { label: "Knowledge Graph", icon: Network, view: "graph" as const, desc: "Explore connections" },
    { label: "Research Agent", icon: Sparkles, view: "agentWorkflow" as const, desc: "Autonomous research" },
    { label: "Semantic Search", icon: Brain, view: "semantic" as const, desc: "AI-powered search" },
    { label: "Daily Digest", icon: Clock, view: "digest" as const, desc: "Today's summary" },
  ]

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-4xl mx-auto px-6 py-10">
        {/* Greeting */}
        <div className="mb-10">
          <h1 className="text-3xl font-bold tracking-tight">
            {greeting} 👋
          </h1>
          <p className="text-muted-foreground mt-1.5 text-sm">
            <span className="font-medium text-foreground">{project?.name || "Cortex"}</span>
            {" · "}
            {currentTime.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
          </p>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
          {stats.map((stat) => {
            const Icon = stat.icon
            return (
              <div
                key={stat.label}
                className="relative overflow-hidden rounded-2xl border bg-card/50 backdrop-blur-sm p-4 hover:bg-card/80 transition-colors group"
              >
                <div className={`p-2 rounded-xl ${stat.bg} w-fit mb-3`}>
                  <Icon className={`h-4 w-4 ${stat.color}`} />
                </div>
                <div className="text-2xl font-bold tracking-tight">{stat.value}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{stat.label}</div>
                {/* Decorative gradient */}
                <div className={`absolute -right-4 -bottom-4 w-24 h-24 ${stat.bg} rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500`} />
              </div>
            )
          })}
        </div>

        {/* Quick Actions */}
        <div className="mb-10">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4 flex items-center gap-2">
            <Zap className="h-3.5 w-3.5" />
            Quick Actions
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
            {quickActions.map((action) => {
              const Icon = action.icon
              return (
                <button
                  key={action.label}
                  onClick={() => setActiveView(action.view)}
                  className="flex items-start gap-3 p-4 rounded-2xl border bg-card/30 hover:bg-card/70 hover:border-primary/30 transition-all group text-left"
                >
                  <div className="p-2 rounded-xl bg-primary/10 shrink-0 group-hover:bg-primary/20 transition-colors">
                    <Icon className="h-4 w-4 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium group-hover:text-primary transition-colors flex items-center gap-1.5">
                      {action.label}
                      <ArrowRight className="h-3 w-3 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">{action.desc}</div>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Recent Activity */}
        <div>
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4 flex items-center gap-2">
            <TrendingUp className="h-3.5 w-3.5" />
            Recent Conversations
          </h2>
          {conversations.length === 0 ? (
            <div className="rounded-2xl border border-dashed bg-muted/20 p-8 text-center">
              <MessageSquare className="h-8 w-8 text-muted-foreground/30 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">No conversations yet. Start chatting!</p>
              <Button size="sm" className="mt-3" onClick={() => setActiveView("Cortex")}>
                <Sparkles className="h-3.5 w-3.5 mr-1.5" /> Start a Chat
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              {conversations.slice(0, 5).map((conv) => (
                <button
                  key={conv.id}
                  onClick={() => {
                    useChatStore.getState().setActiveConversation(conv.id)
                    setActiveView("Cortex")
                  }}
                  className="w-full flex items-center gap-3 p-3 rounded-xl border bg-card/30 hover:bg-card/70 hover:border-primary/20 transition-all text-left group"
                >
                  <div className="p-1.5 rounded-lg bg-blue-500/10">
                    <MessageSquare className="h-3.5 w-3.5 text-blue-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate group-hover:text-primary transition-colors">
                      {conv.title || "Untitled Conversation"}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">
                      {new Date(conv.updatedAt || conv.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
