import React, { useState, useEffect } from "react"
import { useCortexStore } from "@/stores/cortex-store"
import { getFileVersions, restoreVersion, diffVersions, type FileVersion } from "@/lib/version-control"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Clock, RotateCcw, Eye, GitCompare } from "lucide-react"

interface VersionHistoryProps {
  filePath: string
  onClose: () => void
}

export function VersionHistory({ filePath, onClose }: VersionHistoryProps) {
  const { project } = useCortexStore()
  const [versions, setVersions] = useState<FileVersion[]>([])
  const [selectedVersion, setSelectedVersion] = useState<FileVersion | null>(null)
  const [compareVersion, setCompareVersion] = useState<FileVersion | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    loadVersions()
  }, [project, filePath])

  const loadVersions = async () => {
    if (!project) return

    setIsLoading(true)
    try {
      const versionList = await getFileVersions(project.path, filePath)
      setVersions(versionList)
    } catch (error) {
      console.error("Failed to load versions:", error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleRestore = async (version: FileVersion) => {
    if (!project) return

    if (confirm(`Restore to version from ${new Date(version.timestamp).toLocaleString()}?\n\nCurrent version will be backed up automatically.`)) {
      try {
        await restoreVersion(project.path, filePath, version.id)
        alert("Version restored successfully!")
        onClose()
      } catch (error) {
        alert(`Failed to restore version: ${error.message}`)
      }
    }
  }

  const handleCompare = () => {
    if (!selectedVersion || !compareVersion) return

    const diff = diffVersions(compareVersion, selectedVersion)
    // Show diff in a modal or panel
    console.log("Diff:", diff)
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted-foreground">Loading version history...</div>
      </div>
    )
  }

  if (versions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 space-y-4">
        <Clock className="w-12 h-12 text-muted-foreground" />
        <div className="text-muted-foreground">No version history available</div>
        <Button onClick={onClose}>Close</Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between p-4 border-b">
        <h2 className="text-lg font-semibold">Version History</h2>
        <Button variant="ghost" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Version List */}
        <div className="w-1/3 border-r">
          <ScrollArea className="h-full">
            <div className="p-2 space-y-1">
              {versions.map((version) => (
                <div
                  key={version.id}
                  className={`p-3 rounded-lg cursor-pointer transition-colors ${
                    selectedVersion?.id === version.id
                      ? "bg-primary/10 border border-primary"
                      : "hover:bg-muted"
                  }`}
                  onClick={() => setSelectedVersion(version)}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">
                        {new Date(version.timestamp).toLocaleString()}
                      </div>
                      {version.author && (
                        <div className="text-xs text-muted-foreground">
                          {version.author}
                        </div>
                      )}
                      {version.message && (
                        <div className="text-xs text-muted-foreground mt-1">
                          {version.message}
                        </div>
                      )}
                      <div className="text-xs text-muted-foreground mt-1">
                        {(version.size / 1024).toFixed(1)} KB
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>

        {/* Version Preview */}
        <div className="flex-1 flex flex-col">
          {selectedVersion ? (
            <>
              <div className="p-4 border-b flex items-center justify-between">
                <div>
                  <h3 className="font-medium">
                    {new Date(selectedVersion.timestamp).toLocaleString()}
                  </h3>
                  {selectedVersion.message && (
                    <p className="text-sm text-muted-foreground">
                      {selectedVersion.message}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleRestore(selectedVersion)}
                  >
                    <RotateCcw className="w-4 h-4 mr-2" />
                    Restore
                  </Button>
                </div>
              </div>

              <ScrollArea className="flex-1 p-4">
                <pre className="text-sm font-mono whitespace-pre-wrap">
                  {selectedVersion.content}
                </pre>
              </ScrollArea>
            </>
          ) : (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              Select a version to preview
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
