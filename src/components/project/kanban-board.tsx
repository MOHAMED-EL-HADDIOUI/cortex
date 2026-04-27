import { useState, useMemo } from "react"
import { useCortexStore } from "@/stores/cortex-store"
import { Kanban, Plus, MoreVertical, GripVertical, CheckCircle2, Clock, Circle, ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type Priority = "low" | "medium" | "high"
type Status = "todo" | "in-progress" | "done"

interface Task {
  id: string
  title: string
  description: string
  status: Status
  priority: Priority
  assignee?: string
  dateAdded: number
}

const MOCK_TASKS: Task[] = [
  { id: "t1", title: "Implement AES-256 Encryption", description: "Secure the local vault using Tauri filesystem APIs.", status: "done", priority: "high", dateAdded: Date.now() - 86400000 },
  { id: "t2", title: "Build Knowledge Graph UI", description: "Use ReactFlow to visualize semantic connections between markdown files.", status: "done", priority: "high", dateAdded: Date.now() - 172800000 },
  { id: "t3", title: "Integrate Local LLM", description: "Connect to Ollama running locally for privacy-first generation.", status: "in-progress", priority: "high", dateAdded: Date.now() - 259200000 },
  { id: "t4", title: "Create Kanban Board", description: "Add a visual task management board for project planning.", status: "in-progress", priority: "medium", dateAdded: Date.now() - 345600000 },
  { id: "t5", title: "Mobile Companion App", description: "Build Expo React Native app for syncing notes on the go.", status: "todo", priority: "medium", dateAdded: Date.now() - 432000000 },
  { id: "t6", title: "PDF Extraction Pipeline", description: "Use OCR and PyMuPDF to extract text from research papers.", status: "todo", priority: "low", dateAdded: Date.now() - 518400000 },
]

export function KanbanBoard() {
  const [tasks, setTasks] = useState<Task[]>(MOCK_TASKS)
  const [draggedTask, setDraggedTask] = useState<string | null>(null)
  const [newTaskStatus, setNewTaskStatus] = useState<Status | null>(null)
  const [newTaskTitle, setNewTaskTitle] = useState("")

  const columns = useMemo(() => {
    return {
      "todo": { title: "To Do", icon: Circle, color: "text-slate-400" },
      "in-progress": { title: "In Progress", icon: Clock, color: "text-blue-400" },
      "done": { title: "Done", icon: CheckCircle2, color: "text-emerald-400" },
    }
  }, [])

  const handleDragStart = (id: string) => {
    setDraggedTask(id)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
  }

  const handleDrop = (status: Status) => {
    if (draggedTask) {
      setTasks(prev => prev.map(t => t.id === draggedTask ? { ...t, status } : t))
      setDraggedTask(null)
    }
  }

  const handleAddTask = (status: Status) => {
    if (!newTaskTitle.trim()) {
      setNewTaskStatus(null)
      return
    }
    const newTask: Task = {
      id: `t_${Date.now()}`,
      title: newTaskTitle,
      description: "",
      status,
      priority: "medium",
      dateAdded: Date.now()
    }
    setTasks(prev => [...prev, newTask])
    setNewTaskTitle("")
    setNewTaskStatus(null)
  }

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">
      <div className="flex items-center justify-between p-4 border-b">
        <div className="flex items-center gap-2">
          <Kanban className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-semibold">Project Kanban</h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">{tasks.length} tasks</span>
        </div>
      </div>

      <div className="flex-1 overflow-x-auto overflow-y-hidden p-6">
        <div className="flex h-full gap-6 items-start min-w-max">
          {(Object.entries(columns) as [Status, typeof columns["todo"]][]).map(([status, col]) => {
            const columnTasks = tasks.filter(t => t.status === status)
            const Icon = col.icon

            return (
              <div
                key={status}
                className="w-80 flex flex-col h-full max-h-full bg-muted/20 rounded-2xl border border-border/50"
                onDragOver={handleDragOver}
                onDrop={() => handleDrop(status)}
              >
                {/* Column Header */}
                <div className="p-4 border-b border-border/50 flex items-center justify-between bg-card/50 rounded-t-2xl">
                  <div className="flex items-center gap-2">
                    <Icon className={`h-4 w-4 ${col.color}`} />
                    <h3 className="font-semibold text-sm">{col.title}</h3>
                    <span className="bg-muted px-2 py-0.5 rounded-full text-[10px] font-medium text-muted-foreground">
                      {columnTasks.length}
                    </span>
                  </div>
                  <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-foreground" onClick={() => setNewTaskStatus(status)}>
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>

                {/* Task List */}
                <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
                  {newTaskStatus === status && (
                    <div className="bg-card border border-primary/50 rounded-xl p-3 shadow-sm">
                      <Input
                        autoFocus
                        placeholder="Task title..."
                        className="text-xs h-8 mb-2"
                        value={newTaskTitle}
                        onChange={(e) => setNewTaskTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleAddTask(status)
                          if (e.key === "Escape") setNewTaskStatus(null)
                        }}
                      />
                      <div className="flex items-center justify-end gap-1">
                        <Button size="sm" variant="ghost" className="h-6 text-[10px] px-2" onClick={() => setNewTaskStatus(null)}>Cancel</Button>
                        <Button size="sm" className="h-6 text-[10px] px-2" onClick={() => handleAddTask(status)}>Add</Button>
                      </div>
                    </div>
                  )}

                  {columnTasks.map(task => (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={() => handleDragStart(task.id)}
                      className="group bg-card border rounded-xl p-3 shadow-sm hover:shadow-md transition-all cursor-grab active:cursor-grabbing border-border/50 hover:border-primary/30"
                    >
                      <div className="flex items-start justify-between mb-1.5">
                        <div className="flex items-start gap-1.5">
                          <GripVertical className="h-4 w-4 text-muted-foreground/30 opacity-0 group-hover:opacity-100 transition-opacity mt-0.5 cursor-grab" />
                          <h4 className="font-medium text-sm leading-tight text-foreground/90">{task.title}</h4>
                        </div>
                        <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity -mt-1 -mr-1">
                          <MoreVertical className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      
                      {task.description && (
                        <p className="text-xs text-muted-foreground mt-1 ml-5 line-clamp-2 leading-relaxed">
                          {task.description}
                        </p>
                      )}

                      <div className="flex items-center justify-between mt-3 ml-5">
                        <span className={`text-[9px] px-1.5 py-0.5 rounded uppercase tracking-wider font-bold ${
                          task.priority === "high" ? "bg-rose-500/10 text-rose-500" :
                          task.priority === "medium" ? "bg-amber-500/10 text-amber-500" :
                          "bg-blue-500/10 text-blue-500"
                        }`}>
                          {task.priority}
                        </span>
                        <div className="h-5 w-5 rounded-full bg-gradient-to-br from-primary/20 to-primary/40 border border-primary/20" title="Assignee" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
