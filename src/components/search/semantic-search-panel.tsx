/**
 * Semantic Search Panel
 *
 * Provides a UI for discovering semantically similar pages, hidden connections,
 * and topic clusters across the Cortex knowledge base.
 */

import { useState, useEffect, useCallback } from "react"
import { useCortexStore } from "@/stores/cortex-store"
import {
  buildIndex,
  findSimilar,
  discoverConnections,
  clusterPages,
  getIndexSize,
  type SimilarPage,
  type ConnectionSuggestion,
  type ClusterGroup,
} from "@/lib/semantic-search"
import { Button } from "@/components/ui/button"
import {
  Brain, Link2, Layers, Loader2, Sparkles,
  ChevronRight, RefreshCw, Zap, FileText, ArrowRight,
} from "lucide-react"

type Tab = "similar" | "connections" | "clusters"

export function SemanticSearchPanel() {
  const project = useCortexStore((s) => s.project)
  const selectedFile = useCortexStore((s) => s.selectedFile)
  const dataVersion = useCortexStore((s) => s.dataVersion)
  const setSelectedFile = useCortexStore((s) => s.setSelectedFile)

  const [activeTab, setActiveTab] = useState<Tab>("similar")
  const [isIndexing, setIsIndexing] = useState(false)
  const [indexSize, setIndexSize] = useState(0)

  // Similar pages
  const [similarPages, setSimilarPages] = useState<SimilarPage[]>([])
  const [loadingSimilar, setLoadingSimilar] = useState(false)

  // Connections
  const [connections, setConnections] = useState<ConnectionSuggestion[]>([])
  const [loadingConnections, setLoadingConnections] = useState(false)

  // Clusters
  const [clusters, setClusters] = useState<ClusterGroup[]>([])
  const [loadingClusters, setLoadingClusters] = useState(false)

  // Build/refresh index when data changes
  const refreshIndex = useCallback(async () => {
    setIsIndexing(true)
    try {
      await buildIndex(dataVersion)
      setIndexSize(getIndexSize())
    } catch (err) {
      console.error("Failed to build semantic index:", err)
    } finally {
      setIsIndexing(false)
    }
  }, [dataVersion])

  useEffect(() => {
    if (project) refreshIndex()
  }, [project, dataVersion, refreshIndex])

  // Find similar when file changes
  useEffect(() => {
    if (selectedFile && indexSize > 0) {
      setLoadingSimilar(true)
      // Extract relative path from absolute path
      const relativePath = selectedFile
      const results = findSimilar(relativePath, 10)
      setSimilarPages(results)
      setLoadingSimilar(false)
    }
  }, [selectedFile, indexSize])

  const handleDiscoverConnections = async () => {
    setLoadingConnections(true)
    try {
      const results = await discoverConnections(0.12, 25)
      setConnections(results)
    } catch (err) {
      console.error("Failed to discover connections:", err)
    } finally {
      setLoadingConnections(false)
    }
  }

  const handleCluster = () => {
    setLoadingClusters(true)
    try {
      const numClusters = Math.max(3, Math.min(8, Math.ceil(indexSize / 10)))
      const results = clusterPages(numClusters)
      setClusters(results)
    } catch (err) {
      console.error("Failed to cluster pages:", err)
    } finally {
      setLoadingClusters(false)
    }
  }

  const tabs: Array<{ id: Tab; label: string; icon: typeof Brain }> = [
    { id: "similar", label: "Similar", icon: Brain },
    { id: "connections", label: "Connections", icon: Link2 },
    { id: "clusters", label: "Clusters", icon: Layers },
  ]

  if (!project) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground p-6">
        <Brain className="h-10 w-10 opacity-30" />
        <p className="text-sm">Open a project to use Semantic Search</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between border-b px-4 py-2 shrink-0 bg-background/80 backdrop-blur-sm">
        <div className="flex items-center gap-2">
          <Brain className="h-4 w-4 text-purple-400" />
          <span className="text-sm font-semibold">Semantic Search</span>
          <span className="text-[10px] text-muted-foreground/60 bg-muted/50 px-1.5 py-0.5 rounded-full">
            {indexSize} pages indexed
          </span>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={refreshIndex}
          disabled={isIndexing}
          title="Refresh index"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isIndexing ? "animate-spin" : ""}`} />
        </Button>
      </div>

      {/* Tab bar */}
      <div className="flex border-b px-2 shrink-0">
        {tabs.map((tab) => {
          const Icon = tab.icon
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors border-b-2 ${
                activeTab === tab.id
                  ? "border-purple-500 text-purple-400"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {activeTab === "similar" && (
          <>
            {!selectedFile ? (
              <div className="text-center text-sm text-muted-foreground py-8">
                <FileText className="h-8 w-8 mx-auto mb-2 opacity-30" />
                Select a file to find similar pages
              </div>
            ) : loadingSimilar ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-purple-400" />
              </div>
            ) : similarPages.length === 0 ? (
              <div className="text-center text-sm text-muted-foreground py-8">
                No similar pages found
              </div>
            ) : (
              similarPages.map((page) => (
                <button
                  key={page.path}
                  onClick={() => setSelectedFile(page.path)}
                  className="w-full text-left p-3 rounded-lg border border-border/50 hover:border-purple-500/30 hover:bg-purple-500/5 transition-all group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium truncate">{page.title}</span>
                    <div className="flex items-center gap-1">
                      <div
                        className="h-1.5 rounded-full bg-purple-500"
                        style={{ width: `${Math.round(page.similarity * 60)}px` }}
                      />
                      <span className="text-[10px] text-muted-foreground/60">
                        {Math.round(page.similarity * 100)}%
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {page.sharedTerms.map((term) => (
                      <span
                        key={term}
                        className="text-[10px] px-1.5 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20"
                      >
                        {term}
                      </span>
                    ))}
                  </div>
                  <div className="text-[10px] text-muted-foreground/50 mt-1">{page.type}</div>
                </button>
              ))
            )}
          </>
        )}

        {activeTab === "connections" && (
          <>
            {connections.length === 0 ? (
              <div className="text-center py-8">
                <Zap className="h-8 w-8 mx-auto mb-2 text-amber-400/30" />
                <p className="text-sm text-muted-foreground mb-3">
                  Discover hidden connections between unlinked pages
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDiscoverConnections}
                  disabled={loadingConnections}
                  className="gap-1.5"
                >
                  {loadingConnections ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Analyze Connections
                </Button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-muted-foreground">
                    {connections.length} potential connections found
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleDiscoverConnections}
                    disabled={loadingConnections}
                    className="h-6 text-xs"
                  >
                    <RefreshCw className={`h-3 w-3 mr-1 ${loadingConnections ? "animate-spin" : ""}`} />
                    Refresh
                  </Button>
                </div>
                {connections.map((conn, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-lg border border-border/50 hover:border-amber-500/30 transition-all"
                  >
                    <div className="flex items-center gap-2 text-sm">
                      <button
                        onClick={() => setSelectedFile(conn.sourcePath)}
                        className="font-medium text-foreground hover:text-amber-400 truncate max-w-[40%]"
                      >
                        {conn.sourceTitle}
                      </button>
                      <ArrowRight className="h-3 w-3 text-amber-400 shrink-0" />
                      <button
                        onClick={() => setSelectedFile(conn.targetPath)}
                        className="font-medium text-foreground hover:text-amber-400 truncate max-w-[40%]"
                      >
                        {conn.targetTitle}
                      </button>
                    </div>
                    <div className="flex items-center justify-between mt-1.5">
                      <span className="text-[10px] text-muted-foreground">{conn.reason}</span>
                      <span className="text-[10px] text-amber-400">
                        {Math.round(conn.similarity * 100)}% similar
                      </span>
                    </div>
                  </div>
                ))}
              </>
            )}
          </>
        )}

        {activeTab === "clusters" && (
          <>
            {clusters.length === 0 ? (
              <div className="text-center py-8">
                <Layers className="h-8 w-8 mx-auto mb-2 text-cyan-400/30" />
                <p className="text-sm text-muted-foreground mb-3">
                  Automatically group pages by topic
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCluster}
                  disabled={loadingClusters}
                  className="gap-1.5"
                >
                  {loadingClusters ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Layers className="h-3.5 w-3.5" />
                  )}
                  Auto-Cluster
                </Button>
              </div>
            ) : (
              clusters.map((cluster) => (
                <details key={cluster.id} className="group">
                  <summary className="flex items-center gap-2 p-2 rounded-lg cursor-pointer hover:bg-accent/50 transition-all">
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground group-open:rotate-90 transition-transform" />
                    <span className="text-sm font-medium capitalize">{cluster.label}</span>
                    <span className="text-[10px] text-muted-foreground/60 ml-auto">
                      {cluster.pages.length} pages
                    </span>
                  </summary>
                  <div className="pl-6 py-1 space-y-1">
                    <div className="flex flex-wrap gap-1 mb-2">
                      {cluster.topTerms.map((term) => (
                        <span
                          key={term}
                          className="text-[10px] px-1.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/20"
                        >
                          {term}
                        </span>
                      ))}
                    </div>
                    {cluster.pages.map((page) => (
                      <button
                        key={page.path}
                        onClick={() => setSelectedFile(page.path)}
                        className="block w-full text-left text-xs text-muted-foreground hover:text-foreground py-0.5 truncate"
                      >
                        {page.title}
                      </button>
                    ))}
                  </div>
                </details>
              ))
            )}
          </>
        )}
      </div>
    </div>
  )
}
