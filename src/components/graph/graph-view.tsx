import { useEffect, useCallback, useState, useRef, useMemo } from "react"
import ForceGraph3D from "react-force-graph-3d"
import SpriteText from "three-spritetext"
import { Network, RefreshCw, ZoomIn, ZoomOut, Maximize, Layers, Tag, Lightbulb, AlertTriangle, Link2, X, Search, Loader2 } from "lucide-react"
import { ErrorBoundary } from "@/components/error-boundary"
import { useResearchStore } from "@/stores/research-store"
import { Button } from "@/components/ui/button"
import { useCortexStore } from "@/stores/cortex-store"
import { readFile } from "@/commands/fs"
import { buildCortexGraph, type GraphNode, type GraphEdge, type CommunityInfo } from "@/lib/cortex-graph"
import { findSurprisingConnections, detectKnowledgeGaps, type SurprisingConnection, type KnowledgeGap } from "@/lib/graph-insights"
import { queueResearch } from "@/lib/deep-research"
import { optimizeResearchTopic } from "@/lib/optimize-research-topic"
import { normalizePath } from "@/lib/path-utils"

const NODE_TYPE_COLORS: Record<string, string> = {
  entity: "#60a5fa",
  concept: "#c084fc",
  source: "#fb923c",
  query: "#4ade80",
  synthesis: "#f87171",
  overview: "#facc15",
  comparison: "#2dd4bf",
  other: "#94a3b8",
}

const NODE_TYPE_LABELS: Record<string, string> = {
  entity: "Entity",
  concept: "Concept",
  source: "Source",
  query: "Query",
  synthesis: "Synthesis",
  overview: "Overview",
  comparison: "Comparison",
  other: "Other",
}

const COMMUNITY_COLORS = [
  "#60a5fa", "#4ade80", "#fb923c", "#c084fc", "#f87171", "#2dd4bf", 
  "#facc15", "#f472b6", "#a78bfa", "#38bdf8", "#34d399", "#fbbf24"
]

type ColorMode = "type" | "community"

function nodeColor(type: string): string {
  return NODE_TYPE_COLORS[type] ?? NODE_TYPE_COLORS.other
}

function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return "rgba(${r},${g},${b},${alpha})"
}

export function GraphView() {
  const project = useCortexStore((s) => s.project)
  const dataVersion = useCortexStore((s) => s.dataVersion)
  const setSelectedFile = useCortexStore((s) => s.setSelectedFile)
  const setFileContent = useCortexStore((s) => s.setFileContent)

  const [nodes, setNodes] = useState<GraphNode[]>([])
  const [edges, setEdges] = useState<GraphEdge[]>([])
  const [communities, setCommunities] = useState<CommunityInfo[]>([])
  const [surprisingConns, setSurprisingConns] = useState<SurprisingConnection[]>([])
  const [knowledgeGaps, setKnowledgeGaps] = useState<KnowledgeGap[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hoveredType, setHoveredType] = useState<string | null>(null)
  const [colorMode, setColorMode] = useState<ColorMode>("type")
  const [showInsights, setShowInsights] = useState(false)
  const [highlightedNodes, setHighlightedNodes] = useState<Set<string>>(new Set())
  const [dismissedInsights, setDismissedInsights] = useState<Set<string>>(new Set())
  const [searchQuery, setSearchQuery] = useState("")
  const [filterType, setFilterType] = useState<string>("all")
  const [timeFilter, setTimeFilter] = useState(100) // 0 to 100 percentage


  
  const graphRef = useRef<any>()
  const containerRef = useRef<HTMLDivElement>(null)
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 })
  
  const [researchDialog, setResearchDialog] = useState<{
    loading: boolean
    topic: string
    queries: string[]
  } | null>(null)
  
  const lastLoadedVersion = useRef(-1)

  const loadGraph = useCallback(async () => {
    if (!project) return
    setLoading(true)
    setError(null)
    try {
      const result = await buildCortexGraph(normalizePath(project.path))
      setNodes(result.nodes)
      setEdges(result.edges)
      setCommunities(result.communities)
      setSurprisingConns(findSurprisingConnections(result.nodes, result.edges, result.communities))
      setKnowledgeGaps(detectKnowledgeGaps(result.nodes, result.edges, result.communities))
      lastLoadedVersion.current = useCortexStore.getState().dataVersion
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to build graph")
    } finally {
      setLoading(false)
    }
  }, [project])

  useEffect(() => {
    if (dataVersion !== lastLoadedVersion.current) {
      loadGraph()
    }
  }, [loadGraph, dataVersion])
  
  useEffect(() => {
    if (!containerRef.current) return
    const resizeObserver = new ResizeObserver(entries => {
      for (let entry of entries) {
        setDimensions({
          width: entry.contentRect.width,
          height: entry.contentRect.height
        })
      }
    })
    resizeObserver.observe(containerRef.current)
    return () => resizeObserver.disconnect()
  }, [])

  const handleNodeClick = useCallback(async (node: any) => {
    try {
      const content = await readFile(node.path)
      setSelectedFile(node.path)
      setFileContent(content)
      
      // Focus camera on node
      if (graphRef.current) {
        const distance = 40
        const distRatio = 1 + distance/Math.hypot(node.x, node.y, node.z)
        graphRef.current.cameraPosition(
          { x: node.x * distRatio, y: node.y * distRatio, z: node.z * distRatio },
          node,
          3000
        )
      }
    } catch (err) {
      console.error("Failed to open Cortex page:", err)
    }
  }, [setSelectedFile, setFileContent])

  const graphData = useMemo(() => {
    let filteredNodes = nodes
    if (filterType !== "all") {
      filteredNodes = nodes.filter(n => n.type === filterType)
    }

    if (timeFilter < 100 && filteredNodes.length > 0) {
      // Sort chronologically and take up to the percentage
      const sorted = [...filteredNodes].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
      const count = Math.max(1, Math.floor((timeFilter / 100) * sorted.length))
      filteredNodes = sorted.slice(0, count)
    }
    
    // Create a Set of filtered node IDs for fast lookup
    const filteredNodeIds = new Set(filteredNodes.map(n => n.id))

    // Filter edges: keep only edges where BOTH source and target are in the filtered nodes
    const filteredEdges = edges.filter(e => filteredNodeIds.has(e.source) && filteredNodeIds.has(e.target))

    return {
      nodes: filteredNodes.map(n => ({ ...n })),
      links: filteredEdges.map(e => ({ source: e.source, target: e.target, weight: e.weight }))
    }
  }, [nodes, edges, filterType, timeFilter])

  const effectiveHighlightedNodes = useMemo(() => {
    if (searchQuery.trim().length > 0) {
      const q = searchQuery.toLowerCase()
      const matching = nodes.filter(n => n.label.toLowerCase().includes(q) || (n as any).path?.toLowerCase().includes(q))
      return new Set(matching.map(n => n.id))
    }
    return highlightedNodes
  }, [highlightedNodes, nodes, searchQuery])
  
  const typeCounts = nodes.reduce<Record<string, number>>((acc, n) => {
    acc[n.type] = (acc[n.type] ?? 0) + 1
    return acc
  }, {})

  if (!project) return <div className="flex h-full items-center justify-center">Open a project to view</div>
  if (loading) return <div className="flex h-full items-center justify-center"><Loader2 className="animate-spin" /></div>
  if (error) return <div className="flex h-full items-center justify-center text-red-500">{error}</div>

  return (
    <div className="relative flex h-full flex-col">
      <div className="flex items-center justify-between border-b px-4 py-2 shrink-0">
        <div className="flex items-center gap-3">
          <Network className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">3D Knowledge Graph</span>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="rounded bg-muted px-1.5 py-0.5">{nodes.length} nodes</span>
            <span className="rounded bg-muted px-1.5 py-0.5">{edges.length} links</span>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button variant={colorMode === "type" ? "secondary" : "ghost"} size="sm" onClick={() => setColorMode("type")} className="text-xs h-7"><Tag className="h-3 w-3 mr-1" />Type</Button>
          <Button variant={colorMode === "community" ? "secondary" : "ghost"} size="sm" onClick={() => setColorMode("community")} className="text-xs h-7"><Layers className="h-3 w-3 mr-1" />Community</Button>
        </div>
      </div>

      <div className="border-b px-4 py-2 bg-muted/20 flex items-center gap-4 shrink-0">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-1.5 h-4 w-4 text-muted-foreground" />
          <input 
            type="text" 
            placeholder="Search nodes..." 
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-background border rounded-md pl-9 pr-3 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery("")} className="absolute right-2.5 top-1.5">
              <X className="h-4 w-4 text-muted-foreground hover:text-foreground" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Filter:</span>
          <select 
            value={filterType} 
            onChange={e => setFilterType(e.target.value)}
            className="bg-background border rounded-md px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="all">All Types</option>
            {Object.entries(NODE_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2 flex-1 max-w-xs ml-4">
          <span className="text-xs text-muted-foreground whitespace-nowrap">Timeline:</span>
          <input 
            type="range" 
            min="1" 
            max="100" 
            value={timeFilter} 
            onChange={e => setTimeFilter(parseInt(e.target.value))}
            className="w-full accent-primary"
            title="Drag to see how the graph evolved over time"
          />
          <span className="text-xs text-muted-foreground w-8 text-right">{timeFilter}%</span>
        </div>
      </div>

      <div className="flex flex-1 min-h-0 bg-black">
        <div ref={containerRef} className="relative flex-1 min-w-0 overflow-hidden">
          <ErrorBoundary>
            <ForceGraph3D
              ref={graphRef}
              width={dimensions.width}
              height={dimensions.height}
              graphData={graphData}
              nodeLabel="label"
              nodeColor={n => {
                if (effectiveHighlightedNodes.size > 0 && !effectiveHighlightedNodes.has(n.id)) return "#333333"
                return colorMode === "community" ? COMMUNITY_COLORS[n.community % COMMUNITY_COLORS.length] : nodeColor(n.type)
              }}
              nodeThreeObject={node => {
                const isHighlighted = effectiveHighlightedNodes.size > 0 && effectiveHighlightedNodes.has(node.id)
                const isDimmed = effectiveHighlightedNodes.size > 0 && !effectiveHighlightedNodes.has(node.id)
                
                const sprite = new SpriteText(node.label)
                sprite.color = isDimmed ? "#555" : (colorMode === "community" ? COMMUNITY_COLORS[node.community % COMMUNITY_COLORS.length] : nodeColor(node.type))
                sprite.textHeight = isHighlighted ? 12 : 8
                sprite.fontWeight = isHighlighted ? "bold" : "normal"
                return sprite
              }}
              linkColor={() => "rgba(255,255,255,0.2)"}
              linkWidth={1}
              onNodeClick={handleNodeClick}
              backgroundColor="#0f172a"
            />
          </ErrorBoundary>
        </div>
      </div>
    </div>
  )
}
