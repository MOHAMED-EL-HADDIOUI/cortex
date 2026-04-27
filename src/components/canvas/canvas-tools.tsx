import { useState, useRef, useEffect } from "react"
import { Map, ZoomIn, ZoomOut, Maximize, MousePointer2, Move, Type, Square, Circle } from "lucide-react"
import { useCortexStore } from "@/stores/cortex-store"

interface MinimapProps {
  nodes: any[]
  viewport: { x: number; y: number; zoom: number }
  containerWidth: number
  containerHeight: number
  onViewportChange: (x: number, y: number) => void
}

export function CanvasMinimap({ nodes, viewport, containerWidth, containerHeight, onViewportChange }: MinimapProps) {
  const minimapRef = useRef<HTMLDivElement>(null)
  const [isDragging, setIsDragging] = useState(false)

  // Calculate bounds of all nodes
  const bounds = nodes.reduce(
    (acc, n) => ({
      minX: Math.min(acc.minX, n.position.x),
      maxX: Math.max(acc.maxX, n.position.x + 250), // est width
      minY: Math.min(acc.minY, n.position.y),
      maxY: Math.max(acc.maxY, n.position.y + 150), // est height
    }),
    { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity }
  )

  // Add padding
  const pad = 500
  const width = Math.max(containerWidth, bounds.maxX - bounds.minX + pad * 2)
  const height = Math.max(containerHeight, bounds.maxY - bounds.minY + pad * 2)
  
  const minX = isFinite(bounds.minX) ? bounds.minX - pad : 0
  const minY = isFinite(bounds.minY) ? bounds.minY - pad : 0

  const minimapSize = 160
  const scale = Math.min(minimapSize / width, minimapSize / height)
  
  const scaledWidth = width * scale
  const scaledHeight = height * scale

  // Viewport rect
  const vpWidth = (containerWidth / viewport.zoom) * scale
  const vpHeight = (containerHeight / viewport.zoom) * scale
  const vpX = (-viewport.x / viewport.zoom - minX) * scale
  const vpY = (-viewport.y / viewport.zoom - minY) * scale

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true)
    handlePointerMove(e)
    ;(e.target as Element).setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging || !minimapRef.current) return
    
    const rect = minimapRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top

    // Convert minimap coordinates back to canvas coordinates
    const canvasX = x / scale + minX
    const canvasY = y / scale + minY

    // Center viewport on click
    const targetX = -(canvasX - containerWidth / (2 * viewport.zoom)) * viewport.zoom
    const targetY = -(canvasY - containerHeight / (2 * viewport.zoom)) * viewport.zoom

    onViewportChange(targetX, targetY)
  }

  const handlePointerUp = (e: React.PointerEvent) => {
    setIsDragging(false)
    ;(e.target as Element).releasePointerCapture(e.pointerId)
  }

  return (
    <div className="absolute bottom-4 right-4 bg-background/90 backdrop-blur border rounded-lg shadow-lg overflow-hidden flex flex-col pointer-events-auto">
      <div className="bg-muted/50 px-2 py-1 text-[10px] font-medium text-muted-foreground border-b flex justify-between items-center">
        <span>Minimap</span>
        <span>{Math.round(viewport.zoom * 100)}%</span>
      </div>
      <div 
        ref={minimapRef}
        className="relative bg-muted/20 cursor-crosshair touch-none"
        style={{ width: scaledWidth, height: scaledHeight }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        {/* Nodes */}
        {nodes.map(n => (
          <div
            key={n.id}
            className="absolute bg-primary/40 rounded-[1px]"
            style={{
              left: (n.position.x - minX) * scale,
              top: (n.position.y - minY) * scale,
              width: 250 * scale,
              height: (n.data?.content?.length > 100 ? 150 : 80) * scale,
            }}
          />
        ))}
        {/* Viewport indicator */}
        <div 
          className="absolute border border-primary bg-primary/10 transition-transform duration-75"
          style={{
            left: vpX,
            top: vpY,
            width: vpWidth,
            height: vpHeight,
          }}
        />
      </div>
    </div>
  )
}

export function CanvasToolbar() {
  return (
    <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-background/90 backdrop-blur border rounded-full shadow-lg p-1.5 flex items-center gap-1 pointer-events-auto">
      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full bg-accent text-accent-foreground"><MousePointer2 className="h-4 w-4" /></Button>
      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-accent"><Move className="h-4 w-4" /></Button>
      <div className="w-px h-5 bg-border mx-1" />
      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-accent"><Type className="h-4 w-4" /></Button>
      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-accent"><Square className="h-4 w-4" /></Button>
      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-accent"><Circle className="h-4 w-4" /></Button>
      <div className="w-px h-5 bg-border mx-1" />
      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-accent"><ZoomOut className="h-4 w-4" /></Button>
      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-accent"><ZoomIn className="h-4 w-4" /></Button>
      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-accent"><Maximize className="h-4 w-4" /></Button>
    </div>
  )
}
