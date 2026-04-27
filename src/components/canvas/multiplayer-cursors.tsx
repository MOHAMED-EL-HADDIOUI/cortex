import { useEffect, useState } from "react"
import { useCortexStore } from "@/stores/cortex-store"
import { MousePointer2 } from "lucide-react"

interface Cursor {
  id: string
  x: number
  y: number
  color: string
  name: string
  lastUpdate: number
}

const FAKE_USERS = [
  { id: "u1", name: "Alice", color: "#f43f5e" },
  { id: "u2", name: "Bob", color: "#3b82f6" },
  { id: "u3", name: "Charlie", color: "#10b981" }
]

export function MultiplayerCursors({ containerRef }: { containerRef: React.RefObject<HTMLDivElement> }) {
  const collabPanelOpen = useCortexStore(s => s.collaborationPanelOpen)
  const [cursors, setCursors] = useState<Record<string, Cursor>>({})

  // Simulate cursor movement if collaboration panel is open
  useEffect(() => {
    if (!collabPanelOpen || !containerRef.current) return

    let animationFrame: number
    const updateCursors = () => {
      const rect = containerRef.current!.getBoundingClientRect()
      
      setCursors(prev => {
        const next = { ...prev }
        
        FAKE_USERS.forEach(user => {
          // Initialize or update
          if (!next[user.id]) {
            next[user.id] = {
              ...user,
              x: Math.random() * rect.width,
              y: Math.random() * rect.height,
              lastUpdate: Date.now()
            }
          } else {
            // Random walk
            const c = next[user.id]
            const targetX = c.x + (Math.random() - 0.5) * 50
            const targetY = c.y + (Math.random() - 0.5) * 50
            
            next[user.id] = {
              ...c,
              x: Math.max(0, Math.min(rect.width, targetX)),
              y: Math.max(0, Math.min(rect.height, targetY)),
              lastUpdate: Date.now()
            }
          }
        })
        
        return next
      })

      animationFrame = setTimeout(updateCursors, 500) as any
    }

    updateCursors()
    return () => clearTimeout(animationFrame)
  }, [collabPanelOpen, containerRef])

  if (!collabPanelOpen) return null

  return (
    <div className="absolute inset-0 pointer-events-none z-[100] overflow-hidden">
      {Object.values(cursors).map(cursor => (
        <div
          key={cursor.id}
          className="absolute transition-all duration-500 ease-out flex flex-col items-start drop-shadow-md"
          style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }}
        >
          <MousePointer2 
            className="w-5 h-5 -ml-1 -mt-1" 
            style={{ color: cursor.color, fill: cursor.color }} 
          />
          <div 
            className="text-[10px] text-white px-2 py-0.5 rounded-full mt-1 whitespace-nowrap font-medium tracking-wide shadow-sm"
            style={{ backgroundColor: cursor.color }}
          >
            {cursor.name}
          </div>
        </div>
      ))}
    </div>
  )
}
