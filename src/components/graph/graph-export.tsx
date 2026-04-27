import { useState, useMemo } from "react"
import { Download, Image, FileCode, FileText, Copy, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useCortexStore } from "@/stores/cortex-store"
import { buildCortexGraph } from "@/lib/cortex-graph"
import { normalizePath } from "@/lib/path-utils"

type ExportFormat = "svg" | "png" | "json" | "csv" | "dot"

export function GraphExport() {
  const project = useCortexStore((s) => s.project)
  const [format, setFormat] = useState<ExportFormat>("svg")
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)
  const [graphData, setGraphData] = useState<{ nodes: any[]; edges: any[] } | null>(null)

  const loadGraph = async () => {
    if (!project) return null
    const data = await buildCortexGraph(normalizePath(project.path))
    setGraphData(data)
    return data
  }

  const exportSVG = (nodes: any[], edges: any[]) => {
    const width = 1200
    const height = 800
    const cx = width / 2
    const cy = height / 2

    const nodePositions = nodes.map((n, i) => {
      const angle = (2 * Math.PI * i) / nodes.length
      const radius = Math.min(width, height) * 0.35
      return { ...n, x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) }
    })

    const nodeMap = new Map(nodePositions.map(n => [n.id, n]))

    const edgeLines = edges.map(e => {
      const src = nodeMap.get(e.source)
      const tgt = nodeMap.get(e.target)
      if (!src || !tgt) return ""
      return `  <line x1="${src.x}" y1="${src.y}" x2="${tgt.x}" y2="${tgt.y}" stroke="#334155" stroke-width="1" stroke-opacity="0.4"/>`
    }).filter(Boolean).join("\n")

    const nodeCircles = nodePositions.map(n => {
      const colors: Record<string, string> = { entity: "#60a5fa", concept: "#c084fc", source: "#fb923c", query: "#4ade80" }
      const color = colors[n.type] || "#94a3b8"
      return `  <circle cx="${n.x}" cy="${n.y}" r="6" fill="${color}" stroke="#0f172a" stroke-width="1.5"/>
  <text x="${n.x}" y="${n.y - 12}" text-anchor="middle" fill="#e2e8f0" font-size="9" font-family="Inter, sans-serif">${n.label.slice(0, 20)}</text>`
    }).join("\n")

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#0f172a"/>
  <text x="${width/2}" y="30" text-anchor="middle" fill="#94a3b8" font-size="14" font-family="Inter, sans-serif">${project?.name || "Cortex"} Knowledge Graph — ${nodes.length} nodes, ${edges.length} edges</text>
${edgeLines}
${nodeCircles}
</svg>`
  }

  const exportJSON = (nodes: any[], edges: any[]) => {
    return JSON.stringify({
      metadata: { project: project?.name, exportedAt: new Date().toISOString(), nodeCount: nodes.length, edgeCount: edges.length },
      nodes: nodes.map(n => ({ id: n.id, label: n.label, type: n.type, community: n.community })),
      edges: edges.map(e => ({ source: e.source, target: e.target, weight: e.weight })),
    }, null, 2)
  }

  const exportCSV = (nodes: any[], edges: any[]) => {
    const nodesCsv = "# Nodes\nid,label,type,community\n" +
      nodes.map(n => `"${n.id}","${n.label}","${n.type}",${n.community}`).join("\n")
    const edgesCsv = "\n\n# Edges\nsource,target,weight\n" +
      edges.map(e => `"${e.source}","${e.target}",${e.weight}`).join("\n")
    return nodesCsv + edgesCsv
  }

  const exportDOT = (nodes: any[], edges: any[]) => {
    const nodeLines = nodes.map(n => `  "${n.id}" [label="${n.label}" shape=circle];`).join("\n")
    const edgeLines = edges.map(e => `  "${e.source}" -- "${e.target}";`).join("\n")
    return `graph CortexKnowledgeGraph {\n  layout=neato;\n  overlap=false;\n${nodeLines}\n${edgeLines}\n}`
  }

  const handleExport = async () => {
    setLoading(true)
    try {
      const data = await loadGraph()
      if (!data) return

      let content = ""
      let mimeType = "text/plain"
      let extension = format

      switch (format) {
        case "svg":
          content = exportSVG(data.nodes, data.edges)
          mimeType = "image/svg+xml"
          break
        case "json":
          content = exportJSON(data.nodes, data.edges)
          mimeType = "application/json"
          break
        case "csv":
          content = exportCSV(data.nodes, data.edges)
          mimeType = "text/csv"
          break
        case "dot":
          content = exportDOT(data.nodes, data.edges)
          mimeType = "text/vnd.graphviz"
          break
        case "png":
          // For PNG, generate SVG and download it (browser can convert)
          content = exportSVG(data.nodes, data.edges)
          mimeType = "image/svg+xml"
          extension = "svg"
          break
      }

      const blob = new Blob([content], { type: mimeType })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `${project?.name || "cortex"}-graph.${extension}`
      a.click()
      URL.revokeObjectURL(url)
    } finally {
      setLoading(false)
    }
  }

  const handleCopyToClipboard = async () => {
    const data = graphData || await loadGraph()
    if (!data) return

    let content = ""
    switch (format) {
      case "svg": content = exportSVG(data.nodes, data.edges); break
      case "json": content = exportJSON(data.nodes, data.edges); break
      case "csv": content = exportCSV(data.nodes, data.edges); break
      case "dot": content = exportDOT(data.nodes, data.edges); break
      default: content = exportJSON(data.nodes, data.edges)
    }
    await navigator.clipboard.writeText(content)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const formats: { id: ExportFormat; label: string; icon: React.ReactNode; desc: string }[] = [
    { id: "svg", label: "SVG", icon: <Image className="h-5 w-5" />, desc: "Vector graphic — scalable, editable" },
    { id: "png", label: "PNG", icon: <Image className="h-5 w-5" />, desc: "Raster image — for presentations" },
    { id: "json", label: "JSON", icon: <FileCode className="h-5 w-5" />, desc: "Structured data — nodes & edges" },
    { id: "csv", label: "CSV", icon: <FileText className="h-5 w-5" />, desc: "Spreadsheet — for analysis" },
    { id: "dot", label: "DOT", icon: <FileCode className="h-5 w-5" />, desc: "Graphviz format — for rendering" },
  ]

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-4 py-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Download className="h-5 w-5 text-primary" />
          Graph Export
        </h2>
        <p className="text-xs text-muted-foreground mt-1">Export your knowledge graph in multiple formats</p>
      </div>

      <div className="flex-1 p-4 space-y-6">
        {/* Format selector */}
        <div>
          <h3 className="text-sm font-medium mb-3">Export Format</h3>
          <div className="grid grid-cols-5 gap-2">
            {formats.map(f => (
              <button
                key={f.id}
                onClick={() => setFormat(f.id)}
                className={`flex flex-col items-center p-4 rounded-xl border transition-all ${
                  format === f.id ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:border-primary/30 hover:bg-muted/30"
                }`}
              >
                <span className={format === f.id ? "text-primary" : "text-muted-foreground"}>{f.icon}</span>
                <span className="text-sm font-medium mt-2">{f.label}</span>
                <span className="text-[10px] text-muted-foreground mt-1 text-center">{f.desc}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Graph stats */}
        {graphData && (
          <div className="bg-muted/20 rounded-xl border p-4">
            <h3 className="text-sm font-medium mb-2">Graph Preview</h3>
            <div className="grid grid-cols-3 gap-4 text-center">
              <div><span className="text-2xl font-bold">{graphData.nodes.length}</span><p className="text-xs text-muted-foreground">Nodes</p></div>
              <div><span className="text-2xl font-bold">{graphData.edges.length}</span><p className="text-xs text-muted-foreground">Edges</p></div>
              <div><span className="text-2xl font-bold">{new Set(graphData.nodes.map((n: any) => n.type)).size}</span><p className="text-xs text-muted-foreground">Types</p></div>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-3">
          <Button className="gap-2 flex-1" onClick={handleExport} disabled={loading || !project}>
            <Download className="h-4 w-4" />
            {loading ? "Exporting..." : `Download as ${format.toUpperCase()}`}
          </Button>
          <Button variant="outline" className="gap-2" onClick={handleCopyToClipboard}>
            {copied ? <Check className="h-4 w-4 text-green-400" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied!" : "Copy"}
          </Button>
        </div>
      </div>
    </div>
  )
}
