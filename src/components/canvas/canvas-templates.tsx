import { useState } from "react"
import { Map, Plus, Check, BrainCircuit } from "lucide-react"
import { AIConceptMapGenerator } from "./ai-concept-map"

export interface CanvasTemplate {
  id: string
  name: string
  description: string
  nodes: any[]
  edges: any[]
}

export const CANVAS_TEMPLATES: CanvasTemplate[] = [
  {
    id: "mindmap",
    name: "Mind Map",
    description: "Central idea with branching sub-topics",
    nodes: [
      { id: "c1", type: "editable", position: { x: 400, y: 300 }, data: { label: "Central Idea", nodeKind: "idea", color: "purple", excerpt: "Main topic goes here" } },
      { id: "c2", type: "editable", position: { x: 700, y: 150 }, data: { label: "Branch 1", nodeKind: "note", color: "blue", excerpt: "First major sub-topic" } },
      { id: "c3", type: "editable", position: { x: 700, y: 450 }, data: { label: "Branch 2", nodeKind: "note", color: "emerald", excerpt: "Second major sub-topic" } },
      { id: "c4", type: "editable", position: { x: 100, y: 150 }, data: { label: "Branch 3", nodeKind: "note", color: "amber", excerpt: "Third major sub-topic" } },
      { id: "c5", type: "editable", position: { x: 100, y: 450 }, data: { label: "Branch 4", nodeKind: "note", color: "rose", excerpt: "Fourth major sub-topic" } },
    ],
    edges: [
      { id: "e1", source: "c1", target: "c2", animated: true },
      { id: "e2", source: "c1", target: "c3", animated: true },
      { id: "e3", source: "c1", target: "c4", animated: true },
      { id: "e4", source: "c1", target: "c5", animated: true },
    ]
  },
  {
    id: "kanban",
    name: "Kanban Board",
    description: "Visual task management",
    nodes: [
      { id: "k1", type: "editable", position: { x: 100, y: 100 }, data: { label: "TODO", nodeKind: "markdown", color: "slate", excerpt: "Tasks to start" }, width: 300 },
      { id: "k2", type: "editable", position: { x: 450, y: 100 }, data: { label: "IN PROGRESS", nodeKind: "markdown", color: "blue", excerpt: "Tasks being worked on" }, width: 300 },
      { id: "k3", type: "editable", position: { x: 800, y: 100 }, data: { label: "DONE", nodeKind: "markdown", color: "emerald", excerpt: "Completed tasks" }, width: 300 },
      { id: "t1", type: "editable", position: { x: 125, y: 200 }, data: { label: "Task 1", nodeKind: "task", color: "amber", excerpt: "Description" } },
      { id: "t2", type: "editable", position: { x: 125, y: 350 }, data: { label: "Task 2", nodeKind: "task", color: "amber", excerpt: "Description" } },
    ],
    edges: []
  },
  {
    id: "swot",
    name: "SWOT Analysis",
    description: "Strengths, Weaknesses, Opportunities, Threats",
    nodes: [
      { id: "s1", type: "editable", position: { x: 200, y: 200 }, data: { label: "Strengths", nodeKind: "idea", color: "emerald", excerpt: "Internal positive factors" }, width: 350 },
      { id: "s2", type: "editable", position: { x: 600, y: 200 }, data: { label: "Weaknesses", nodeKind: "question", color: "rose", excerpt: "Internal negative factors" }, width: 350 },
      { id: "s3", type: "editable", position: { x: 200, y: 400 }, data: { label: "Opportunities", nodeKind: "synthesis", color: "blue", excerpt: "External positive factors" }, width: 350 },
      { id: "s4", type: "editable", position: { x: 600, y: 400 }, data: { label: "Threats", nodeKind: "question", color: "amber", excerpt: "External negative factors" }, width: 350 },
    ],
    edges: []
  }
]

interface TemplateSelectorProps {
  onSelect: (template: CanvasTemplate) => void
  onCancel: () => void
}

export function CanvasTemplateSelector({ onSelect, onCancel }: TemplateSelectorProps) {
  const [showAi, setShowAi] = useState(false)

  if (showAi) {
    return <AIConceptMapGenerator onGenerate={onSelect} onCancel={() => setShowAi(false)} />
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm pointer-events-auto">
      <div className="bg-card border shadow-2xl rounded-xl w-full max-w-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="border-b px-6 py-4 flex items-center justify-between bg-muted/20">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Map className="h-5 w-5 text-primary" />
              Choose Canvas Template
            </h2>
            <p className="text-sm text-muted-foreground mt-1">Start with a pre-built structure or blank canvas</p>
          </div>
        </div>

        <div className="p-6 grid grid-cols-2 gap-4">
          <button
            onClick={() => onSelect({ id: "blank", name: "Blank Canvas", description: "Start from scratch", nodes: [], edges: [] })}
            className="flex flex-col items-center justify-center p-6 rounded-xl border-2 border-dashed hover:border-primary hover:bg-primary/5 transition-all h-40 group"
          >
            <Plus className="h-8 w-8 text-muted-foreground group-hover:text-primary mb-2 transition-colors" />
            <span className="font-semibold">Blank Canvas</span>
            <span className="text-xs text-muted-foreground mt-1">Start from scratch</span>
          </button>

          <button
            onClick={() => setShowAi(true)}
            className="flex flex-col items-center justify-center p-6 rounded-xl border-2 border-primary/20 hover:border-primary bg-primary/5 hover:bg-primary/10 transition-all h-40 group relative overflow-hidden"
          >
            <BrainCircuit className="h-8 w-8 text-primary mb-2 transition-transform group-hover:scale-110" />
            <span className="font-semibold text-primary">AI Auto-Generate</span>
            <span className="text-xs text-primary/70 mt-1">Create concept map from topic</span>
          </button>

          {CANVAS_TEMPLATES.map(t => (
            <button
              key={t.id}
              onClick={() => onSelect(t)}
              className="flex flex-col items-start p-6 rounded-xl border hover:border-primary hover:shadow-lg hover:-translate-y-1 transition-all h-40 bg-muted/10 text-left relative overflow-hidden group"
            >
              <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              <Map className="h-6 w-6 text-primary mb-3 relative z-10" />
              <span className="font-semibold text-lg relative z-10">{t.name}</span>
              <span className="text-sm text-muted-foreground mt-1 relative z-10">{t.description}</span>
            </button>
          ))}
        </div>

        <div className="border-t p-4 flex justify-end bg-muted/20">
          <button onClick={onCancel} className="px-4 py-2 text-sm font-medium hover:bg-accent rounded-md">
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
