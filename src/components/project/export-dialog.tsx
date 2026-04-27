import { useState } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { useCortexStore } from "@/stores/cortex-store"
import { exportCortex, type ExportFormat } from "@/lib/export"
import { save } from "@tauri-apps/plugin-dialog"

interface ExportDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function ExportDialog({ open, onOpenChange }: ExportDialogProps) {
  const project = useCortexStore((s) => s.project)
  const [exporting, setExporting] = useState(false)
  const [format, setFormat] = useState<ExportFormat>("markdown")

  const handleExport = async () => {
    if (!project) return
    
    try {
      let defaultPath = `cortex-export-${project.name}`
      let filters = []
      
      switch (format) {
        case "markdown":
        case "json":
          defaultPath += ".json"
          filters = [{ name: "JSON", extensions: ["json"] }]
          break
        case "html":
          defaultPath += ".html"
          filters = [{ name: "HTML", extensions: ["html"] }]
          break
        case "pdf":
          defaultPath += ".pdf"
          filters = [{ name: "PDF", extensions: ["pdf"] }]
          break
        case "obsidian":
          defaultPath += "-obsidian"
          break
      }

      const savePath = await save({
        defaultPath,
        filters: format !== "obsidian" ? filters : undefined
      })

      if (!savePath) return

      setExporting(true)
      await exportCortex(project.path, {
        format,
        outputPath: savePath,
        includeMetadata: true,
        includeAssets: true,
      })
      
      onOpenChange(false)
      alert("Export complete!")
    } catch (error) {
      console.error("Export failed:", error)
      alert(`Export failed: ${error}`)
    } finally {
      setExporting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Export Cortex</DialogTitle>
          <DialogDescription>
            Export your knowledge base to different formats.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-4">
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium">Format</label>
            <select 
              className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              value={format} 
              onChange={(e) => setFormat(e.target.value as ExportFormat)}
            >
              <option value="markdown">Markdown Archive (JSON)</option>
              <option value="html">HTML Website</option>
              <option value="json">Raw JSON</option>
              <option value="pdf">PDF (via HTML)</option>
              <option value="obsidian">Obsidian Vault (Directory)</option>
            </select>
          </div>
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={exporting}>Cancel</Button>
          </DialogClose>
          <Button onClick={handleExport} disabled={exporting || !project}>
            {exporting ? "Exporting..." : "Export"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
