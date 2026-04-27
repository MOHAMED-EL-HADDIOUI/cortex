import { useState, useCallback, useRef } from "react"
import { UploadCloud, FileJson, FileText, Database, CheckCircle2, Loader2, AlertCircle, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"

export function DataImporter() {
  const [isDragging, setIsDragging] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [importStatus, setImportStatus] = useState<"idle" | "success" | "error">("idle")
  const [importedCount, setImportedCount] = useState(0)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const simulateImport = (files: FileList | File[]) => {
    if (files.length === 0) return
    setIsImporting(true)
    setImportStatus("idle")
    setImportedCount(0)

    // Simulate parsing and processing time based on file count
    const totalTime = Math.max(1500, Math.min(5000, files.length * 500))
    
    // Simulate progress updates
    const interval = setInterval(() => {
      setImportedCount(prev => {
        if (prev >= files.length) {
          clearInterval(interval)
          return prev
        }
        return prev + 1
      })
    }, totalTime / files.length)

    setTimeout(() => {
      clearInterval(interval)
      setImportedCount(files.length)
      setIsImporting(false)
      setImportStatus("success")
      
      // Reset after success
      setTimeout(() => {
        setImportStatus("idle")
      }, 5000)
    }, totalTime)
  }

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    if (e.dataTransfer.files) {
      simulateImport(e.dataTransfer.files)
    }
  }, [])

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      simulateImport(e.target.files)
    }
  }

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden">
      {/* Header */}
      <div className="p-6 border-b text-center space-y-2 bg-gradient-to-b from-muted/30 to-background">
        <h2 className="text-2xl font-bold flex items-center justify-center gap-2">
          <Database className="h-6 w-6 text-primary" />
          Import Knowledge
        </h2>
        <p className="text-sm text-muted-foreground max-w-lg mx-auto">
          Drag and drop your vaults or archives to migrate them into Cortex. We support Markdown, JSON, and proprietary exports.
        </p>
      </div>

      <div className="flex-1 overflow-auto p-8 flex flex-col items-center">
        
        {/* Main Dropzone */}
        <div 
          className={`w-full max-w-2xl aspect-[2/1] rounded-3xl border-2 border-dashed flex flex-col items-center justify-center transition-all duration-300 ${
            isDragging 
              ? "border-primary bg-primary/5 scale-[1.02]" 
              : "border-border/60 hover:border-primary/50 hover:bg-muted/20"
          }`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => !isImporting && fileInputRef.current?.click()}
        >
          <input 
            type="file" 
            ref={fileInputRef} 
            className="hidden" 
            multiple 
            accept=".md,.json,.csv,.txt,.zip"
            onChange={handleFileSelect}
          />

          {isImporting ? (
            <div className="flex flex-col items-center space-y-4 animate-in fade-in duration-300">
              <RefreshCw className="h-12 w-12 text-primary animate-spin" />
              <div className="text-center space-y-1">
                <h3 className="text-lg font-semibold">Importing Data...</h3>
                <p className="text-sm text-muted-foreground">Processed {importedCount} files</p>
              </div>
            </div>
          ) : importStatus === "success" ? (
            <div className="flex flex-col items-center space-y-4 animate-in zoom-in duration-300">
              <div className="h-16 w-16 rounded-full bg-emerald-500/20 flex items-center justify-center">
                <CheckCircle2 className="h-8 w-8 text-emerald-500" />
              </div>
              <div className="text-center space-y-1">
                <h3 className="text-lg font-semibold text-emerald-600">Import Complete!</h3>
                <p className="text-sm text-muted-foreground">Successfully added {importedCount} items to your vault.</p>
              </div>
            </div>
          ) : importStatus === "error" ? (
            <div className="flex flex-col items-center space-y-4">
              <div className="h-16 w-16 rounded-full bg-rose-500/20 flex items-center justify-center">
                <AlertCircle className="h-8 w-8 text-rose-500" />
              </div>
              <div className="text-center space-y-1">
                <h3 className="text-lg font-semibold text-rose-600">Import Failed</h3>
                <p className="text-sm text-muted-foreground">The archive format was not recognized.</p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center space-y-4 pointer-events-none">
              <div className="p-4 rounded-full bg-primary/10 mb-2 group-hover:scale-110 transition-transform">
                <UploadCloud className="h-10 w-10 text-primary" />
              </div>
              <div className="text-center space-y-1">
                <h3 className="text-lg font-semibold">Click or drag files here</h3>
                <p className="text-sm text-muted-foreground">Support for bulk folders and .zip archives</p>
              </div>
            </div>
          )}
        </div>

        {/* Supported Formats Grid */}
        <div className="w-full max-w-2xl mt-12">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4 text-center">
            Supported Export Formats
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            <div className="bg-card border rounded-xl p-4 flex items-start gap-3">
              <div className="p-2 rounded-lg bg-purple-500/10 shrink-0">
                <FileText className="h-5 w-5 text-purple-500" />
              </div>
              <div>
                <h5 className="font-medium text-sm">Obsidian Vault</h5>
                <p className="text-xs text-muted-foreground mt-0.5">Drag the entire folder. Retains links and tags.</p>
              </div>
            </div>

            <div className="bg-card border rounded-xl p-4 flex items-start gap-3">
              <div className="p-2 rounded-lg bg-blue-500/10 shrink-0">
                <FileJson className="h-5 w-5 text-blue-500" />
              </div>
              <div>
                <h5 className="font-medium text-sm">Notion Export</h5>
                <p className="text-xs text-muted-foreground mt-0.5">Accepts Markdown & CSV export zip files.</p>
              </div>
            </div>

            <div className="bg-card border rounded-xl p-4 flex items-start gap-3">
              <div className="p-2 rounded-lg bg-amber-500/10 shrink-0">
                <FileJson className="h-5 w-5 text-amber-500" />
              </div>
              <div>
                <h5 className="font-medium text-sm">Roam Research</h5>
                <p className="text-xs text-muted-foreground mt-0.5">Accepts Roam JSON graph exports.</p>
              </div>
            </div>

          </div>
        </div>

      </div>
    </div>
  )
}
