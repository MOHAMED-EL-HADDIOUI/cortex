import { useCallback, useState, useEffect, useRef, useMemo } from "react"
import {
  ReactFlow,
  MiniMap,
  Controls,
  Background,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  Edge,
  Node,
  BackgroundVariant,
  useReactFlow,
  ReactFlowProvider,
  Panel,
  NodeResizer,
  type NodeProps,
  type EdgeProps,
  getBezierPath,
  EdgeLabelRenderer,
  Handle,
  Position,
  MarkerType,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { streamChat } from "@/lib/llm-client"
import { useCortexStore } from "@/stores/cortex-store"
import { Button } from "@/components/ui/button"
import {
  Map, Save, Loader2, Lightbulb, CheckSquare, HelpCircle,
  StickyNote, Trash2, Type, Maximize2,
  Lock, Unlock, Grid3X3, Sparkles, Image as ImageIcon,
  FileText, Swords, Download, LayoutGrid, Network, CircleDot, AlignLeft, Send, Bot,
  ZoomIn, ZoomOut, Focus, Layers, Globe, Camera, Plus,
  Undo, Redo, AlignCenter, AlignRight, AlignVerticalJustifyStart, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd
} from "lucide-react"
import { readFile, writeFile } from "@/commands/fs"
import { autoLayout, type LayoutStrategy } from "@/lib/canvas-layout"
import { webSearch } from "@/lib/web-search"
import { toPng } from "html-to-image"

import { CanvasTemplateSelector, type CanvasTemplate } from "./canvas-templates"
import { CanvasDrawOverlay } from "./canvas-draw"
import { MultiplayerCursors } from "./multiplayer-cursors"

// ─── Node color themes ────────────────────────────────────────
const NODE_COLORS = {
  purple:  { bg: "from-purple-500/20 to-purple-600/10", border: "border-purple-500/60", dot: "#a855f7", text: "text-purple-300" },
  blue:    { bg: "from-blue-500/20 to-blue-600/10",     border: "border-blue-500/60",   dot: "#3b82f6", text: "text-blue-300"   },
  emerald: { bg: "from-emerald-500/20 to-emerald-600/10", border: "border-emerald-500/60", dot: "#10b981", text: "text-emerald-300" },
  amber:   { bg: "from-amber-500/20 to-amber-600/10",   border: "border-amber-500/60",  dot: "#f59e0b", text: "text-amber-300"  },
  rose:    { bg: "from-rose-500/20 to-rose-600/10",      border: "border-rose-500/60",   dot: "#f43f5e", text: "text-rose-300"   },
  cyan:    { bg: "from-cyan-500/20 to-cyan-600/10",      border: "border-cyan-500/60",   dot: "#06b6d4", text: "text-cyan-300"   },
  slate:   { bg: "from-slate-500/15 to-slate-600/10",    border: "border-slate-500/50",  dot: "#64748b", text: "text-slate-300"  },
} as const
type ColorKey = keyof typeof NODE_COLORS

const NODE_TYPE_ICONS: Record<string, { icon: typeof Lightbulb; label: string; defaultColor: ColorKey }> = {
  idea:     { icon: Lightbulb,    label: "Idea",     defaultColor: "amber"   },
  task:     { icon: CheckSquare,  label: "Task",     defaultColor: "emerald" },
  question: { icon: HelpCircle,   label: "Question", defaultColor: "blue"    },
  note:     { icon: StickyNote,   label: "Note",     defaultColor: "purple"  },
  markdown: { icon: Type,         label: "Page",     defaultColor: "cyan"    },
  image:    { icon: ImageIcon,    label: "Image",    defaultColor: "slate"   },
  synthesis:{ icon: Sparkles,     label: "Insight",  defaultColor: "rose"    },
}

// ─── Editable Rich Node ───────────────────────────────────────
function EditableNode({ id, data, selected }: NodeProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [editLabel, setEditLabel] = useState(data.label as string)
  const [editExcerpt, setEditExcerpt] = useState((data.excerpt as string) || "")
  const labelRef = useRef<HTMLInputElement>(null)
  const [isResearching, setIsResearching] = useState(false)
  const { setNodes, setEdges, getNodes } = useReactFlow()
  const project = useCortexStore(s => s.project)
  const llmConfig = useCortexStore(s => s.llmConfig)
  const searchApiConfig = useCortexStore(s => s.searchApiConfig)

  const colorKey = (data.color as ColorKey) || "purple"
  const colors = NODE_COLORS[colorKey]
  const nodeKind = (data.nodeKind as string) || "note"
  const typeInfo = NODE_TYPE_ICONS[nodeKind] || NODE_TYPE_ICONS.note
  const Icon = typeInfo.icon
  const isCompleted = data.completed as boolean

  useEffect(() => {
    if (isEditing && labelRef.current) {
      labelRef.current.focus()
      labelRef.current.select()
    }
  }, [isEditing])

  const commitEdit = useCallback(() => {
    window.dispatchEvent(new CustomEvent('cortex-take-snapshot'))
    setIsEditing(false)
    
    // Bi-directional link check
    const linkMatches = [...editExcerpt.matchAll(/\[\[(.*?)\]\]/g)]
    
    setNodes((nds) => {
      let newNodes = [...nds]
      const nodeIndex = newNodes.findIndex(n => n.id === id)
      if (nodeIndex === -1) return nds

      newNodes[nodeIndex] = { ...newNodes[nodeIndex], data: { ...newNodes[nodeIndex].data, label: editLabel, excerpt: editExcerpt } }

      if (linkMatches.length === 0) return newNodes

      let newEdges: Edge[] = []
      let offsetY = 120
      
      for (const match of linkMatches) {
        const linkLabel = match[1]
        const existingNode = newNodes.find(n => (n.data.label as string).toLowerCase() === linkLabel.toLowerCase())
        
        let targetId = existingNode?.id
        
        if (!existingNode) {
          targetId = `node_linked_${Date.now()}_${Math.random()}`
          newNodes.push({
            id: targetId,
            type: "note",
            position: { x: newNodes[nodeIndex].position.x + 300, y: newNodes[nodeIndex].position.y + offsetY },
            data: { label: linkLabel, excerpt: "Auto-generated from link", nodeKind: "note", color: "blue", completed: false },
          })
          offsetY += 120
        }

        if (targetId) {
          newEdges.push({
            id: `edge_${id}_${targetId}_${Date.now()}`,
            source: id,
            target: targetId,
            type: "labeled",
            animated: true,
            data: { label: "links to" },
            markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: "#3b82f6" }
          })
        }
      }

      if (newEdges.length > 0) {
        setTimeout(() => {
          setEdges(eds => {
            const filteredNew = newEdges.filter(ne => !eds.some(e => e.source === ne.source && e.target === ne.target))
            return [...eds, ...filteredNew]
          })
        }, 10)
      }

      return newNodes
    })
  }, [id, editLabel, editExcerpt, setNodes, setEdges])

  const toggleComplete = useCallback(() => {
    setNodes((nds) =>
      nds.map((n) =>
        n.id === id
          ? { ...n, data: { ...n.data, completed: !n.data.completed } }
          : n
      )
    )
  }, [id, setNodes])

  const handleExportNode = useCallback(async () => {
    if (!project) return;
    try {
      const safeLabel = (data.label as string).replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'export';
      const filepath = `${project.path}/cortex/${safeLabel}_${Date.now()}.md`;
      const content = `# ${data.label}\n\n${data.excerpt}`;
      await writeFile(filepath, content);
      alert(`Saved to: ${filepath}`);
    } catch (e) {
      console.error("Export failed", e);
    }
  }, [project, data.label, data.excerpt]);

  const handleDeepResearch = useCallback(async () => {
    if (!searchApiConfig || searchApiConfig.provider === "none") {
      alert("Please configure Tavily Search in Settings to use Deep Research.");
      return;
    }
    if (!llmConfig || !llmConfig.apiKey) return;
    
    setIsResearching(true);
    let currentFindings = "";
    
    try {
      const results = await webSearch(data.label as string, searchApiConfig, 3);
      const searchContext = results.map(r => `[${r.title}](${r.url})\n${r.snippet}`).join("\n\n");
      
      await streamChat(
        llmConfig,
        [{ role: "user", content: `Research the following idea deeply: ${data.label}\n\nContext: ${data.excerpt}\n\nWeb Search Results:\n${searchContext}\n\nSynthesize these findings concisely.` }],
        {
          onToken: (token: string) => {
            currentFindings += token;
          },
          onDone: () => {},
          onError: () => {},
        },
        new AbortController().signal
      );
      
      const researchId = `node_research_${Date.now()}`;
      const myPos = getNodes().find(n => n.id === id)?.position || { x: 0, y: 0 };
      
      const newNode: Node = {
        id: researchId,
        type: "note",
        position: { x: myPos.x + 350, y: myPos.y },
        width: 350,
        data: {
          label: `Research: ${data.label}`,
          excerpt: currentFindings || "No additional insights found.",
          nodeKind: "synthesis",
          color: "rose",
          completed: false
        }
      };
      
      setNodes(nds => [...nds, newNode]);
      setEdges(eds => [...eds, {
        id: `edge_${id}_${researchId}`,
        source: id,
        target: researchId,
        type: "labeled",
        animated: true,
        data: { label: "findings" },
        markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: "#f43f5e" }
      }]);
    } catch (err) {
      console.error(err);
      alert("Research failed.");
    } finally {
      setIsResearching(false);
    }
  }, [data.label, data.excerpt, id, llmConfig, searchApiConfig, setNodes, setEdges, getNodes]);

  return (
    <div
      onDoubleClick={() => setIsEditing(true)}
      className={`
        group relative rounded-xl border-2 ${colors.border}
        bg-gradient-to-br ${colors.bg} backdrop-blur-md
        shadow-lg transition-all duration-200 h-full w-full
        ${selected ? "ring-2 ring-primary/50 shadow-primary/20 shadow-xl scale-[1.02]" : "hover:shadow-xl"}
        ${isCompleted ? "opacity-60" : ""}
      `}
      style={{ minWidth: 100, minHeight: 50 }}
    >
      <NodeResizer 
        isVisible={selected} 
        minWidth={150} 
        minHeight={100} 
        lineClassName="border-primary/50"
        handleClassName="h-3 w-3 bg-background border-2 border-primary rounded-full"
        onResizeStart={() => window.dispatchEvent(new CustomEvent('cortex-take-snapshot'))}
      />

      {/* Floating Node Toolbar (on hover) */}
      <div className="absolute -top-10 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 flex items-center gap-1 bg-card/95 backdrop-blur-xl border border-border/50 shadow-xl rounded-full px-2 py-1 z-50 transition-all duration-200 pointer-events-none group-hover:pointer-events-auto translate-y-2 group-hover:translate-y-0">
        {(Object.keys(NODE_COLORS) as ColorKey[]).map(ck => (
          <button
            key={ck}
            onClick={(e) => {
              e.stopPropagation()
              window.dispatchEvent(new CustomEvent('cortex-take-snapshot'))
              setNodes(nds => nds.map(n => n.id === id ? { ...n, data: { ...n.data, color: ck } } : n))
            }}
            className={`h-4 w-4 rounded-full border border-white/10 transition-transform hover:scale-125 ${ck === colorKey ? 'ring-2 ring-primary ring-offset-1 ring-offset-background' : ''}`}
            style={{ backgroundColor: NODE_COLORS[ck].dot }}
            title={ck}
          />
        ))}
        <div className="w-px h-4 bg-border/50 mx-1" />
        <button
          onClick={(e) => { 
            e.stopPropagation()
            window.dispatchEvent(new CustomEvent('cortex-take-snapshot'))
            setNodes(nds => nds.filter(n => n.id !== id)) 
          }}
          className="h-6 w-6 flex items-center justify-center text-rose-400 hover:text-rose-300 hover:bg-rose-500/20 rounded-full transition-colors"
          title="Delete node"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      
      {/* Visual connection points (Handles) */}
      <Handle type="target" position={Position.Top} className="w-3 h-3 bg-primary border-2 border-background opacity-0 group-hover:opacity-100 transition-opacity" />
      <Handle type="source" position={Position.Bottom} className="w-3 h-3 bg-primary border-2 border-background opacity-0 group-hover:opacity-100 transition-opacity" />
      <Handle type="target" position={Position.Left} id="left" className="w-3 h-3 bg-primary border-2 border-background opacity-0 group-hover:opacity-100 transition-opacity" />
      <Handle type="source" position={Position.Right} id="right" className="w-3 h-3 bg-primary border-2 border-background opacity-0 group-hover:opacity-100 transition-opacity" />

      {/* Header bar */}
      <div className={`flex items-center gap-1.5 px-3 py-1.5 border-b ${colors.border} rounded-t-xl`}>
        {nodeKind === "task" ? (
          <button onClick={toggleComplete} className="shrink-0">
            <CheckSquare className={`h-3.5 w-3.5 ${isCompleted ? "text-emerald-400" : "text-muted-foreground"}`} />
          </button>
        ) : (
          <Icon className={`h-3.5 w-3.5 shrink-0 ${colors.text}`} />
        )}
        <span className={`text-[10px] font-medium uppercase tracking-wider ${colors.text}`}>
          {typeInfo.label}
        </span>
      </div>

      {/* Content */}
      <div className="px-3 py-2">
        {isEditing ? (
          <div className="flex flex-col gap-1.5">
            <input
              ref={labelRef}
              value={editLabel}
              onChange={(e) => setEditLabel(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") commitEdit(); if (e.key === "Escape") setIsEditing(false) }}
              className="w-full bg-transparent border-b border-primary/40 text-sm font-semibold text-foreground outline-none placeholder:text-muted-foreground/50 pb-0.5"
              placeholder="Title..."
            />
            <textarea
              value={editExcerpt}
              onChange={(e) => setEditExcerpt(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Escape") setIsEditing(false) }}
              onBlur={commitEdit}
              rows={3}
              className="w-full bg-transparent border border-border/30 rounded text-xs text-muted-foreground outline-none resize-none p-1.5 placeholder:text-muted-foreground/40"
              placeholder="Add details..."
            />
            <div className="flex justify-end">
              <button onClick={commitEdit} className="text-[10px] text-primary hover:underline">Done</button>
            </div>
          </div>
        ) : (
          <>
            <div className={`font-semibold text-sm text-foreground leading-snug ${isCompleted ? "line-through" : ""}`}>
              {data.label as string}
            </div>
            {nodeKind === "image" ? (
              <img src={data.excerpt as string} alt="node" className="w-full h-auto mt-2 rounded object-contain pointer-events-none" />
            ) : data.excerpt ? (
              <div className="text-xs text-muted-foreground mt-1 leading-relaxed markdown-body prose prose-sm dark:prose-invert max-w-none overflow-y-auto no-scrollbar" style={{ maxHeight: "calc(100% - 30px)" }}>
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{data.excerpt as string}</ReactMarkdown>
              </div>
            ) : (
              <div className="text-[10px] text-muted-foreground/40 mt-1 italic">Double-click to edit</div>
            )}
          </>
        )}
      </div>

      {/* Action toolbar (visible on hover/select) */}
      <div className={`absolute -bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-1 transition-opacity duration-200 bg-background/90 backdrop-blur-md px-2 py-1 rounded-full border border-border/50 shadow-xl ${selected ? "opacity-100 z-50" : "opacity-0 group-hover:opacity-80 pointer-events-none group-hover:pointer-events-auto"}`}>
        {(Object.keys(NODE_COLORS) as ColorKey[]).map((ck) => (
          <button
            key={ck}
            onClick={() => {
              setNodes((nds) =>
                nds.map((n) => n.id === id ? { ...n, data: { ...n.data, color: ck } } : n)
              )
            }}
            className="w-3.5 h-3.5 rounded-full border border-white/20 transition-transform hover:scale-125 mx-0.5"
            style={{ backgroundColor: NODE_COLORS[ck].dot }}
            title={`Set color: ${ck}`}
          />
        ))}
        <div className="w-px h-3.5 bg-border/80 mx-1" />
        <button
          onClick={handleExportNode}
          className="text-muted-foreground hover:text-foreground transition-colors p-0.5 rounded-full hover:bg-muted"
          title="Export node to Markdown file"
        >
          <Download className="h-3 w-3" />
        </button>
        <div className="w-px h-3.5 bg-border/80 mx-0.5" />
        <button
          onClick={handleDeepResearch}
          disabled={isResearching}
          className="text-rose-400 hover:text-rose-300 transition-colors p-0.5 rounded-full hover:bg-rose-500/10 disabled:opacity-50"
          title="Deep Research this idea"
        >
          {isResearching ? <Loader2 className="h-3 w-3 animate-spin" /> : <Globe className="h-3 w-3" />}
        </button>
      </div>
    </div>
  )
}

// ─── Labeled Edge ─────────────────────────────────────────────
function LabeledEdge({
  id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition,
  data, style, markerEnd, selected,
}: EdgeProps) {
  const [edgePath, labelX, labelY] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition })
  const [isEditing, setIsEditing] = useState(false)
  const [label, setLabel] = useState((data?.label as string) || "")
  const { setEdges } = useReactFlow()

  const commitLabel = useCallback(() => {
    setIsEditing(false)
    setEdges((eds) =>
      eds.map((e) => e.id === id ? { ...e, data: { ...e.data, label } } : e)
    )
  }, [id, label, setEdges])

  return (
    <>
      <path
        id={id}
        className={`react-flow__edge-path ${selected ? "!stroke-primary" : ""}`}
        d={edgePath}
        style={{ ...style, strokeWidth: selected ? 3 : 2, stroke: selected ? "#a855f7" : "#6366f1", filter: "drop-shadow(0 0 3px rgba(99,102,241,0.3))" }}
        markerEnd={markerEnd}
      />
      <EdgeLabelRenderer>
        <div
          style={{ position: "absolute", transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`, pointerEvents: "all" }}
          className="nodrag nopan"
        >
          {isEditing ? (
            <input
              autoFocus
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              onBlur={commitLabel}
              onKeyDown={(e) => { if (e.key === "Enter") commitLabel(); if (e.key === "Escape") setIsEditing(false) }}
              className="bg-background/90 border border-primary/50 rounded px-2 py-0.5 text-xs text-foreground outline-none backdrop-blur-sm w-24 text-center shadow-lg"
              placeholder="Label..."
            />
          ) : (
            <div className="flex items-center gap-1 group/edge">
              <div
                onDoubleClick={() => setIsEditing(true)}
                className={`text-[10px] px-2 py-0.5 rounded-full transition-all cursor-pointer font-medium backdrop-blur-md shadow-sm border ${
                  label
                    ? "bg-indigo-500/20 text-indigo-200 border-indigo-500/40"
                    : "bg-background/60 text-muted-foreground/50 border-border/20 hover:border-border/60"
                } ${selected ? "ring-1 ring-primary/50" : ""}`}
                title="Double-click to label"
              >
                {label || "+"}
              </div>
              <button 
                 onClick={(e) => { 
                   e.stopPropagation();
                   window.dispatchEvent(new CustomEvent('cortex-take-snapshot')); 
                   setEdges(eds => eds.filter(e => e.id !== id));
                 }}
                 className="opacity-0 group-hover/edge:opacity-100 h-5 w-5 flex items-center justify-center bg-rose-500/10 text-rose-400 rounded-full hover:bg-rose-500/20 transition-all shadow-sm"
                 title="Delete connection"
              >
                <Trash2 className="h-2.5 w-2.5" />
              </button>
            </div>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  )
}

const nodeTypes = { idea: EditableNode, task: EditableNode, question: EditableNode, note: EditableNode, markdown: EditableNode, image: EditableNode, synthesis: EditableNode }
const edgeTypes = { labeled: LabeledEdge }

const defaultNodes: Node[] = [
  {
    id: "welcome_1",
    type: "idea",
    position: { x: 200, y: 120 },
    data: { label: "Welcome to Canvas", excerpt: "Drag nodes from the sidebar, connect ideas, double-click to edit.", nodeKind: "idea", color: "amber" },
  },
  {
    id: "welcome_2",
    type: "note",
    position: { x: 500, y: 200 },
    data: { label: "Try it out!", excerpt: "Use the toolbar below to create different node types.", nodeKind: "note", color: "purple" },
  },
]

// ─── Canvas Inner ─────────────────────────────────────────────
function CanvasInner() {
  const project = useCortexStore((s) => s.project)
  const llmConfig = useCortexStore((s) => s.llmConfig)
  const focusMode = useCortexStore((s) => s.focusMode)
  const fileTree = useCortexStore((s) => s.fileTree)
  const setFocusMode = useCortexStore((s) => s.setFocusMode)
  const [activeCanvas, setActiveCanvas] = useState("canvas.json")
  const [isCreatingCanvas, setIsCreatingCanvas] = useState(false)
  const [newCanvasName, setNewCanvasName] = useState("")
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const [nodeCount, setNodeCount] = useState(2)
  const [isSaving, setIsSaving] = useState(false)
  const [isLoaded, setIsLoaded] = useState(false)
  const [isLocked, setIsLocked] = useState(false)
  const [isDrawingMode, setIsDrawingMode] = useState(false)
  const [showGrid, setShowGrid] = useState(true)
  const [showMiniMap, setShowMiniMap] = useState(true)
  const [showTemplates, setShowTemplates] = useState(false)
  const lastClickRef = useRef<number>(0)
  const [isSynthesizing, setIsSynthesizing] = useState(false)
  const [isCompiling, setIsCompiling] = useState(false)
  const { screenToFlowPosition, fitView, zoomIn, zoomOut } = useReactFlow()
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [lastSaved, setLastSaved] = useState<string | null>(null)
  const [isLayouting, setIsLayouting] = useState(false)
  const [showLayoutMenu, setShowLayoutMenu] = useState(false)
  const [aiPrompt, setAiPrompt] = useState("")
  const [isAiEditing, setIsAiEditing] = useState(false)
  const reactFlowWrapper = useRef<HTMLDivElement>(null)

  // History for Undo/Redo
  const [past, setPast] = useState<{ nodes: Node[]; edges: Edge[] }[]>([])
  const [future, setFuture] = useState<{ nodes: Node[]; edges: Edge[] }[]>([])

  const takeSnapshot = useCallback(() => {
    setPast((p) => [...p.slice(-49), { nodes: [...nodes], edges: [...edges] }])
    setFuture([])
  }, [nodes, edges])

  const undo = useCallback(() => {
    if (past.length === 0) return
    const previous = past[past.length - 1]
    const newPast = past.slice(0, past.length - 1)
    
    setFuture((f) => [{ nodes: [...nodes], edges: [...edges] }, ...f.slice(0, 49)])
    setNodes(previous.nodes)
    setEdges(previous.edges)
    setPast(newPast)
  }, [past, nodes, edges, setNodes, setEdges])

  const redo = useCallback(() => {
    if (future.length === 0) return
    const next = future[0]
    const newFuture = future.slice(1)

    setPast((p) => [...p.slice(-49), { nodes: [...nodes], edges: [...edges] }])
    setNodes(next.nodes)
    setEdges(next.edges)
    setFuture(newFuture)
  }, [future, nodes, edges, setNodes, setEdges])

  // Alignment Logic
  const alignNodes = useCallback((direction: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => {
    const selectedNodes = nodes.filter(n => n.selected)
    if (selectedNodes.length < 2) return

    takeSnapshot()

    const minX = Math.min(...selectedNodes.map(n => n.position.x))
    const maxX = Math.max(...selectedNodes.map(n => n.position.x + (n.measured?.width || n.width || 0)))
    const minY = Math.min(...selectedNodes.map(n => n.position.y))
    const maxY = Math.max(...selectedNodes.map(n => n.position.y + (n.measured?.height || n.height || 0)))
    
    const centerX = (minX + maxX) / 2
    const centerY = (minY + maxY) / 2

    setNodes(nds => nds.map(n => {
      if (!n.selected) return n
      const w = n.measured?.width || n.width || 0
      const h = n.measured?.height || n.height || 0
      
      let newPos = { ...n.position }
      if (direction === 'left') newPos.x = minX
      if (direction === 'right') newPos.x = maxX - w
      if (direction === 'center') newPos.x = centerX - w / 2
      if (direction === 'top') newPos.y = minY
      if (direction === 'bottom') newPos.y = maxY - h
      if (direction === 'middle') newPos.y = centerY - h / 2
      
      return { ...n, position: newPos }
    }))
  }, [nodes, setNodes, takeSnapshot])

  // Global event listener for snapshots from children components
  useEffect(() => {
    const handleSnapshotRequest = () => takeSnapshot()
    window.addEventListener('cortex-take-snapshot', handleSnapshotRequest)
    return () => window.removeEventListener('cortex-take-snapshot', handleSnapshotRequest)
  }, [takeSnapshot])



  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault()
        undo()
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault()
        redo()
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        takeSnapshot()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [undo, redo, takeSnapshot])

  // Stats
  const stats = useMemo(() => ({
    nodes: nodes.length,
    edges: edges.length,
    ideas: nodes.filter((n) => n.data.nodeKind === "idea").length,
    tasks: nodes.filter((n) => n.data.nodeKind === "task").length,
    completed: nodes.filter((n) => n.data.completed).length,
  }), [nodes, edges])

  // Canvas List
  const canvasFiles = useMemo(() => {
    const findCortexFolder = (nodesList: any[]): any => {
      for (const n of nodesList) {
        if (n.name === "cortex" && n.isDir) return n;
        if (n.children) {
          const found = findCortexFolder(n.children);
          if (found) return found;
        }
      }
      return null;
    }
    const cortexDir = findCortexFolder(fileTree);
    if (!cortexDir || !cortexDir.children) return ["canvas.json"];
    
    const canvases = cortexDir.children
      .filter((c: any) => !c.isDir && c.name.startsWith("canvas") && c.name.endsWith(".json"))
      .map((c: any) => c.name);
      
    if (!canvases.includes("canvas.json")) canvases.push("canvas.json");
    return Array.from(new Set(canvases)).sort();
  }, [fileTree])

  // Load canvas
  useEffect(() => {
    if (!project) return
    setIsLoaded(false)
    const loadCanvas = async () => {
      try {
        const canvasPath = `${project.path}/cortex/canvas.json`
        const content = await readFile(canvasPath)
        const parsed = JSON.parse(content)
        if (parsed.nodes && parsed.edges) {
          setNodes(parsed.nodes)
          setEdges(parsed.edges)
          setNodeCount(parsed.nodes.length + 1)
        }
      } catch {
        setNodes(defaultNodes)
        setEdges([{
          id: "welcome_edge", source: "welcome_1", target: "welcome_2", type: "labeled",
          animated: true, data: { label: "get started" },
        }])
      } finally {
        setIsLoaded(true)
      }
    }
    loadCanvas()
  }, [project, activeCanvas, setNodes, setEdges])

  // Auto-save debounce (5 seconds after last change)
  useEffect(() => {
    if (!isLoaded || !project) return
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current)
    saveTimeoutRef.current = setTimeout(() => {
      const canvasPath = `${project.path}/cortex/${activeCanvas}`
      const data = JSON.stringify({ nodes, edges }, null, 2)
      writeFile(canvasPath, data).then(() => {
        setLastSaved(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }))
      }).catch(() => {})
    }, 5000)
    return () => { if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current) }
  }, [nodes, edges, isLoaded, project])

  // Connections with Auto-labeling
  const onConnect = useCallback(
    (params: Connection) => {
      takeSnapshot()
      const edgeId = `edge_${Date.now()}`
      setEdges((eds) => addEdge({
        ...params, id: edgeId, type: "labeled", animated: true, data: { label: "" },
      }, eds))

      if (!llmConfig?.apiKey) return

      const sourceNode = nodes.find(n => n.id === params.source)
      const targetNode = nodes.find(n => n.id === params.target)
      if (sourceNode && targetNode) {
        const prompt = `I am connecting two ideas in a knowledge graph.\nSource Idea: ${sourceNode.data.label} - ${sourceNode.data.excerpt}\nTarget Idea: ${targetNode.data.label} - ${targetNode.data.excerpt}\nProvide a VERY SHORT (1-3 words) label for this relationship (e.g., "Supports", "Example of", "Contradicts", "Leads to"). Output ONLY the label without quotes.`
        
        let label = ""
        streamChat(
          llmConfig,
          [{ role: "user", content: prompt }],
          {
            onToken: (t) => { label += t },
            onDone: () => {
              const finalLabel = label.replace(/['"]/g, "").trim()
              setEdges(eds => eds.map(e => e.id === edgeId ? { ...e, data: { ...e.data, label: finalLabel } } : e))
            },
            onError: (err) => console.error("Auto-label failed", err)
          },
          new AbortController().signal
        ).catch(() => {})
      }
    },
    [setEdges, nodes, llmConfig, takeSnapshot],
  )

  // Create node of a specific kind
  const createNode = useCallback((kind: string) => {
    takeSnapshot()
    const typeInfo = NODE_TYPE_ICONS[kind] || NODE_TYPE_ICONS.note
    const newNode: Node = {
      id: `node_${Date.now()}_${nodeCount}`,
      type: kind,
      position: { x: 150 + Math.random() * 300, y: 150 + Math.random() * 300 },
      width: 250,
      height: 150,
      data: {
        label: `${typeInfo.label} ${nodeCount}`,
        excerpt: "",
        nodeKind: kind,
        color: typeInfo.defaultColor,
        completed: false,
      },
    }
    setNodes((nds) => nds.concat(newNode))
    setNodeCount((c) => c + 1)
  }, [nodeCount, setNodes, takeSnapshot])

  const handleTemplateSelect = useCallback((template: CanvasTemplate) => {
    takeSnapshot()
    if (template.id === "blank") {
      setNodes([])
      setEdges([])
    } else {
      // Offset IDs to avoid collisions if adding to existing
      const offset = Date.now()
      const newNodes = template.nodes.map(n => ({
        ...n,
        id: `${n.id}_${offset}`
      }))
      const newEdges = template.edges.map(e => ({
        ...e,
        id: `${e.id}_${offset}`,
        source: `${e.source}_${offset}`,
        target: `${e.target}_${offset}`
      }))
      setNodes(newNodes)
      setEdges(newEdges)
    }
    setShowTemplates(false)
  }, [setNodes, setEdges, takeSnapshot])

  // Drag & drop from sidebar
  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault()
    event.dataTransfer.dropEffect = "move"
  }, [])

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault()
      takeSnapshot()

      // Handle Cortex node drops (from sidebar)
      const rawData = event.dataTransfer.getData("application/cortex-node")
      if (rawData) {
        try {
          const parsed = JSON.parse(rawData)
          const position = screenToFlowPosition({ x: event.clientX, y: event.clientY })
          const newNode: Node = {
            id: `node_${Date.now()}`,
            type: "markdown",
            position,
            width: 280,
            height: 180,
            data: { label: parsed.label, excerpt: parsed.path, nodeKind: "markdown", color: "cyan" },
          }
          setNodes((nds) => nds.concat(newNode))
          setNodeCount((c) => c + 1)
        } catch (err) {
          console.error("Failed to parse dropped node", err)
        }
        return
      }

      // Handle file drops from OS (images, text)
      const files = event.dataTransfer.files
      if (files.length > 0) {
        const position = screenToFlowPosition({ x: event.clientX, y: event.clientY })

        Array.from(files).forEach((file, index) => {
          const isImage = /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(file.name)

          if (isImage) {
            // Convert image to data URL and create image node
            const reader = new FileReader()
            reader.onload = (e) => {
              const dataUrl = e.target?.result as string
              const newNode: Node = {
                id: `node_img_${Date.now()}_${index}`,
                type: "image",
                position: { x: position.x + index * 30, y: position.y + index * 30 },
                width: 300,
                height: 250,
                data: {
                  label: file.name.replace(/\.[^.]+$/, ""),
                  excerpt: dataUrl,
                  nodeKind: "image",
                  color: "slate",
                },
              }
              setNodes((nds) => nds.concat(newNode))
              setNodeCount((c) => c + 1)
            }
            reader.readAsDataURL(file)
          } else if (/\.(txt|md|csv|json)$/i.test(file.name)) {
            // Read text content and create note node
            const reader = new FileReader()
            reader.onload = (e) => {
              const text = (e.target?.result as string || "").slice(0, 2000)
              const newNode: Node = {
                id: `node_file_${Date.now()}_${index}`,
                type: "note",
                position: { x: position.x + index * 30, y: position.y + index * 30 },
                width: 300,
                height: 200,
                data: {
                  label: file.name,
                  excerpt: text,
                  nodeKind: "note",
                  color: "purple",
                },
              }
              setNodes((nds) => nds.concat(newNode))
              setNodeCount((c) => c + 1)
            }
            reader.readAsText(file)
          }
        })
        return
      }

      // Handle plain text drops
      const textData = event.dataTransfer.getData("text/plain")
      if (textData && textData.trim().length > 0) {
        const position = screenToFlowPosition({ x: event.clientX, y: event.clientY })
        const newNode: Node = {
          id: `node_drop_${Date.now()}`,
          type: "note",
          position,
          width: 280,
          height: 150,
          data: {
            label: textData.slice(0, 50).trim() + (textData.length > 50 ? "..." : ""),
            excerpt: textData,
            nodeKind: "note",
            color: "purple",
          },
        }
        setNodes((nds) => nds.concat(newNode))
        setNodeCount((c) => c + 1)
      }
    },
    [screenToFlowPosition, setNodes, takeSnapshot],
  )

  // Delete selected nodes/edges
  const deleteSelected = useCallback(() => {
    takeSnapshot()
    setNodes((nds) => nds.filter((n) => !n.selected))
    setEdges((eds) => eds.filter((e) => !e.selected))
  }, [setNodes, setEdges, takeSnapshot])

  // AI Node Synthesis
  const handleSynthesize = async () => {
    if (!llmConfig || !llmConfig.apiKey) {
      alert("Please configure LLM API key first.")
      return
    }

    const selectedNodes = nodes.filter(n => n.selected)
    if (selectedNodes.length < 2) return

    takeSnapshot()
    setIsSynthesizing(true)

    const centerX = selectedNodes.reduce((sum, n) => sum + n.position.x, 0) / selectedNodes.length
    const centerY = selectedNodes.reduce((sum, n) => sum + n.position.y, 0) / selectedNodes.length

    const synthId = `node_synth_${Date.now()}`
    
    const newNode: Node = {
      id: synthId,
      type: "synthesis",
      position: { x: centerX, y: centerY + 200 },
      width: 350,
      height: 250,
      data: {
        label: "AI Insight",
        excerpt: "Synthesizing...",
        nodeKind: "synthesis",
        color: "rose",
        completed: false,
      },
    }

    const newEdges = selectedNodes.map(n => ({
      id: `edge_${n.id}_${synthId}`,
      source: n.id,
      target: synthId,
      type: "labeled",
      animated: true,
      data: { label: "Contributes to" }
    }))

    setNodes(nds => [...nds.map(n => ({ ...n, selected: false })), newNode])
    setEdges(eds => [...eds, ...newEdges])

    const content = selectedNodes.map(n => `Title: ${n.data.label}\nContent: ${n.data.excerpt}`).join("\n\n---\n\n")
    const prompt = `Synthesize the following ideas into a concise, insightful summary. Find the underlying connection between them. Format in Markdown.\n\n${content}`

    try {
      let result = ""
      await streamChat(
        llmConfig,
        [{ role: "user", content: prompt }],
        {
          onToken: (token) => {
            result += token
            setNodes(nds => nds.map(n => n.id === synthId ? { ...n, data: { ...n.data, excerpt: result } } : n))
          },
          onDone: () => setIsSynthesizing(false),
          onError: () => setIsSynthesizing(false)
        },
        new AbortController().signal
      )
    } catch (e) {
      setIsSynthesizing(false)
    }
  }

  // Handle Grouping
  const handleGroup = useCallback(() => {
    const selectedNodes = nodes.filter(n => n.selected)
    if (selectedNodes.length < 2) return

    takeSnapshot()
    const minX = Math.min(...selectedNodes.map(n => n.position.x))
    const minY = Math.min(...selectedNodes.map(n => n.position.y))
    const maxX = Math.max(...selectedNodes.map(n => n.position.x + (n.width || 250)))
    const maxY = Math.max(...selectedNodes.map(n => n.position.y + (n.height || 150)))

    const padding = 60
    const groupId = `group_${Date.now()}`

    const newGroupNode: Node = {
      id: groupId,
      type: "group",
      position: { x: minX - padding, y: minY - padding },
      style: {
        width: maxX - minX + padding * 2,
        height: maxY - minY + padding * 2,
        backgroundColor: "rgba(168, 85, 247, 0.05)",
        border: "2px dashed rgba(168, 85, 247, 0.4)",
        borderRadius: "16px",
      },
      data: { label: "Cluster" },
      zIndex: -1,
    }

    setNodes(nds => [
      ...nds.map(n => {
        if (n.selected) {
          return {
            ...n,
            parentNode: groupId,
            extent: "parent" as const,
            position: { x: n.position.x - (minX - padding), y: n.position.y - (minY - padding) },
            selected: false,
          } as Node
        }
        return n
      }),
      newGroupNode,
    ])
  }, [nodes, setNodes])

  // Canvas to Document Compiler
  const handleCompile = async () => {
    if (!llmConfig || !llmConfig.apiKey) return
    setIsCompiling(true)

    const content = nodes.map(n => `Node ID: ${n.id}\nTitle: ${n.data.label}\nContent: ${n.data.excerpt}`).join("\n\n---\n\n")
    const edgeData = edges.map(e => `${e.source} connected to ${e.target} (Relation: ${e.data?.label || "related"})`).join("\n")

    const prompt = `You are an expert technical writer. Convert the following spatial brainstorm graph into a single, cohesive, well-structured Markdown document. Use logical flow, headings, and formatting. \n\nCRITICAL: Generate 5 relevant tags based on the content and add them as YAML frontmatter at the very top of the document.\n\nIgnore the node IDs in your final output, just use the relationships to structure the document.\n\nNodes:\n${content}\n\nConnections:\n${edgeData}`

    const compileId = `node_compile_${Date.now()}`
    
    // Position the document node in the center of the viewport
    const position = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })

    const newNode: Node = {
      id: compileId,
      type: "markdown",
      position,
      width: 500,
      height: 600,
      data: {
        label: "Compiled Research Document",
        excerpt: "Compiling...",
        nodeKind: "markdown",
        color: "cyan",
        completed: false,
      },
    }

    setNodes(nds => [...nds.map(n => ({...n, selected: false})), { ...newNode, selected: true }])

    try {
      let result = ""
      await streamChat(
        llmConfig,
        [{ role: "user", content: prompt }],
        {
          onToken: (token) => {
            result += token
            setNodes(nds => nds.map(n => n.id === compileId ? { ...n, data: { ...n.data, excerpt: result } } : n))
          },
          onDone: () => setIsCompiling(false),
          onError: () => setIsCompiling(false)
        },
        new AbortController().signal
      )
    } catch(e) {
      setIsCompiling(false)
    }
  }

  // Devil's Advocate
  const handleChallenge = async () => {
    if (!llmConfig?.apiKey) return

    const selectedNodes = nodes.filter(n => n.selected)
    if (selectedNodes.length !== 1) return
    const target = selectedNodes[0]

    setIsSynthesizing(true)

    const prompt = `Play devil's advocate. Critically analyze the following idea, point out potential flaws, assumptions, or alternative perspectives. Be concise (1-2 paragraphs).\n\nIdea: ${target.data.label}\nContent: ${target.data.excerpt}`

    const challengeId = `node_challenge_${Date.now()}`
    
    const newNode: Node = {
      id: challengeId,
      type: "question",
      position: { x: target.position.x + (target.width || 200) + 50, y: target.position.y },
      width: 280,
      height: 200,
      data: {
        label: "Devil's Advocate",
        excerpt: "Thinking...",
        nodeKind: "question",
        color: "rose",
        completed: false,
      },
    }

    const newEdge = {
      id: `edge_${target.id}_${challengeId}`,
      source: target.id,
      target: challengeId,
      type: "labeled",
      animated: true,
      data: { label: "Challenges" },
      style: { stroke: "#f43f5e" }
    }

    setNodes(nds => [...nds, newNode])
    setEdges(eds => [...eds, newEdge as Edge])

    try {
      let result = ""
      await streamChat(
        llmConfig,
        [{ role: "user", content: prompt }],
        {
          onToken: (token) => {
            result += token
            setNodes(nds => nds.map(n => n.id === challengeId ? { ...n, data: { ...n.data, excerpt: result } } : n))
          },
          onDone: () => setIsSynthesizing(false),
          onError: () => setIsSynthesizing(false)
        },
        new AbortController().signal
      )
    } catch(e) {
      setIsSynthesizing(false)
    }
  }

  // AI Canvas Editing
  const handleAiEdit = async () => {
    if (!aiPrompt.trim() || !llmConfig?.apiKey) return
    setIsAiEditing(true)
    
    const prompt = `You are a spatial canvas AI. The user wants to modify the canvas.
CURRENT CANVAS STATE:
Nodes: ${JSON.stringify(nodes.map(n => ({ id: n.id, type: n.type, position: n.position, data: { label: n.data.label, nodeKind: n.data.nodeKind } })))}
Edges: ${JSON.stringify(edges.map(e => ({ id: e.id, source: e.source, target: e.target })))}

USER INSTRUCTION: "${aiPrompt}"

Output the ENTIRE updated canvas state as a valid JSON object matching this TypeScript interface exactly:
{
  nodes: Array<{ id: string, type: string, position: { x: number, y: number }, width: number, height: number, data: { label: string, excerpt: string, nodeKind: string, color: string, completed: boolean } }>,
  edges: Array<{ id: string, source: string, target: string, type: "labeled", animated: boolean, data?: { label: string }, style?: { stroke: string } }>
}

Rules:
1. ONLY output valid JSON, no markdown formatting around it.
2. If the user asks to add nodes, generate new unique IDs (e.g. "node_ai_1") and place them logically.
3. If the user asks to LINK, CONNECT, or draw LINES between ideas, you MUST add new items to the "edges" array.
4. Edge "source" and "target" MUST use the exact IDs of the nodes you want to connect.
5. Set edge "type" to "labeled" and "animated" to true. Give it a stroke color like "#a855f7" (purple) or "#3b82f6" (blue).
6. Keep existing nodes/edges unless the user asks to remove them.
7. Default nodeKind to "note" and color to "purple" if unspecified. Width 250, Height 150.`

    try {
      let result = ""
      await streamChat(
        llmConfig,
        [{ role: "user", content: prompt }],
        {
          onToken: (token) => { result += token },
          onDone: () => {
            try {
              const cleaned = result.replace(/^```json\n?/g, "").replace(/^```\n?/g, "").replace(/```$/g, "").trim()
              const parsed = JSON.parse(cleaned)
              if (parsed.nodes) setNodes(parsed.nodes)
              if (parsed.edges) setEdges(parsed.edges)
              setAiPrompt("")
            } catch (err) {
              console.error("Failed to parse AI edit result:", err)
              alert("AI response could not be parsed as valid canvas state.")
            }
            setIsAiEditing(false)
          },
          onError: () => setIsAiEditing(false)
        },
        new AbortController().signal
      )
    } catch (e) {
      setIsAiEditing(false)
    }
  }

  const onPaneClick = useCallback((event: React.MouseEvent) => {
    if (isLocked) return;
    const now = Date.now();
    if (now - lastClickRef.current > 300) {
      lastClickRef.current = now;
      return;
    }
    lastClickRef.current = 0; // reset
    const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    const typeInfo = NODE_TYPE_ICONS.idea;
    const newNode: Node = {
      id: `node_${Date.now()}_${nodeCount}`,
      type: "idea",
      position,
      width: 250,
      height: 150,
      data: {
        label: `Idea ${nodeCount}`,
        excerpt: "",
        nodeKind: "idea",
        color: typeInfo.defaultColor,
        completed: false,
      },
    };
    setNodes((nds) => nds.concat(newNode));
    setNodeCount((c) => c + 1);
  }, [isLocked, screenToFlowPosition, nodeCount, setNodes]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Delete" || e.key === "Backspace") {
        // Don't delete if user is editing an input
        const tag = (e.target as HTMLElement).tagName
        if (tag === "INPUT" || tag === "TEXTAREA") return
        deleteSelected()
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        e.preventDefault()
        handleSave()
      }
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [deleteSelected])

  // Manual save
  const handleSave = async () => {
    if (!project || isSaving) return
    setIsSaving(true)
    try {
      const canvasPath = `${project.path}/cortex/${activeCanvas}`
      const data = JSON.stringify({ nodes, edges }, null, 2)
      await writeFile(canvasPath, data)
      setLastSaved(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }))
    } catch (err) {
      console.error("Failed to save canvas", err)
    } finally {
      setIsSaving(false)
    }
  }

  // Export Canvas to PNG
  const handleExportPng = useCallback(() => {
    const element = document.querySelector('.react-flow') as HTMLElement
    if (!element) return
    
    toPng(element, {
      backgroundColor: document.documentElement.classList.contains('dark') ? '#07070b' : '#f8fafc',
      filter: (node) => {
        if (
          node?.classList?.contains('react-flow__minimap') || 
          node?.classList?.contains('react-flow__controls') || 
          node?.classList?.contains('react-flow__panel')
        ) {
          return false
        }
        return true
      }
    }).then((dataUrl) => {
      const link = document.createElement('a')
      link.download = `cortex-canvas-${Date.now()}.png`
      link.href = dataUrl
      link.click()
    }).catch((err) => {
      console.error('Failed to export to PNG', err)
      alert('Failed to export image.')
    })
  }, [])

  if (!project) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground">
        <Map className="h-10 w-10 opacity-30" />
        <p className="text-sm">Open a project to use the Canvas</p>
      </div>
    )
  }

  if (!isLoaded) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full w-full">
      {/* Top toolbar */}
      <div className="flex flex-col border-b bg-background/80 backdrop-blur-sm z-10 shrink-0">
        <div className="flex items-center justify-between px-4 py-2">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Map className="h-4 w-4 text-primary" />
            <span className="text-sm font-semibold">Spatial Canvas</span>
          </div>
          <div className="h-4 w-px bg-border" />
          <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <span>{stats.nodes} nodes</span>
            <span>·</span>
            <span>{stats.edges} links</span>
            {stats.tasks > 0 && (
              <>
                <span>·</span>
                <span className="text-emerald-400">{stats.completed}/{stats.tasks} tasks</span>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 relative">
          {/* Undo/Redo Group */}
          <div className="flex items-center gap-0.5 mr-1">
            <Button
              variant="ghost" size="icon" className="h-7 w-7"
              onClick={undo}
              disabled={past.length === 0}
              title="Undo (Ctrl+Z)"
            >
              <Undo className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost" size="icon" className="h-7 w-7"
              onClick={redo}
              disabled={future.length === 0}
              title="Redo (Ctrl+Y)"
            >
              <Redo className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="h-4 w-px bg-border mx-1" />

          {/* Alignment Tools (only visible if 2+ nodes selected) */}
          {nodes.filter(n => n.selected).length >= 2 && (
            <div className="flex items-center gap-0.5 mr-1 animate-in fade-in slide-in-from-right-2">
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => alignNodes('left')} title="Align Left">
                <AlignLeft className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => alignNodes('center')} title="Align Center">
                <AlignCenter className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => alignNodes('right')} title="Align Right">
                <AlignRight className="h-3.5 w-3.5" />
              </Button>
              <div className="h-3 w-px bg-border/50 mx-0.5" />
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => alignNodes('top')} title="Align Top">
                <AlignVerticalJustifyStart className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => alignNodes('middle')} title="Align Middle">
                <AlignVerticalJustifyCenter className="h-3.5 w-3.5" />
              </Button>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => alignNodes('bottom')} title="Align Bottom">
                <AlignVerticalJustifyEnd className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}

          <div className="h-4 w-px bg-border mx-1" />

          <Button
            variant="ghost" size="sm" className="h-7 px-2 text-xs gap-1"
            onClick={() => setShowTemplates(true)}
            title="Choose template"
          >
            <Map className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Templates</span>
          </Button>

          <div className="h-4 w-px bg-border mx-1" />

          {lastSaved && (
            <span className="text-[10px] text-muted-foreground/60 mr-2 hidden sm:inline-block">
              Saved {lastSaved}
            </span>
          )}
          <Button
            variant="ghost" size="icon" className="h-7 w-7"
            onClick={() => setFocusMode(!focusMode)}
            title={focusMode ? "Exit Focus Mode" : "Enter Focus Mode"}
          >
            <Focus className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost" size="icon" className="h-7 w-7"
            onClick={() => setIsLocked(!isLocked)}
            title={isLocked ? "Unlock canvas" : "Lock canvas"}
          >
            {isLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
          </Button>
          <Button
            variant="ghost" size="icon" className="h-7 w-7"
            onClick={() => setShowGrid(!showGrid)}
            title="Toggle grid"
          >
            <Grid3X3 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost" size="icon" className="h-7 w-7"
            onClick={() => setShowMiniMap(!showMiniMap)}
            title="Toggle minimap"
          >
            <Map className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => zoomOut({ duration: 400 })} title="Zoom out">
            <ZoomOut className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => zoomIn({ duration: 400 })} title="Zoom in">
            <ZoomIn className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => fitView({ padding: 0.2, duration: 400 })} title="Fit view">
            <Maximize2 className="h-3.5 w-3.5" />
          </Button>
          {/* Auto-Layout Dropdown */}
          <div className="relative">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => setShowLayoutMenu(!showLayoutMenu)}
              disabled={isLocked || isLayouting || nodes.length === 0}
              title="Auto-arrange nodes"
            >
              {isLayouting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LayoutGrid className="h-3.5 w-3.5" />}
            </Button>
            {showLayoutMenu && (
              <div className="absolute right-0 top-full mt-1 z-50 bg-card/95 backdrop-blur-xl border border-border/50 rounded-xl shadow-2xl py-1 min-w-[160px]">
                {([
                  { strategy: "force" as LayoutStrategy, icon: Network, label: "Force-Directed", desc: "Organic flow" },
                  { strategy: "hierarchical" as LayoutStrategy, icon: AlignLeft, label: "Hierarchical", desc: "Top-down tree" },
                  { strategy: "radial" as LayoutStrategy, icon: CircleDot, label: "Radial", desc: "Concentric rings" },
                  { strategy: "grid" as LayoutStrategy, icon: Grid3X3, label: "Grid", desc: "Even spacing" },
                ]).map(({ strategy, icon: LIcon, label, desc }) => (
                  <button
                    key={strategy}
                    onClick={() => {
                      setShowLayoutMenu(false)
                      setIsLayouting(true)
                      const arranged = autoLayout(nodes, edges, { strategy, spacing: 280 })
                      setNodes(arranged)
                      setTimeout(() => {
                        fitView({ padding: 0.2, duration: 600 })
                        setIsLayouting(false)
                      }, 100)
                    }}
                    className="flex items-center gap-2.5 w-full px-3 py-2 text-xs hover:bg-accent/60 transition-colors"
                  >
                    <LIcon className="h-3.5 w-3.5 text-purple-400" />
                    <div className="text-left">
                      <div className="font-medium">{label}</div>
                      <div className="text-[10px] text-muted-foreground/60">{desc}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="h-4 w-px bg-border mx-1" />
          <Button 
            variant={isDrawingMode ? "default" : "ghost"} 
            size="icon" 
            className={`h-7 w-7 ${isDrawingMode ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'text-muted-foreground hover:text-foreground'}`}
            onClick={() => setIsDrawingMode(!isDrawingMode)}
            title="Freehand Draw Mode"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path></svg>
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground" onClick={handleExportPng} title="Export to PNG">
            <Camera className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="default" size="sm" onClick={handleSave} disabled={isSaving} className="h-7 gap-1 text-xs"
          >
            {isSaving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
            Save
          </Button>
        </div>
      </div>
        
        {/* Canvas Tabs */}
        <div className="flex items-end px-4 gap-1 overflow-x-auto pt-1 scrollbar-none">
          {(canvasFiles as string[]).map((file: string) => {
            const isActive = activeCanvas === file;
            const displayName = file.replace('.json', '').replace('canvas_', '') === 'canvas' ? 'Main' : file.replace('.json', '').replace('canvas_', '');
            return (
              <button
                key={file}
                onClick={() => setActiveCanvas(file)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-t-md border-b-2 transition-all ${
                  isActive 
                  ? 'border-primary text-primary bg-primary/5' 
                  : 'border-transparent text-muted-foreground hover:bg-accent hover:text-foreground'
                }`}
              >
                <Map className="h-3.5 w-3.5 opacity-70" />
                {displayName}
              </button>
            )
          })}
          
          {isCreatingCanvas ? (
            <div className="flex items-center gap-1 ml-1 mb-1 bg-background border rounded-md px-2 py-1 shadow-sm">
              <input
                autoFocus
                className="bg-transparent text-xs outline-none w-24 text-foreground placeholder:text-muted-foreground/50"
                placeholder="Canvas name..."
                value={newCanvasName}
                onChange={(e) => setNewCanvasName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    if (newCanvasName.trim()) {
                      const safeName = newCanvasName.trim().replace(/[^a-z0-9]/gi, '_').toLowerCase()
                      const newFileName = `canvas_${safeName}.json`
                      setActiveCanvas(newFileName)
                      setNodes([{ id: "welcome_1", type: "idea", position: { x: 250, y: 150 }, width: 250, data: { label: `New Canvas: ${newCanvasName}`, excerpt: "Start brainstorming here.", nodeKind: "idea", color: "purple" } }])
                      setEdges([])
                    }
                    setIsCreatingCanvas(false)
                    setNewCanvasName("")
                  } else if (e.key === "Escape") {
                    setIsCreatingCanvas(false)
                    setNewCanvasName("")
                  }
                }}
                onBlur={() => {
                  setIsCreatingCanvas(false)
                  setNewCanvasName("")
                }}
              />
            </div>
          ) : (
            <button
              onClick={() => setIsCreatingCanvas(true)}
              className="flex items-center justify-center px-2 py-1.5 mb-[2px] ml-1 text-xs rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
              title="Create new canvas"
            >
              <Plus className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Canvas area */}
      <div className="flex-1 w-full h-full relative" ref={reactFlowWrapper}>
        <MultiplayerCursors containerRef={reactFlowWrapper as any} />
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={isLocked ? undefined : onNodesChange}
          onEdgesChange={isLocked ? undefined : onEdgesChange}
          onConnect={isLocked ? undefined : onConnect}
          onDrop={isLocked ? undefined : onDrop}
          onDragOver={onDragOver}
          onPaneClick={onPaneClick}
          onNodeDragStart={takeSnapshot}
          onSelectionDragStart={takeSnapshot}
          onNodesDelete={takeSnapshot}
          onEdgesDelete={takeSnapshot}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          defaultEdgeOptions={{ 
            type: "labeled", 
            animated: true,
            markerEnd: { type: MarkerType.ArrowClosed, width: 20, height: 20, color: "#a855f7" }
          }}
          fitView
          snapToGrid
          snapGrid={[20, 20]}
          nodesDraggable={!isLocked}
          nodesConnectable={!isLocked}
          elementsSelectable={!isLocked}
          className="bg-slate-50 dark:bg-[#07070b]"
          proOptions={{ hideAttribution: true }}
        >
          <Controls
            showInteractive={false}
            className="bg-card/90 border border-border/50 shadow-xl backdrop-blur-sm rounded-xl overflow-hidden"
          />
          {showMiniMap && (
            <MiniMap
              nodeColor={(n) => {
                const ck = (n.data?.color as ColorKey) || "purple"
                return NODE_COLORS[ck]?.dot || "#a855f7"
              }}
              className="bg-card/90 border border-border/50 shadow-xl backdrop-blur-sm rounded-xl"
              maskColor="rgba(0,0,0,0.6)"
            />
          )}
          {showGrid && (
            <Background variant={BackgroundVariant.Dots} gap={20} size={1.5} color="#a855f7" className="opacity-15" />
          )}

          <CanvasDrawOverlay isDrawingMode={isDrawingMode} color="#a855f7" width={4} />

          {/* Floating creation toolbar */}
          <Panel position="bottom-center" className="mb-4 w-[600px] max-w-[90vw]">
            {/* AI Prompt Bar */}
            <div className="flex items-center gap-2 bg-card/95 backdrop-blur-xl border border-border/50 shadow-2xl rounded-2xl px-3 py-2 mb-2 w-full">
              <Bot className="h-4 w-4 text-purple-400 shrink-0" />
              <input
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleAiEdit() }}
                placeholder="Ask AI to modify canvas (e.g., 'add 3 ideas about AI', 'connect all nodes')..."
                className="flex-1 bg-transparent border-none text-xs outline-none placeholder:text-muted-foreground/60"
                disabled={isAiEditing || isLocked}
              />
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6 shrink-0 text-purple-400 hover:text-purple-300 hover:bg-purple-500/20 rounded-full transition-colors"
                onClick={handleAiEdit}
                disabled={!aiPrompt.trim() || isAiEditing || isLocked}
              >
                {isAiEditing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              </Button>
            </div>

            {/* Action Bar */}
            <div className="flex justify-center">
              <div className="flex items-center gap-1 bg-card/90 backdrop-blur-xl border border-border/50 shadow-2xl rounded-2xl px-2 py-1.5 inline-flex">
                {nodes.filter(n => n.selected).length >= 2 && (
                <>
                  <button
                    onClick={handleGroup}
                    disabled={isLocked}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-purple-500/15 text-purple-500 hover:bg-purple-500/25 transition-all disabled:opacity-30 disabled:cursor-not-allowed border border-purple-500/20 neon-glow"
                    title="Group into cluster"
                  >
                    <Layers className="h-4 w-4" />
                    <span className="hidden sm:inline">Group</span>
                  </button>
                  <div className="w-px h-5 bg-border/50 mx-1" />
                  <button
                    onClick={handleSynthesize}
                    disabled={isLocked || isSynthesizing}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 transition-all disabled:opacity-30 disabled:cursor-not-allowed border border-rose-500/20 shadow-[0_0_15px_rgba(244,63,94,0.3)] neon-glow"
                    title="Synthesize selected nodes"
                  >
                    {isSynthesizing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    <span className="hidden sm:inline">Synthesize Insight</span>
                  </button>
                  <div className="w-px h-5 bg-border/50 mx-1" />
                </>
              )}
              {nodes.filter(n => n.selected).length === 1 && (
                <>
                  <button
                    onClick={handleChallenge}
                    disabled={isLocked || isSynthesizing}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 transition-all disabled:opacity-30 disabled:cursor-not-allowed border border-rose-500/20 shadow-[0_0_15px_rgba(244,63,94,0.3)] neon-glow"
                    title="Devil's Advocate"
                  >
                    {isSynthesizing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Swords className="h-4 w-4" />}
                    <span className="hidden sm:inline">Challenge Idea</span>
                  </button>
                  <div className="w-px h-5 bg-border/50 mx-1" />
                </>
              )}
              {Object.entries(NODE_TYPE_ICONS).filter(([k]) => k !== "markdown" && k !== "synthesis").map(([kind, info]) => {
                const BtnIcon = info.icon
                const dotColor = NODE_COLORS[info.defaultColor].dot
                return (
                  <button
                    key={kind}
                    onClick={() => createNode(kind)}
                    disabled={isLocked}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-all disabled:opacity-30 disabled:cursor-not-allowed group"
                    title={`Add ${info.label}`}
                  >
                    <BtnIcon className="h-3.5 w-3.5 transition-colors" style={{ color: dotColor }} />
                    <span className="hidden sm:inline">{info.label}</span>
                  </button>
                )
              })}
              <div className="w-px h-5 bg-border/50 mx-1" />
              <button
                onClick={deleteSelected}
                disabled={isLocked}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all disabled:opacity-30 disabled:cursor-not-allowed"
                title="Delete selected (Del)"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Delete</span>
              </button>
              <div className="w-px h-5 bg-border/50 mx-1" />
              <button
                onClick={handleCompile}
                disabled={isLocked || isCompiling || nodes.length === 0}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-cyan-500/15 text-cyan-500 hover:bg-cyan-500/25 transition-all disabled:opacity-30 disabled:cursor-not-allowed border border-cyan-500/20 shadow-[0_0_15px_rgba(6,182,212,0.3)] neon-glow"
                title="Compile entire canvas to document"
              >
                {isCompiling ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                <span className="hidden sm:inline">Compile to Document</span>
              </button>
            </div>
          </div>
        </Panel>
          {showMiniMap && (
            <MiniMap 
              nodeColor={(n: any) => {
                if (n.data?.color && NODE_COLORS[n.data.color as ColorKey]) {
                  return NODE_COLORS[n.data.color as ColorKey].dot
                }
                return '#4ade80'
              }}
              nodeStrokeWidth={3}
              zoomable
              pannable
              className="bg-background border rounded-lg shadow-lg overflow-hidden"
              maskColor="rgba(0,0,0,0.2)"
            />
          )}
        </ReactFlow>
      </div>
      {showTemplates && (
        <CanvasTemplateSelector 
          onSelect={handleTemplateSelect} 
          onCancel={() => setShowTemplates(false)} 
        />
      )}
    </div>
  )
}

export function CanvasView() {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  )
}
