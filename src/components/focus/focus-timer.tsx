import { useState, useEffect, useCallback, useRef } from "react"
import { Play, Pause, RotateCcw, Coffee, Brain, Timer, CheckCircle2 } from "lucide-react"
import { Button } from "@/components/ui/button"

type TimerState = "idle" | "focus" | "break" | "paused"

interface Session {
  id: string
  startedAt: number
  endedAt: number
  type: "focus" | "break"
  duration: number // seconds
}

const FOCUS_DURATION = 25 * 60 // 25 minutes
const SHORT_BREAK = 5 * 60  // 5 minutes
const LONG_BREAK = 15 * 60  // 15 minutes

export function FocusTimer() {
  const [state, setState] = useState<TimerState>("idle")
  const [timeLeft, setTimeLeft] = useState(FOCUS_DURATION)
  const [sessions, setSessions] = useState<Session[]>([])
  const [focusCount, setFocusCount] = useState(0)
  const [totalFocusToday, setTotalFocusToday] = useState(0)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const prevState = useRef<TimerState>("idle")

  const currentDuration = state === "break" 
    ? (focusCount % 4 === 0 && focusCount > 0 ? LONG_BREAK : SHORT_BREAK)
    : FOCUS_DURATION

  const progress = ((currentDuration - timeLeft) / currentDuration) * 100

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
  }

  const stopTimer = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  const completeSession = useCallback((type: "focus" | "break", duration: number) => {
    const session: Session = {
      id: crypto.randomUUID(),
      startedAt: Date.now() - duration * 1000,
      endedAt: Date.now(),
      type,
      duration,
    }
    setSessions(prev => [session, ...prev])
    
    if (type === "focus") {
      setFocusCount(prev => prev + 1)
      setTotalFocusToday(prev => prev + duration)
    }
  }, [])

  useEffect(() => {
    if (state === "focus" || state === "break") {
      intervalRef.current = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            stopTimer()
            completeSession(state as "focus" | "break", currentDuration)
            
            if (state === "focus") {
              setState("break")
              const breakDuration = (focusCount + 1) % 4 === 0 ? LONG_BREAK : SHORT_BREAK
              return breakDuration
            } else {
              setState("idle")
              return FOCUS_DURATION
            }
          }
          return prev - 1
        })
      }, 1000)
    }
    return () => stopTimer()
  }, [state, focusCount, currentDuration, stopTimer, completeSession])

  const handleStart = () => {
    if (state === "idle") {
      setState("focus")
      setTimeLeft(FOCUS_DURATION)
    } else if (state === "paused") {
      setState(prevState.current)
    }
  }

  const handlePause = () => {
    prevState.current = state
    setState("paused")
    stopTimer()
  }

  const handleReset = () => {
    stopTimer()
    setState("idle")
    setTimeLeft(FOCUS_DURATION)
  }

  const handleSkip = () => {
    stopTimer()
    if (state === "focus") {
      completeSession("focus", currentDuration - timeLeft)
      setState("break")
      const breakDuration = (focusCount + 1) % 4 === 0 ? LONG_BREAK : SHORT_BREAK
      setTimeLeft(breakDuration)
    } else if (state === "break") {
      completeSession("break", currentDuration - timeLeft)
      setState("idle")
      setTimeLeft(FOCUS_DURATION)
    }
  }

  const stateColors = {
    idle: "text-muted-foreground",
    focus: "text-red-400",
    break: "text-green-400",
    paused: "text-yellow-400",
  }

  const stateLabels = {
    idle: "Ready",
    focus: "Focus Time",
    break: focusCount % 4 === 0 && focusCount > 0 ? "Long Break" : "Short Break",
    paused: "Paused",
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-4 py-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Timer className="h-5 w-5 text-primary" />
          Focus Timer
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Pomodoro technique — 25min focus, 5min break
        </p>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center gap-8 p-8">
        {/* Timer circle */}
        <div className="relative w-64 h-64">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
            <circle
              cx="50" cy="50" r="45"
              fill="none"
              stroke="currentColor"
              className="text-muted/20"
              strokeWidth="3"
            />
            <circle
              cx="50" cy="50" r="45"
              fill="none"
              stroke="currentColor"
              className={stateColors[state]}
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={`${2 * Math.PI * 45}`}
              strokeDashoffset={`${2 * Math.PI * 45 * (1 - progress / 100)}`}
              style={{ transition: "stroke-dashoffset 1s linear" }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={`text-5xl font-mono font-bold ${stateColors[state]}`}>
              {formatTime(timeLeft)}
            </span>
            <span className={`text-sm mt-2 font-medium ${stateColors[state]}`}>
              {stateLabels[state]}
            </span>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-3">
          {state === "idle" || state === "paused" ? (
            <Button size="lg" onClick={handleStart} className="gap-2 px-8">
              <Play className="h-5 w-5" />
              {state === "idle" ? "Start Focus" : "Resume"}
            </Button>
          ) : (
            <Button size="lg" variant="outline" onClick={handlePause} className="gap-2 px-8">
              <Pause className="h-5 w-5" />
              Pause
            </Button>
          )}

          {state !== "idle" && (
            <>
              <Button size="lg" variant="ghost" onClick={handleSkip} className="gap-2">
                Skip
              </Button>
              <Button size="lg" variant="ghost" onClick={handleReset}>
                <RotateCcw className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-6 mt-4">
          <div className="flex flex-col items-center p-4 rounded-xl bg-muted/30 border">
            <Brain className="h-5 w-5 text-primary mb-2" />
            <span className="text-2xl font-bold">{focusCount}</span>
            <span className="text-xs text-muted-foreground">Sessions</span>
          </div>
          <div className="flex flex-col items-center p-4 rounded-xl bg-muted/30 border">
            <Timer className="h-5 w-5 text-green-400 mb-2" />
            <span className="text-2xl font-bold">{Math.floor(totalFocusToday / 60)}</span>
            <span className="text-xs text-muted-foreground">Minutes</span>
          </div>
          <div className="flex flex-col items-center p-4 rounded-xl bg-muted/30 border">
            <Coffee className="h-5 w-5 text-yellow-400 mb-2" />
            <span className="text-2xl font-bold">{sessions.filter(s => s.type === "break").length}</span>
            <span className="text-xs text-muted-foreground">Breaks</span>
          </div>
        </div>

        {/* Session history */}
        {sessions.length > 0 && (
          <div className="w-full max-w-md mt-4">
            <h3 className="text-sm font-medium mb-2 text-muted-foreground">Session History</h3>
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {sessions.slice(0, 10).map(s => (
                <div key={s.id} className="flex items-center gap-2 text-xs p-2 rounded bg-muted/20">
                  {s.type === "focus" ? (
                    <Brain className="h-3 w-3 text-red-400" />
                  ) : (
                    <Coffee className="h-3 w-3 text-green-400" />
                  )}
                  <span className="capitalize font-medium">{s.type}</span>
                  <span className="text-muted-foreground">— {Math.floor(s.duration / 60)}m</span>
                  <span className="ml-auto text-muted-foreground">
                    {new Date(s.endedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                  <CheckCircle2 className="h-3 w-3 text-green-500" />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
