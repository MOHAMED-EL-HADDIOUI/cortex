import { useState, useMemo } from "react"
import { useCortexStore } from "@/stores/cortex-store"
import { Bookmark, Star, FileText, Trash2, Search, Link as LinkIcon, FolderOpen, MoreVertical, Brain, Code, Terminal, FileJson, Hash } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

// Simple mock for bookmarks until integrated with a real backend/store
const MOCK_BOOKMARKS = [
  { id: "b1", title: "API Authentication Design", path: "docs/architecture/auth.md", tags: ["auth", "design"], dateAdded: Date.now() - 86400000, starred: true },
  { id: "b2", title: "Project Milestones", path: "planning/milestones.md", tags: ["planning"], dateAdded: Date.now() - 172800000, starred: false },
  { id: "b3", title: "Database Schema", path: "database.json", tags: ["db", "schema"], dateAdded: Date.now() - 259200000, starred: true },
  { id: "b4", title: "Meeting Notes: Client A", path: "notes/client-a-meeting.md", tags: ["meeting", "notes"], dateAdded: Date.now() - 345600000, starred: false },
  { id: "b5", title: "Setup Script", path: "scripts/setup.sh", tags: ["script", "devops"], dateAdded: Date.now() - 432000000, starred: false },
]

function getIconForPath(path: string) {
  const ext = path.split('.').pop()?.toLowerCase()
  switch (ext) {
    case 'md': return <FileText className="h-4 w-4 text-blue-400" />
    case 'ts':
    case 'tsx':
    case 'js':
    case 'jsx': return <Code className="h-4 w-4 text-yellow-400" />
    case 'json': return <FileJson className="h-4 w-4 text-green-400" />
    case 'sh':
    case 'bash': return <Terminal className="h-4 w-4 text-gray-400" />
    default: return <FileText className="h-4 w-4 text-muted-foreground" />
  }
}

export function BookmarksManager() {
  const [bookmarks, setBookmarks] = useState(MOCK_BOOKMARKS)
  const [search, setSearch] = useState("")
  const [filterTag, setFilterTag] = useState<string | null>(null)
  const setSelectedFile = useCortexStore((s) => s.setSelectedFile)
  const setActiveView = useCortexStore((s) => s.setActiveView)

  const allTags = useMemo(() => {
    const tags = new Set<string>()
    bookmarks.forEach(b => b.tags.forEach(t => tags.add(t)))
    return Array.from(tags).sort()
  }, [bookmarks])

  const filteredBookmarks = useMemo(() => {
    return bookmarks.filter(b => {
      const matchesSearch = b.title.toLowerCase().includes(search.toLowerCase()) || b.path.toLowerCase().includes(search.toLowerCase())
      const matchesTag = filterTag ? b.tags.includes(filterTag) : true
      return matchesSearch && matchesTag
    }).sort((a, b) => {
      if (a.starred && !b.starred) return -1
      if (!a.starred && b.starred) return 1
      return b.dateAdded - a.dateAdded
    })
  }, [bookmarks, search, filterTag])

  const toggleStar = (id: string) => {
    setBookmarks(prev => prev.map(b => b.id === id ? { ...b, starred: !b.starred } : b))
  }

  const removeBookmark = (id: string) => {
    setBookmarks(prev => prev.filter(b => b.id !== id))
  }

  const openFile = (path: string) => {
    setSelectedFile(path)
    setActiveView("sources")
  }

  return (
    <div className="flex flex-col h-full bg-background">
      <div className="flex items-center justify-between p-4 border-b">
        <div className="flex items-center gap-2">
          <Bookmark className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-semibold">Bookmarks</h2>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search bookmarks..."
              className="pl-9 h-8 text-sm bg-muted/50 border-none"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar Filters */}
        <div className="w-48 border-r bg-muted/20 p-4 flex flex-col gap-4">
          <div>
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Filters</h3>
            <button
              onClick={() => setFilterTag(null)}
              className={`w-full flex items-center gap-2 px-2 py-1.5 text-sm rounded-md transition-colors ${!filterTag ? "bg-primary/10 text-primary font-medium" : "text-muted-foreground hover:bg-muted"}`}
            >
              <Bookmark className="h-4 w-4" /> All Bookmarks
            </button>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Tags</h3>
            <div className="flex flex-col gap-1">
              {allTags.map(tag => (
                <button
                  key={tag}
                  onClick={() => setFilterTag(tag)}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 text-sm rounded-md transition-colors ${filterTag === tag ? "bg-primary/10 text-primary font-medium" : "text-muted-foreground hover:bg-muted"}`}
                >
                  <Hash className="h-3.5 w-3.5 opacity-70" />
                  <span className="truncate">{tag}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Bookmarks List */}
        <div className="flex-1 overflow-auto p-4">
          {filteredBookmarks.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
              <Bookmark className="h-12 w-12 mb-4 opacity-20" />
              <p className="text-sm font-medium">No bookmarks found</p>
              <p className="text-xs mt-1">Try adjusting your filters or search query.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredBookmarks.map(bookmark => (
                <div key={bookmark.id} className="group relative bg-card border rounded-xl p-4 hover:shadow-md transition-all border-border/50 hover:border-primary/30 flex flex-col">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2 max-w-[85%]">
                      {getIconForPath(bookmark.path)}
                      <h3 className="font-medium text-sm truncate" title={bookmark.title}>{bookmark.title}</h3>
                    </div>
                    <button
                      onClick={() => toggleStar(bookmark.id)}
                      className={`shrink-0 transition-colors ${bookmark.starred ? "text-yellow-400" : "text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-yellow-400"}`}
                    >
                      <Star className={`h-4 w-4 ${bookmark.starred ? "fill-yellow-400" : ""}`} />
                    </button>
                  </div>

                  <p className="text-xs text-muted-foreground font-mono truncate mb-3" title={bookmark.path}>
                    {bookmark.path}
                  </p>

                  <div className="flex flex-wrap gap-1.5 mb-4 flex-1">
                    {bookmark.tags.map(tag => (
                      <span key={tag} className="text-[10px] px-2 py-0.5 bg-muted rounded-full text-muted-foreground">
                        {tag}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center justify-between mt-auto pt-3 border-t border-border/30">
                    <span className="text-[10px] text-muted-foreground/70">
                      Added {new Date(bookmark.dateAdded).toLocaleDateString()}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => removeBookmark(bookmark.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="secondary" size="sm" className="h-7 text-xs px-2" onClick={() => openFile(bookmark.path)}>
                        <FolderOpen className="h-3 w-3 mr-1.5" /> Open
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
