import { useState, useCallback } from "react"
import { Copy, Plus, Trash2, Search, Code, FileText, Sparkles, Tag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

interface Snippet {
  id: string
  title: string
  content: string
  language: string
  tags: string[]
  createdAt: number
  usageCount: number
}

const DEFAULT_SNIPPETS: Snippet[] = [
  {
    id: "s1",
    title: "Meeting Notes Template",
    content: "# Meeting Notes\n\n**Date:** {{date}}\n**Attendees:** \n\n## Agenda\n- \n\n## Discussion\n\n## Action Items\n- [ ] \n\n## Next Steps\n",
    language: "markdown",
    tags: ["template", "meeting"],
    createdAt: Date.now() - 86400000,
    usageCount: 12,
  },
  {
    id: "s2",
    title: "Research Summary",
    content: "# Research Summary: {{topic}}\n\n## Key Findings\n1. \n\n## Methodology\n\n## Data Sources\n- \n\n## Conclusions\n\n## References\n",
    language: "markdown",
    tags: ["template", "research"],
    createdAt: Date.now() - 172800000,
    usageCount: 8,
  },
  {
    id: "s3",
    title: "Decision Matrix",
    content: "# Decision: {{title}}\n\n## Options\n| Criteria | Option A | Option B | Option C |\n|----------|----------|----------|----------|\n| Cost     |          |          |          |\n| Time     |          |          |          |\n| Quality  |          |          |          |\n| Risk     |          |          |          |\n\n## Recommendation\n\n## Rationale\n",
    language: "markdown",
    tags: ["template", "decision"],
    createdAt: Date.now() - 259200000,
    usageCount: 5,
  },
  {
    id: "s4",
    title: "SWOT Analysis",
    content: "# SWOT Analysis: {{subject}}\n\n## Strengths\n- \n\n## Weaknesses\n- \n\n## Opportunities\n- \n\n## Threats\n- \n\n## Strategic Implications\n",
    language: "markdown",
    tags: ["template", "analysis"],
    createdAt: Date.now() - 345600000,
    usageCount: 3,
  },
]

const LANG_COLORS: Record<string, string> = {
  markdown: "text-purple-400 bg-purple-500/10",
  json: "text-amber-400 bg-amber-500/10",
  javascript: "text-yellow-400 bg-yellow-500/10",
  python: "text-blue-400 bg-blue-500/10",
  text: "text-slate-400 bg-slate-500/10",
}

export function SnippetLibrary() {
  const [snippets, setSnippets] = useState<Snippet[]>(DEFAULT_SNIPPETS)
  const [search, setSearch] = useState("")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [isCreating, setIsCreating] = useState(false)
  const [newTitle, setNewTitle] = useState("")
  const [newContent, setNewContent] = useState("")
  const [newLang, setNewLang] = useState("markdown")
  const [newTags, setNewTags] = useState("")
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const filtered = snippets.filter((s) => {
    const q = search.toLowerCase()
    return (
      s.title.toLowerCase().includes(q) ||
      s.content.toLowerCase().includes(q) ||
      s.tags.some((t) => t.toLowerCase().includes(q))
    )
  })

  const selected = snippets.find((s) => s.id === selectedId)

  const handleCopy = useCallback(async (snippet: Snippet) => {
    await navigator.clipboard.writeText(snippet.content)
    setCopiedId(snippet.id)
    setSnippets((prev) =>
      prev.map((s) => (s.id === snippet.id ? { ...s, usageCount: s.usageCount + 1 } : s))
    )
    setTimeout(() => setCopiedId(null), 2000)
  }, [])

  const handleCreate = useCallback(() => {
    if (!newTitle.trim() || !newContent.trim()) return
    const snippet: Snippet = {
      id: `s_${Date.now()}`,
      title: newTitle,
      content: newContent,
      language: newLang,
      tags: newTags.split(",").map((t) => t.trim()).filter(Boolean),
      createdAt: Date.now(),
      usageCount: 0,
    }
    setSnippets((prev) => [snippet, ...prev])
    setIsCreating(false)
    setNewTitle("")
    setNewContent("")
    setNewTags("")
  }, [newTitle, newContent, newLang, newTags])

  const handleDelete = useCallback((id: string) => {
    setSnippets((prev) => prev.filter((s) => s.id !== id))
    if (selectedId === id) setSelectedId(null)
  }, [selectedId])

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b px-4 py-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Code className="h-5 w-5 text-primary" />
          Snippet Library
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Reusable templates and text snippets for rapid knowledge creation
        </p>
      </div>

      {/* Toolbar */}
      <div className="flex items-center gap-2 px-4 py-2 border-b">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            className="pl-9 h-8 text-xs"
            placeholder="Search snippets..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Button size="sm" className="h-8 gap-1 text-xs" onClick={() => setIsCreating(true)}>
          <Plus className="h-3.5 w-3.5" /> New
        </Button>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Snippet list */}
        <div className="w-1/3 border-r overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <FileText className="h-8 w-8 mb-2 opacity-30" />
              <p className="text-xs">No snippets found</p>
            </div>
          ) : (
            filtered.map((s) => (
              <button
                key={s.id}
                onClick={() => setSelectedId(s.id)}
                className={`w-full text-left px-3 py-2.5 border-b border-border/20 transition-colors group ${
                  selectedId === s.id
                    ? "bg-primary/5 border-l-2 border-l-primary"
                    : "hover:bg-muted/50"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate">{s.title}</div>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-mono ${LANG_COLORS[s.language] || LANG_COLORS.text}`}>
                        {s.language}
                      </span>
                      <span className="text-[9px] text-muted-foreground/50">
                        {s.usageCount} uses
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleCopy(s) }}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-accent transition-all shrink-0"
                    title="Copy to clipboard"
                  >
                    <Copy className={`h-3 w-3 ${copiedId === s.id ? "text-emerald-400" : "text-muted-foreground"}`} />
                  </button>
                </div>
                {s.tags.length > 0 && (
                  <div className="flex gap-1 mt-1.5 flex-wrap">
                    {s.tags.map((tag) => (
                      <span key={tag} className="text-[8px] bg-muted px-1 py-0.5 rounded text-muted-foreground">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </button>
            ))
          )}
        </div>

        {/* Preview / Create */}
        <div className="flex-1 overflow-y-auto">
          {isCreating ? (
            <div className="p-4 space-y-3">
              <h3 className="font-semibold text-sm flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-primary" />
                Create New Snippet
              </h3>
              <div className="space-y-2">
                <Input
                  placeholder="Snippet title..."
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="text-xs h-8"
                />
                <textarea
                  placeholder="Snippet content... (supports {{placeholders}})"
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  className="w-full h-48 rounded-lg border bg-background px-3 py-2 text-xs font-mono resize-none focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <div className="flex gap-2">
                  <select
                    value={newLang}
                    onChange={(e) => setNewLang(e.target.value)}
                    className="h-8 rounded-md border bg-background px-2 text-xs flex-1"
                  >
                    <option value="markdown">Markdown</option>
                    <option value="json">JSON</option>
                    <option value="javascript">JavaScript</option>
                    <option value="python">Python</option>
                    <option value="text">Plain Text</option>
                  </select>
                  <Input
                    placeholder="Tags (comma-separated)..."
                    value={newTags}
                    onChange={(e) => setNewTags(e.target.value)}
                    className="text-xs h-8 flex-1"
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" className="text-xs" onClick={handleCreate}>
                  <Plus className="h-3.5 w-3.5 mr-1" /> Create Snippet
                </Button>
                <Button size="sm" variant="ghost" className="text-xs" onClick={() => setIsCreating(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : selected ? (
            <div className="p-4">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-sm">{selected.title}</h3>
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono ${LANG_COLORS[selected.language] || LANG_COLORS.text}`}>
                      {selected.language}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      Created {new Date(selected.createdAt).toLocaleDateString()}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {selected.usageCount} uses
                    </span>
                  </div>
                </div>
                <div className="flex gap-1">
                  <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => handleCopy(selected)}>
                    <Copy className={`h-3 w-3 ${copiedId === selected.id ? "text-emerald-400" : ""}`} />
                    {copiedId === selected.id ? "Copied!" : "Copy"}
                  </Button>
                  <Button size="sm" variant="ghost" className="h-7 text-xs text-destructive" onClick={() => handleDelete(selected.id)}>
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
              {selected.tags.length > 0 && (
                <div className="flex gap-1 mb-3 flex-wrap">
                  {selected.tags.map((tag) => (
                    <span key={tag} className="text-[10px] bg-muted px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Tag className="h-2.5 w-2.5" /> {tag}
                    </span>
                  ))}
                </div>
              )}
              <pre className="bg-muted/50 border rounded-xl p-4 text-xs font-mono whitespace-pre-wrap overflow-y-auto max-h-[60vh] leading-relaxed">
                {selected.content}
              </pre>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
              <Code className="h-10 w-10 mb-3 opacity-20" />
              <p className="text-sm">Select a snippet to preview</p>
              <p className="text-xs mt-1 opacity-60">or create a new one</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
