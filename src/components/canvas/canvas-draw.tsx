import { useState, useRef, useEffect } from "react"
import { useReactFlow } from "@xyflow/react"

interface Point {
  x: number
  y: number
}

interface Stroke {
  id: string
  points: Point[]
  color: string
  width: number
}

interface CanvasDrawProps {
  isDrawingMode: boolean
  color: string
  width: number
}

export function CanvasDrawOverlay({ isDrawingMode, color, width }: CanvasDrawProps) {
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [currentStroke, setCurrentStroke] = useState<Point[]>([])
  const svgRef = useRef<SVGSVGElement>(null)
  const { screenToFlowPosition } = useReactFlow()

  useEffect(() => {
    const handleMouseUp = () => {
      if (currentStroke.length > 0) {
        setStrokes(prev => [...prev, {
          id: `stroke_${Date.now()}`,
          points: currentStroke,
          color,
          width
        }])
        setCurrentStroke([])
      }
    }
    window.addEventListener("mouseup", handleMouseUp)
    return () => window.removeEventListener("mouseup", handleMouseUp)
  }, [currentStroke, color, width])

  if (!isDrawingMode && strokes.length === 0) return null

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!isDrawingMode) return
    e.preventDefault()
    const point = screenToFlowPosition({ x: e.clientX, y: e.clientY })
    setCurrentStroke([point])
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDrawingMode || currentStroke.length === 0) return
    e.preventDefault()
    const point = screenToFlowPosition({ x: e.clientX, y: e.clientY })
    setCurrentStroke(prev => [...prev, point])
  }

  const renderStroke = (points: Point[]) => {
    if (points.length < 2) return ""
    const d = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ")
    return d
  }

  return (
    <svg 
      ref={svgRef}
      className={`absolute inset-0 w-full h-full z-40 ${isDrawingMode ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      style={{ overflow: "visible" }}
    >
      {strokes.map(s => (
        <path 
          key={s.id} 
          d={renderStroke(s.points)} 
          fill="none" 
          stroke={s.color} 
          strokeWidth={s.width} 
          strokeLinecap="round" 
          strokeLinejoin="round" 
        />
      ))}
      {currentStroke.length > 0 && (
        <path 
          d={renderStroke(currentStroke)} 
          fill="none" 
          stroke={color} 
          strokeWidth={width} 
          strokeLinecap="round" 
          strokeLinejoin="round" 
        />
      )}
    </svg>
  )
}
