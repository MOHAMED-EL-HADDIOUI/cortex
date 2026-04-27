import { useState, useCallback } from "react"
import { GraduationCap, Search, ExternalLink, Download, Loader2, BookOpen } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

interface Paper {
  id: string
  title: string
  authors: string[]
  year: string
  abstract: string
  url: string
  source: "arxiv" | "semantic_scholar"
  citationCount?: number
  venue?: string
}

export function ResearchPaperFinder() {
  const [query, setQuery] = useState("")
  const [papers, setPapers] = useState<Paper[]>([])
  const [loading, setLoading] = useState(false)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const searchPapers = useCallback(async () => {
    if (!query.trim()) return
    setLoading(true)
    setError(null)
    const results: Paper[] = []

    // Search Semantic Scholar API (free, no key needed)
    try {
      const res = await fetch(
        `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(query)}&limit=15&fields=title,authors,year,abstract,url,citationCount,venue`,
        { headers: { "Accept": "application/json" } }
      )
      if (res.ok) {
        const data = await res.json()
        for (const p of (data.data || [])) {
          results.push({
            id: p.paperId,
            title: p.title || "Untitled",
            authors: (p.authors || []).map((a: any) => a.name),
            year: String(p.year || ""),
            abstract: p.abstract || "",
            url: p.url || `https://www.semanticscholar.org/paper/${p.paperId}`,
            source: "semantic_scholar",
            citationCount: p.citationCount,
            venue: p.venue,
          })
        }
      }
    } catch (err) {
      console.error("Semantic Scholar search failed:", err)
    }

    // Search arXiv API
    try {
      const res = await fetch(
        `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=10`
      )
      if (res.ok) {
        const text = await res.text()
        const parser = new DOMParser()
        const xml = parser.parseFromString(text, "text/xml")
        const entries = xml.querySelectorAll("entry")
        entries.forEach(entry => {
          const title = entry.querySelector("title")?.textContent?.replace(/\n/g, " ").trim() || ""
          const abstract = entry.querySelector("summary")?.textContent?.replace(/\n/g, " ").trim() || ""
          const authors = Array.from(entry.querySelectorAll("author name")).map(a => a.textContent || "")
          const published = entry.querySelector("published")?.textContent || ""
          const id = entry.querySelector("id")?.textContent || ""

          // Avoid duplicates
          if (!results.some(r => r.title.toLowerCase() === title.toLowerCase())) {
            results.push({
              id: `arxiv-${id}`,
              title,
              authors,
              year: published.slice(0, 4),
              abstract,
              url: id,
              source: "arxiv",
            })
          }
        })
      }
    } catch (err) {
      console.error("arXiv search failed:", err)
    }

    if (results.length === 0) {
      setError("No papers found. Try a different search query.")
    }

    setPapers(results)
    setLoading(false)
  }, [query])

  return (
    <div className="flex h-full flex-col">
      <div className="border-b px-4 py-3">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <GraduationCap className="h-5 w-5 text-primary" />
          Research Paper Finder
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Search arXiv & Semantic Scholar for academic papers
        </p>
      </div>

      <div className="p-4 border-b">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search for papers (e.g., 'transformer attention mechanism')..."
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => e.key === "Enter" && searchPapers()}
            />
          </div>
          <Button onClick={searchPapers} disabled={loading || !query.trim()} className="gap-1">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Search
          </Button>
        </div>
        {error && <p className="text-xs text-red-400 mt-2">{error}</p>}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {papers.length === 0 && !loading && (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <GraduationCap className="h-12 w-12 mb-3 opacity-30" />
            <p className="text-sm">Search for academic papers</p>
            <p className="text-xs mt-1">Results from arXiv and Semantic Scholar</p>
          </div>
        )}

        {papers.map(p => (
          <div
            key={p.id}
            className="bg-muted/20 border rounded-xl overflow-hidden hover:border-primary/20 transition-colors"
          >
            <button
              className="w-full text-left p-3"
              onClick={() => setExpandedId(expandedId === p.id ? null : p.id)}
            >
              <div className="flex items-start gap-3">
                <BookOpen className="h-4 w-4 text-primary mt-0.5 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium leading-snug">{p.title}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {p.authors.slice(0, 3).join(", ")}
                    {p.authors.length > 3 && ` +${p.authors.length - 3} more`}
                    {p.year && ` (${p.year})`}
                  </p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className={`text-[10px] px-1.5 py-0.5 rounded ${
                      p.source === "arxiv" ? "bg-red-500/10 text-red-400" : "bg-blue-500/10 text-blue-400"
                    }`}>
                      {p.source === "arxiv" ? "arXiv" : "Semantic Scholar"}
                    </span>
                    {p.citationCount !== undefined && (
                      <span className="text-[10px] text-muted-foreground">{p.citationCount} citations</span>
                    )}
                    {p.venue && <span className="text-[10px] text-muted-foreground truncate max-w-[200px]">{p.venue}</span>}
                  </div>
                </div>
              </div>
            </button>

            {expandedId === p.id && (
              <div className="border-t p-3 bg-background/50 space-y-3">
                {p.abstract && (
                  <p className="text-xs text-muted-foreground leading-relaxed">{p.abstract.slice(0, 500)}{p.abstract.length > 500 ? "..." : ""}</p>
                )}
                <div className="flex gap-2">
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Open Paper
                  </a>
                  <button
                    onClick={() => navigator.clipboard.writeText(`${p.authors.join(", ")} (${p.year}). ${p.title}. ${p.venue || p.source}.`)}
                    className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                  >
                    <Download className="h-3 w-3" />
                    Copy Citation
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
