import { useState, useMemo } from "react"
import { Quote, Plus, Copy, Trash2, Search, Download, BookOpen } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type CitationStyle = "apa" | "mla" | "chicago" | "bibtex"

interface Citation {
  id: string
  title: string
  authors: string[]
  year: string
  source: string // journal, website, book title
  url?: string
  doi?: string
  pages?: string
  publisher?: string
  accessedDate?: string
  type: "article" | "book" | "website" | "paper"
  createdAt: number
}

function formatCitation(c: Citation, style: CitationStyle): string {
  const authorStr = c.authors.join(", ")
  switch (style) {
    case "apa":
      return `${authorStr} (${c.year}). ${c.title}. *${c.source}*${c.pages ? `, ${c.pages}` : ""}${c.doi ? `. https://doi.org/${c.doi}` : c.url ? `. ${c.url}` : ""}`
    case "mla":
      return `${authorStr}. "${c.title}." *${c.source}*${c.year ? `, ${c.year}` : ""}${c.pages ? `, pp. ${c.pages}` : ""}.${c.url ? ` ${c.url}` : ""}`
    case "chicago":
      return `${authorStr}. "${c.title}." ${c.source}${c.year ? ` (${c.year})` : ""}${c.pages ? `: ${c.pages}` : ""}.${c.doi ? ` https://doi.org/${c.doi}` : ""}`
    case "bibtex": {
      const key = `${(c.authors[0] || "unknown").split(" ").pop()?.toLowerCase()}${c.year}`
      return `@${c.type === "book" ? "book" : "article"}{${key},
  title={${c.title}},
  author={${authorStr}},
  year={${c.year}},
  journal={${c.source}}${c.doi ? `,\n  doi={${c.doi}}` : ""}${c.url ? `,\n  url={${c.url}}` : ""}
}`
    }
    default:
      return `${authorStr} (${c.year}). ${c.title}. ${c.source}.`
  }
}

const SAMPLE_CITATIONS: Citation[] = [
  {
    id: "1", title: "Attention Is All You Need", authors: ["Vaswani, A.", "Shazeer, N.", "Parmar, N."],
    year: "2017", source: "Advances in Neural Information Processing Systems", type: "paper",
    doi: "10.48550/arXiv.1706.03762", createdAt: Date.now(),
  },
  {
    id: "2", title: "BERT: Pre-training of Deep Bidirectional Transformers", authors: ["Devlin, J.", "Chang, M."],
    year: "2019", source: "NAACL-HLT", type: "paper", doi: "10.18653/v1/N19-1423", createdAt: Date.now(),
  },
]

export function CitationManager() {
  const [citations, setCitations] = useState<Citation[]>(SAMPLE_CITATIONS)
  const [style, setStyle] = useState<CitationStyle>("apa")
  const [filter, setFilter] = useState("")
  const [showAddForm, setShowAddForm] = useState(false)
  const [newCitation, setNewCitation] = useState<Partial<Citation>>({ type: "article", authors: [] })
  const [authorInput, setAuthorInput] = useState("")

  const filtered = useMemo(() => {
    if (!filter) return citations
    const q = filter.toLowerCase()
    return citations.filter(c =>
      c.title.toLowerCase().includes(q) ||
      c.authors.some(a => a.toLowerCase().includes(q)) ||
      c.source.toLowerCase().includes(q)
    )
  }, [citations, filter])

  const handleAdd = () => {
    if (!newCitation.title || !newCitation.year || !newCitation.source) return
    const citation: Citation = {
      id: crypto.randomUUID(),
      title: newCitation.title || "",
      authors: newCitation.authors || [],
      year: newCitation.year || "",
      source: newCitation.source || "",
      url: newCitation.url,
      doi: newCitation.doi,
      pages: newCitation.pages,
      publisher: newCitation.publisher,
      type: newCitation.type || "article",
      createdAt: Date.now(),
    }
    setCitations(prev => [citation, ...prev])
    setNewCitation({ type: "article", authors: [] })
    setAuthorInput("")
    setShowAddForm(false)
  }

  const handleCopy = (text: string) => navigator.clipboard.writeText(text)
  const handleDelete = (id: string) => setCitations(prev => prev.filter(c => c.id !== id))

  const handleExportAll = () => {
    const all = citations.map(c => formatCitation(c, style)).join("\n\n")
    navigator.clipboard.writeText(all)
  }

  const handleAddAuthor = () => {
    if (!authorInput.trim()) return
    setNewCitation(prev => ({ ...prev, authors: [...(prev.authors || []), authorInput.trim()] }))
    setAuthorInput("")
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-4 py-3 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Quote className="h-5 w-5 text-primary" />
            Citation Manager
          </h2>
          <p className="text-xs text-muted-foreground mt-1">{citations.length} citations</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" className="gap-1" onClick={handleExportAll}>
            <Download className="h-3.5 w-3.5" />
            Copy All
          </Button>
          <Button size="sm" className="gap-1" onClick={() => setShowAddForm(!showAddForm)}>
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
        </div>
      </div>

      {/* Style selector */}
      <div className="p-4 border-b flex items-center gap-3">
        <span className="text-xs text-muted-foreground">Format:</span>
        <div className="flex gap-1">
          {(["apa", "mla", "chicago", "bibtex"] as CitationStyle[]).map(s => (
            <button
              key={s}
              onClick={() => setStyle(s)}
              className={`px-2.5 py-1 rounded text-xs uppercase font-medium transition-colors ${
                style === s ? "bg-primary text-primary-foreground" : "bg-muted/50 hover:bg-muted text-muted-foreground"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Add form */}
      {showAddForm && (
        <div className="border-b p-4 bg-muted/20 space-y-2">
          <Input placeholder="Title *" value={newCitation.title || ""} onChange={e => setNewCitation(p => ({ ...p, title: e.target.value }))} />
          <div className="flex gap-2">
            <Input placeholder="Add author..." value={authorInput} onChange={e => setAuthorInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleAddAuthor()} className="flex-1" />
            <Button size="sm" variant="outline" onClick={handleAddAuthor}>Add</Button>
          </div>
          {(newCitation.authors || []).length > 0 && (
            <div className="flex flex-wrap gap-1">
              {newCitation.authors!.map((a, i) => (
                <span key={i} className="bg-primary/10 text-primary text-xs px-2 py-0.5 rounded-full">{a}</span>
              ))}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Input placeholder="Year *" value={newCitation.year || ""} onChange={e => setNewCitation(p => ({ ...p, year: e.target.value }))} />
            <Input placeholder="Source/Journal *" value={newCitation.source || ""} onChange={e => setNewCitation(p => ({ ...p, source: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input placeholder="DOI" value={newCitation.doi || ""} onChange={e => setNewCitation(p => ({ ...p, doi: e.target.value }))} />
            <Input placeholder="URL" value={newCitation.url || ""} onChange={e => setNewCitation(p => ({ ...p, url: e.target.value }))} />
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={handleAdd}>Save Citation</Button>
            <Button size="sm" variant="ghost" onClick={() => setShowAddForm(false)}>Cancel</Button>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search citations..." value={filter} onChange={e => setFilter(e.target.value)} />
        </div>
      </div>

      {/* Citation list */}
      <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-2">
        {filtered.map(c => {
          const formatted = formatCitation(c, style)
          return (
            <div key={c.id} className="bg-muted/20 border rounded-xl p-3 group hover:border-primary/20 transition-colors">
              <div className="flex items-start gap-2">
                <BookOpen className="h-4 w-4 text-muted-foreground mt-0.5 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">{c.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{c.authors.join(", ")} ({c.year})</p>
                  <pre className="text-xs text-foreground/80 mt-2 whitespace-pre-wrap font-sans leading-relaxed bg-background/50 rounded p-2 border">
                    {formatted}
                  </pre>
                </div>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => handleCopy(formatted)} className="p-1.5 rounded hover:bg-accent" title="Copy citation">
                    <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                  <button onClick={() => handleDelete(c.id)} className="p-1.5 rounded hover:bg-destructive/20" title="Delete">
                    <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
