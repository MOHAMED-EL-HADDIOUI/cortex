import { useCallback, useEffect, useRef, useState } from "react"
import { listen, UnlistenFn } from "@tauri-apps/api/event"
import { useCortexStore } from "@/stores/cortex-store"
import { listDirectory, readFile, writeFile } from "@/commands/fs"
import { normalizePath } from "@/lib/path-utils"
import { IconSidebar } from "./icon-sidebar"
import { SidebarPanel } from "./sidebar-panel"
import { ContentArea } from "./content-area"
import { PreviewPanel } from "./preview-panel"
import { ResearchPanel } from "./research-panel"
import { ActivityPanel } from "./activity-panel"
import { CollaborationPanel } from "@/components/collaboration/CollaborationPanel"
import { useResearchStore } from "@/stores/research-store"
import { ErrorBoundary } from "@/components/error-boundary"
import { CommandPalette } from "./command-palette"
import { FileTabs } from "./file-tabs"
import { Breadcrumbs } from "./breadcrumbs"

interface AppLayoutProps {
  onSwitchProject: () => void
}

export function AppLayout({ onSwitchProject }: AppLayoutProps) {
  const project = useCortexStore((s) => s.project)
  const selectedFile = useCortexStore((s) => s.selectedFile)
  const collabPanelOpen = useCortexStore((s) => s.collaborationPanelOpen)
  const researchPanelOpen = useResearchStore((s) => s.panelOpen)
  const setFileTree = useCortexStore((s) => s.setFileTree)
  const focusMode = useCortexStore((s) => s.focusMode)
  const [leftWidth, setLeftWidth] = useState(220)
  const [rightWidth, setRightWidth] = useState(400)
  const [isDraggingOver, setIsDraggingOver] = useState(false)
  const isDraggingLeft = useRef(false)
  const isDraggingRight = useRef(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const loadFileTree = useCallback(async () => {
    if (!project) return
    try {
      const tree = await listDirectory(normalizePath(project.path))
      setFileTree(tree)
    } catch (err) {
      console.error("Failed to load file tree:", err)
    }
  }, [project, setFileTree])

  useEffect(() => {
    loadFileTree()
  }, [loadFileTree])

  useEffect(() => {
    if (!project) return
    let unlisten: UnlistenFn | undefined

    const setupListener = async () => {
      const enterUnlisten = await listen("tauri://drag-enter", () => setIsDraggingOver(true))
      const leaveUnlisten = await listen("tauri://drag-leave", () => setIsDraggingOver(false))
      
      unlisten = await listen<{ paths: string[] }>("tauri://file-drop", async (event) => {
        setIsDraggingOver(false)
        const paths = event.payload.paths || []
        for (const p of paths) {
          try {
            // Very naive import: read original file and write to cortex project
            // In a real app we'd copy it or handle binary files properly
            if (p.endsWith(".md") || p.endsWith(".txt") || p.endsWith(".json")) {
              const content = await readFile(p)
              const filename = p.split(/[\\/]/).pop() || "imported.md"
              const dest = `${project.path}/cortex/${filename}`
              await writeFile(dest, content)
            }
          } catch (e) {
            console.error("Failed to ingest file:", p, e)
          }
        }
        loadFileTree()
      })
      
      return () => {
        enterUnlisten()
        leaveUnlisten()
        unlisten?.()
      }
    }

    const cleanup = setupListener()
    return () => {
      cleanup.then(fn => fn())
    }
  }, [project, loadFileTree])

  const startDrag = useCallback(
    (side: "left" | "right") => (e: React.MouseEvent) => {
      e.preventDefault()
      if (side === "left") isDraggingLeft.current = true
      else isDraggingRight.current = true
      document.body.style.cursor = "col-resize"
      document.body.style.userSelect = "none"
      document.body.dataset.panelResizing = "true"

      const handleMouseMove = (e: MouseEvent) => {
        if (!containerRef.current) return
        const rect = containerRef.current.getBoundingClientRect()

        if (isDraggingLeft.current) {
          const newWidth = e.clientX - rect.left
          // Hard cap: 150 to 400px
          setLeftWidth(Math.max(150, Math.min(400, newWidth)))
        }
        if (isDraggingRight.current) {
          const newWidth = rect.right - e.clientX
          // Hard cap: 250 to 50% of container
          setRightWidth(Math.max(250, Math.min(rect.width * 0.5, newWidth)))
        }
      }

      const handleMouseUp = () => {
        isDraggingLeft.current = false
        isDraggingRight.current = false
        document.body.style.cursor = ""
        document.body.style.userSelect = ""
        delete document.body.dataset.panelResizing
        document.removeEventListener("mousemove", handleMouseMove)
        document.removeEventListener("mouseup", handleMouseUp)
      }

      document.addEventListener("mousemove", handleMouseMove)
      document.addEventListener("mouseup", handleMouseUp)
    },
    []
  )

  const hasRightPanel = !!(selectedFile || researchPanelOpen || collabPanelOpen)

  if (focusMode) {
    return (
      <div className="flex h-screen bg-background text-foreground relative overflow-hidden">
        <CommandPalette />
        <div className="min-w-0 flex-1 h-full overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-3 py-1 border-b bg-muted/20">
            <Breadcrumbs />
          </div>
          <FileTabs />
          <div className="flex-1 overflow-hidden">
            <ErrorBoundary>
              <ContentArea />
            </ErrorBoundary>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen bg-background text-foreground relative">
      {isDraggingOver && (
        <div className="absolute inset-0 z-50 bg-primary/20 backdrop-blur-sm border-4 border-dashed border-primary flex items-center justify-center pointer-events-none transition-all">
          <div className="bg-background px-8 py-6 rounded-2xl shadow-2xl flex flex-col items-center">
            <svg className="w-16 h-16 text-primary mb-4 animate-bounce" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg>
            <h2 className="text-2xl font-bold text-primary">Drop to ingest</h2>
            <p className="text-muted-foreground mt-2">Files will be copied into your Cortex knowledge base</p>
          </div>
        </div>
      )}
      <CommandPalette />
      <IconSidebar onSwitchProject={onSwitchProject} />
      <div ref={containerRef} className="flex min-w-0 flex-1 overflow-hidden">
        {/* Left: File tree + Activity */}
        <div
          className="flex shrink-0 flex-col overflow-hidden border-r"
          style={{ width: leftWidth }}
        >
          <div className="flex-1 overflow-hidden">
            <SidebarPanel />
          </div>
          <ActivityPanel />
        </div>
        <div
          className="w-1.5 shrink-0 cursor-col-resize bg-border/40 transition-colors hover:bg-primary/30 active:bg-primary/40"
          onMouseDown={startDrag("left")}
        />

        {/* Center: Chat or view (sources/settings/review) */}
        <div className="min-w-0 flex-1 overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-3 py-1 border-b bg-muted/20">
            <Breadcrumbs />
          </div>
          <FileTabs />
          <div className="flex-1 overflow-hidden">
            <ErrorBoundary>
              <ContentArea />
            </ErrorBoundary>
          </div>
        </div>

        {/* Right panels */}
        {hasRightPanel && (
          <>
            <div
              className="w-1.5 shrink-0 cursor-col-resize bg-border/40 transition-colors hover:bg-primary/30 active:bg-primary/40"
              onMouseDown={startDrag("right")}
            />
            <div
              className="flex shrink-0 flex-col overflow-hidden border-l"
              style={{ width: rightWidth }}
            >
              <ErrorBoundary>
                {/* File preview on top (if file selected) */}
                {selectedFile && (
                  <div className={researchPanelOpen ? "flex-1 overflow-hidden border-b" : "flex-1 overflow-hidden"}>
                    <PreviewPanel />
                  </div>
                )}
                {/* Research panel on bottom (if open) */}
                {researchPanelOpen && (
                  <div className={selectedFile ? "h-1/2 shrink-0 overflow-hidden" : "flex-1 overflow-hidden"}>
                    <ResearchPanel />
                  </div>
                )}
                {/* Collaboration panel on bottom (if open) */}
                {collabPanelOpen && (
                  <div className={selectedFile || researchPanelOpen ? "h-1/3 shrink-0 overflow-hidden border-t" : "flex-1 overflow-hidden"}>
                    <CollaborationPanel
                      projectPath={project?.path || ""}
                      isOpen={collabPanelOpen}
                      onClose={() => useCortexStore.getState().setCollaborationPanelOpen(false)}
                    />
                  </div>
                )}
              </ErrorBoundary>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
