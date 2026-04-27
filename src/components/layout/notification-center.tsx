import { useState, useEffect, useCallback } from "react"
import { Bell, X, Check, AlertTriangle, Info, CheckCircle2, Sparkles, FileText, Brain, Shield } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useCortexStore } from "@/stores/cortex-store"

export interface Notification {
  id: string
  type: "info" | "success" | "warning" | "ai" | "file" | "security"
  title: string
  message: string
  timestamp: number
  read: boolean
  action?: { label: string; onClick: () => void }
}

const ICON_MAP = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  ai: Sparkles,
  file: FileText,
  security: Shield,
}

const COLOR_MAP = {
  info: "text-blue-400",
  success: "text-emerald-400",
  warning: "text-amber-400",
  ai: "text-purple-400",
  file: "text-cyan-400",
  security: "text-rose-400",
}

const BG_MAP = {
  info: "bg-blue-500/10",
  success: "bg-emerald-500/10",
  warning: "bg-amber-500/10",
  ai: "bg-purple-500/10",
  file: "bg-cyan-500/10",
  security: "bg-rose-500/10",
}

// Global notification bus
let _listeners: ((n: Notification) => void)[] = []

export function pushNotification(n: Omit<Notification, "id" | "timestamp" | "read">) {
  const full: Notification = {
    ...n,
    id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: Date.now(),
    read: false,
  }
  _listeners.forEach((fn) => fn(full))
}

export function NotificationCenter() {
  const [open, setOpen] = useState(false)
  const [notifications, setNotifications] = useState<Notification[]>([])

  useEffect(() => {
    const handler = (n: Notification) => {
      setNotifications((prev) => [n, ...prev].slice(0, 100))
    }
    _listeners.push(handler)
    return () => {
      _listeners = _listeners.filter((l) => l !== handler)
    }
  }, [])

  // Generate some sample notifications on mount
  useEffect(() => {
    const project = useCortexStore.getState().project
    if (!project) return

    const timer = setTimeout(() => {
      pushNotification({
        type: "ai",
        title: "Knowledge Graph Updated",
        message: `Graph auto-indexed ${Math.floor(Math.random() * 20 + 5)} new connections from your latest notes.`,
      })
    }, 5000)

    const timer2 = setTimeout(() => {
      pushNotification({
        type: "info",
        title: "Daily Digest Ready",
        message: "Your daily knowledge summary is ready to review.",
      })
    }, 12000)

    return () => {
      clearTimeout(timer)
      clearTimeout(timer2)
    }
  }, [])

  const unreadCount = notifications.filter((n) => !n.read).length

  const markAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
  }, [])

  const clearAll = useCallback(() => {
    setNotifications([])
  }, [])

  const markRead = useCallback((id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    )
  }, [])

  const removeNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id))
  }, [])

  const formatTime = (ts: number) => {
    const diff = Date.now() - ts
    if (diff < 60000) return "Just now"
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
    return new Date(ts).toLocaleDateString()
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="relative p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
        title="Notifications"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-primary text-[9px] text-primary-foreground rounded-full flex items-center justify-center font-bold animate-in zoom-in">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          {/* Backdrop */}
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />

          {/* Panel */}
          <div className="absolute left-full bottom-0 ml-4 z-50 w-[380px] max-h-[520px] bg-card/95 backdrop-blur-2xl border border-border/60 rounded-2xl shadow-2xl overflow-hidden animate-in slide-in-from-left-2 fade-in duration-200">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-border/30">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-primary" />
                <span className="font-semibold text-sm">Notifications</span>
                {unreadCount > 0 && (
                  <span className="text-[10px] bg-primary/20 text-primary px-1.5 py-0.5 rounded-full font-mono">
                    {unreadCount}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {notifications.length > 0 && (
                  <>
                    <Button variant="ghost" size="sm" className="h-6 text-[10px] px-2" onClick={markAllRead}>
                      <Check className="h-3 w-3 mr-1" /> Read All
                    </Button>
                    <Button variant="ghost" size="sm" className="h-6 text-[10px] px-2 text-muted-foreground" onClick={clearAll}>
                      Clear
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* Notifications List */}
            <div className="overflow-y-auto max-h-[440px] divide-y divide-border/20">
              {notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <Bell className="h-8 w-8 mb-2 opacity-30" />
                  <p className="text-xs">No notifications yet</p>
                </div>
              ) : (
                notifications.map((n) => {
                  const Icon = ICON_MAP[n.type]
                  return (
                    <div
                      key={n.id}
                      className={`flex gap-3 px-4 py-3 hover:bg-accent/30 transition-colors cursor-pointer group ${
                        !n.read ? "bg-primary/[0.03]" : ""
                      }`}
                      onClick={() => markRead(n.id)}
                    >
                      <div className={`shrink-0 p-1.5 rounded-lg ${BG_MAP[n.type]} mt-0.5`}>
                        <Icon className={`h-3.5 w-3.5 ${COLOR_MAP[n.type]}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className={`text-xs font-medium leading-tight ${!n.read ? "text-foreground" : "text-muted-foreground"}`}>
                            {n.title}
                          </p>
                          <button
                            onClick={(e) => { e.stopPropagation(); removeNotification(n.id) }}
                            className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground transition-opacity shrink-0"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">{n.message}</p>
                        <div className="flex items-center justify-between mt-1.5">
                          <span className="text-[9px] text-muted-foreground/60">{formatTime(n.timestamp)}</span>
                          {!n.read && <div className="w-1.5 h-1.5 rounded-full bg-primary" />}
                        </div>
                        {n.action && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-5 text-[10px] mt-1.5 px-2"
                            onClick={(e) => { e.stopPropagation(); n.action!.onClick() }}
                          >
                            {n.action.label}
                          </Button>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
